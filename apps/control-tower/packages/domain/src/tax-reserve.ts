/**
 * **Reserva de impuestos** (ADR-011, owner 2026-12-27): el porcentaje de **lo facturado en el año** que conviene
 * apartar para pagar impuesto sustitutivo e INPS. Un **30 % redondo** a propósito: la owner está en el régimen
 * forfettario y prefiere una cifra prudente y fácil de recordar a la fórmula exacta (coeficiente de rentabilidad,
 * tipo del impuesto, cuota INPS). No es un cálculo fiscal y la pantalla lo dice.
 *
 * Antes (2026-09-28) se aplicaba a lo **pendiente de cobro**; desde MariFer se aplica a lo **facturado**, que es lo
 * que la owner quiere ver: «de todo lo que he facturado este año, cuánto no es mío». El porcentaje sale de Ajustes
 * (`settings.taxReservePct`), con este valor por defecto.
 */
export const TAX_RESERVE_PCT = 30;

/** Lo que hay que apartar de un importe. No redondea: lo hace el formateador al pintarlo. */
export function taxReserve(amount: number, pct: number = TAX_RESERVE_PCT): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (!Number.isFinite(pct) || pct <= 0) return 0;
  return (amount * pct) / 100;
}

export interface TaxReserveSummary {
  /** Base imponible facturada en el año (sin bollo ni facturas anuladas). */
  invoiced: number;
  /** `invoiced × pct`. */
  reserve: number;
  /** Impuesto sustitutivo + INPS ya pagados en el año (movimientos `TAX`/`INPS` pagados). */
  taxesPaid: number;
  /** Lo que falta por apartar: la reserva menos lo ya pagado, nunca negativo. */
  toSetAside: number;
}

/**
 * La reserva del año con lo ya pagado descontado: si ya pagaste 200 € en F24, de los 900 € de reserva sólo te quedan
 * 700 € por apartar. Lo pagado de más no da «saldo a favor»: se queda en 0, porque esto no es una liquidación.
 */
export function taxReserveSummary(invoiced: number, taxesPaid: number, pct: number = TAX_RESERVE_PCT): TaxReserveSummary {
  const base = Number.isFinite(invoiced) && invoiced > 0 ? invoiced : 0;
  const paid = Number.isFinite(taxesPaid) && taxesPaid > 0 ? taxesPaid : 0;
  const reserve = taxReserve(base, pct);
  return { invoiced: base, reserve, taxesPaid: paid, toSetAside: Math.max(0, reserve - paid) };
}
