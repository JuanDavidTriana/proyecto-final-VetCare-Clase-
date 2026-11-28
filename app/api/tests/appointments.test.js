import request from 'supertest';
import { app } from '../src/app.js';
import { ROLES } from '../src/utils/roles.js';
import { Pet } from '../src/modules/pets/pet.model.js';
import { Appointment } from '../src/modules/appointments/appointment.model.js';
import { connectTestDB, clearTestDB, disconnectTestDB, createUserWithToken } from './helpers/db.js';

const DAY = 24 * 60 * 60 * 1000;

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

async function setupTestEntities() {
  const owner = await createUserWithToken(ROLES.OWNER);
  const vet = await createUserWithToken(ROLES.VET);
  const assistant = await createUserWithToken(ROLES.ASSISTANT);
  const client = await createUserWithToken(ROLES.CLIENT);
  const clientOther = await createUserWithToken(ROLES.CLIENT);

  const pet = await Pet.create({
    name: 'Toby',
    species: 'dog',
    sex: 'M',
    owner: client.user.id,
  });

  const petOther = await Pet.create({
    name: 'Misha',
    species: 'cat',
    sex: 'F',
    owner: clientOther.user.id,
  });

  return { owner, vet, assistant, client, clientOther, pet, petOther };
}

function createAppointment(entities, overrides = {}) {
  return Appointment.create({
    pet: entities.pet.id,
    vet: entities.vet.user.id,
    date: new Date(Date.now() + DAY),
    reason: 'Chequeo',
    status: 'scheduled',
    createdBy: entities.assistant.user.id,
    ...overrides,
  });
}

describe('Appointments Module (Agenda / HU-13 & HU-14)', () => {
  it('requires authentication on all appointment routes (RN-07)', async () => {
    const entities = await setupTestEntities();
    const appt = await createAppointment(entities);

    expect((await request(app).get('/api/appointments')).status).toBe(401);
    expect((await request(app).get(`/api/appointments/${appt.id}`)).status).toBe(401);
    expect(
      (
        await request(app).post('/api/appointments').send({
          pet: entities.pet.id,
          vet: entities.vet.user.id,
          date: new Date(Date.now() + 2 * DAY).toISOString(),
          reason: 'Sin sesión',
        })
      ).status,
    ).toBe(401);
    expect(
      (await request(app).patch(`/api/appointments/${appt.id}/status`).send({ status: 'cancelled' })).status,
    ).toBe(401);
    expect((await request(app).delete(`/api/appointments/${appt.id}`)).status).toBe(401);

    expect(await Appointment.countDocuments()).toBe(1);
    expect((await Appointment.findById(appt.id)).status).toBe('scheduled');
  });

  describe('POST /api/appointments (HU-13 · Agendar Cita)', () => {
    it('creates an appointment with scheduled status and required fields', async () => {
      const { assistant, vet, pet } = await setupTestEntities();
      const futureDate = new Date(Date.now() + DAY).toISOString();

      const res = await request(app)
        .post('/api/appointments')
        .set(assistant.auth)
        .send({
          pet: pet.id,
          vet: vet.user.id,
          date: futureDate,
          reason: 'Control de vacunas y chequeo',
        });

      expect(res.status).toBe(201);
      expect(res.body.appointment).toBeDefined();
      expect(res.body.appointment.status).toBe('scheduled');
      expect(res.body.appointment.reason).toBe('Control de vacunas y chequeo');
      expect(res.body.appointment.pet.name).toBe('Toby');
      expect(res.body.appointment.vet.name).toBe(vet.user.name);
      expect(res.body.appointment.createdBy.name).toBe(assistant.user.name);
      expect(await Appointment.countDocuments()).toBe(1);
    });

    it.each(['owner', 'vet'])('lets the %s book an appointment (D-04)', async (who) => {
      const entities = await setupTestEntities();
      const actor = entities[who];

      const res = await request(app)
        .post('/api/appointments')
        .set(actor.auth)
        .send({
          pet: entities.pet.id,
          vet: entities.vet.user.id,
          date: new Date(Date.now() + DAY).toISOString(),
          reason: 'Consulta general',
        });

      expect(res.status).toBe(201);
      const saved = await Appointment.findById(res.body.appointment.id);
      expect(saved).not.toBeNull();
      expect(saved.createdBy.toString()).toBe(actor.user.id);
    });

    it('rejects an appointment date in the past with 400 (RN-08)', async () => {
      const { assistant, vet, pet } = await setupTestEntities();
      const pastDate = new Date(Date.now() - 60 * 60 * 1000).toISOString();

      const res = await request(app)
        .post('/api/appointments')
        .set(assistant.auth)
        .send({
          pet: pet.id,
          vet: vet.user.id,
          date: pastDate,
          reason: 'Cita en el pasado',
        });

      expect(res.status).toBe(400);
      expect(res.body.errores[0].mensaje).toContain('no puede estar en el pasado');
      expect(await Appointment.countDocuments()).toBe(0);
    });

    it('rejects scheduling conflict if vet has another appointment within 30 minutes (RN-09, 409)', async () => {
      const { assistant, vet, pet, petOther } = await setupTestEntities();
      const baseDate = new Date(Date.now() + 2 * DAY);

      // Cita 1: a las 10:00
      await Appointment.create({
        pet: pet.id,
        vet: vet.user.id,
        date: baseDate,
        reason: 'Primera cita',
        status: 'scheduled',
        createdBy: assistant.user.id,
      });

      // Cita 2: a las 10:20 (20 minutos después, conflicto con ventana de 30 min)
      const conflictDate = new Date(baseDate.getTime() + 20 * 60 * 1000).toISOString();

      const res = await request(app)
        .post('/api/appointments')
        .set(assistant.auth)
        .send({
          pet: petOther.id,
          vet: vet.user.id,
          date: conflictDate,
          reason: 'Cita con choque de horario',
        });

      expect(res.status).toBe(409);
      expect(res.body.mensaje).toContain('30 minutos');
      expect(await Appointment.countDocuments()).toBe(1);
    });

    it('allows scheduling an appointment for the same vet after 30 minutes (RN-09)', async () => {
      const { assistant, vet, pet, petOther } = await setupTestEntities();
      const baseDate = new Date(Date.now() + 2 * DAY);

      // Cita 1: a las 10:00
      await Appointment.create({
        pet: pet.id,
        vet: vet.user.id,
        date: baseDate,
        reason: 'Primera cita',
        status: 'scheduled',
        createdBy: assistant.user.id,
      });

      // Cita 2: a las 10:35 (35 minutos después -> sin conflicto)
      const validDate = new Date(baseDate.getTime() + 35 * 60 * 1000).toISOString();

      const res = await request(app)
        .post('/api/appointments')
        .set(assistant.auth)
        .send({
          pet: petOther.id,
          vet: vet.user.id,
          date: validDate,
          reason: 'Cita posterior sin choque',
        });

      expect(res.status).toBe(201);
      expect(await Appointment.countDocuments()).toBe(2);
    });

    it('forbids a client from booking an appointment for their own pet (D-04, 403)', async () => {
      const { client, vet, pet } = await setupTestEntities();

      const res = await request(app)
        .post('/api/appointments')
        .set(client.auth)
        .send({
          pet: pet.id, // Mascota propia
          vet: vet.user.id,
          date: new Date(Date.now() + DAY).toISOString(),
          reason: 'Quiero agendar yo',
        });

      expect(res.status).toBe(403);
      expect(await Appointment.countDocuments()).toBe(0);
    });

    it('forbids a client from booking an appointment for someone else’s pet (D-04, 403)', async () => {
      const { client, vet, petOther } = await setupTestEntities();

      const res = await request(app)
        .post('/api/appointments')
        .set(client.auth)
        .send({
          pet: petOther.id, // Mascota de otro cliente
          vet: vet.user.id,
          date: new Date(Date.now() + DAY).toISOString(),
          reason: 'Intento no autorizado',
        });

      expect(res.status).toBe(403);
      expect(await Appointment.countDocuments()).toBe(0);
    });
  });

  describe('GET /api/appointments (HU-14 · Listar y filtrar agenda)', () => {
    it('filters appointments by date and vet', async () => {
      const { vet, pet, assistant } = await setupTestEntities();
      const targetDay = '2026-11-20';
      const targetDate = new Date(`${targetDay}T14:00:00.000Z`);

      await Appointment.create({
        pet: pet.id,
        vet: vet.user.id,
        date: targetDate,
        reason: 'Cita del día objetivo',
        status: 'scheduled',
        createdBy: assistant.user.id,
      });

      // Cita de otro día
      await Appointment.create({
        pet: pet.id,
        vet: vet.user.id,
        date: new Date('2026-11-25T14:00:00.000Z'),
        reason: 'Cita de otro día',
        status: 'scheduled',
        createdBy: assistant.user.id,
      });

      const res = await request(app)
        .get(`/api/appointments?date=${targetDay}&vet=${vet.user.id}`)
        .set(vet.auth);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].reason).toBe('Cita del día objetivo');
    });

    it('uses the Colombia day (America/Bogota), not the UTC day, for ?date= (RN-15)', async () => {
      const { vet, pet, assistant } = await setupTestEntities();
      const base = { pet: pet.id, vet: vet.user.id, status: 'scheduled', createdBy: assistant.user.id };

      // 20 nov, 8:00 p. m. en Colombia = 21 nov 01:00 UTC → pertenece al 20 de noviembre.
      await Appointment.create({ ...base, date: new Date('2026-11-21T01:00:00.000Z'), reason: 'Noche del 20' });
      // 20 nov, 2:00 a. m. UTC = 19 nov, 9:00 p. m. en Colombia → pertenece al 19 de noviembre.
      await Appointment.create({ ...base, date: new Date('2026-11-20T02:00:00.000Z'), reason: 'Noche del 19' });

      const res = await request(app).get('/api/appointments?date=2026-11-20').set(vet.auth);

      expect(res.status).toBe(200);
      expect(res.body.items.map((a) => a.reason)).toEqual(['Noche del 20']);
    });

    it('limits client visibility strictly to their own pets (RN-01)', async () => {
      const { client, assistant, vet, pet, petOther } = await setupTestEntities();
      const futureDate = new Date(Date.now() + DAY);

      // Cita de la mascota del cliente
      await Appointment.create({
        pet: pet.id,
        vet: vet.user.id,
        date: futureDate,
        reason: 'Cita de Toby',
        status: 'scheduled',
        createdBy: assistant.user.id,
      });

      // Cita de la mascota de otro cliente
      await Appointment.create({
        pet: petOther.id,
        vet: vet.user.id,
        date: new Date(futureDate.getTime() + 60 * 60 * 1000),
        reason: 'Cita de Misha',
        status: 'scheduled',
        createdBy: assistant.user.id,
      });

      const res = await request(app).get('/api/appointments').set(client.auth);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].reason).toBe('Cita de Toby');
    });

    it('does not leak another client’s appointments through the pet filter (RN-01)', async () => {
      const entities = await setupTestEntities();
      await createAppointment(entities, { reason: 'Cita de Toby' });
      await createAppointment(entities, {
        pet: entities.petOther.id,
        date: new Date(Date.now() + 2 * DAY),
        reason: 'Cita de Misha',
      });

      const res = await request(app)
        .get(`/api/appointments?pet=${entities.petOther.id}`)
        .set(entities.client.auth);

      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toContain('Cita de Misha');
    });

    it('lets a client read their own appointment by id (RN-01)', async () => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities, { reason: 'Cita de Toby' });

      const res = await request(app).get(`/api/appointments/${appt.id}`).set(entities.client.auth);

      expect(res.status).toBe(200);
      expect(res.body.appointment.reason).toBe('Cita de Toby');
    });

    it('returns 404 when a client asks for another client’s appointment by id (RN-01)', async () => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities, { pet: entities.petOther.id, reason: 'Cita de Misha' });

      const res = await request(app).get(`/api/appointments/${appt.id}`).set(entities.client.auth);

      expect(res.status).toBe(404);
      expect(JSON.stringify(res.body)).not.toContain('Cita de Misha');
    });
  });

  describe('PATCH /api/appointments/:id (reprogramar)', () => {
    it.each(['owner', 'vet', 'assistant'])('lets the %s reschedule an appointment', async (who) => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities);
      const newDate = new Date(Date.now() + 3 * DAY);

      const res = await request(app)
        .patch(`/api/appointments/${appt.id}`)
        .set(entities[who].auth)
        .send({ date: newDate.toISOString() });

      expect(res.status).toBe(200);
      const saved = await Appointment.findById(appt.id);
      expect(saved.date.getTime()).toBe(newDate.getTime());
    });

    it('forbids a client from rescheduling their own appointment (D-04, 403)', async () => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities);
      const originalDate = appt.date.getTime();

      const res = await request(app)
        .patch(`/api/appointments/${appt.id}`)
        .set(entities.client.auth)
        .send({ date: new Date(Date.now() + 3 * DAY).toISOString(), reason: 'Lo cambio yo' });

      expect(res.status).toBe(403);
      const saved = await Appointment.findById(appt.id);
      expect(saved.date.getTime()).toBe(originalDate);
      expect(saved.reason).toBe('Chequeo');
    });
  });

  describe('PATCH /api/appointments/:id/status (HU-14 · Cambio de estado)', () => {
    it('lets a vet mark an appointment as done (RN-10)', async () => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities);

      const res = await request(app)
        .patch(`/api/appointments/${appt.id}/status`)
        .set(entities.vet.auth)
        .send({ status: 'done' });

      expect(res.status).toBe(200);
      expect(res.body.appointment.status).toBe('done');
      expect((await Appointment.findById(appt.id)).status).toBe('done');
    });

    it('lets the clinic owner mark an appointment as done (RN-10, D-02)', async () => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities);

      const res = await request(app)
        .patch(`/api/appointments/${appt.id}/status`)
        .set(entities.owner.auth)
        .send({ status: 'done' });

      expect(res.status).toBe(200);
      expect(res.body.appointment.status).toBe('done');
      expect((await Appointment.findById(appt.id)).status).toBe('done');
    });

    it('forbids an assistant from marking an appointment as done (RN-10, 403)', async () => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities);

      const res = await request(app)
        .patch(`/api/appointments/${appt.id}/status`)
        .set(entities.assistant.auth)
        .send({ status: 'done' });

      expect(res.status).toBe(403);
      expect(res.body.mensaje).toContain('veterinario');
      expect((await Appointment.findById(appt.id)).status).toBe('scheduled');
    });

    it('forbids a client from marking their own appointment as done (RN-10, 403)', async () => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities);

      const res = await request(app)
        .patch(`/api/appointments/${appt.id}/status`)
        .set(entities.client.auth)
        .send({ status: 'done' });

      expect(res.status).toBe(403);
      expect((await Appointment.findById(appt.id)).status).toBe('scheduled');
    });

    it.each(['owner', 'vet', 'assistant'])('lets the %s cancel an appointment (D-04)', async (who) => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities);

      const res = await request(app)
        .patch(`/api/appointments/${appt.id}/status`)
        .set(entities[who].auth)
        .send({ status: 'cancelled' });

      expect(res.status).toBe(200);
      expect(res.body.appointment.status).toBe('cancelled');
      expect((await Appointment.findById(appt.id)).status).toBe('cancelled');
    });

    it('forbids a client from cancelling their own appointment (D-04, 403)', async () => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities);

      const res = await request(app)
        .patch(`/api/appointments/${appt.id}/status`)
        .set(entities.client.auth)
        .send({ status: 'cancelled' });

      expect(res.status).toBe(403);
      expect((await Appointment.findById(appt.id)).status).toBe('scheduled');
    });

    it('rejects going back to scheduled through the status endpoint (HU-14, D-09, 400)', async () => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities);

      const res = await request(app)
        .patch(`/api/appointments/${appt.id}/status`)
        .set(entities.vet.auth)
        .send({ status: 'scheduled' });

      expect(res.status).toBe(400);
    });

    it('does not change a cancelled appointment to done (D-09, 409)', async () => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities, { status: 'cancelled' });

      const res = await request(app)
        .patch(`/api/appointments/${appt.id}/status`)
        .set(entities.vet.auth)
        .send({ status: 'done' });

      expect(res.status).toBe(409);
      expect((await Appointment.findById(appt.id)).status).toBe('cancelled');
    });

    it('rejects an invalid status with 400', async () => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities);

      const res = await request(app)
        .patch(`/api/appointments/${appt.id}/status`)
        .set(entities.vet.auth)
        .send({ status: 'finished' });

      expect(res.status).toBe(400);
      expect((await Appointment.findById(appt.id)).status).toBe('scheduled');
    });
  });

  describe('DELETE /api/appointments/:id', () => {
    it('lets owner delete an appointment', async () => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities, { reason: 'Cita a borrar' });

      const res = await request(app)
        .delete(`/api/appointments/${appt.id}`)
        .set(entities.owner.auth);

      expect(res.status).toBe(204);
      expect(await Appointment.findById(appt.id)).toBeNull();
    });

    it('forbids non-owner staff from deleting appointments (RN-02, 403)', async () => {
      const entities = await setupTestEntities();
      const appt = await createAppointment(entities, { reason: 'Cita a borrar' });

      const res = await request(app)
        .delete(`/api/appointments/${appt.id}`)
        .set(entities.assistant.auth);

      expect(res.status).toBe(403);
      expect(await Appointment.findById(appt.id)).not.toBeNull();
    });
  });
});
