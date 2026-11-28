/**
 * ⚠️  PRUEBA QUE FALLA A PROPÓSITO (ejemplo para la clase y validación de la tarea 2.2).
 *
 * Muestra qué pasa cuando un test queda desactualizado frente al contrato de la API:
 * el 27 de noviembre GET /health cambió `uptime` ("123ms", que en realidad eran segundos)
 * por `uptimeSeconds` (número). Este test sigue esperando el campo viejo, así que:
 *   - `npm test` termina en rojo y señala exactamente qué campo falta;
 *   - el job "API · lint y tests" del CI falla y el PR no se puede integrar (DoD).
 *
 * Cómo arreglarlo (y así se cierra la prueba de la tarea 2.2: "falla con un test roto y pasa al arreglarlo"):
 *   cambia la expectativa por `expect(res.body.uptimeSeconds).toEqual(expect.any(Number))`
 *   o borra este archivo. Está documentado en docs/10-plan-trabajo.md (bitácora del 27 nov).
 *
 * No necesita base de datos, así que falla igual en cualquier máquina.
 */
import request from 'supertest';
import { app } from '../src/app.js';

describe('EJEMPLO DE FALLO · contrato de GET /health desactualizado', () => {
  it('devuelve el tiempo de actividad en `uptime` como texto con "ms" (contrato viejo)', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body.uptime).toMatch(/^\d+ms$/);
  });
});
