import request from 'supertest';
import { app } from '../src/app.js';
import { ROLES } from '../src/utils/roles.js';
import { Pet } from '../src/modules/pets/pet.model.js';
import { User } from '../src/modules/users/user.model.js';
import { connectTestDB, clearTestDB, disconnectTestDB, createUserWithToken } from './helpers/db.js';

const petData = { name: 'Toby', species: 'dog', sex: 'M', weightKg: 12 };
const MISSING_ID = '64b7f0f0f0f0f0f0f0f0f0f0';

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

// HU-09: el tutor embebido expone solo id, nombre y teléfono
function expectSafeTutor(tutor, user) {
  expect(tutor).toBeDefined();
  expect(Object.keys(tutor).sort()).toEqual(['id', 'name', 'phone']);
  expect(tutor).toEqual({ id: user.id, name: user.name, phone: user.phone ?? null });
}

describe('authentication', () => {
  it('requires a session on every pets route (RN-07)', async () => {
    const client = await createUserWithToken(ROLES.CLIENT);
    const pet = await Pet.create({ ...petData, owner: client.user._id });

    expect((await request(app).get('/api/pets')).status).toBe(401);
    expect((await request(app).get(`/api/pets/${pet.id}`)).status).toBe(401);
    expect((await request(app).post('/api/pets').send({ ...petData, owner: client.user.id })).status).toBe(401);
    expect((await request(app).patch(`/api/pets/${pet.id}`).send({ weightKg: 1 })).status).toBe(401);
    expect((await request(app).delete(`/api/pets/${pet.id}`)).status).toBe(401);

    expect(await Pet.countDocuments()).toBe(1);
    expect((await Pet.findById(pet.id)).weightKg).toBe(12);
  });
});

describe('POST /api/pets', () => {
  it.each([ROLES.OWNER, ROLES.VET, ROLES.ASSISTANT])(
    'lets %s create a pet for an active client and returns owner as the tutor id (D-01)',
    async (role) => {
      const staff = await createUserWithToken(role);
      const client = await createUserWithToken(ROLES.CLIENT);
      const res = await request(app)
        .post('/api/pets')
        .set(staff.auth)
        .send({ ...petData, owner: client.user.id });

      expect(res.status).toBe(201);
      expect(res.body.pet.id).toBeDefined();
      expect(res.body.pet.owner).toBe(client.user.id);
      expect(typeof res.body.pet.owner).toBe('string');

      const saved = await Pet.findById(res.body.pet.id);
      expect(saved.owner.toString()).toBe(client.user.id);
      expect(saved.name).toBe('Toby');
      expect(await Pet.countDocuments()).toBe(1);
    },
  );

  it('forbids a client from creating a pet for themselves, with or without owner (D-01)', async () => {
    const client = await createUserWithToken(ROLES.CLIENT);

    const withoutOwner = await request(app).post('/api/pets').set(client.auth).send(petData);
    const withOwnId = await request(app)
      .post('/api/pets')
      .set(client.auth)
      .send({ ...petData, owner: client.user.id });

    expect(withoutOwner.status).toBe(403);
    expect(withOwnId.status).toBe(403);
    expect(await Pet.countDocuments()).toBe(0);
  });

  it('forbids a client from creating a pet for another client (D-01)', async () => {
    const client = await createUserWithToken(ROLES.CLIENT);
    const other = await createUserWithToken(ROLES.CLIENT);
    const res = await request(app)
      .post('/api/pets')
      .set(client.auth)
      .send({ ...petData, owner: other.user.id });

    expect(res.status).toBe(403);
    expect(await Pet.countDocuments()).toBe(0);
  });

  it('requires owner when staff creates a pet', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const res = await request(app).post('/api/pets').set(vet.auth).send(petData);

    expect(res.status).toBe(400);
    expect(await Pet.countDocuments()).toBe(0);
  });

  it('rejects an owner that is not a client (RN-17)', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const res = await request(app)
      .post('/api/pets')
      .set(vet.auth)
      .send({ ...petData, owner: vet.user.id });

    expect(res.status).toBe(400);
    expect(await Pet.countDocuments()).toBe(0);
  });

  it('rejects an owner that does not exist (RN-17)', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const res = await request(app)
      .post('/api/pets')
      .set(vet.auth)
      .send({ ...petData, owner: MISSING_ID });

    expect(res.status).toBe(400);
    expect(await Pet.countDocuments()).toBe(0);
  });

  it('rejects an inactive client as owner (RN-17)', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const inactive = await User.create({
      name: 'Tutor Inactivo',
      email: 'inactivo@test.dev',
      role: ROLES.CLIENT,
      active: false,
    });
    const res = await request(app)
      .post('/api/pets')
      .set(vet.auth)
      .send({ ...petData, owner: inactive.id });

    expect(res.status).toBe(400);
    expect(await Pet.countDocuments()).toBe(0);
  });

  it('rejects invalid data with 400 and field errors', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const client = await createUserWithToken(ROLES.CLIENT);
    const res = await request(app)
      .post('/api/pets')
      .set(vet.auth)
      .send({ name: '', species: 'dragon', sex: 'X', weightKg: -1, owner: client.user.id });

    expect(res.status).toBe(400);
    expect(res.body.mensaje).toBeDefined();
    expect(res.body.errores.map((e) => e.campo)).toEqual(
      expect.arrayContaining(['name', 'species', 'sex', 'weightKg']),
    );
    expect(await Pet.countDocuments()).toBe(0);
  });
});

describe('GET /api/pets', () => {
  it('shows a client only their own pets (RN-01)', async () => {
    const a = await createUserWithToken(ROLES.CLIENT);
    const b = await createUserWithToken(ROLES.CLIENT);
    await Pet.create({ ...petData, name: 'Mía', owner: a.user._id });
    await Pet.create({ ...petData, name: 'Ajena', owner: b.user._id });

    const res = await request(app).get('/api/pets').set(a.auth);

    expect(res.status).toBe(200);
    expect(res.body.items.map((p) => p.name)).toEqual(['Mía']);
    expect(res.body.total).toBe(1);
  });

  it('ignores the owner filter when a client asks for another client’s pets (RN-01)', async () => {
    const a = await createUserWithToken(ROLES.CLIENT);
    const b = await createUserWithToken(ROLES.CLIENT);
    await Pet.create({ ...petData, name: 'Mía', owner: a.user._id });
    await Pet.create({ ...petData, name: 'Ajena', owner: b.user._id });

    const res = await request(app).get(`/api/pets?owner=${b.user.id}`).set(a.auth);

    expect(res.status).toBe(200);
    expect(res.body.items.map((p) => p.name)).toEqual(['Mía']);
    expect(JSON.stringify(res.body)).not.toContain('Ajena');
  });

  it('shows staff all pets and supports filters and pagination', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const a = await createUserWithToken(ROLES.CLIENT);
    const b = await createUserWithToken(ROLES.CLIENT);
    await Pet.create({ ...petData, name: 'Toby', owner: a.user._id });
    await Pet.create({ ...petData, name: 'Misha', species: 'cat', owner: a.user._id });
    await Pet.create({ ...petData, name: 'Luna', owner: b.user._id });

    const all = await request(app).get('/api/pets').set(vet.auth);
    expect(all.body.total).toBe(3);

    const cats = await request(app).get('/api/pets?species=cat').set(vet.auth);
    expect(cats.body.items.map((p) => p.name)).toEqual(['Misha']);

    const byOwner = await request(app).get(`/api/pets?owner=${b.user.id}`).set(vet.auth);
    expect(byOwner.body.items.map((p) => p.name)).toEqual(['Luna']);

    const search = await request(app).get('/api/pets?search=tob').set(vet.auth);
    expect(search.body.items.map((p) => p.name)).toEqual(['Toby']);

    const page = await request(app).get('/api/pets?limit=2&page=2').set(vet.auth);
    expect(page.body.items).toHaveLength(1);
    expect(page.body.pages).toBe(2);
  });

  it('includes a tutor with only id, name and phone on every listed pet (HU-09)', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const withPhone = await createUserWithToken(ROLES.CLIENT, {
      name: 'María Gómez',
      phone: '3001112233',
      document: '1234567890',
    });
    const withoutPhone = await createUserWithToken(ROLES.CLIENT, { name: 'Pedro Ruiz' });
    await Pet.create({ ...petData, name: 'Toby', owner: withPhone.user._id });
    await Pet.create({ ...petData, name: 'Luna', owner: withoutPhone.user._id });

    const res = await request(app).get('/api/pets').set(vet.auth);

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    const toby = res.body.items.find((p) => p.name === 'Toby');
    const luna = res.body.items.find((p) => p.name === 'Luna');

    expect(toby.owner).toBe(withPhone.user.id);
    expectSafeTutor(toby.tutor, withPhone.user);
    expect(luna.owner).toBe(withoutPhone.user.id);
    expectSafeTutor(luna.tutor, withoutPhone.user);
    expect(luna.tutor.phone).toBeNull();

    const body = JSON.stringify(res.body);
    expect(body).not.toContain(withPhone.user.email);
    expect(body).not.toContain('1234567890');
    expect(body).not.toContain('"password"');
  });

  it('includes the tutor in the list a client sees (HU-09, RN-01)', async () => {
    const client = await createUserWithToken(ROLES.CLIENT, { phone: '3104445566' });
    await Pet.create({ ...petData, owner: client.user._id });

    const res = await request(app).get('/api/pets').set(client.auth);

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].owner).toBe(client.user.id);
    expectSafeTutor(res.body.items[0].tutor, client.user);
  });

  it('lets staff search case-insensitively by the tutor name (HU-09)', async () => {
    const assistant = await createUserWithToken(ROLES.ASSISTANT);
    const maria = await createUserWithToken(ROLES.CLIENT, { name: 'María Gómez' });
    const pedro = await createUserWithToken(ROLES.CLIENT, { name: 'Pedro Ruiz' });
    await Pet.create({ ...petData, name: 'Toby', owner: maria.user._id });
    await Pet.create({ ...petData, name: 'Misha', species: 'cat', owner: maria.user._id });
    await Pet.create({ ...petData, name: 'Luna', owner: pedro.user._id });

    const res = await request(app)
      .get(`/api/pets?search=${encodeURIComponent('maría')}`)
      .set(assistant.auth);

    expect(res.status).toBe(200);
    expect(res.body.items.map((p) => p.name).sort()).toEqual(['Misha', 'Toby']);
    expect(res.body.total).toBe(2);
    res.body.items.forEach((p) => expect(p.owner).toBe(maria.user.id));
  });

  it('matches either the pet name or the tutor name in the same search (HU-09)', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const luna = await createUserWithToken(ROLES.CLIENT, { name: 'Luna Torres' });
    const pedro = await createUserWithToken(ROLES.CLIENT, { name: 'Pedro Ruiz' });
    await Pet.create({ ...petData, name: 'Rocky', owner: luna.user._id });
    await Pet.create({ ...petData, name: 'Luna', owner: pedro.user._id });
    await Pet.create({ ...petData, name: 'Max', owner: pedro.user._id });

    const res = await request(app).get('/api/pets?search=LUNA').set(vet.auth);

    expect(res.status).toBe(200);
    expect(res.body.items.map((p) => p.name).sort()).toEqual(['Luna', 'Rocky']);
    expect(res.body.total).toBe(2);
  });

  it('treats search as literal text, not a regex', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const a = await createUserWithToken(ROLES.CLIENT, { name: 'Ana Pérez' });
    await Pet.create({ ...petData, name: 'Toby', owner: a.user._id });

    const res = await request(app).get('/api/pets?search=.*').set(vet.auth);

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(0);
  });

  it('keeps a client search limited to their own pets even if another tutor matches (RN-01)', async () => {
    const ana = await createUserWithToken(ROLES.CLIENT, { name: 'Ana Pérez' });
    const maria = await createUserWithToken(ROLES.CLIENT, { name: 'María Gómez' });
    await Pet.create({ ...petData, name: 'Marley', owner: ana.user._id });
    await Pet.create({ ...petData, name: 'Luna', owner: maria.user._id });

    const byOtherTutor = await request(app)
      .get(`/api/pets?search=${encodeURIComponent('maría')}`)
      .set(ana.auth);
    expect(byOtherTutor.status).toBe(200);
    expect(byOtherTutor.body.items).toHaveLength(0);

    const partial = await request(app).get('/api/pets?search=mar').set(ana.auth);
    expect(partial.status).toBe(200);
    expect(partial.body.items.map((p) => p.name)).toEqual(['Marley']);
    expect(partial.body.items[0].owner).toBe(ana.user.id);
  });
});

describe('GET /api/pets/:id', () => {
  it('returns the pet to its owner with the tutor data (HU-09)', async () => {
    const client = await createUserWithToken(ROLES.CLIENT, { phone: '3001112233' });
    const pet = await Pet.create({ ...petData, owner: client.user._id });
    const res = await request(app).get(`/api/pets/${pet.id}`).set(client.auth);

    expect(res.status).toBe(200);
    expect(res.body.pet.name).toBe('Toby');
    expect(res.body.pet.owner).toBe(client.user.id);
    expectSafeTutor(res.body.pet.tutor, client.user);
  });

  it('returns 404 when a client asks for another client’s pet (RN-01)', async () => {
    const a = await createUserWithToken(ROLES.CLIENT);
    const b = await createUserWithToken(ROLES.CLIENT);
    const pet = await Pet.create({ ...petData, owner: b.user._id });
    const res = await request(app).get(`/api/pets/${pet.id}`).set(a.auth);

    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain(b.user.name);
  });

  it('lets staff read any pet with a safe tutor (HU-09)', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const client = await createUserWithToken(ROLES.CLIENT, { document: '1234567890' });
    const pet = await Pet.create({ ...petData, owner: client.user._id });
    const res = await request(app).get(`/api/pets/${pet.id}`).set(vet.auth);

    expect(res.status).toBe(200);
    expect(res.body.pet.owner).toBe(client.user.id);
    expectSafeTutor(res.body.pet.tutor, client.user);
    expect(JSON.stringify(res.body)).not.toContain(client.user.email);
    expect(JSON.stringify(res.body)).not.toContain('1234567890');
  });

  it('returns 400 for an invalid id (RN-07)', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const res = await request(app).get('/api/pets/abc').set(vet.auth);

    expect(res.status).toBe(400);
  });

  it('returns 404 for a non-existing id (RN-07)', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const res = await request(app).get(`/api/pets/${MISSING_ID}`).set(vet.auth);

    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/pets/:id', () => {
  it.each([ROLES.OWNER, ROLES.VET, ROLES.ASSISTANT])(
    'lets %s update only the sent fields (D-01)',
    async (role) => {
      const staff = await createUserWithToken(role);
      const client = await createUserWithToken(ROLES.CLIENT);
      const pet = await Pet.create({ ...petData, owner: client.user._id });
      const res = await request(app)
        .patch(`/api/pets/${pet.id}`)
        .set(staff.auth)
        .send({ weightKg: 15 });

      expect(res.status).toBe(200);
      expect(res.body.pet).toMatchObject({ name: 'Toby', weightKg: 15 });
      // Regresión (prueba de humo 27 nov): la respuesta conserva el tutor, igual que GET (HU-09).
      expect(res.body.pet.tutor?.id).toBe(res.body.pet.owner);
      const saved = await Pet.findById(pet.id);
      expect(saved.weightKg).toBe(15);
      expect(saved.name).toBe('Toby');
    },
  );

  it('forbids a client from editing their own pet (D-01)', async () => {
    const client = await createUserWithToken(ROLES.CLIENT);
    const pet = await Pet.create({ ...petData, owner: client.user._id });
    const res = await request(app)
      .patch(`/api/pets/${pet.id}`)
      .set(client.auth)
      .send({ name: 'Otro', weightKg: 20 });

    expect(res.status).toBe(403);
    const saved = await Pet.findById(pet.id);
    expect(saved.name).toBe('Toby');
    expect(saved.weightKg).toBe(12);
  });

  it('forbids a client from editing another client’s pet (D-01)', async () => {
    const a = await createUserWithToken(ROLES.CLIENT);
    const b = await createUserWithToken(ROLES.CLIENT);
    const pet = await Pet.create({ ...petData, owner: b.user._id });
    const res = await request(app).patch(`/api/pets/${pet.id}`).set(a.auth).send({ name: 'X' });

    expect(res.status).toBe(403);
    expect((await Pet.findById(pet.id)).name).toBe('Toby');
  });

  it('ignores owner in the body and never changes the tutor', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const a = await createUserWithToken(ROLES.CLIENT);
    const b = await createUserWithToken(ROLES.CLIENT);
    const pet = await Pet.create({ ...petData, owner: a.user._id });
    const res = await request(app)
      .patch(`/api/pets/${pet.id}`)
      .set(vet.auth)
      .send({ owner: b.user.id, weightKg: 14 });

    expect(res.status).toBe(200);
    expect(res.body.pet.owner).toBe(a.user.id);
    const saved = await Pet.findById(pet.id);
    expect(saved.owner.toString()).toBe(a.user.id);
    expect(saved.weightKg).toBe(14);
  });

  it('rejects an empty body with 400', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const client = await createUserWithToken(ROLES.CLIENT);
    const pet = await Pet.create({ ...petData, owner: client.user._id });
    const res = await request(app).patch(`/api/pets/${pet.id}`).set(vet.auth).send({});

    expect(res.status).toBe(400);
    expect((await Pet.findById(pet.id)).toObject()).toMatchObject(petData);
  });

  it('returns 404 for a non-existing id (RN-07)', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const res = await request(app).patch(`/api/pets/${MISSING_ID}`).set(vet.auth).send({ weightKg: 3 });

    expect(res.status).toBe(404);
    expect(await Pet.countDocuments()).toBe(0);
  });

  it('returns 400 for an invalid id (RN-07)', async () => {
    const vet = await createUserWithToken(ROLES.VET);
    const res = await request(app).patch('/api/pets/abc').set(vet.auth).send({ weightKg: 3 });

    expect(res.status).toBe(400);
  });
});

describe('DELETE /api/pets/:id', () => {
  it('lets the clinic owner delete a pet (D-03)', async () => {
    const owner = await createUserWithToken(ROLES.OWNER);
    const client = await createUserWithToken(ROLES.CLIENT);
    const pet = await Pet.create({ ...petData, owner: client.user._id });
    const res = await request(app).delete(`/api/pets/${pet.id}`).set(owner.auth);

    expect(res.status).toBe(204);
    expect(await Pet.findById(pet.id)).toBeNull();
    expect(await Pet.countDocuments()).toBe(0);
  });

  it.each([ROLES.VET, ROLES.ASSISTANT])('forbids %s from deleting a pet (D-03)', async (role) => {
    const staff = await createUserWithToken(role);
    const client = await createUserWithToken(ROLES.CLIENT);
    const pet = await Pet.create({ ...petData, owner: client.user._id });
    const res = await request(app).delete(`/api/pets/${pet.id}`).set(staff.auth);

    expect(res.status).toBe(403);
    expect(await Pet.findById(pet.id)).not.toBeNull();
    expect(await Pet.countDocuments()).toBe(1);
  });

  it('forbids a client from deleting their own pet (D-03)', async () => {
    const client = await createUserWithToken(ROLES.CLIENT);
    const pet = await Pet.create({ ...petData, owner: client.user._id });
    const res = await request(app).delete(`/api/pets/${pet.id}`).set(client.auth);

    expect(res.status).toBe(403);
    expect(await Pet.countDocuments()).toBe(1);
  });

  it('returns 404 for a non-existing id (RN-07)', async () => {
    const owner = await createUserWithToken(ROLES.OWNER);
    const client = await createUserWithToken(ROLES.CLIENT);
    await Pet.create({ ...petData, owner: client.user._id });
    const res = await request(app).delete(`/api/pets/${MISSING_ID}`).set(owner.auth);

    expect(res.status).toBe(404);
    expect(await Pet.countDocuments()).toBe(1);
  });

  it('returns 400 for an invalid id (RN-07)', async () => {
    const owner = await createUserWithToken(ROLES.OWNER);
    const res = await request(app).delete('/api/pets/abc').set(owner.auth);

    expect(res.status).toBe(400);
  });

  it('returns 401 without a session (RN-07)', async () => {
    const client = await createUserWithToken(ROLES.CLIENT);
    const pet = await Pet.create({ ...petData, owner: client.user._id });
    const res = await request(app).delete(`/api/pets/${pet.id}`);

    expect(res.status).toBe(401);
    expect(await Pet.countDocuments()).toBe(1);
  });
});
