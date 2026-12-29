import { PROJECT_STATUS, selectableStatus } from '@ct/domain';

/**
 * Vistas de **Colaboraciones** (plan UI/UX, fase 5): las mismas colaboraciones en tabla, tablero por estado, tarjetas
 * o cronograma (`?view=`). Las pestañas de estado (Activas, En riesgo…) filtran todas menos el **tablero**, que ya
 * reparte por estado: allí filtrar dejaría una sola columna.
 */
export const PROJECT_VIEWS = ['table', 'board', 'cards', 'timeline'] as const;
export type ProjectView = (typeof PROJECT_VIEWS)[number];

export function parseProjectView(v: string | undefined): ProjectView {
  return (PROJECT_VIEWS as readonly string[]).includes(v ?? '') ? (v as ProjectView) : 'table';
}

/** Columnas del tablero: los estados elegibles en su orden de vida; los cerrados, sólo si hay alguno. */
export const BOARD_ALWAYS = ['PLANNED', 'ACTIVE', 'BLOCKED', 'WAITING', 'REVIEW'] as const;

export function boardColumns<T extends { status: string }>(rows: T[]): { status: string; rows: T[] }[] {
  const statuses = selectableStatus(PROJECT_STATUS) as string[];
  return statuses
    .map((status) => ({ status, rows: rows.filter((r) => r.status === status) }))
    .filter((c) => (BOARD_ALWAYS as readonly string[]).includes(c.status) || c.rows.length > 0);
}

const DAY = 86_400_000;
const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

export interface TimelineBar<T> {
  row: T;
  /** Posición y ancho en % del eje. */
  left: number;
  width: number;
  /** Sin fecha de fin: la barra llega hasta hoy y se pinta abierta. */
  openEnd: boolean;
  /** Sólo hay fecha objetivo: se pinta un hito, no una barra. */
  milestone: boolean;
}

export interface Timeline<T> {
  from: string;
  to: string;
  /** Primer día de cada mes del eje, con su posición en %. */
  months: { date: string; left: number }[];
  /** Posición de hoy en %, o `null` si cae fuera del eje. */
  todayAt: number | null;
  bars: TimelineBar<T>[];
  /** Las que no tienen ni inicio ni fecha objetivo: se listan aparte para que no desaparezcan. */
  undated: T[];
}

/**
 * Cronograma: el eje va del primer día del mes más temprano al último del más tardío (incluido hoy), y cada
 * colaboración es una barra de `startDate` a `targetDate`. Puro, para poder probarlo.
 */
export function buildTimeline<T extends { startDate: string | null; targetDate: string | null }>(
  rows: T[],
  today: string,
): Timeline<T> {
  const dated = rows.filter((r) => r.startDate || r.targetDate);
  const undated = rows.filter((r) => !r.startDate && !r.targetDate);
  const points = [today, ...dated.flatMap((r) => [r.startDate, r.targetDate].filter((d): d is string => !!d))];
  const min = points.reduce((a, b) => (b < a ? b : a));
  const max = points.reduce((a, b) => (b > a ? b : a));
  const from = `${min.slice(0, 7)}-01`;
  const endMonth = new Date(ms(`${max.slice(0, 7)}-01`));
  endMonth.setUTCMonth(endMonth.getUTCMonth() + 1);
  const to = iso(endMonth.getTime() - DAY);
  const span = ms(to) + DAY - ms(from);
  const at = (d: string) => ((ms(d) - ms(from)) / span) * 100;

  const months: { date: string; left: number }[] = [];
  for (let m = new Date(ms(from)); m.getTime() <= ms(to); m.setUTCMonth(m.getUTCMonth() + 1)) {
    months.push({ date: iso(m.getTime()), left: at(iso(m.getTime())) });
  }

  const bars = dated.map((row): TimelineBar<T> => {
    if (!row.startDate) return { row, left: at(row.targetDate!), width: 0, openEnd: false, milestone: true };
    const end = row.targetDate && row.targetDate >= row.startDate ? row.targetDate : null;
    const endAt = end ?? (today > row.startDate ? today : row.startDate);
    const left = at(row.startDate);
    // +1 día: una barra de un solo día también se ve.
    const width = Math.max(((ms(endAt) + DAY - ms(row.startDate)) / span) * 100, 0.5);
    return { row, left, width, openEnd: !end, milestone: false };
  });
  bars.sort((a, b) => a.left - b.left);

  const todayAt = today >= from && today <= to ? at(today) : null;
  return { from, to, months, todayAt, bars, undated };
}
