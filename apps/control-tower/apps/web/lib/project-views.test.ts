import { describe, it, expect } from 'vitest';
import { boardColumns, buildTimeline, parseProjectView } from './project-views';

describe('vistas de Colaboraciones (plan UI/UX, fase 5)', () => {
  it('una vista desconocida es la tabla', () => {
    expect(parseProjectView(undefined)).toBe('table');
    expect(parseProjectView('timeline')).toBe('timeline');
    expect(parseProjectView('x')).toBe('table');
  });

  it('el tablero enseña siempre los estados vivos y los cerrados sólo si hay alguno', () => {
    const cols = boardColumns([{ status: 'ACTIVE' }, { status: 'DELIVERED' }]);
    expect(cols.map((c) => c.status)).toEqual(['PLANNED', 'ACTIVE', 'BLOCKED', 'WAITING', 'REVIEW', 'DELIVERED']);
    expect(cols.find((c) => c.status === 'ACTIVE')!.rows).toHaveLength(1);
    expect(cols.some((c) => c.status === 'ARCHIVED')).toBe(false);
  });

  it('el cronograma va de mes entero a mes entero e incluye hoy', () => {
    const tl = buildTimeline(
      [
        { id: 'a', startDate: '2027-01-10', targetDate: '2027-03-20' },
        { id: 'b', startDate: '2026-12-15', targetDate: null },
        { id: 'c', startDate: null, targetDate: '2027-02-01' },
        { id: 'd', startDate: null, targetDate: null },
      ],
      '2026-12-29',
    );
    expect(tl.from).toBe('2026-12-01');
    expect(tl.to).toBe('2027-03-31');
    expect(tl.months.map((m) => m.date)).toEqual(['2026-12-01', '2027-01-01', '2027-02-01', '2027-03-01']);
    expect(tl.undated.map((r) => r.id)).toEqual(['d']);
    const b = tl.bars.find((x) => x.row.id === 'b')!;
    expect(b.openEnd).toBe(true);
    expect(tl.bars.find((x) => x.row.id === 'c')!.milestone).toBe(true);
    const a = tl.bars.find((x) => x.row.id === 'a')!;
    expect(a.left + a.width).toBeLessThanOrEqual(100);
    expect(tl.todayAt).toBeGreaterThan(0);
  });
});
