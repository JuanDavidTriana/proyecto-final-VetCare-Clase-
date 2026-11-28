// Prueba unitaria: no importa la app ni la base de datos (HU-07, RN-16)
import { generateTemporaryPassword } from '../src/utils/password.js';

const POLICY = [/[A-Z]/, /[a-z]/, /[0-9]/];
const AMBIGUOUS = /[0O1lI]/;

function meetsPolicy(value) {
  return value.length >= 8 && value.length <= 72 && POLICY.every((rule) => rule.test(value));
}

describe('generateTemporaryPassword (HU-07)', () => {
  it('returns a 12-character string by default', () => {
    const value = generateTemporaryPassword();

    expect(typeof value).toBe('string');
    expect(value).toHaveLength(12);
  });

  it.each([8, 12, 16, 32, 72])('returns exactly the requested length (%i)', (length) => {
    const value = generateTemporaryPassword(length);

    expect(typeof value).toBe('string');
    expect(value).toHaveLength(length);
    expect(meetsPolicy(value)).toBe(true);
  });

  it('always meets the password policy (500 runs)', () => {
    for (let i = 0; i < 500; i += 1) {
      const value = generateTemporaryPassword();
      if (!meetsPolicy(value)) {
        throw new Error(`No cumple la política: ${value}`);
      }
    }
  });

  it('meets the policy even with the minimum length (500 runs)', () => {
    for (let i = 0; i < 500; i += 1) {
      const value = generateTemporaryPassword(8);
      if (!meetsPolicy(value)) {
        throw new Error(`No cumple la política: ${value}`);
      }
    }
  });

  it('never contains ambiguous characters (0 O 1 l I)', () => {
    for (let i = 0; i < 500; i += 1) {
      const value = generateTemporaryPassword(32);
      if (AMBIGUOUS.test(value)) {
        throw new Error(`Contiene caracteres ambiguos: ${value}`);
      }
    }
  });

  it('returns different values on consecutive calls', () => {
    const first = generateTemporaryPassword();
    const second = generateTemporaryPassword();

    expect(first).not.toBe(second);

    const many = new Set(Array.from({ length: 200 }, () => generateTemporaryPassword()));
    expect(many.size).toBe(200);
  });

  it.each([7, 0, -1, 73, 100])('throws RangeError for an out-of-range length (%p)', (length) => {
    expect(() => generateTemporaryPassword(length)).toThrow(RangeError);
  });

  it.each([12.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'throws RangeError for a non-integer length (%p)',
    (length) => {
      expect(() => generateTemporaryPassword(length)).toThrow(RangeError);
    },
  );
});
