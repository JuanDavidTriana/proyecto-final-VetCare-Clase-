import 'dotenv/config';

const betterAuthSecret = process.env.BETTER_AUTH_SECRET;
const required = ['MONGO_URI', 'BETTER_AUTH_SECRET'];

const missing = required.filter((key) => !process.env[key]);
if (missing.length > 0) {
  throw new Error(`Falta variables requeridas: ${missing.join(', ')}`);
}
if (betterAuthSecret.length < 32) {
  throw new Error('BETTER_AUTH_SECRET debe tener al menos 32 caracteres');
}

const port = process.env.PORT ?? 3000;
const corsOrigin = (process.env.CORS_ORIGIN ?? 'http://localhost:4200')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (corsOrigin.length === 0 || corsOrigin.includes('*')) {
  throw new Error('CORS_ORIGIN debe especificar uno o más orígenes permitidos');
}

// La web y la API se sirven bajo el mismo origen (proxy de nginx o de ng serve, plan 09), así que
// basta SameSite=Lax. Solo si se despliegan en dominios distintos hay que usar COOKIE_SAME_SITE=none (con HTTPS).
const cookieSameSite = (process.env.COOKIE_SAME_SITE ?? 'lax').toLowerCase();
if (!['lax', 'strict', 'none'].includes(cookieSameSite)) {
  throw new Error('COOKIE_SAME_SITE debe ser lax, strict o none');
}

// En producción la cookie va con Secure (solo HTTPS). Un despliegue de prueba servido por http://IP:puerto
// necesita COOKIE_SECURE=false; en http://localhost los navegadores aceptan Secure igual.
const nodeEnv = process.env.NODE_ENV ?? 'development';
const cookieSecure = process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : nodeEnv === 'production';
if (cookieSameSite === 'none' && !cookieSecure) {
  throw new Error('COOKIE_SAME_SITE=none exige COOKIE_SECURE=true');
}

export const env = {
  nodeEnv,
  port,
  mongoUri: process.env.MONGO_URI,
  corsOrigin,
  cookieSameSite,
  cookieSecure,
  betterAuthSecret,
  betterAuthUrl: process.env.BETTER_AUTH_URL ?? `http://localhost:${port}`,
  seedOwner:{
    name: process.env.SEED_OWNER_NAME ?? 'admin',
    email: process.env.SEED_OWNER_EMAIL ?? 'owner@vetcare.dev',
    password: process.env.SEED_OWNER_PASSWORD ?? 'Admin1234'
  }
};