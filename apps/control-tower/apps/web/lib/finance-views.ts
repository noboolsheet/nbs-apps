/**
 * Lógica pura de MariFer (plan UI/UX, fase 8): lo disponible, el calendario fiscal por meses y la escala del gráfico.
 * Sin IO, con test.
 */

/**
 * **Disponible (estimado)**: lo cobrado en el año menos lo que ya salió (gastos e impuestos pagados) y lo que aún
 * queda por apartar para impuestos. Es una **estimación** —la reserva es un porcentaje redondo, no una liquidación— y
 * la pantalla lo dice. Puede salir negativo: si has gastado o apartado más de lo cobrado, eso es lo que hay que ver.
 */
export function availableEstimate(f: { collected: number; expenses: number; taxesPaid: number; toSetAside: number }): number {
  return f.collected - f.expenses - f.taxesPaid - f.toSetAside;
}

export type FiscalState = 'PAID' | 'PENDING' | 'OVERDUE';

/** Estado que se ve de un vencimiento: pagado, pendiente o **vencido** (pendiente con la fecha ya pasada). */
export function fiscalState(o: { status: string; dueDate: string }, today: string): FiscalState {
  if (o.status === 'PAID') return 'PAID';
  return o.dueDate < today ? 'OVERDUE' : 'PENDING';
}

/**
 * Los vencimientos de un año fiscal repartidos en sus doce meses por la fecha de vencimiento, en orden de fecha. Los
 * que **vencen en otro año** (el bollo del 4.º trimestre vence en febrero/marzo del siguiente) van aparte, en
 * `other`: meterlos en «marzo» del año fiscal los pintaba como si vencieran un año antes.
 */
export function fiscalByMonth<T extends { dueDate: string }>(rows: T[], year: number): { months: T[][]; other: T[] } {
  const months: T[][] = Array.from({ length: 12 }, () => []);
  const other: T[] = [];
  for (const r of [...rows].sort((a, b) => a.dueDate.localeCompare(b.dueDate))) {
    const m = Number(r.dueDate.slice(5, 7));
    if (r.dueDate.slice(0, 4) === String(year) && m >= 1 && m <= 12) months[m - 1]!.push(r);
    else other.push(r);
  }
  return { months, other };
}

/** Tope «redondo» del eje del gráfico (1, 2 o 5 × 10ⁿ por encima del máximo), para que las barras se lean bien. */
export function niceMax(values: number[]): number {
  const max = Math.max(0, ...values);
  if (max === 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(max));
  for (const f of [1, 2, 5, 10]) if (f * pow >= max) return f * pow;
  return 10 * pow;
}
