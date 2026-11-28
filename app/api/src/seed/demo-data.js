/**
 * Datos de carga de VetCare (HU-01 y datos de demostración).
 * Las funciones no abren ni cierran la conexión: así se pueden probar con Jest (tests/seed.test.js)
 * y las usa el script src/seed.js.
 */
import { env } from '../config/env.js';
import { provisionAuthAccount } from '../config/auth.js';
import { User } from '../modules/users/user.model.js';
import { Pet } from '../modules/pets/pet.model.js';
import { Appointment } from '../modules/appointments/appointment.model.js';
import { ROLES } from '../utils/roles.js';
import { CLINIC_UTC_OFFSET } from '../utils/dates.js';

export const DEMO_STAFF_PASSWORD = 'Demo1234';
export const DEMO_CLIENT_PASSWORD = 'Cliente1234';

export const DEMO_STAFF = [
  { name: 'Dra. Laura Gómez', email: 'laura@vetcare.dev', role: ROLES.VET },
  { name: 'Dr. Andrés Ruiz', email: 'andres@vetcare.dev', role: ROLES.VET },
  { name: 'Camila Torres', email: 'camila@vetcare.dev', role: ROLES.ASSISTANT },
];

export const DEMO_CLIENTS = [
  {
    name: 'María Pérez', email: 'maria@correo.dev', phone: '3001112233', document: '1010101010',
    pets: [
      { name: 'Toby', species: 'dog', breed: 'Criollo', sex: 'M', weightKg: 12 },
      { name: 'Misha', species: 'cat', breed: 'Siamés', sex: 'F', weightKg: 4 },
    ],
  },
  {
    name: 'Juan Rodríguez', email: 'juan@correo.dev', phone: '3104445566', document: '2020202020',
    pets: [{ name: 'Luna', species: 'dog', breed: 'Golden Retriever', sex: 'F', weightKg: 28 }],
  },
  {
    name: 'Sofía Martínez', email: 'sofia@correo.dev', phone: '3207778899', document: '3030303030',
    pets: [
      { name: 'Kiwi', species: 'bird', breed: 'Periquito', sex: 'M' },
      { name: 'Copito', species: 'rabbit', sex: 'M', weightKg: 2 },
    ],
  },
];

/**
 * Citas de demostración relativas al día de la carga, en hora de Colombia (RN-15).
 * `day`: 0 = hoy, 1 = mañana, -1 = ayer. Ninguna choca con otra del mismo veterinario (RN-09).
 */
export const DEMO_APPOINTMENTS = [
  { pet: 'Toby', vet: 'laura@vetcare.dev', day: -1, time: '10:00', reason: 'Control de peso', status: 'done' },
  { pet: 'Toby', vet: 'laura@vetcare.dev', day: 0, time: '09:00', reason: 'Vacunación anual' },
  { pet: 'Luna', vet: 'laura@vetcare.dev', day: 0, time: '10:00', reason: 'Revisión de piel' },
  { pet: 'Kiwi', vet: 'andres@vetcare.dev', day: 0, time: '15:00', reason: 'Corte de uñas y pico' },
  { pet: 'Misha', vet: 'andres@vetcare.dev', day: 0, time: '16:30', reason: 'Desparasitación' },
  { pet: 'Copito', vet: 'laura@vetcare.dev', day: 1, time: '11:00', reason: 'Chequeo general' },
];

/** Día YYYY-MM-DD en Colombia, desplazado `offset` días. */
function clinicDay(offset, now = new Date()) {
  const shifted = new Date(now.getTime() - 5 * 60 * 60 * 1000 + offset * 24 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

/** Crea el usuario solo si su correo no existe y aprovisiona sus credenciales de forma segura. */
export async function upsertUser(data) {
  const { password, ...userData } = data;
  let user = await User.findOne({ email: userData.email });
  let created = false;

  if (!user) {
    user = await User.create(userData);
    created = true;
  }
  if (password) await provisionAuthAccount(user, password);
  return { user, created };
}

export async function seedOwner({ log = () => {} } = {}) {
  const { user, created } = await upsertUser({ ...env.seedOwner, role: ROLES.OWNER });
  log(created ? `✔ Dueño creado: ${user.email}` : `• El dueño ya existía: ${user.email}`);
  return user;
}

/**
 * Carga personal, tutores, mascotas y citas de demostración. Es idempotente: si un tutor ya existe
 * no le vuelve a crear mascotas, y las citas solo se crean una vez (se identifican por mascota y motivo).
 */
export async function seedDemo({ log = () => {}, now = new Date() } = {}) {
  const summary = { staff: 0, clients: 0, pets: 0, appointments: 0 };
  const owner = await User.findOne({ role: ROLES.OWNER });

  for (const s of DEMO_STAFF) {
    const { created } = await upsertUser({ ...s, password: DEMO_STAFF_PASSWORD });
    if (created) {
      summary.staff += 1;
      log(`✔ ${s.role}: ${s.email}`);
    }
  }

  for (const { pets, ...c } of DEMO_CLIENTS) {
    const { user, created } = await upsertUser({ ...c, role: ROLES.CLIENT, password: DEMO_CLIENT_PASSWORD });
    if (!created) continue;
    summary.clients += 1;
    await Pet.insertMany(pets.map((p) => ({ ...p, owner: user._id })));
    summary.pets += pets.length;
    log(`✔ Tutor ${c.name} con ${pets.length} mascota(s)`);
  }

  for (const a of DEMO_APPOINTMENTS) {
    // La mascota se busca por nombre dentro de su tutor de demostración, no en toda la clínica.
    const tutorEmail = DEMO_CLIENTS.find((c) => c.pets.some((p) => p.name === a.pet))?.email;
    const tutor = tutorEmail ? await User.findOne({ email: tutorEmail }) : null;
    const pet = tutor ? await Pet.findOne({ name: a.pet, owner: tutor._id }) : null;
    const vet = await User.findOne({ email: a.vet });
    if (!pet || !vet) continue;
    const exists = await Appointment.exists({ pet: pet._id, reason: a.reason });
    if (exists) continue;
    await Appointment.create({
      pet: pet._id,
      vet: vet._id,
      date: new Date(`${clinicDay(a.day, now)}T${a.time}:00.000${CLINIC_UTC_OFFSET}`),
      reason: a.reason,
      status: a.status ?? 'scheduled',
      createdBy: owner?._id ?? vet._id,
    });
    summary.appointments += 1;
  }
  if (summary.appointments) log(`✔ ${summary.appointments} cita(s) de demostración (ayer, hoy y mañana)`);

  log(`\nContraseñas demo → personal: ${DEMO_STAFF_PASSWORD} · tutores: ${DEMO_CLIENT_PASSWORD}`);
  return summary;
}
