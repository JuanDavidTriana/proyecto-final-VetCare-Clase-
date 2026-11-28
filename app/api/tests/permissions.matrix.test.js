/**
 * RN-02 y RN-07 · La matriz de permisos se valida contra docs/permisos.json.
 *
 * Por cada endpoint "implemented" del archivo:
 *   - sin sesión responde 401 (salvo los públicos);
 *   - cada rol con "deny" recibe 403;
 *   - cada rol con "allow" recibe una respuesta 2xx;
 *   - el cliente con "own" recibe 2xx sobre lo suyo, 404 sobre lo ajeno y las listas solo traen lo suyo;
 *   - un id mal formado responde 400.
 *
 * Si alguien agrega un endpoint implementado a permisos.json y no lo agrega aquí, el test falla:
 * así la matriz, la API y el menú no se desincronizan.
 */
import { readFileSync } from 'node:fs';
import { jest } from '@jest/globals';
import request from 'supertest';
import { app } from '../src/app.js';
import { ROLES } from '../src/utils/roles.js';
import { Pet } from '../src/modules/pets/pet.model.js';
import { Appointment } from '../src/modules/appointments/appointment.model.js';
import { connectTestDB, clearTestDB, disconnectTestDB, createUserWithToken } from './helpers/db.js';

const matrix = JSON.parse(readFileSync(new URL('../../../docs/permisos.json', import.meta.url), 'utf8'));
const ROLE_KEYS = ['owner', 'vet', 'assistant', 'client'];
const DAY = 24 * 60 * 60 * 1000;
let seq = 0;

jest.setTimeout(30000);

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

async function setupFixtures() {
  const sessions = {
    owner: await createUserWithToken(ROLES.OWNER),
    vet: await createUserWithToken(ROLES.VET),
    assistant: await createUserWithToken(ROLES.ASSISTANT),
    client: await createUserWithToken(ROLES.CLIENT),
  };
  const otherClient = await createUserWithToken(ROLES.CLIENT);
  const staffVet = await createUserWithToken(ROLES.VET);

  const ownPet = await Pet.create({ name: 'Toby', species: 'dog', sex: 'M', owner: sessions.client.user.id });
  const foreignPet = await Pet.create({ name: 'Misha', species: 'cat', sex: 'F', owner: otherClient.user.id });

  const appointmentFor = (pet, hours) =>
    Appointment.create({
      pet: pet.id,
      vet: sessions.vet.user.id,
      date: new Date(Date.now() + DAY + hours * 60 * 60 * 1000),
      reason: `Chequeo de ${pet.name}`,
      status: 'scheduled',
      createdBy: sessions.assistant.user.id,
    });
  const ownAppointment = await appointmentFor(ownPet, 0);
  const foreignAppointment = await appointmentFor(foreignPet, 2);

  return {
    sessions,
    ids: {
      staff: staffVet.user.id,
      client: otherClient.user.id,
      ownPet: ownPet.id,
      foreignPet: foreignPet.id,
      ownAppointment: ownAppointment.id,
      foreignAppointment: foreignAppointment.id,
    },
  };
}

/**
 * Cómo construir una petición válida para cada endpoint.
 * `id(fx)` es el recurso que se usa por defecto; `ownId` / `foreignId` se usan para el acceso "own".
 */
const builders = {
  'auth.signOut': { body: () => ({}) },
  'auth.session': {},
  'users.list': {},
  'users.create': {
    body: () => {
      seq += 1;
      return { name: 'Nuevo Vet', email: `nuevo${seq}@test.dev`, password: 'Password123', role: 'vet' };
    },
  },
  'users.get': { id: (fx) => fx.ids.staff },
  'users.update': { id: (fx) => fx.ids.staff, body: () => ({ phone: '3001234567' }) },
  'users.vets': {},
  'clients.list': {},
  'clients.create': {
    body: () => {
      seq += 1;
      return { name: 'Nuevo Tutor', email: `tutor${seq}@test.dev`, password: 'Password123' };
    },
  },
  'clients.get': { id: (fx) => fx.ids.client },
  'clients.update': { id: (fx) => fx.ids.client, body: () => ({ phone: '3009876543' }) },
  'pets.list': { listKey: 'items', ownName: 'Toby', foreignName: 'Misha' },
  'pets.create': { body: (fx) => ({ name: 'Rocky', species: 'dog', sex: 'M', owner: fx.ids.client }) },
  'pets.get': { id: (fx) => fx.ids.ownPet, ownId: (fx) => fx.ids.ownPet, foreignId: (fx) => fx.ids.foreignPet },
  'pets.update': { id: (fx) => fx.ids.ownPet, body: () => ({ notes: 'Actualizada' }) },
  'pets.delete': { id: (fx) => fx.ids.ownPet },
  'appointments.list': { listKey: 'items', ownName: 'Chequeo de Toby', foreignName: 'Chequeo de Misha', field: 'reason' },
  'appointments.create': {
    body: (fx) => ({
      pet: fx.ids.ownPet,
      vet: fx.sessions.vet.user.id,
      date: new Date(Date.now() + 3 * DAY).toISOString(),
      reason: 'Vacunación',
    }),
  },
  'appointments.get': {
    id: (fx) => fx.ids.ownAppointment,
    ownId: (fx) => fx.ids.ownAppointment,
    foreignId: (fx) => fx.ids.foreignAppointment,
  },
  'appointments.update': { id: (fx) => fx.ids.ownAppointment, body: () => ({ reason: 'Control' }) },
  'appointments.markDone': { id: (fx) => fx.ids.ownAppointment, body: () => ({ status: 'done' }) },
  'appointments.cancel': { id: (fx) => fx.ids.ownAppointment, body: () => ({ status: 'cancelled' }) },
  'appointments.delete': { id: (fx) => fx.ids.ownAppointment },
};

const implemented = matrix.endpoints.filter((e) => e.status === 'implemented');
const protectedEndpoints = implemented.filter((e) => !e.public);

function send(endpoint, { auth, id, body } = {}) {
  const url = endpoint.path.replace(':id', id ?? '000000000000000000000000');
  let req = request(app)[endpoint.method.toLowerCase()](url);
  // Better Auth comprueba el origen en las peticiones con cookie; el portal siempre lo envía.
  if (endpoint.id.startsWith('auth.')) req = req.set('Origin', 'http://localhost:4200');
  if (auth) req = req.set(auth);
  if (body !== undefined) req = req.send(body);
  return req;
}

function buildArgs(endpoint, fx, idOverride) {
  const b = builders[endpoint.id];
  return {
    id: idOverride ?? b.id?.(fx),
    body: b.body?.(fx),
  };
}

describe('permisos.json está completo', () => {
  it('cada endpoint implementado tiene un caso en este test', () => {
    const missing = implemented.filter((e) => !e.public && !builders[e.id]).map((e) => e.id);
    expect(missing).toEqual([]);
  });

  it('cada endpoint protegido define el acceso de los 4 roles', () => {
    for (const e of protectedEndpoints) {
      expect(Object.keys(e.roles).sort()).toEqual([...ROLE_KEYS].sort());
    }
  });
});

describe.each(protectedEndpoints.map((e) => [e.id, e]))('%s', (_id, endpoint) => {
  // Las rutas de Better Auth no responden 401 sin sesión: get-session devuelve null y sign-out no hace nada.
  const itNoSession = endpoint.id.startsWith('auth.') ? it.skip : it;
  itNoSession(`sin sesión responde ${matrix.expectedStatus.noSession} (RN-07)`, async () => {
    const fx = await setupFixtures();
    const res = await send(endpoint, buildArgs(endpoint, fx));
    expect(res.status).toBe(matrix.expectedStatus.noSession);
  });

  for (const role of ROLE_KEYS) {
    const access = endpoint.roles[role];

    if (access === 'deny') {
      it(`${role}: deny → ${matrix.expectedStatus.deny} (RN-02)`, async () => {
        const fx = await setupFixtures();
        const res = await send(endpoint, { auth: fx.sessions[role].auth, ...buildArgs(endpoint, fx) });
        expect(res.status).toBe(matrix.expectedStatus.deny);
      });
    }

    if (access === 'allow') {
      it(`${role}: allow → 2xx (RN-02)`, async () => {
        const fx = await setupFixtures();
        const res = await send(endpoint, { auth: fx.sessions[role].auth, ...buildArgs(endpoint, fx) });
        expect(res.status).toBeGreaterThanOrEqual(200);
        expect(res.status).toBeLessThan(300);
      });
    }

    if (access === 'own') {
      const b = builders[endpoint.id];
      if (b.ownId) {
        it(`${role}: own → 2xx sobre lo suyo y ${matrix.expectedStatus.ownForeignResource} sobre lo ajeno (RN-01)`, async () => {
          const fx = await setupFixtures();
          const auth = fx.sessions[role].auth;
          const own = await send(endpoint, { auth, ...buildArgs(endpoint, fx, b.ownId(fx)) });
          const foreign = await send(endpoint, { auth, ...buildArgs(endpoint, fx, b.foreignId(fx)) });
          expect(own.status).toBe(200);
          expect(foreign.status).toBe(matrix.expectedStatus.ownForeignResource);
        });
      } else if (b.listKey) {
        it(`${role}: own → la lista solo trae sus recursos (RN-01)`, async () => {
          const fx = await setupFixtures();
          const res = await send(endpoint, { auth: fx.sessions[role].auth });
          const field = b.field ?? 'name';
          const values = res.body[b.listKey].map((item) => item[field]);
          expect(res.status).toBe(200);
          expect(values).toContain(b.ownName);
          expect(values).not.toContain(b.foreignName);
        });
      } else {
        it(`${role}: own sin caso definido`, () => {
          throw new Error(`Falta definir cómo probar el acceso "own" de ${endpoint.id}`);
        });
      }
    }
  }

  if (endpoint.path.includes(':id') && endpoint.roles.owner === 'allow') {
    it('id mal formado → 400 (RN-07)', async () => {
      const fx = await setupFixtures();
      const res = await send(endpoint, { auth: fx.sessions.owner.auth, ...buildArgs(endpoint, fx, 'no-es-un-id') });
      expect(res.status).toBe(400);
    });
  }
});
