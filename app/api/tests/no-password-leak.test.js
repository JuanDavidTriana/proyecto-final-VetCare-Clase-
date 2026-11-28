/**
 * RN-16 · La contraseña (ni su hash) nunca aparece en una respuesta de la API.
 * Única excepción: `temporaryPassword` en POST /api/clients cuando el API la genera (HU-07, D-07).
 *
 * Recorre los endpoints implementados de docs/permisos.json que devuelven usuarios o perfiles,
 * con el dueño y con un cliente, y revisa el cuerpo completo de cada respuesta.
 */
import { jest } from '@jest/globals';
import request from 'supertest';
import { app } from '../src/app.js';
import { ROLES } from '../src/utils/roles.js';
import { Pet } from '../src/modules/pets/pet.model.js';
import { Appointment } from '../src/modules/appointments/appointment.model.js';
import { connectTestDB, clearTestDB, disconnectTestDB, createUserWithToken } from './helpers/db.js';

jest.setTimeout(30000);

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

const ORIGIN = { Origin: 'http://localhost:4200' };
const HASH_PATTERN = /\$(argon2(id|i|d)?|2[aby])\$/;

/** Devuelve las rutas de las claves prohibidas encontradas en cualquier nivel del cuerpo. */
function findLeaks(value, path = '$', allowTemporary = false) {
  if (value === null || typeof value !== 'object') {
    return typeof value === 'string' && HASH_PATTERN.test(value) ? [`${path} (hash)`] : [];
  }
  return Object.entries(value).flatMap(([key, child]) => {
    const childPath = `${path}.${key}`;
    const lower = key.toLowerCase();
    const isTemporary = allowTemporary && path === '$' && key === 'temporaryPassword';
    const leak = !isTemporary && (lower.includes('password') || lower === 'hash') ? [childPath] : [];
    return [...leak, ...findLeaks(child, childPath, allowTemporary)];
  });
}

function expectNoLeak(res, { allowTemporary = false } = {}) {
  expect(res.status).toBeLessThan(500);
  expect(findLeaks(res.body, '$', allowTemporary)).toEqual([]);
}

async function setup() {
  const owner = await createUserWithToken(ROLES.OWNER);
  const vet = await createUserWithToken(ROLES.VET);
  const client = await createUserWithToken(ROLES.CLIENT, { phone: '3001112233' });
  const pet = await Pet.create({ name: 'Toby', species: 'dog', sex: 'M', owner: client.user.id });
  const appointment = await Appointment.create({
    pet: pet.id,
    vet: vet.user.id,
    date: new Date(Date.now() + 24 * 60 * 60 * 1000),
    reason: 'Chequeo',
    createdBy: owner.user.id,
  });
  return { owner, vet, client, pet, appointment };
}

describe('RN-16 · ninguna respuesta expone contraseñas', () => {
  it('no se filtra en el detector de pruebas (control del propio test)', () => {
    expect(findLeaks({ user: { password: 'x' } })).toEqual(['$.user.password']);
    expect(findLeaks({ a: '$argon2id$v=19$...' })).toEqual(['$.a (hash)']);
    expect(findLeaks({ temporaryPassword: 'Abc12345' }, '$', true)).toEqual([]);
    expect(findLeaks({ client: { temporaryPassword: 'Abc12345' } }, '$', true)).toEqual(['$.client.temporaryPassword']);
  });

  it('registro, inicio de sesión y sesión', async () => {
    const signUp = await request(app)
      .post('/api/auth/sign-up/email')
      .set(ORIGIN)
      .send({ name: 'María Pérez', email: 'maria@test.dev', password: 'Cliente1234' });
    expectNoLeak(signUp);

    const signIn = await request(app)
      .post('/api/auth/sign-in/email')
      .set(ORIGIN)
      .send({ email: 'maria@test.dev', password: 'Cliente1234' });
    expectNoLeak(signIn);

    const cookie = (signIn.headers['set-cookie'] ?? []).map((c) => c.split(';')[0]).join('; ');
    expectNoLeak(await request(app).get('/api/auth/get-session').set({ ...ORIGIN, Cookie: cookie }));
  });

  it('personal: listar, crear, ver, editar y /vets', async () => {
    const { owner, vet } = await setup();
    const auth = owner.auth;

    expectNoLeak(await request(app).get('/api/users').set(auth));
    expectNoLeak(await request(app).get('/api/users/vets').set(auth));
    expectNoLeak(await request(app).get(`/api/users/${vet.user.id}`).set(auth));
    expectNoLeak(await request(app).patch(`/api/users/${vet.user.id}`).set(auth).send({ phone: '3005556677' }));
    expectNoLeak(
      await request(app)
        .post('/api/users')
        .set(auth)
        .send({ name: 'Nueva Vet', email: 'nueva@test.dev', password: 'Password123', role: 'vet' }),
    );
  });

  it('tutores: listar, ver, editar y crear con contraseña elegida', async () => {
    const { owner, client } = await setup();
    const auth = owner.auth;

    expectNoLeak(await request(app).get('/api/clients').set(auth));
    expectNoLeak(await request(app).get(`/api/clients/${client.user.id}`).set(auth));
    expectNoLeak(await request(app).patch(`/api/clients/${client.user.id}`).set(auth).send({ phone: '3009998877' }));

    const created = await request(app)
      .post('/api/clients')
      .set(auth)
      .send({ name: 'Tutor Nuevo', email: 'tutor@test.dev', password: 'Password123' });
    expectNoLeak(created);
    expect(created.body).not.toHaveProperty('temporaryPassword');
  });

  it('tutores: la contraseña temporal solo aparece en la raíz de POST /api/clients (D-07)', async () => {
    const { owner } = await setup();
    const res = await request(app)
      .post('/api/clients')
      .set(owner.auth)
      .send({ name: 'Tutor Temporal', email: 'temporal@test.dev' });

    expect(res.status).toBe(201);
    expect(typeof res.body.temporaryPassword).toBe('string');
    expectNoLeak(res, { allowTemporary: true });

    // Y no vuelve a aparecer al consultar el tutor.
    const again = await request(app).get(`/api/clients/${res.body.client.id}`).set(owner.auth);
    expectNoLeak(again);
  });

  it('mascotas y citas (incluyen tutor, veterinario y creador poblados)', async () => {
    const { owner, client, pet, appointment } = await setup();

    for (const auth of [owner.auth, client.auth]) {
      expectNoLeak(await request(app).get('/api/pets').set(auth));
      expectNoLeak(await request(app).get(`/api/pets/${pet.id}`).set(auth));
      expectNoLeak(await request(app).get('/api/appointments').set(auth));
      expectNoLeak(await request(app).get(`/api/appointments/${appointment.id}`).set(auth));
    }
  });
});
