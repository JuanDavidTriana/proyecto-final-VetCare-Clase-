import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, authParams, buildSummary, setupSession } from './common.js';

/**
 * Prueba de Picos (Spike Test):
 * Salto súbito de 10 a 120 VUs en 10 segundos y retorno a 10 VUs
 * para medir estabilidad y recuperación del servicio.
 */
export const options = {
  stages: [
    { duration: '20s', target: 10 },
    { duration: '10s', target: 120 },
    { duration: '30s', target: 120 },
    { duration: '10s', target: 10 },
    { duration: '30s', target: 10 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<1000'],
    http_req_failed: ['rate<0.02'],
  },
};

export function setup() {
  return setupSession();
}

export default function (data) {
  const params = authParams(data, { test_type: 'spike' });

  const health = http.get(`${BASE_URL}/health`, { tags: { endpoint: 'health' } });
  check(health, { 'health 200': (r) => r.status === 200 });

  const pets = http.get(`${BASE_URL}/api/pets?page=1&limit=20`, params);
  check(pets, { 'pets 200': (r) => r.status === 200 });

  const vets = http.get(`${BASE_URL}/api/users/vets`, params);
  check(vets, { 'vets 200': (r) => r.status === 200 });

  sleep(0.5);
}

export const handleSummary = buildSummary('spike');
