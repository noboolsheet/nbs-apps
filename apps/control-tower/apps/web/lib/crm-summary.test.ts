import { describe, it, expect } from 'vitest';
import { clientFigures, moneyValue, pipelineByColumn, upcomingCloses } from './crm-summary';

const opp = (id: string, o: Partial<Parameters<typeof upcomingCloses>[0][number]> = {}) => ({
  id,
  clientId: 'c1',
  stage: 'LEAD',
  status: 'OPEN',
  estimatedValue: '1000',
  currencyCode: 'EUR',
  expectedCloseDate: null,
  ...o,
});

describe('cifras del CRM (plan UI/UX, fase 6)', () => {
  it('el embudo suma por columna y por moneda', () => {
    const r = pipelineByColumn(
      [opp('a'), opp('b', { estimatedValue: '500', currencyCode: 'USD' }), opp('c', { stage: 'NEGOTIATION' })],
      [
        { key: 'Entrada', stages: ['LEAD'] },
        { key: 'Negociación', stages: ['NEGOTIATION'] },
      ],
    );
    expect(r[0]).toEqual({ key: 'Entrada', count: 2, total: { EUR: 1000, USD: 500 } });
    expect(r[1]!.count).toBe(1);
  });

  it('próximos cierres: sólo abiertas, dentro del plazo, las vencidas marcadas', () => {
    const r = upcomingCloses(
      [
        opp('late', { expectedCloseDate: '2026-12-01' }),
        opp('soon', { expectedCloseDate: '2027-01-10' }),
        opp('far', { expectedCloseDate: '2027-06-01' }),
        opp('won', { expectedCloseDate: '2027-01-05', status: 'WON' }),
      ],
      '2026-12-29',
      30,
    );
    expect(r.map((o) => [o.id, o.late])).toEqual([
      ['late', true],
      ['soon', false],
    ]);
  });

  it('cada cliente: comercial, operativo y financiero', () => {
    const f = clientFigures({
      opps: [opp('a', { expectedCloseDate: '2027-02-01' }), opp('b', { status: 'LOST' })],
      projects: [
        { id: 'p1', name: 'Web', clientId: 'c1', status: 'ACTIVE', nextAction: 'Sin fecha', nextActionDate: null },
        { id: 'p2', name: 'App', clientId: 'c1', status: 'WAITING', nextAction: 'Llamar', nextActionDate: '2027-01-08' },
        { id: 'p3', name: 'Vieja', clientId: 'c1', status: 'CLOSED', nextAction: 'Nada', nextActionDate: '2026-01-01' },
      ],
      invoices: [
        { clientId: 'c1', status: 'ISSUED', total: '1000', paid: 400, outstanding: 600, currencyCode: 'EUR', issueDate: '2026-11-01', dueDate: '2026-12-01' },
        { clientId: 'c1', status: 'ISSUED', total: '300', paid: 0, outstanding: 300, currencyCode: 'EUR', issueDate: '2025-12-01', dueDate: '2027-01-30' },
        { clientId: 'c1', status: 'CANCELLED', total: '999', paid: 0, outstanding: 0, currencyCode: 'EUR', issueDate: '2026-05-01', dueDate: null },
      ],
      today: '2026-12-29',
    }).get('c1')!;
    expect([f.openOpps, f.pipeline, f.nextClose]).toEqual([1, { EUR: 1000 }, '2027-02-01']);
    expect(f.liveCollabs).toBe(2);
    expect(f.nextAction).toMatchObject({ text: 'Llamar', projectId: 'p2' });
    expect([f.invoiced, f.paid, f.outstanding, f.overdue]).toEqual([{ EUR: 1000 }, { EUR: 400 }, { EUR: 900 }, { EUR: 600 }]);
    expect(moneyValue(f.outstanding)).toBe(900);
  });
});
