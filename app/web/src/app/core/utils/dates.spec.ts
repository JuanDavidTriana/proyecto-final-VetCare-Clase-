import { registerLocaleData, DatePipe } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import { addDays, clinicDay, fromClinicDateTimeLocal, toClinicDateTimeLocal } from './dates';
import { CLINIC_DATE_PIPE_TZ } from './dates';

registerLocaleData(localeEsCo);

// RN-15 / RD-15: la interfaz trabaja en hora de Colombia y en locale es-CO.
describe('Fechas de la clínica (RN-15, RD-15)', () => {
  it('clinicDay usa el día de Colombia, no el de UTC', () => {
    expect(clinicDay(new Date('2026-11-21T03:00:00Z'))).toBe('2026-11-20');
    expect(clinicDay(new Date('2026-11-21T05:00:00Z'))).toBe('2026-11-21');
  });

  it('datetime-local se interpreta como hora de Colombia', () => {
    expect(fromClinicDateTimeLocal('2026-11-20T20:00')).toBe('2026-11-21T01:00:00.000Z');
    expect(toClinicDateTimeLocal('2026-11-21T01:00:00.000Z')).toBe('2026-11-20T20:00');
  });

  it('addDays cruza meses', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-01', -1)).toBe('2026-11-30');
  });

  it('DatePipe en es-CO y zona de la clínica muestra la hora local', () => {
    const pipe = new DatePipe('es-CO', CLINIC_DATE_PIPE_TZ);
    expect(pipe.transform('2026-11-21T01:00:00.000Z', "EEEE d 'de' MMMM")).toBe('viernes 20 de noviembre');
    expect(pipe.transform('2026-11-21T01:00:00.000Z', 'h:mm a')).toMatch(/^8:00\s?p\.\s?m\.$/);
  });
});
