#!/usr/bin/env node
/**
 * Pruebas de carga de datos y humo sobre un despliegue YA LEVANTADO (de prueba o de producción).
 * Comprueba, contra la URL pública, que la API responde, que los datos de demostración se cargaron
 * y que las reglas básicas de acceso se cumplen. No modifica datos.
 *
 *   node scripts/verificar-despliegue.mjs                       # http://localhost:4300
 *   node scripts/verificar-despliegue.mjs http://192.168.1.20:4300
 *
 * Sale con código 1 si alguna comprobación falla. Requiere Node 22 (usa fetch).
 * Las cifras esperadas salen de app/api/src/seed/demo-data.js (seed:demo).
 */
const BASE = (process.argv[2] ?? process.env.TEST_PUBLIC_URL ?? 'http://localhost:4300').replace(/\/$/, '');

const ACCOUNTS = {
  owner: { email: 'owner@vetcare.dev', password: process.env.SEED_OWNER_PASSWORD ?? 'Admin1234' },
  vet: { email: 'laura@vetcare.dev', password: 'Demo1234' },
  assistant: { email: 'camila@vetcare.dev', password: 'Demo1234' },
  client: { email: 'maria@correo.dev', password: 'Cliente1234' },
};
const EXPECTED = { staff: 3, clients: 3, pets: 5, mariaPets: ['Misha', 'Toby'], appointmentsToday: 4 };

const results = [];
function check(ok, name, detail = '') {
  results.push({ ok, name, detail });
  console.log(`${ok ? '  ✔' : '  ✖'} ${name}${detail ? `  (${detail})` : ''}`);
}

/** Sesión con su propia cookie (como un navegador). */
function session() {
  let cookie = '';
  return async function call(method, path, body) {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        Origin: BASE,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.getSetCookie?.() ?? [];
    if (setCookie.length) cookie = setCookie.map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: res.status, body: json };
  };
}

function hasPassword(value) {
  if (value === null || typeof value !== 'object') return typeof value === 'string' && /\$(argon2|2[aby])\$/.test(value);
  return Object.entries(value).some(([k, v]) => k.toLowerCase().includes('password') || hasPassword(v));
}

/** Hoy en Colombia (YYYY-MM-DD). */
const today = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);

async function main() {
  console.log(`\nVerificando el despliegue en ${BASE}\n`);

  console.log('Servicio');
  const anon = session();
  const health = await anon('GET', '/health').catch((e) => ({ status: 0, body: { error: e.message } }));
  check(health.status === 200, 'GET /health responde 200', `status ${health.status}`);
  check(health.body?.db === 'connected', 'la API está conectada a MongoDB', `db: ${health.body?.db}`);
  const index = await fetch(`${BASE}/portal`).then((r) => r.text()).catch(() => '');
  check(index.includes('<app-root'), 'la web sirve la SPA en /portal (nginx)');
  if (health.status !== 200) return;

  console.log('\nInicio de sesión de los usuarios de demostración');
  const sessions = {};
  for (const [role, { email, password }] of Object.entries(ACCOUNTS)) {
    const s = session();
    const res = await s('POST', '/api/auth/sign-in/email', { email, password });
    sessions[role] = s;
    check(res.status === 200 && res.body?.user?.role === role, `${email} entra con rol ${role}`, `status ${res.status}`);
    check(!hasPassword(res.body), `la respuesta de login de ${role} no trae contraseñas (RN-16)`);
  }
  const me = await sessions.owner('GET', '/api/auth/get-session');
  check(me.body?.user?.email === ACCOUNTS.owner.email, 'la cookie de sesión funciona a través del proxy (get-session)');

  console.log('\nCarga de datos');
  const staff = await sessions.owner('GET', '/api/users?limit=100');
  const staffCount = (staff.body?.items ?? []).filter((u) => u.role !== 'owner').length;
  check(staffCount >= EXPECTED.staff, `personal cargado (≥ ${EXPECTED.staff})`, `hay ${staffCount}`);
  const vets = await sessions.assistant('GET', '/api/users/vets');
  check((vets.body?.items ?? []).length >= 2, 'hay veterinarios activos para agendar (/users/vets)', `hay ${(vets.body?.items ?? []).length}`);
  const clients = await sessions.owner('GET', '/api/clients?limit=100');
  check((clients.body?.total ?? 0) >= EXPECTED.clients, `tutores cargados (≥ ${EXPECTED.clients})`, `hay ${clients.body?.total}`);
  const pets = await sessions.owner('GET', '/api/pets?limit=100');
  check((pets.body?.total ?? 0) >= EXPECTED.pets, `mascotas cargadas (≥ ${EXPECTED.pets})`, `hay ${pets.body?.total}`);
  check((pets.body?.items ?? []).every((p) => p.tutor?.name), 'cada mascota trae su tutor (HU-09)');
  const agenda = await sessions.assistant('GET', `/api/appointments?date=${today}&limit=100`);
  const todayOk = (agenda.body?.total ?? 0) >= EXPECTED.appointmentsToday;
  check(
    todayOk,
    `citas de hoy (${today}) en la agenda (≥ ${EXPECTED.appointmentsToday})`,
    `hay ${agenda.body?.total}${todayOk ? '' : '. Si los datos se cargaron otro día, despliega con --reset para recargarlos'}`,
  );

  console.log('\nReglas de acceso');
  const mine = await sessions.client('GET', '/api/pets');
  const names = (mine.body?.items ?? []).map((p) => p.name).sort();
  check(JSON.stringify(names) === JSON.stringify(EXPECTED.mariaPets), 'la tutora solo ve sus mascotas (RN-01)', names.join(', '));
  const foreign = (pets.body?.items ?? []).find((p) => !EXPECTED.mariaPets.includes(p.name));
  if (foreign) {
    const res = await sessions.client('GET', `/api/pets/${foreign.id}`);
    check(res.status === 404, 'una mascota ajena responde 404 al tutor (RN-01)', `status ${res.status}`);
  }
  const create = await sessions.client('POST', '/api/pets', { name: 'X', species: 'dog', sex: 'M' });
  check(create.status === 403, 'el tutor no puede crear mascotas (D-01 → 403)', `status ${create.status}`);
  const staffList = await sessions.vet('GET', '/api/users');
  check(staffList.status === 403, 'el veterinario no gestiona personal (403)', `status ${staffList.status}`);
  const noSession = await anon('GET', '/api/pets');
  check(noSession.status === 401, 'sin sesión responde 401 (RN-07)', `status ${noSession.status}`);
  check(!hasPassword(staff.body) && !hasPassword(clients.body), 'listados de personal y tutores sin contraseñas (RN-16)');
}

try {
  await main();
} catch (error) {
  check(false, 'el script terminó con un error inesperado', error.message);
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} comprobaciones correctas`);
if (failed.length) {
  console.log('Fallaron:');
  for (const f of failed) console.log(`  - ${f.name}${f.detail ? ` (${f.detail})` : ''}`);
  process.exitCode = 1;
}
