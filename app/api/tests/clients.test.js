import mongoose from 'mongoose';
import request from 'supertest';
import { app } from '../src/app.js';
import { ROLES } from '../src/utils/roles.js';
import { password as passwordPolicy } from '../src/utils/validation.js';
import { User } from '../src/modules/users/user.model.js';
import { connectTestDB, clearTestDB, disconnectTestDB, createUserWithToken } from './helpers/db.js';

const tutorData = {
  name: 'María Gómez',
  email: 'maria.gomez@correo.dev',
  phone: '3001112233',
  document: '1234567890',
};

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

// RN-16: busca la clave `password` en cualquier nivel de la respuesta
function hasKeyDeep(value, key) {
  if (Array.isArray(value)) return value.some((item) => hasKeyDeep(item, key));
  if (value && typeof value === 'object') {
    return Object.entries(value).some(([k, v]) => k === key || hasKeyDeep(v, key));
  }
  return false;
}

function expectNoPasswordLeak(body) {
  const raw = JSON.stringify(body);
  expect(hasKeyDeep(body, 'password')).toBe(false);
  expect(raw).not.toContain('$argon2');
  expect(raw).not.toContain('$2b$');
  expect(raw).not.toContain('$2a$');
}

function signIn(email, password) {
  return request(app).post('/api/auth/sign-in/email').send({ email, password });
}

const countClients = () => User.countDocuments({ role: ROLES.CLIENT });

describe('POST /api/clients · access (RN-02, RN-07)', () => {
  it('returns 401 without a session', async () => {
    const res = await request(app).post('/api/clients').send(tutorData);

    expect(res.status).toBe(401);
    expect(await countClients()).toBe(0);
  });

  it('forbids a client from creating tutors (403)', async () => {
    const client = await createUserWithToken(ROLES.CLIENT);
    const before = await countClients();
    const res = await request(app).post('/api/clients').set(client.auth).send(tutorData);

    expect(res.status).toBe(403);
    expect(await countClients()).toBe(before);
    expect(await User.findOne({ email: tutorData.email })).toBeNull();
  });

  it.each([ROLES.OWNER, ROLES.VET, ROLES.ASSISTANT])('lets %s create a tutor (201)', async (role) => {
    const staff = await createUserWithToken(role);
    const res = await request(app).post('/api/clients').set(staff.auth).send(tutorData);

    expect(res.status).toBe(201);
    expect(res.body.client).toMatchObject({
      name: tutorData.name,
      email: tutorData.email,
      phone: tutorData.phone,
      role: ROLES.CLIENT,
    });
    const saved = await User.findOne({ email: tutorData.email });
    expect(saved).not.toBeNull();
    expect(saved.id).toBe(res.body.client.id);
  });
});

describe('POST /api/clients · password (HU-07, RN-16)', () => {
  it('uses the sent password and does not return a temporaryPassword', async () => {
    const assistant = await createUserWithToken(ROLES.ASSISTANT);
    const chosen = 'Tutora2026';
    const res = await request(app)
      .post('/api/clients')
      .set(assistant.auth)
      .send({ ...tutorData, password: chosen });

    expect(res.status).toBe(201);
    expect(res.body.client).toBeDefined();
    expect(res.body).not.toHaveProperty('temporaryPassword');
    expectNoPasswordLeak(res.body);
    expect(JSON.stringify(res.body)).not.toContain(chosen);

    const login = await signIn(tutorData.email, chosen);
    expect(login.status).toBe(200);
  });

  it('generates a temporary password that meets the policy when none is sent', async () => {
    const assistant = await createUserWithToken(ROLES.ASSISTANT);
    const res = await request(app).post('/api/clients').set(assistant.auth).send(tutorData);

    expect(res.status).toBe(201);
    expect(res.body.client).toBeDefined();
    const { temporaryPassword } = res.body;
    expect(typeof temporaryPassword).toBe('string');
    expect(temporaryPassword.length).toBeGreaterThanOrEqual(12);
    expect(passwordPolicy.safeParse(temporaryPassword).success).toBe(true);
    expect(temporaryPassword).toMatch(/[A-Z]/);
    expect(temporaryPassword).toMatch(/[a-z]/);
    expect(temporaryPassword).toMatch(/[0-9]/);
  });

  it('lets the tutor sign in with the generated temporary password', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const res = await request(app).post('/api/clients').set(vet.auth).send(tutorData);
    expect(res.status).toBe(201);

    const login = await signIn(tutorData.email, res.body.temporaryPassword);

    expect(login.status).toBe(200);
    expect(login.body.user.id).toBe(res.body.client.id);
    expect(login.body.user.role).toBe(ROLES.CLIENT);
  });

  it('stores only a hash of the temporary password, never the plain text (RN-16)', async () => {
    const owner = await createUserWithToken(ROLES.OWNER);
    const res = await request(app).post('/api/clients').set(owner.auth).send(tutorData);
    expect(res.status).toBe(201);
    const { temporaryPassword } = res.body;

    const profile = await User.findOne({ email: tutorData.email });
    const account = await mongoose.connection.db
      .collection('account')
      .findOne({ providerId: 'credential', userId: profile._id });
    expect(account).not.toBeNull();
    expect(account.password).not.toBe(temporaryPassword);
    expect(account.password).toMatch(/^\$argon2id\$/);

    const rawUserDoc = await mongoose.connection.db.collection('users').findOne({ _id: profile._id });
    expect(rawUserDoc?.password).toBeUndefined();
  });

  it('never returns the password key or a hash, except the generated temporaryPassword (RN-16)', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const generated = await request(app).post('/api/clients').set(vet.auth).send(tutorData);
    const chosen = await request(app)
      .post('/api/clients')
      .set(vet.auth)
      .send({ ...tutorData, email: 'otra@correo.dev', password: 'Tutora2026' });

    expect(generated.status).toBe(201);
    expect(chosen.status).toBe(201);
    expectNoPasswordLeak(generated.body);
    expectNoPasswordLeak(chosen.body);
    expect(Object.keys(generated.body).sort()).toEqual(['client', 'temporaryPassword']);
    expect(Object.keys(chosen.body)).toEqual(['client']);
    expect(hasKeyDeep(generated.body.client, 'temporaryPassword')).toBe(false);
  });

  it('gives different temporary passwords to two tutors', async () => {
    const assistant = await createUserWithToken(ROLES.ASSISTANT);
    const first = await request(app).post('/api/clients').set(assistant.auth).send(tutorData);
    const second = await request(app)
      .post('/api/clients')
      .set(assistant.auth)
      .send({ ...tutorData, email: 'pedro.ruiz@correo.dev', name: 'Pedro Ruiz' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.temporaryPassword).not.toBe(second.body.temporaryPassword);
    expect(await countClients()).toBe(2);
  });

  it('rejects a sent password that does not meet the policy (400)', async () => {
    const assistant = await createUserWithToken(ROLES.ASSISTANT);
    const res = await request(app)
      .post('/api/clients')
      .set(assistant.auth)
      .send({ ...tutorData, password: 'sinmayuscula1' });

    expect(res.status).toBe(400);
    expect(res.body.errores.map((e) => e.campo)).toContain('password');
    expect(await countClients()).toBe(0);
  });
});

describe('POST /api/clients · data rules', () => {
  it('always creates role client even if the body asks for owner (RN-04)', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const res = await request(app)
      .post('/api/clients')
      .set(vet.auth)
      .send({ ...tutorData, role: ROLES.OWNER });

    expect(res.status).toBe(201);
    expect(res.body.client.role).toBe(ROLES.CLIENT);
    const saved = await User.findOne({ email: tutorData.email });
    expect(saved.role).toBe(ROLES.CLIENT);
    expect(await User.countDocuments({ role: ROLES.OWNER })).toBe(0);
  });

  it('rejects a duplicated email with 409', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const first = await request(app).post('/api/clients').set(vet.auth).send(tutorData);
    const second = await request(app)
      .post('/api/clients')
      .set(vet.auth)
      .send({ ...tutorData, name: 'Otra Persona' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(second.body.mensaje).toBeDefined();
    expect(await User.countDocuments({ email: tutorData.email })).toBe(1);
    expect((await User.findOne({ email: tutorData.email })).name).toBe(tutorData.name);
  });

  it('rejects a malformed email with 400', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const res = await request(app)
      .post('/api/clients')
      .set(vet.auth)
      .send({ ...tutorData, email: 'no-es-correo' });

    expect(res.status).toBe(400);
    expect(res.body.errores.map((e) => e.campo)).toContain('email');
    expect(await countClients()).toBe(0);
  });

  it('rejects a phone that is not 10 digits with 400', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const res = await request(app)
      .post('/api/clients')
      .set(vet.auth)
      .send({ ...tutorData, phone: '300111' });

    expect(res.status).toBe(400);
    expect(res.body.errores.map((e) => e.campo)).toContain('phone');
    expect(await countClients()).toBe(0);
  });
});
