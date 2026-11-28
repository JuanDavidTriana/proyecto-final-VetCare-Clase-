import { randomInt } from 'node:crypto';

// Sin caracteres ambiguos (0/O, 1/l/I) para que el personal pueda dictarla sin errores.
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';

const pick = (set) => set[randomInt(set.length)];

/**
 * Genera una contraseña temporal criptográficamente aleatoria (HU-07).
 * Cumple la política de `utils/validation.js`: mayúscula, minúscula y número.
 */
export function generateTemporaryPassword(length = 12) {
  if (!Number.isInteger(length) || length < 8 || length > 72) {
    throw new RangeError('La longitud debe estar entre 8 y 72 caracteres');
  }

  const all = UPPER + LOWER + DIGITS;
  const chars = [pick(UPPER), pick(LOWER), pick(DIGITS)];
  while (chars.length < length) chars.push(pick(all));

  // Fisher-Yates con aleatoriedad criptográfica, para que las 3 garantizadas no queden al inicio.
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
