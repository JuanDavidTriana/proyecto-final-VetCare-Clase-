import { ROLE_LABELS, SEX_LABELS, SPECIES_LABELS, STATUS_LABELS, label } from './labels';
import { ROLES, SPECIES } from '../models/models';

// RD-07 / RD-08: todos los valores del dominio tienen traducción y nunca se muestra el valor técnico.
describe('labels.ts (RD-08)', () => {
  it('traduce todos los roles, especies, sexos y estados', () => {
    for (const role of ROLES) expect(ROLE_LABELS[role]).toBeTruthy();
    for (const s of SPECIES) expect(SPECIES_LABELS[s]).toBeTruthy();
    expect(Object.keys(SEX_LABELS)).toEqual(['M', 'F']);
    expect(STATUS_LABELS).toEqual({ scheduled: 'Programada', done: 'Atendida', cancelled: 'Cancelada' });
  });

  it('ninguna traducción es igual al valor técnico', () => {
    for (const map of [ROLE_LABELS, SPECIES_LABELS, SEX_LABELS, STATUS_LABELS] as Record<string, string>[]) {
      for (const [key, value] of Object.entries(map)) expect(value).not.toBe(key);
    }
  });

  it('un valor desconocido se muestra como guion, no crudo', () => {
    expect(label(STATUS_LABELS, 'pending' as never)).toBe('—');
    expect(label(STATUS_LABELS, null)).toBe('—');
  });
});
