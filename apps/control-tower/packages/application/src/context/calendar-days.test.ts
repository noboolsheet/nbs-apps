import { describe, it, expect } from 'vitest';
import { allDayDays } from './calendar';

describe('allDayDays (F-49 #5)', () => {
  it('unas vacaciones del 5 al 9 salen los cinco días (el fin de Google es exclusivo)', () => {
    expect(allDayDays('2027-01-05', '2027-01-10', '2027-01-01', '2027-01-31')).toEqual([
      '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09',
    ]);
  });
  it('un evento que empieza antes del rango sale en los días del rango', () => {
    expect(allDayDays('2026-12-28', '2027-01-04', '2027-01-01', '2027-01-31')).toEqual([
      '2027-01-01', '2027-01-02', '2027-01-03',
    ]);
  });
  it('sin fin (filas de antes de M56) dura un día; fuera del rango, nada', () => {
    expect(allDayDays('2027-01-05', null, '2027-01-01', '2027-01-31')).toEqual(['2027-01-05']);
    expect(allDayDays('2027-02-05', '2027-02-06', '2027-01-01', '2027-01-31')).toEqual([]);
    expect(allDayDays(null, null, '2027-01-01', '2027-01-31')).toEqual([]);
  });
});
