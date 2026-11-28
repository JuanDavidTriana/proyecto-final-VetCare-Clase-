import http from 'k6/http';
import { check } from 'k6';

export const BASE_URL = (__ENV.BASE_URL || 'http://161.35.115.241:4200').replace(/\/+$/, '');
export const LOGIN_EMAIL = __ENV.LOGIN_EMAIL || 'owner@vetcare.dev';
export const LOGIN_PASSWORD = __ENV.LOGIN_PASSWORD || 'Admin1234';

/**
 * Autentica una sola vez en setup() para evitar disparar el rate limiter de Better Auth
 * (20 intentos / 10 min por IP en /api/auth/sign-in/email) y obtiene IDs base reales.
 */
export function setupSession() {
  const loginRes = http.post(
    `${BASE_URL}/api/auth/sign-in/email`,
    JSON.stringify({ email: LOGIN_EMAIL, password: LOGIN_PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } }
  );

  const ok = check(loginRes, {
    'setup login status 200': (r) => r.status === 200,
  });
  if (!ok) {
    throw new Error(`Setup login falló (${loginRes.status}): ${loginRes.body}`);
  }

  // Extraer todas las cookies de sesión devueltas por Better Auth
  const cookiePairs = [];
  for (const [name, entries] of Object.entries(loginRes.cookies || {})) {
    if (entries && entries.length > 0) {
      cookiePairs.push(`${name}=${entries[0].value}`);
    }
  }
  const cookieHeader = cookiePairs.join('; ');
  const authHeaders = {
    'Content-Type': 'application/json',
    Cookie: cookieHeader,
  };

  const petsRes = http.get(`${BASE_URL}/api/pets?limit=5`, { headers: authHeaders });
  const clientsRes = http.get(`${BASE_URL}/api/clients?limit=5`, { headers: authHeaders });
  const vetsRes = http.get(`${BASE_URL}/api/users/vets`, { headers: authHeaders });

  const pets = petsRes.status === 200 ? petsRes.json('items') || [] : [];
  const clients = clientsRes.status === 200 ? clientsRes.json('items') || [] : [];
  const vets = vetsRes.status === 200 ? vetsRes.json('vets') || [] : [];

  return {
    cookieHeader,
    samplePetId: pets.length > 0 ? pets[0].id : null,
    sampleClientId: clients.length > 0 ? clients[0].id : null,
    sampleVetId: vets.length > 0 ? vets[0].id : null,
  };
}

export function authParams(data, tags = {}) {
  return {
    headers: {
      'Content-Type': 'application/json',
      Cookie: data.cookieHeader,
    },
    tags,
  };
}

function fmtMetric(metric, key, digits = 2) {
  if (!metric || !metric.values || metric.values[key] === undefined) return 'N/A';
  return Number(metric.values[key]).toFixed(digits);
}

/**
 * Genera reportes autocontenidos en JSON y HTML sin dependencias externas.
 */
export function buildSummary(testName) {
  return function handleSummary(data) {
    const m = data.metrics || {};
    const reqs = m.http_reqs ? m.http_reqs.values.count : 0;
    const failRate = m.http_req_failed ? (m.http_req_failed.values.rate * 100).toFixed(2) : '0.00';
    const avgMs = fmtMetric(m.http_req_duration, 'avg');
    const p95Ms = fmtMetric(m.http_req_duration, 'p(95)');
    const p99Ms = fmtMetric(m.http_req_duration, 'p(99)');
    const maxMs = fmtMetric(m.http_req_duration, 'max');

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Reporte k6 · ${testName} · VetCare</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem; color: #0f172a; background: #f8fafc; }
    h1 { color: #065f46; margin-bottom: 0.25rem; }
    .meta { color: #475569; margin-bottom: 1.5rem; font-size: 0.9rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1rem; margin-bottom: 2rem; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 1rem; }
    .label { font-size: 0.8rem; color: #64748b; text-transform: uppercase; }
    .value { font-size: 1.5rem; font-weight: 700; margin-top: 0.25rem; }
    table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    th, td { text-align: left; padding: 0.75rem 1rem; border-bottom: 1px solid #e2e8f0; font-size: 0.9rem; }
    th { background: #ecfdf5; color: #065f46; }
  </style>
</head>
<body>
  <h1>VetCare · Reporte k6 (${testName})</h1>
  <p class="meta">Objetivo: ${BASE_URL} · Generado: ${new Date().toISOString()}</p>
  <div class="grid">
    <div class="card"><div class="label">Total Peticiones</div><div class="value">${reqs}</div></div>
    <div class="card"><div class="label">Tasa de Fallos</div><div class="value">${failRate}%</div></div>
    <div class="card"><div class="label">Duración Promedio</div><div class="value">${avgMs} ms</div></div>
    <div class="card"><div class="label">Percentil p(95)</div><div class="value">${p95Ms} ms</div></div>
    <div class="card"><div class="label">Percentil p(99)</div><div class="value">${p99Ms} ms</div></div>
    <div class="card"><div class="label">Máximo</div><div class="value">${maxMs} ms</div></div>
  </div>
  <table>
    <thead><tr><th>Umbral / Métrica</th><th>Resultado</th></tr></thead>
    <tbody>
      ${Object.entries(data.root_group?.checks || {})
        .map(([, c]) => `<tr><td>Check: ${c.name}</td><td>✔ ${c.passes} / ✖ ${c.fails}</td></tr>`)
        .join('')}
    </tbody>
  </table>
</body>
</html>`;

    return {
      [`summary-${testName}.json`]: JSON.stringify(data, null, 2),
      [`summary-${testName}.html`]: html,
    };
  };
}
