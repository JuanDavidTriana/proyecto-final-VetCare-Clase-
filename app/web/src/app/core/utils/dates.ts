/**
 * RN-15 / RD-15 · La clínica trabaja en hora de Colombia (America/Bogota, UTC-05:00 fijo, sin horario de verano).
 * La interfaz muestra y captura las horas en esa zona, sin importar la zona del navegador.
 */
export const CLINIC_TIME_ZONE_OFFSET = '-05:00';
export const CLINIC_DATE_PIPE_TZ = '-0500';
const OFFSET_MS = 5 * 60 * 60 * 1000;

/** Día YYYY-MM-DD en Colombia para un instante dado. */
export function clinicDay(instant: Date = new Date()): string {
  return new Date(instant.getTime() - OFFSET_MS).toISOString().slice(0, 10);
}

/** Suma días a un YYYY-MM-DD. */
export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Valor para <input type="datetime-local"> (YYYY-MM-DDTHH:mm) en hora de Colombia. */
export function toClinicDateTimeLocal(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return new Date(d.getTime() - OFFSET_MS).toISOString().slice(0, 16);
}

/** Convierte el valor de un datetime-local (hora de Colombia) a ISO en UTC. */
export function fromClinicDateTimeLocal(value: string): string {
  return new Date(`${value}:00${CLINIC_TIME_ZONE_OFFSET}`).toISOString();
}

/** Instante de mediodía en Colombia para un YYYY-MM-DD (útil para mostrar títulos de día con DatePipe). */
export function clinicNoon(day: string): Date {
  return new Date(`${day}T12:00:00${CLINIC_TIME_ZONE_OFFSET}`);
}
