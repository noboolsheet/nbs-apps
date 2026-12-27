import Link from 'next/link';
import { getDb } from '@ct/db';
import { listCalendarRange, getOrganization, type CalendarItem, type CalendarItemKind } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { RecordLink } from '@/components/ui/record-link';
import { addDays, addMonths, monthGrid, parseIsoDay, weekDays } from '@/lib/calendar-grid';
import { enumLabel } from '@/lib/labels';
import { formatDate } from '@/lib/i18n/format';
import { t, type MessageKey } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

/** Color de cada tipo. Va siempre con su etiqueta en la leyenda: el color no es la única pista. */
const KIND_CLS: Record<CalendarItemKind, string> = {
  event: 'border-l-link',
  task: 'border-l-fg-muted',
  fiscal: 'border-l-danger',
  contract_end: 'border-l-warning',
  invoice_due: 'border-l-success',
};
const KINDS: CalendarItemKind[] = ['event', 'task', 'fiscal', 'contract_end', 'invoice_due'];
/** Lo que cabe en una casilla del mes antes de «+N más». */
const MONTH_CELL_MAX = 4;

/**
 * **Calendario** (Fase 5 del plan 2027, ADR-011): en una sola vista, mensual o semanal (`?view=`, `?date=`), los
 * eventos de Google Calendar y todo lo que tiene fecha en CT — tareas, vencimientos fiscales, fines de contrato y
 * cobros de facturas. Es una proyección: cada cosa abre su ficha o su panel, y el evento abre Google Calendar.
 */
export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string }> }) {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const sp = await searchParams;
  const view = sp.view === 'week' ? 'week' : 'month';

  // «Hoy» en la zona horaria de la organización, como en el resto de vistas.
  const org = await getOrganization(getDb(), ctx.org);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: org.settings.timezone || 'UTC' }).format(new Date());
  const anchor = parseIsoDay(sp.date) ?? today;

  const weeks = view === 'month' ? monthGrid(anchor) : [weekDays(anchor)];
  const from = weeks[0]![0]!;
  const to = weeks.at(-1)!.at(-1)!;
  const { items, eventsWindow } = await listCalendarRange(getDb(), ctx.org, from, to);
  const byDay = new Map<string, CalendarItem[]>();
  for (const it of items) byDay.set(it.date, [...(byDay.get(it.date) ?? []), it]);

  const prev = view === 'month' ? addMonths(anchor, -1) : addDays(anchor, -7);
  const next = view === 'month' ? addMonths(anchor, 1) : addDays(anchor, 7);
  const href = (v: string, d: string) => `/calendar?view=${v}&date=${d}`;
  const monthLabel = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${anchor.slice(0, 7)}-01T00:00:00Z`),
  );
  const title = view === 'month' ? monthLabel : `${formatDate(from)} – ${formatDate(to)}`;
  // Fuera de la ventana del sync no hay eventos de Google cargados: se dice, para que una semana vacía no engañe.
  const outsideWindow = from < eventsWindow.from || to > eventsWindow.to;
  const weekdayNames = weekDays('2027-01-04').map((d) =>
    new Intl.DateTimeFormat('es-ES', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`)),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-title font-semibold tracking-tight">{t('nav.calendar')}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link className="rounded-md border border-line px-2 py-1 hover:bg-surface-muted" href={href(view, prev)} aria-label={t('calendar.prev')}>
            ←
          </Link>
          <Link className="rounded-md border border-line px-2 py-1 hover:bg-surface-muted" href={href(view, today)}>
            {t('calendar.today')}
          </Link>
          <Link className="rounded-md border border-line px-2 py-1 hover:bg-surface-muted" href={href(view, next)} aria-label={t('calendar.next')}>
            →
          </Link>
          <span className="min-w-40 px-2 font-medium capitalize">{title}</span>
          <span className="inline-flex overflow-hidden rounded-md border border-line">
            {(['month', 'week'] as const).map((v) => (
              <Link
                key={v}
                href={href(v, anchor)}
                aria-current={v === view ? 'page' : undefined}
                className={`px-2 py-1 ${v === view ? 'bg-surface-muted font-medium' : 'text-fg-muted hover:bg-surface-muted'}`}
              >
                {t(`calendar.view.${v}` as MessageKey)}
              </Link>
            ))}
          </span>
        </div>
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted">
        {KINDS.map((k) => (
          <li key={k} className={`border-l-4 pl-1.5 ${KIND_CLS[k]}`}>
            {t(`calendar.kind.${k}` as MessageKey)}
          </li>
        ))}
      </ul>
      {outsideWindow && (
        <p className="text-xs text-fg-subtle">
          {t('calendar.outsideWindow', { from: formatDate(eventsWindow.from), to: formatDate(eventsWindow.to) })}
        </p>
      )}

      {view === 'month' ? (
        <div className="overflow-x-auto">
          <div className="grid min-w-[48rem] grid-cols-7 border-l border-t border-line text-sm">
            {weekdayNames.map((n) => (
              <div key={n} className="border-b border-r border-line px-2 py-1 text-xs font-medium uppercase text-fg-muted">
                {n}
              </div>
            ))}
            {weeks.flat().map((day) => {
              const list = byDay.get(day) ?? [];
              const inMonth = day.slice(0, 7) === anchor.slice(0, 7);
              return (
                <div
                  key={day}
                  className={`flex min-h-28 flex-col gap-1 border-b border-r border-line p-1.5 ${inMonth ? '' : 'bg-surface-muted/40'}`}
                >
                  <Link
                    href={href('week', day)}
                    className={`self-start rounded px-1 text-xs tabular-nums hover:underline ${
                      day === today ? 'bg-fg font-semibold text-surface' : inMonth ? 'text-fg' : 'text-fg-subtle'
                    }`}
                  >
                    {Number(day.slice(8))}
                  </Link>
                  {list.slice(0, MONTH_CELL_MAX).map((it) => (
                    <Item key={`${it.kind}-${it.id}`} it={it} compact />
                  ))}
                  {list.length > MONTH_CELL_MAX && (
                    <Link href={href('week', day)} className="px-1 text-xs text-fg-muted hover:underline">
                      {t('calendar.more', { n: list.length - MONTH_CELL_MAX })}
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-7">
          {weeks[0]!.map((day, i) => {
            const list = byDay.get(day) ?? [];
            return (
              <section key={day} className="flex flex-col gap-1.5 rounded-lg border bg-surface border-line p-2">
                <h2 className={`text-xs font-medium uppercase ${day === today ? 'text-fg' : 'text-fg-muted'}`}>
                  {weekdayNames[i]} <span className="tabular-nums">{formatDate(day)}</span>
                </h2>
                {list.length === 0 ? (
                  <p className="text-xs text-fg-subtle">—</p>
                ) : (
                  list.map((it) => <Item key={`${it.kind}-${it.id}`} it={it} />)
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Una cosa del calendario: hora (si la tiene), nombre abrible y, en la vista semanal, su contexto. */
function Item({ it, compact = false }: { it: CalendarItem; compact?: boolean }) {
  const name =
    it.kind === 'fiscal'
      ? it.fiscalKind === 'CUSTOM' && it.title
        ? it.title
        : enumLabel(it.fiscalKind ?? 'CUSTOM')
      : it.kind === 'invoice_due'
        ? t('home.agendaInvoice', { number: it.title ?? '' })
        : (it.title ?? t('common.untitled'));
  const cls = `block truncate border-l-4 pl-1.5 text-xs ${KIND_CLS[it.kind]} ${it.done ? 'text-fg-subtle line-through' : ''}`;
  const label = (
    <>
      {it.time && <span className="tabular-nums text-fg-muted">{it.time} </span>}
      {name}
    </>
  );
  const tooltip = [it.time, name, it.context].filter(Boolean).join(' · ');
  const body =
    it.kind === 'event' ? (
      it.href ? (
        <a className={`${cls} hover:underline`} href={it.href} target="_blank" rel="noreferrer noopener" title={tooltip}>
          {label}
        </a>
      ) : (
        <span className={cls} title={tooltip}>{label}</span>
      )
    ) : it.kind === 'task' ? (
      <Link className={`${cls} hover:underline`} href={it.href ?? '#'} title={tooltip}>
        {label}
      </Link>
    ) : (
      <RecordLink
        entity={it.kind === 'fiscal' ? 'fiscal_obligation' : it.kind === 'contract_end' ? 'contract' : 'invoice'}
        id={it.id}
        className={`${cls} hover:underline`}
      >
        {label}
      </RecordLink>
    );
  return (
    <div className="min-w-0">
      {body}
      {!compact && it.context && <span className="block truncate pl-2.5 text-xs text-fg-subtle">{it.context}</span>}
    </div>
  );
}
