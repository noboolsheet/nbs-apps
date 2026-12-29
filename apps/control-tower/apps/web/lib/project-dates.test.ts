import { describe, it, expect } from 'vitest';
import { projectDates } from './project-dates';

describe('fechas de una colaboración (pestaña Calendario)', () => {
  const base = {
    project: { id: 'p', name: 'P', startDate: '2026-11-01', targetDate: '2027-02-01', nextAction: 'Llamar', nextActionDate: '2026-12-20' },
    tasks: [
      { id: 't1', title: 'Hecha', dueDate: '2026-12-01', status: 'DONE' },
      { id: 't2', title: 'Pendiente', dueDate: '2027-01-10', status: 'TODO' },
      { id: 't3', title: 'Sin fecha', dueDate: null, status: 'TODO' },
    ],
    invoices: [
      { id: 'i1', number: '1/2026', dueDate: '2027-01-15', status: 'ISSUED', outstanding: 100 },
      { id: 'i2', number: '2/2026', dueDate: '2027-01-20', status: 'CANCELLED', outstanding: 0 },
    ],
    contract: { id: 'c', title: 'Marco', endDate: '2027-06-30', status: 'ACTIVE' },
    today: '2026-12-29',
  };

  it('lo vencido y pendiente va arriba de lo que viene; lo hecho, a lo pasado', () => {
    const { upcoming, past } = projectDates(base);
    expect(upcoming.map((d) => d.kind)).toEqual(['next_action', 'task', 'invoice_due', 'target', 'contract_end']);
    expect(upcoming[0]!.late).toBe(true);
    expect(past.map((d) => d.id)).toEqual(['t1', 'p']);
  });

  it('sin fechas, nada', () => {
    const r = projectDates({
      ...base,
      project: { ...base.project, startDate: null, targetDate: null, nextActionDate: null },
      tasks: [],
      invoices: [],
      contract: null,
    });
    expect(r).toEqual({ upcoming: [], past: [] });
  });
});
