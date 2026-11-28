import request from 'supertest';
import { app } from '../src/app.js';
import { ROLES } from '../src/utils/roles.js';
import { User } from '../src/modules/users/user.model.js';
import { connectTestDB, clearTestDB, disconnectTestDB, createUserWithToken } from './helpers/db.js';

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

// Escenario: 2 vets activos, 1 vet inactivo, 1 auxiliar, 1 dueño y 1 cliente
async function setupStaff() {
  const owner = await createUserWithToken(ROLES.OWNER, { name: 'Alba Dueña' });
  const assistant = await createUserWithToken(ROLES.ASSISTANT, { name: 'Abel Auxiliar' });
  const vetCarlos = await createUserWithToken(ROLES.VET, { name: 'Carlos Ruiz', phone: '3001112233' });
  const vetBeatriz = await createUserWithToken(ROLES.VET, { name: 'Beatriz Gómez', document: '1234567890' });
  const inactiveVet = await createUserWithToken(ROLES.VET, { name: 'Andrés Inactivo' });
  await User.updateOne({ _id: inactiveVet.user._id }, { active: false });
  const client = await createUserWithToken(ROLES.CLIENT, { name: 'Aarón Cliente' });

  return { owner, assistant, vetCarlos, vetBeatriz, inactiveVet, client };
}

describe('GET /api/users/vets (D-05)', () => {
  it('returns 401 without a session (RN-07)', async () => {
    const res = await request(app).get('/api/users/vets');

    expect(res.status).toBe(401);
  });

  it('forbids a client with 403 (RN-02)', async () => {
    const { client } = await setupStaff();
    const res = await request(app).get('/api/users/vets').set(client.auth);

    expect(res.status).toBe(403);
    expect(res.body.items).toBeUndefined();
  });

  it.each(['owner', 'vetCarlos', 'assistant'])(
    'lets %s list only active vets sorted by name (D-05, RN-02)',
    async (who) => {
      const staff = await setupStaff();
      const res = await request(app).get('/api/users/vets').set(staff[who].auth);

      expect(res.status).toBe(200);
      expect(res.body.items).toEqual([
        { id: staff.vetBeatriz.user.id, name: 'Beatriz Gómez' },
        { id: staff.vetCarlos.user.id, name: 'Carlos Ruiz' },
      ]);
    },
  );

  it('exposes only id and name for each vet (D-05)', async () => {
    const { assistant } = await setupStaff();
    const res = await request(app).get('/api/users/vets').set(assistant.auth);

    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    res.body.items.forEach((item) => {
      expect(Object.keys(item).sort()).toEqual(['id', 'name']);
      expect(typeof item.id).toBe('string');
    });
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('@test.dev');
    expect(raw).not.toContain('3001112233');
    expect(raw).not.toContain('1234567890');
  });

  it('excludes inactive vets, assistants, owners and clients (D-05)', async () => {
    const staff = await setupStaff();
    const res = await request(app).get('/api/users/vets').set(staff.owner.auth);

    expect(res.status).toBe(200);
    const ids = res.body.items.map((v) => v.id);
    expect(ids).not.toContain(staff.inactiveVet.user.id);
    expect(ids).not.toContain(staff.assistant.user.id);
    expect(ids).not.toContain(staff.owner.user.id);
    expect(ids).not.toContain(staff.client.user.id);
    expect(ids).toHaveLength(await User.countDocuments({ role: ROLES.VET, active: true }));
  });

  it('reflects a vet deactivated after being listed', async () => {
    const staff = await setupStaff();
    await User.updateOne({ _id: staff.vetBeatriz.user._id }, { active: false });

    const res = await request(app).get('/api/users/vets').set(staff.owner.auth);

    expect(res.status).toBe(200);
    expect(res.body.items.map((v) => v.name)).toEqual(['Carlos Ruiz']);
  });
});

describe('/api/users regression (RN-02)', () => {
  it('is not captured by /:id: the owner gets 200, not 400 for an invalid id', async () => {
    const { owner } = await setupStaff();
    const res = await request(app).get('/api/users/vets').set(owner.auth);

    expect(res.status).not.toBe(400);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.user).toBeUndefined();
  });

  it('keeps GET /api/users for the owner only', async () => {
    const { owner, vetCarlos, assistant, client } = await setupStaff();

    expect((await request(app).get('/api/users').set(owner.auth)).status).toBe(200);
    expect((await request(app).get('/api/users').set(vetCarlos.auth)).status).toBe(403);
    expect((await request(app).get('/api/users').set(assistant.auth)).status).toBe(403);
    expect((await request(app).get('/api/users').set(client.auth)).status).toBe(403);
  });

  it('keeps GET /api/users/:id for the owner only', async () => {
    const { owner, vetCarlos, assistant } = await setupStaff();
    const path = `/api/users/${vetCarlos.user.id}`;

    expect((await request(app).get(path).set(owner.auth)).status).toBe(200);
    expect((await request(app).get(path).set(vetCarlos.auth)).status).toBe(403);
    expect((await request(app).get(path).set(assistant.auth)).status).toBe(403);
  });
});
