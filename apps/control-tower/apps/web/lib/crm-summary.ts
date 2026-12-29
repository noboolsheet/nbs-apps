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

/** Estados de una colaboración «viva» (los mismos que Inicio). */
const LIVE_PROJECT = ['ACTIVE', 'BLOCKED', 'WAITING', 'REVIEW'];

export interface ClientFigures {
  openOpps: number;
  pipeline: Money;
  nextClose: string | null;
  liveCollabs: number;
  /** La próxima acción más cercana de sus colaboraciones vivas. */
  nextAction: { text: string; date: string | null; projectId: string; projectName: string } | null;
  invoiced: Money;
  paid: Money;
  outstanding: Money;
  overdue: Money;
}

export function clientFigures(input: {
  opps: OppLike[];
  projects: { id: string; name: string; clientId: string | null; status: string; nextAction: string | null; nextActionDate: string | null }[];
  invoices: {
    clientId: string | null;
    status: string;
    total: string;
    paid: number;
    outstanding: number;
    currencyCode: string;
    issueDate: string;
    dueDate: string | null;
  }[];
  today: string;
}): Map<string, ClientFigures> {
  const { opps, projects, invoices, today } = input;
  const year = today.slice(0, 4);
  const out = new Map<string, ClientFigures>();
  const get = (id: string) => {
    let f = out.get(id);
    if (!f) {
      f = { openOpps: 0, pipeline: {}, nextClose: null, liveCollabs: 0, nextAction: null, invoiced: {}, paid: {}, outstanding: {}, overdue: {} };
      out.set(id, f);
    }
    return f;
  };
  for (const o of opps) {
    if (!o.clientId || !isOpenOpp(o)) continue;
    const f = get(o.clientId);
    f.openOpps++;
    if (o.estimatedValue) add(f.pipeline, o.currencyCode, Number(o.estimatedValue));
    if (o.expectedCloseDate && (!f.nextClose || o.expectedCloseDate < f.nextClose)) f.nextClose = o.expectedCloseDate;
  }
  for (const p of projects) {
    if (!p.clientId || !LIVE_PROJECT.includes(p.status)) continue;
    const f = get(p.clientId);
    f.liveCollabs++;
    if (!p.nextAction) continue;
    const cur = f.nextAction;
    // Con fecha antes que sin fecha; entre fechas, la más cercana.
    const better = !cur || (p.nextActionDate != null && (cur.date == null || p.nextActionDate < cur.date));
    if (better) f.nextAction = { text: p.nextAction, date: p.nextActionDate, projectId: p.id, projectName: p.name };
  }
  for (const inv of invoices) {
    if (!inv.clientId || inv.status === 'CANCELLED') continue;
    const f = get(inv.clientId);
    if (inv.issueDate.slice(0, 4) === year) {
      add(f.invoiced, inv.currencyCode, Number(inv.total));
      add(f.paid, inv.currencyCode, inv.paid);
    }
    // Lo pendiente y lo vencido, de cualquier año: una factura de diciembre sigue debiéndose en enero.
    if (inv.outstanding > 0.005) {
      add(f.outstanding, inv.currencyCode, inv.outstanding);
      if (inv.dueDate && inv.dueDate < today) add(f.overdue, inv.currencyCode, inv.outstanding);
    }
  }
  return out;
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
