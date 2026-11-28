/**
 * HU-01 · Crea el usuario dueño inicial (y opcionalmente datos de demostración).
 *
 *   npm run seed          → solo el dueño (idempotente: no lo duplica)
 *   npm run seed:demo     → dueño + personal + tutores + mascotas + citas de ejemplo
 *
 * Los datos y la lógica viven en src/seed/demo-data.js (probados en tests/seed.test.js).
 */
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { seedDemo, seedOwner } from './seed/demo-data.js';

const withDemo = process.argv.includes('--demo');
const log = (msg) => console.log(msg);

try {
  await connectDB(env.mongoUri);
  await seedOwner({ log });
  if (withDemo) await seedDemo({ log });
} catch (err) {
  console.error('✖ Error en el seed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
