/**
 * Pruebas de carga de datos (HU-01 y datos de demostración del despliegue de prueba).
 * Verifican que el seed deja la base lista para usar el portal: cantidades, idempotencia,
 * credenciales que sirven para iniciar sesión, propiedad de las mascotas (RN-01),
 * citas en hora de Colombia (RN-15) y sin choques de horario (RN-09).
 */
import { jest } from '@jest/globals';
import request from 'supertest';
import { app } from '../src/app.js';
import { User } from '../src/modules/users/user.model.js';
import { Pet } from '../src/modules/pets/pet.model.js';
import { Appointment } from '../src/modules/appointments/appointment.model.js';
import {
  DEMO_APPOINTMENTS,
  DEMO_CLIENT_PASSWORD,
  DEMO_CLIENTS,
  DEMO_STAFF,
  DEMO_STAFF_PASSWORD,
  seedDemo,
  seedOwner,
} from '../src/seed/demo-data.js';
import { connectTestDB, clearTestDB, disconnectTestDB } from './helpers/db.js';

jest.setTimeout(30000);

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

// 27 nov 2026, 8:00 a. m. en Colombia: "hoy" de la carga es el 27 de noviembre.
const NOW = new Date('2026-11-27T13:00:00.000Z');
const PET_COUNT = DEMO_CLIENTS.reduce((n, c) => n + c.pets.length, 0);
const ORIGIN = { Origin: 'http://localhost:4200' };

async function loadAll() {
  await seedOwner();
  return seedDemo({ now: NOW });
}

async function signIn(email, password) {
  const res = await request(app).post('/api/auth/sign-in/email').set(ORIGIN).send({ email, password });
  const cookie = (res.headers['set-cookie'] ?? []).map((c) => c.split(';')[0]).join('; ');
  return { res, auth: { Cookie: cookie } };
}

describe('Carga de datos de demostración (seed:demo)', () => {
  it('crea el dueño, el personal, los tutores, las mascotas y las citas esperadas', async () => {
    const summary = await loadAll();

    expect(await User.countDocuments({ role: 'owner' })).toBe(1);
    expect(await User.countDocuments({ role: 'vet' })).toBe(2);
    expect(await User.countDocuments({ role: 'assistant' })).toBe(1);
    expect(await User.countDocuments({ role: 'client' })).toBe(DEMO_CLIENTS.length);
    expect(await Pet.countDocuments()).toBe(PET_COUNT);
    expect(await Appointment.countDocuments()).toBe(DEMO_APPOINTMENTS.length);
    expect(summary).toEqual({
      staff: DEMO_STAFF.length,
      clients: DEMO_CLIENTS.length,
      pets: PET_COUNT,
      appointments: DEMO_APPOINTMENTS.length,
    });
  });

  it('es idempotente: ejecutarlo dos veces no duplica nada (HU-01)', async () => {
    await loadAll();
    const second = await loadAll();

    expect(second).toEqual({ staff: 0, clients: 0, pets: 0, appointments: 0 });
    expect(await User.countDocuments()).toBe(1 + DEMO_STAFF.length + DEMO_CLIENTS.length);
    expect(await Pet.countDocuments()).toBe(PET_COUNT);
    expect(await Appointment.countDocuments()).toBe(DEMO_APPOINTMENTS.length);
  });

  it('cada usuario de demostración puede iniciar sesión con su contraseña y su rol', async () => {
    await loadAll();
    const accounts = [
      ...DEMO_STAFF.map((s) => [s.email, DEMO_STAFF_PASSWORD, s.role]),
      ...DEMO_CLIENTS.map((c) => [c.email, DEMO_CLIENT_PASSWORD, 'client']),
      ['owner@vetcare.dev', process.env.SEED_OWNER_PASSWORD ?? 'Admin1234', 'owner'],
    ];
    for (const [email, password, role] of accounts) {
      const { res } = await signIn(email, password);
      expect({ email, status: res.status }).toEqual({ email, status: 200 });
      expect(res.body.user.role).toBe(role);
    }
  });

  it('las contraseñas quedan con hash Argon2id, nunca en texto plano (ADR-0004)', async () => {
    await loadAll();
    const db = User.db.db;
    const accounts = await db.collection('account').find({ providerId: 'credential' }).toArray();
    expect(accounts).toHaveLength(1 + DEMO_STAFF.length + DEMO_CLIENTS.length);
    for (const account of accounts) expect(account.password).toMatch(/^\$argon2id\$/);
    expect(await User.countDocuments({ password: { $exists: true } })).toBe(0);
  });

  it('cada tutor ve solo sus mascotas en el portal (RN-01)', async () => {
    await loadAll();
    for (const client of DEMO_CLIENTS) {
      const { auth } = await signIn(client.email, DEMO_CLIENT_PASSWORD);
      const res = await request(app).get('/api/pets').set(auth);
      expect(res.status).toBe(200);
      expect(res.body.items.map((p) => p.name).sort()).toEqual(client.pets.map((p) => p.name).sort());
    }
  });

  it('las citas de hoy aparecen en la agenda del día en hora de Colombia (RN-15)', async () => {
    await loadAll();
    const { auth } = await signIn('camila@vetcare.dev', DEMO_STAFF_PASSWORD);
    const today = await request(app).get('/api/appointments?date=2026-11-27').set(auth);
    const tomorrow = await request(app).get('/api/appointments?date=2026-11-28').set(auth);

    expect(today.status).toBe(200);
    expect(today.body.total).toBe(DEMO_APPOINTMENTS.filter((a) => a.day === 0).length);
    expect(tomorrow.body.total).toBe(DEMO_APPOINTMENTS.filter((a) => a.day === 1).length);
    // 9:00 a. m. en Colombia = 14:00 UTC
    expect(today.body.items[0].date).toBe('2026-11-27T14:00:00.000Z');
  });

  it('ninguna cita programada choca con otra del mismo veterinario (RN-09)', async () => {
    await loadAll();
    const scheduled = await Appointment.find({ status: 'scheduled' }).sort({ vet: 1, date: 1 });
    for (let i = 1; i < scheduled.length; i += 1) {
      const [prev, curr] = [scheduled[i - 1], scheduled[i]];
      if (prev.vet.toString() !== curr.vet.toString()) continue;
      expect(curr.date.getTime() - prev.date.getTime()).toBeGreaterThanOrEqual(30 * 60 * 1000);
    }
  });
});
