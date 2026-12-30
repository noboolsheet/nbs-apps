/**
 * Cifras del CRM (plan UI/UX, fase 6): el embudo por columna del tablero, los próximos cierres y lo que cada cliente
 * tiene abierto —comercial, operativo y financiero— para las vistas de Clientes. Todo se **deriva** de lo que ya está
 * cargado (oportunidades, colaboraciones, facturas): nada de esto se guarda. Puro, con test.
 */

/** Importes por moneda: nunca se suman euros con dólares. */
export type Money = Record<string, number>;

const add = (m: Money, cur: string | null | undefined, v: number) => {
  const c = cur || 'EUR';
  m[c] = (m[c] ?? 0) + v;
};

export interface OppLike {
  id: string;
  clientId: string | null;
  stage: string;
  status: string;
  estimatedValue: string | null;
  currencyCode: string | null;
  expectedCloseDate: string | null;
}

export const isOpenOpp = (o: { status: string }) => o.status === 'OPEN';

/** Una fila por columna del tablero, con cuántas oportunidades abiertas tiene y cuánto suman. */
export function pipelineByColumn(opps: OppLike[], columns: { key: string; stages: string[] }[]) {
  return columns.map((c) => {
    const rows = opps.filter((o) => c.stages.includes(o.stage));
    const total: Money = {};
    for (const o of rows) if (o.estimatedValue) add(total, o.currencyCode, Number(o.estimatedValue));
    return { key: c.key, count: rows.length, total };
  });
}

/** Abiertas con fecha prevista de cierre hasta `today + days`, las vencidas primero. */
export function upcomingCloses<T extends OppLike>(opps: T[], today: string, days: number): (T & { late: boolean })[] {
  const limit = new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  return opps
    .filter((o) => isOpenOpp(o) && o.expectedCloseDate && o.expectedCloseDate <= limit)
    .map((o) => ({ ...o, late: o.expectedCloseDate! < today }))
    .sort((a, b) => a.expectedCloseDate!.localeCompare(b.expectedCloseDate!));
}

/** Para ordenar y filtrar: la suma en la primera moneda (EUR si la hay). */
export function moneyValue(m: Money | undefined): number {
  if (!m) return 0;
  return m.EUR ?? Object.values(m)[0] ?? 0;
}

/** «1.200,00 EUR · 300,00 USD», o `null` si no hay nada. */
export function moneyText(m: Money | undefined, format: (v: number, cur: string) => string): string | null {
  const parts = Object.entries(m ?? {})
    .filter(([, v]) => Math.abs(v) > 0.005)
    .map(([cur, v]) => format(v, cur));
  return parts.length ? parts.join(' · ') : null;
}
