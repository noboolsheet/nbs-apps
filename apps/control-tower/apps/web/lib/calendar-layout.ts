/**
 * Colocación de los eventos con hora en la cuadrícula del Calendario (plan UI/UX, fase 5): cada evento ocupa de su
 * hora de inicio a la de fin y, si se solapa con otros, el grupo se reparte el ancho en columnas. Puro, con test.
 */
export interface Timed {
  time: string | null;
  endTime?: string | null;
}

export interface Placed<T> {
  item: T;
  /** Minutos desde medianoche. */
  start: number;
  end: number;
  /** Columna dentro de su grupo de solapes, y cuántas columnas tiene el grupo. */
  col: number;
  cols: number;
}

/** Duración que se le da a un evento sin hora de fin, o que termina antes de empezar (pasa de medianoche). */
const DEFAULT_MIN = 30;
/** Alto mínimo, en minutos: un evento de 5 minutos tiene que poder leerse y pulsarse. */
export const MIN_VISIBLE_MIN = 20;

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function layoutTimed<T extends Timed>(items: T[]): Placed<T>[] {
  const spans = items
    .filter((i) => i.time)
    .map((item) => {
      const start = toMinutes(item.time!);
      const rawEnd = item.endTime ? toMinutes(item.endTime) : start + DEFAULT_MIN;
      // Un fin anterior al inicio es un evento que cruza la medianoche: en este día, llega hasta el final.
      const end = rawEnd > start ? rawEnd : item.endTime ? 24 * 60 : start + DEFAULT_MIN;
      return { item, start, end: Math.max(end, start + MIN_VISIBLE_MIN) };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const out: Placed<T>[] = [];
  let group: Placed<T>[] = [];
  let groupEnd = -1;
  const flush = () => {
    const cols = group.reduce((n, p) => Math.max(n, p.col + 1), 0);
    for (const p of group) p.cols = cols;
    out.push(...group);
    group = [];
  };
  for (const s of spans) {
    if (s.start >= groupEnd && group.length) flush();
    // Primera columna libre del grupo en este instante.
    const busy = new Set(group.filter((p) => p.end > s.start).map((p) => p.col));
    let col = 0;
    while (busy.has(col)) col++;
    group.push({ ...s, col, cols: 1 });
    groupEnd = Math.max(groupEnd, s.end);
  }
  if (group.length) flush();
  return out;
}
