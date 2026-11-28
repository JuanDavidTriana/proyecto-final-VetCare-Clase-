/**
 * Utilidades de fecha de la clínica (RN-15).
 *
 * La clínica trabaja en hora de Colombia (America/Bogota). Colombia no usa horario de verano,
 * así que su desfase con UTC es fijo: UTC-05:00. Un "día" de la agenda va de las 00:00 a las
 * 23:59:59.999 hora de Colombia, que en UTC es de las 05:00 de ese día a las 04:59:59.999 del siguiente.
 */
export const CLINIC_TIME_ZONE = 'America/Bogota';
export const CLINIC_UTC_OFFSET = '-05:00';

/**
 * Devuelve el rango [inicio, fin] en UTC del día YYYY-MM-DD en hora de Colombia.
 * @param {string} day Fecha en formato YYYY-MM-DD.
 * @returns {{ start: Date, end: Date }}
 */
export function clinicDayRange(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    throw new RangeError('La fecha debe tener el formato YYYY-MM-DD');
  }
  const start = new Date(`${day}T00:00:00.000${CLINIC_UTC_OFFSET}`);
  if (Number.isNaN(start.getTime())) throw new RangeError('Fecha inválida');
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000 - 1);
  return { start, end };
}
