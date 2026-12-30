import { and, eq, gte, inArray, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm';
import type { Database } from '@ct/db';
import { calendarEvents, tasks, fiscalObligations, contracts, clients, projects, organizations } from '@ct/db/schema';
import { orgEq, type OrgContext } from '../auth/index';
import { listInvoices } from '../finance/index';
import { CALENDAR_WINDOW, zonedWindowRange } from '../integrations/sync-calendar';

/**
 * **Vista Calendario** (Fase 5 del plan 2027, ADR-011). Una proyección: junta en un rango de días todo lo que tiene
 * fecha —eventos de Google Calendar (caché `calendar_events`), tareas, vencimientos fiscales, fines de contrato y
 * cobros de facturas— con un `date` local (`YYYY-MM-DD` en la zona de la organización) para que la vista sólo tenga
 * que repartirlo por días. Como Inicio (F-40), devuelve **datos y códigos, no texto**.
 */
export type CalendarItemKind = 'event' | 'task' | 'fiscal' | 'contract_end' | 'invoice_due';

export interface CalendarItem {
  kind: CalendarItemKind;
  id: string;
  /** Día local, `YYYY-MM-DD`. */
  date: string;
  /** Hora local `HH:mm` de un evento con hora; `null` en lo que es de día entero. */
  time: string | null;
  /** Hora local de fin de un evento con hora (la cuadrícula horaria la usa para el alto). */
  endTime: string | null;
  title: string | null;
  /** Vencimiento de plantilla: la vista lo nombra por su tipo. */
  fiscalKind?: string;
  /** Hecho / pagado / cerrado: la vista lo pinta tachado o atenuado, sin esconderlo. */
  done: boolean;
  /** Cliente de un contrato o factura; colaboración de una tarea. */
  context: string | null;
  href: string | null;
}

export interface CalendarRange {
  items: CalendarItem[];
  today: string;
  /** Hasta dónde llega la caché de Google: más allá, los eventos no están (no es que no haya). */
  eventsWindow: { from: string; to: string };
}

const DONE_TASK = ['DONE', 'CANCELLED'];
/** Orden dentro de un día: primero lo que pide algo de ti (pagar, cobrar, renovar, hacer), luego los eventos. */
const KIND_ORDER: Record<CalendarItemKind, number> = { fiscal: 0, invoice_due: 1, contract_end: 2, task: 3, event: 4 };

/**
 * Días (`YYYY-MM-DD`) que cubre un evento de día completo dentro de `[from, to]`. `end` es exclusivo, como lo da
 * Google; sin él, el evento dura un día. Pura.
 */
export function allDayDays(start: string | null, end: string | null, from: string, to: string): string[] {
  if (!start) return [];
  const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const last = Math.min(day(end ?? iso(day(start) + 86_400_000)) - 86_400_000, day(to));
  const out: string[] = [];
  for (let d = Math.max(day(start), day(from)); d <= last; d += 86_400_000) out.push(iso(d));
  return out;
}

/** Eventos y fechas de CT en `[from, to]` (días locales, ambos incluidos). */
export async function listCalendarRange(db: Database, ctx: OrgContext, from: string, to: string): Promise<CalendarRange> {
  const [orgRow] = await db
    .select({ settings: organizations.settings })
    .from(organizations)
    .where(eq(organizations.id, ctx.organizationId));
  const tz = (orgRow?.settings as { timezone?: string } | null)?.timezone || 'UTC';
  const now = new Date();
  const win = zonedWindowRange(now, tz, CALENDAR_WINDOW.pastDays, CALENDAR_WINDOW.futureDays);
  // El rango pedido, como instantes UTC (para los eventos con hora). `to` es inclusivo: se pide hasta el día siguiente.
  const range = (() => {
    const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
    const r = zonedWindowRange(new Date(`${from}T12:00:00Z`), tz, 0, days(from, to));
    return { start: r.start, end: r.end };
  })();
  const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeFmt = new Intl.DateTimeFormat('es-ES', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false });

  const [events, taskRows, fiscalRows, contractRows, invoiceRows] = await Promise.all([
    db
      .select()
      .from(calendarEvents)
      .where(
        and(
          orgEq(calendarEvents.organizationId, ctx),
          or(
            and(eq(calendarEvents.isAllDay, false), gte(calendarEvents.startAt, range.start), lt(calendarEvents.startAt, range.end)),
            // Día completo por SOLAPE con el rango (F-49 #5): unas vacaciones del 28/12 al 3/1 también salen en enero.
            // El fin es exclusivo; sin fin (filas de antes de M56), dura un día.
            and(
              eq(calendarEvents.isAllDay, true),
              lte(calendarEvents.startDate, to),
              sql`coalesce(${calendarEvents.endDate}, ${calendarEvents.startDate} + 1) > ${from}`,
            ),
          ),
        ),
      )
      .limit(1000),
    db
      .select({ id: tasks.id, title: tasks.title, status: tasks.status, dueDate: tasks.dueDate, projectId: tasks.projectId, projectName: projects.name })
      .from(tasks)
      .leftJoin(projects, eq(projects.id, tasks.projectId))
      .where(and(orgEq(tasks.organizationId, ctx), isNull(tasks.archivedAt), isNotNull(tasks.dueDate), gte(tasks.dueDate, from), lte(tasks.dueDate, to)))
      .limit(500),
    db
      .select()
      .from(fiscalObligations)
      .where(and(orgEq(fiscalObligations.organizationId, ctx), isNull(fiscalObligations.archivedAt), gte(fiscalObligations.dueDate, from), lte(fiscalObligations.dueDate, to))),
    db
      .select({ id: contracts.id, title: contracts.title, status: contracts.status, endDate: contracts.endDate, clientName: clients.name })
      .from(contracts)
      .leftJoin(clients, eq(clients.id, contracts.clientId))
      .where(
        and(
          orgEq(contracts.organizationId, ctx),
          isNull(contracts.archivedAt),
          inArray(contracts.status, ['ACTIVE', 'SIGNED', 'EXPIRED']),
          gte(contracts.endDate, from),
          lte(contracts.endDate, to),
        ),
      ),
    listInvoices(db, ctx, {}),
  ]);

  const items: CalendarItem[] = [
    ...events.flatMap((e): CalendarItem[] => {
      const base = {
        kind: 'event' as const,
        title: e.title,
        done: e.status === 'cancelled',
        context: e.location ?? null,
        href: e.htmlLink ?? null,
      };
      if (!e.isAllDay && e.startAt) {
        return [
          { ...base, id: e.id, date: dayFmt.format(e.startAt), time: timeFmt.format(e.startAt), endTime: e.endAt ? timeFmt.format(e.endAt) : null },
        ];
      }
      // Día completo: una entrada por cada día que cubre dentro del rango. El id lleva el día para que la vista no
      // repita claves (un evento no abre ficha de CT: el id no se usa para nada más).
      return allDayDays(e.startDate, e.endDate, from, to).map((date) => ({ ...base, id: `${e.id}:${date}`, date, time: null, endTime: null }));
    }),
    ...taskRows.map((tk): CalendarItem => ({
      kind: 'task',
      id: tk.id,
      date: tk.dueDate!,
      time: null,
      endTime: null,
      title: tk.title,
      done: DONE_TASK.includes(tk.status),
      context: tk.projectName ?? null,
      href: `/tasks/${tk.id}`,
    })),
    ...fiscalRows.map((o): CalendarItem => ({
      kind: 'fiscal',
      id: o.id,
      date: o.dueDate,
      time: null,
      endTime: null,
      title: o.label,
      fiscalKind: o.kind,
      done: o.status === 'PAID',
      context: null,
      href: null,
    })),
    ...contractRows.map((c): CalendarItem => ({
      kind: 'contract_end',
      id: c.id,
      date: c.endDate!,
      time: null,
      endTime: null,
      title: c.title,
      done: c.status === 'EXPIRED',
      context: c.clientName,
      href: null,
    })),
    ...invoiceRows
      .filter((i) => i.status === 'ISSUED' && i.dueDate != null && i.dueDate >= from && i.dueDate <= to)
      .map((i): CalendarItem => ({
        kind: 'invoice_due',
        id: i.id,
        date: i.dueDate!,
        time: null,
      endTime: null,
        title: i.number,
        done: i.outstanding <= 0.005,
        context: i.clientName,
        href: null,
      })),
  ]
    .filter((i) => i.date >= from && i.date <= to)
    // Por día; dentro del día, lo de día entero (por `KIND_ORDER`, y por título para que sea estable) y después los
    // eventos con hora, por hora.
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.time ?? '').localeCompare(b.time ?? '') ||
        KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
        (a.title ?? '').localeCompare(b.title ?? ''),
    );

  const winTo = new Date(win.end.getTime() - 1);
  return {
    items,
    today: win.today,
    eventsWindow: { from: dayFmt.format(win.start), to: dayFmt.format(winTo) },
  };
}
