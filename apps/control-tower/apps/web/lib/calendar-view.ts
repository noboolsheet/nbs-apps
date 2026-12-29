import type { CalendarItemKind } from '@ct/application';

/** Vistas del Calendario (plan UI/UX, fase 5). Mes es la de siempre; Semana y Día, cuadrícula horaria; Agenda, lista. */
export const CALENDAR_VIEWS = ['month', 'week', 'day', 'agenda'] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

const KINDS: CalendarItemKind[] = ['event', 'task', 'fiscal', 'contract_end', 'invoice_due'];

export function parseCalendarView(v: string | undefined): CalendarView {
  return (CALENDAR_VIEWS as readonly string[]).includes(v ?? '') ? (v as CalendarView) : 'month';
}

/** `?hide=task,fiscal` → los tipos apagados en la leyenda. Lo desconocido se ignora. */
export function parseHidden(v: string | undefined): Set<CalendarItemKind> {
  return new Set((v ?? '').split(',').filter((k): k is CalendarItemKind => (KINDS as string[]).includes(k)));
}

/** URL de una vista: conserva la fecha y los filtros, y omite lo que es por defecto. */
export function calendarHref({ view, date, hide }: { view: CalendarView; date: string; hide: Set<CalendarItemKind> }): string {
  const q = new URLSearchParams({ view, date });
  // En orden fijo: la misma combinación de filtros da siempre la misma URL.
  const h = KINDS.filter((k) => hide.has(k));
  if (h.length) q.set('hide', h.join(','));
  return `/calendar?${q.toString()}`;
}
