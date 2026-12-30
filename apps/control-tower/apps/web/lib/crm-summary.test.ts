import { describe, it, expect } from 'vitest';
import { pipelineByColumn, upcomingCloses } from './crm-summary';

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
});
