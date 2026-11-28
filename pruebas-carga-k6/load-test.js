import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { BASE_URL, authParams, buildSummary, setupSession } from './common.js';

/**
 * Prueba de Carga Normal (Load Test):
 * Rampa gradual hasta 50 VUs durante 2 minutos simulando el flujo real
 * (consultas concurrentes de lectura + creación controlada de registros).
 */
export const options = {
  stages: [
    { duration: '30s', target: 25 },
    { duration: '1m', target: 50 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

export function setup() {
  return setupSession();
}

export default function (data) {
  const params = authParams(data, { test_type: 'load' });

  group('Lecturas concurrentes de clínica', () => {
    const health = http.get(`${BASE_URL}/health`, { tags: { endpoint: 'health' } });
    check(health, { 'GET /health 200': (r) => r.status === 200 });

    const pets = http.get(`${BASE_URL}/api/pets?page=1&limit=20`, params);
    check(pets, { 'GET /api/pets 200': (r) => r.status === 200 });

    const clients = http.get(`${BASE_URL}/api/clients?page=1&limit=20`, params);
    check(clients, { 'GET /api/clients 200': (r) => r.status === 200 });

    const appts = http.get(`${BASE_URL}/api/appointments?page=1&limit=20`, params);
    check(appts, { 'GET /api/appointments 200': (r) => r.status === 200 });

    if (data.samplePetId) {
      const petDetail = http.get(`${BASE_URL}/api/pets/${data.samplePetId}`, params);
      check(petDetail, { 'GET /api/pets/:id 200': (r) => r.status === 200 });
    }
  });

  // Creación controlada (~10% de las iteraciones) para no saturar MongoDB con datos basura
  if (__ITER % 10 === 0 && data.sampleClientId) {
    group('Creación controlada de mascota', () => {
      const unique = `${__VU}-${__ITER}-${Date.now()}`;
      const createPet = http.post(
        `${BASE_URL}/api/pets`,
        JSON.stringify({
          name: `K6Pet-${unique}`,
          species: 'dog',
          sex: 'M',
          weightKg: 10.5,
          owner: data.sampleClientId,
        }),
        params
      );
      check(createPet, { 'POST /api/pets 201': (r) => r.status === 201 });
    });
  }

  sleep(1);
}

export const handleSummary = buildSummary('load');
