import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, authParams, buildSummary, setupSession } from './common.js';

/**
 * Prueba de Estrés (Stress Test):
 * Escalonamiento progresivo (20 -> 50 -> 100 -> 150 -> 200 VUs)
 * para identificar el punto de saturación del servidor.
 */
export const options = {
  stages: [
    { duration: '30s', target: 20 },
    { duration: '30s', target: 50 },
    { duration: '30s', target: 100 },
    { duration: '30s', target: 150 },
    { duration: '30s', target: 200 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<1200'],
    http_req_failed: ['rate<0.05'],
  },
};

export function setup() {
  return setupSession();
}

export default function (data) {
  const params = authParams(data, { test_type: 'stress' });

  const responses = http.batch([
    ['GET', `${BASE_URL}/health`, null, { tags: { endpoint: 'health' } }],
    ['GET', `${BASE_URL}/api/pets?page=1&limit=20`, null, params],
    ['GET', `${BASE_URL}/api/clients?page=1&limit=20`, null, params],
    ['GET', `${BASE_URL}/api/appointments?page=1&limit=20`, null, params],
  ]);

  check(responses[0], { 'health 200': (r) => r.status === 200 });
  check(responses[1], { 'pets 200': (r) => r.status === 200 });
  check(responses[2], { 'clients 200': (r) => r.status === 200 });
  check(responses[3], { 'appointments 200': (r) => r.status === 200 });

  sleep(0.5);
}

export const handleSummary = buildSummary('stress');
