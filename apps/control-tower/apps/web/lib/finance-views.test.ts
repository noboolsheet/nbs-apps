import { describe, it, expect } from 'vitest';
import { availableEstimate, fiscalByMonth, fiscalState, niceMax } from './finance-views';

describe('availableEstimate', () => {
  it('resta lo salido y lo que queda por apartar, y puede ser negativo', () => {
    expect(availableEstimate({ collected: 10000, expenses: 1500, taxesPaid: 1000, toSetAside: 2000 })).toBe(5500);
    expect(availableEstimate({ collected: 0, expenses: 100, taxesPaid: 0, toSetAside: 0 })).toBe(-100);
  });
});

describe('fiscalState / fiscalByMonth', () => {
  it('distingue pagado, pendiente y vencido', () => {
    expect(fiscalState({ status: 'PAID', dueDate: '2026-01-01' }, '2026-06-01')).toBe('PAID');
    expect(fiscalState({ status: 'PENDING', dueDate: '2026-05-31' }, '2026-06-01')).toBe('OVERDUE');
    expect(fiscalState({ status: 'PENDING', dueDate: '2026-06-01' }, '2026-06-01')).toBe('PENDING');
  });
  it('reparte en doce meses ordenados por fecha; lo que vence en otro año, aparte', () => {
    const { months: m, other } = fiscalByMonth(
      [{ dueDate: '2026-06-30' }, { dueDate: '2026-06-16' }, { dueDate: '2026-11-30' }, { dueDate: '2027-03-01' }],
      2026,
    );
    expect(m).toHaveLength(12);
    expect(other.map((r) => r.dueDate)).toEqual(['2027-03-01']);
    expect(m[2]!).toHaveLength(0);
    expect(m[5]!.map((r) => r.dueDate)).toEqual(['2026-06-16', '2026-06-30']);
    expect(m[10]!).toHaveLength(1);
    expect(m[0]!).toHaveLength(0);
  });
});

describe('niceMax', () => {
  it('redondea el tope del eje', () => {
    expect(niceMax([0, 0])).toBe(1);
    expect(niceMax([830])).toBe(1000);
    expect(niceMax([1200, 300])).toBe(2000);
    expect(niceMax([4100])).toBe(5000);
    expect(niceMax([10000])).toBe(10000);
  });
});
