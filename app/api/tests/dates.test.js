import { clinicDayRange } from '../src/utils/dates.js';

describe('clinicDayRange (RN-15 · día de la agenda en hora de Colombia)', () => {
  it('starts at 05:00 UTC and ends at 04:59:59.999 UTC of the next day', () => {
    const { start, end } = clinicDayRange('2026-11-20');
    expect(start.toISOString()).toBe('2026-11-20T05:00:00.000Z');
    expect(end.toISOString()).toBe('2026-11-21T04:59:59.999Z');
  });

  it('includes 8 p.m. Colombia time and excludes 9 p.m. of the previous day', () => {
    const { start, end } = clinicDayRange('2026-11-20');
    const eveningSameDay = new Date('2026-11-21T01:00:00.000Z');
    const eveningPreviousDay = new Date('2026-11-20T02:00:00.000Z');
    expect(eveningSameDay >= start && eveningSameDay <= end).toBe(true);
    expect(eveningPreviousDay >= start && eveningPreviousDay <= end).toBe(false);
  });

  it('rejects malformed dates', () => {
    expect(() => clinicDayRange('20-11-2026')).toThrow(RangeError);
    expect(() => clinicDayRange('2026-13-45')).toThrow(RangeError);
  });
});
