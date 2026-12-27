/**
 * Rejilla de la vista Calendario (Fase 5), en días `YYYY-MM-DD` sin zona horaria: la consulta ya entrega cada cosa
 * en su día local, así que aquí sólo hay aritmética de calendario. Las semanas empiezan en **lunes** (Italia/España).
 */

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(iso: string, n: number): string {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
}

/** Lunes de la semana del día dado. */
export function startOfWeek(iso: string): string {
  const dow = (toDate(iso).getUTCDay() + 6) % 7; // 0 = lunes
  return addDays(iso, -dow);
}

/** Los 7 días de la semana del día dado, de lunes a domingo. */
export function weekDays(iso: string): string[] {
  const start = startOfWeek(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Primer día del mes, y el mismo día ±n meses (al día 1, para no saltar de 31/01 a 03/03). */
export function startOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}
export function addMonths(iso: string, n: number): string {
  const d = toDate(startOfMonth(iso));
  d.setUTCMonth(d.getUTCMonth() + n);
  return toIso(d);
}

/** Semanas completas (lunes→domingo) que cubren el mes del día dado: 4 a 6 filas de 7 días. */
export function monthGrid(iso: string): string[][] {
  const first = startOfMonth(iso);
  const last = addDays(addMonths(first, 1), -1);
  const weeks: string[][] = [];
  for (let day = startOfWeek(first); day <= last; day = addDays(day, 7)) weeks.push(weekDays(day));
  return weeks;
}

/** `YYYY-MM-DD` válido o `null` (lo que llega por la URL). */
export function parseIsoDay(v: string | undefined): string | null {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  return Number.isNaN(toDate(v).getTime()) || toIso(toDate(v)) !== v ? null : v;
}
