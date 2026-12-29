import Link from 'next/link';
import { getDb } from '@ct/db';
import { listCalendarRange, getOrganization, type CalendarItem, type CalendarItemKind } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { addDays, addMonths, monthGrid, parseIsoDay, weekDays } from '@/lib/calendar-grid';
import { CALENDAR_VIEWS, calendarHref, parseCalendarView, parseHidden, type CalendarView } from '@/lib/calendar-view';
import { CalendarItemButton } from '@/components/calendar/item';
import { KINDS, KIND_CLS } from '@/lib/calendar-kinds';
import { HourGrid } from '@/components/calendar/hour-grid';
import { EmptyState } from '@/components/ui/empty-state';
import { formatDate } from '@/lib/i18n/format';
import { t, type MessageKey } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

/** Lo que cabe en una casilla del mes antes de «+N más». */
const MONTH_CELL_MAX = 4;
/** Días que cubre la vista Agenda desde la fecha elegida. */
const AGENDA_DAYS = 30;

/**
 * **Calendario** (Fase 5 del plan 2027 y fase 5 del plan UI/UX): los eventos de Google Calendar y todo lo que tiene
 * fecha en CT —tareas, vencimientos fiscales, fines de contrato y cobros de facturas— en cuatro vistas (`?view=`):
 * Mes, Semana y Día (cuadrícula horaria) y Agenda (lista). La leyenda es un **filtro** (`?hide=`) y cada cosa abre un
 * popover con su origen. Es una proyección: lo de CT se edita en su panel y el evento, en Google Calendar.
 */
export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; date?: string; hide?: string }>;
}) {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const sp = await searchParams;
  const view = parseCalendarView(sp.view);
  const hidden = parseHidden(sp.hide);

  // «Hoy» en la zona horaria de la organización, como en el resto de vistas.
  const org = await getOrganization(getDb(), ctx.org);
  const tz = org.settings.timezone || 'UTC';
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
  const anchor = parseIsoDay(sp.date) ?? today;

  const weeks = view === 'month' ? monthGrid(anchor) : view === 'week' ? [weekDays(anchor)] : [];
  const from = view === 'month' || view === 'week' ? weeks[0]![0]! : anchor;
  const to = view === 'month' || view === 'week' ? weeks.at(-1)!.at(-1)! : view === 'day' ? anchor : addDays(anchor, AGENDA_DAYS - 1);
  const { items: allItems, eventsWindow } = await listCalendarRange(getDb(), ctx.org, from, to);
  const items = allItems.filter((it) => !hidden.has(it.kind));
  const byDay = new Map<string, CalendarItem[]>();
  for (const it of items) byDay.set(it.date, [...(byDay.get(it.date) ?? []), it]);
  const countByKind = new Map<CalendarItemKind, number>();
  for (const it of allItems) countByKind.set(it.kind, (countByKind.get(it.kind) ?? 0) + 1);

  const step = (n: number) =>
    view === 'month' ? addMonths(anchor, n) : view === 'week' ? addDays(anchor, 7 * n) : view === 'day' ? addDays(anchor, n) : addDays(anchor, AGENDA_DAYS * n);
  const href = (next: { view?: CalendarView; date?: string; hide?: Set<CalendarItemKind> }) =>
    calendarHref({ view: next.view ?? view, date: next.date ?? anchor, hide: next.hide ?? hidden });
  const monthLabel = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${anchor.slice(0, 7)}-01T00:00:00Z`),
  );
  const longDay = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const title =
    view === 'month' ? monthLabel : view === 'day' ? longDay.format(new Date(`${anchor}T00:00:00Z`)) : `${formatDate(from)} – ${formatDate(to)}`;
  // Fuera de la ventana del sync no hay eventos de Google cargados: se dice, para que una semana vacía no engañe.
  const outsideWindow = !hidden.has('event') && (from < eventsWindow.from || to > eventsWindow.to);
  const weekdayName = (d: string) => new Intl.DateTimeFormat('es-ES', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
  const weekdayNames = weekDays('2027-01-04').map(weekdayName);
  const btn = 'rounded-md border border-line px-2 py-1 hover:bg-surface-muted';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-title font-semibold tracking-tight">{t('nav.calendar')}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link className={btn} href={href({ date: step(-1) })} aria-label={t('calendar.prev')}>
            ←
          </Link>
          <Link className={btn} href={href({ date: today })}>
            {t('calendar.today')}
          </Link>
          <Link className={btn} href={href({ date: step(1) })} aria-label={t('calendar.next')}>
            →
          </Link>
          <span className="min-w-40 px-2 font-medium first-letter:uppercase">{title}</span>
          <span className="inline-flex overflow-hidden rounded-md border border-line" role="group" aria-label={t('projects.viewLabel')}>
            {CALENDAR_VIEWS.map((v) => (
              <Link
                key={v}
                href={href({ view: v })}
                aria-current={v === view ? 'page' : undefined}
                className={`px-2 py-1 ${v === view ? 'bg-surface-muted font-medium' : 'text-fg-muted hover:bg-surface-muted'}`}
              >
                {t(`calendar.view.${v}` as MessageKey)}
              </Link>
            ))}
          </span>
        </div>
      </div>

      {/* La leyenda es el filtro: cada tipo se enciende o se apaga, y dice cuántos hay en lo que se ve. */}
      <ul className="flex flex-wrap gap-2 text-xs" aria-label={t('calendar.filterLabel')}>
        {KINDS.map((k) => {
          const off = hidden.has(k);
          const next = new Set(hidden);
          if (off) next.delete(k);
          else next.add(k);
          return (
            <li key={k}>
              <Link
                href={href({ hide: next })}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${
                  off ? 'border-line text-fg-subtle line-through' : 'border-line bg-surface text-fg'
                }`}
              >
                <span aria-hidden className={`h-3 border-l-4 ${KIND_CLS[k]}`} />
                {t(`calendar.kind.${k}` as MessageKey)}
                <span className="tabular-nums text-fg-subtle">{countByKind.get(k) ?? 0}</span>
                {/* Un enlace no admite `aria-pressed`: el estado se dice con texto (el tachado sólo se ve). */}
                <span className="sr-only">{off ? t('calendar.kindOff') : t('calendar.kindOn')}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {outsideWindow && (
        <p className="text-xs text-fg-subtle">
          {t('calendar.outsideWindow', { from: formatDate(eventsWindow.from), to: formatDate(eventsWindow.to) })}
        </p>
      )}

      {view === 'month' && (
        <div className="grid grid-cols-7 border-l border-t border-line text-sm">
          {weekdayNames.map((n) => (
            <div key={n} className="border-b border-r border-line px-2 py-1 text-xs font-medium uppercase text-fg-muted">
              {n}
            </div>
          ))}
          {weeks.flat().map((day) => {
            const list = byDay.get(day) ?? [];
            const inMonth = day.slice(0, 7) === anchor.slice(0, 7);
            return (
              <div key={day} className={`flex min-h-28 min-w-0 flex-col gap-1 border-b border-r border-line p-1.5 ${inMonth ? '' : 'bg-surface-muted/40'}`}>
                <Link
                  href={href({ view: 'day', date: day })}
                  className={`self-start rounded px-1 text-xs tabular-nums hover:underline ${
                    day === today ? 'bg-primary font-semibold text-primary-fg' : inMonth ? 'text-fg' : 'text-fg-subtle'
                  }`}
                >
                  {Number(day.slice(8))}
                </Link>
                {list.slice(0, MONTH_CELL_MAX).map((it) => (
                  <CalendarItemButton key={`${it.kind}-${it.id}`} it={it} />
                ))}
                {list.length > MONTH_CELL_MAX && (
                  <Link href={href({ view: 'day', date: day })} className="px-1 text-xs text-fg-muted hover:underline">
                    {t('calendar.more', { n: list.length - MONTH_CELL_MAX })}
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}

      {(view === 'week' || view === 'day') && (
        <HourGrid
          days={view === 'week' ? weeks[0]! : [anchor]}
          dayLabels={(view === 'week' ? weeks[0]! : [anchor]).map(weekdayName)}
          items={items}
          today={today}
          timezone={tz}
          dayHrefs={Object.fromEntries((view === 'week' ? weeks[0]! : [anchor]).map((d) => [d, href({ view: 'day', date: d })]))}
        />
      )}

      {view === 'agenda' &&
        (items.length === 0 ? (
          <EmptyState title={t('calendar.agendaEmpty', { n: AGENDA_DAYS })} />
        ) : (
          <ol className="flex flex-col gap-5">
            {[...byDay.entries()].map(([day, list]) => (
              <li key={day} className="grid grid-cols-[9rem_1fr] gap-4">
                <Link href={href({ view: 'day', date: day })} className={`text-sm hover:underline ${day === today ? 'font-semibold text-primary' : 'text-fg-muted'}`}>
                  <span className="capitalize">{weekdayName(day)}</span> {formatDate(day)}
                </Link>
                <ul className="flex min-w-0 flex-col gap-1.5">
                  {list.map((it) => (
                    <li key={`${it.kind}-${it.id}`}>
                      <CalendarItemButton it={it} showContext />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        ))}
    </div>
  );
}
