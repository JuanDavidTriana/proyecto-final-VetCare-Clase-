// Sin caracteres ambiguos (0/O, 1/l/I) para dictarla sin errores. Misma política que la API.
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';

function pick(set: string): string {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return set[buffer[0] % set.length];
}

/** Contraseña temporal aleatoria con mayúscula, minúscula y número (botón "Generar", plan 09 · D-07). */
export function generatePassword(length = 12): string {
  const all = UPPER + LOWER + DIGITS;
  const chars = [pick(UPPER), pick(LOWER), pick(DIGITS)];
  while (chars.length < length) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    const j = buffer[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
