import { describe, it, expect } from 'vitest';
import { monthGrid, weekDays, addMonths, startOfWeek, parseIsoDay } from './calendar-grid';

describe('rejilla del calendario', () => {
  it('las semanas empiezan en lunes', () => {
    expect(startOfWeek('2026-12-27')).toBe('2026-12-21'); // domingo → lunes anterior
    expect(weekDays('2026-12-23')).toEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);
  });

  it('el mes se cubre con semanas completas', () => {
    const g = monthGrid('2027-02-15'); // febrero 2027 empieza en lunes y tiene 28 días → 4 filas justas
    expect(g).toHaveLength(4);
    expect(g[0]![0]).toBe('2027-02-01');
    expect(g[3]![6]).toBe('2027-02-28');
    const d = monthGrid('2026-12-01'); // empieza en martes, acaba en jueves
    expect(d[0]![0]).toBe('2026-11-30');
    expect(d.at(-1)!.at(-1)).toBe('2027-01-03');
  });

  it('cambiar de mes no se salta febrero desde un 31', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-01');
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-01');
  });

  it('sólo acepta días reales en la URL', () => {
    expect(parseIsoDay('2027-02-28')).toBe('2027-02-28');
    expect(parseIsoDay('2027-02-30')).toBeNull();
    expect(parseIsoDay('hoy')).toBeNull();
    expect(parseIsoDay(undefined)).toBeNull();
  });
});
