import type { ReactNode } from 'react';
import Link from 'next/link';
import { getDb } from '@ct/db';
import { getHomeDashboard, type FinanceSummary, type AgendaItem, type ProjectWithDerived } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { StatusBadge } from '@/components/ui/status-badge';
import { HealthBadge } from '@/components/ui/health-badge';
import { ProgressBar } from '@/components/ui/progress-bar';
import { EmptyState } from '@/components/ui/empty-state';
import { RecordLink } from '@/components/ui/record-link';
import { auditEntityTarget } from '@/lib/record-registry';
import { TaskCompleteButton, TaskDueDateControl } from '@/components/projects/forms';
import { enumLabel } from '@/lib/labels';
import { t, tPlural, type MessageKey } from '@/lib/i18n';
import { formatDate, formatDateTime, formatMoney } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

/** Título de BLOQUE (3.er nivel): negrita a tamaño de texto, sin mayúsculas. Debajo de una `Section`. */
const BLOCK_TITLE = 'text-block font-semibold text-fg';

/**
 * SECCIÓN de Inicio (2.º nivel): título grande con una línea debajo que la separa de lo anterior, y una acción
 * opcional a la derecha («Ver todas»). Agrupa bloques; los bloques llevan `BLOCK_TITLE`.
 */
function Section({
  id,
  title,
  action,
  children,
}: {
  id?: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    // `scroll-mt`: al llegar desde un indicador (ancla), el título no queda pegado al borde.
    <section id={id} className="flex scroll-mt-6 flex-col gap-5">
      <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
        <h2 className="text-section font-semibold tracking-tight text-fg">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default async function HomePage() {
  const ctx = await getCurrentContext();
  if (!ctx?.org) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-title font-semibold tracking-tight">{t('nav.home')}</h1>
        <p className="text-warning">{t('home.noOrg')}</p>
      </div>
    );
  }
  const d = await getHomeDashboard(getDb(), ctx.org);
  const tz = d.timezone ?? 'UTC';
  const firstName = ctx.user.name.trim().split(/\s+/)[0] ?? '';
  const outstanding = mainOutstanding(d.finance);
  const systemOk = d.systemHealth.db;

  return (
    <div className="flex flex-col gap-10">
      {/* SALUDO Y FECHA (fase 4 del plan UI/UX). La fecha larga va en la zona de la organización, igual que «hoy». */}
      <header className="flex flex-col gap-1">
        <h1 className="text-title font-semibold tracking-tight">
          {t(greetingKey(tz), { name: firstName })}
        </h1>
        <p className="text-sm text-fg-muted first-letter:uppercase">{longDate(tz)}</p>
      </header>

      {/* CUATRO INDICADORES que se pulsan (fase 4). ⚑ Desvío consciente de F-39: «tareas de hoy», «eventos» y «atención»
          tienen su lista en esta página, y aquí son su **índice**: el número lleva al bloque (ancla) y el bloque ya no
          repite el número en su título. Así la misma cosa sale dos veces —resumen y lista—, no tres como antes de
          F-39. Los cobros pendientes no tienen lista aquí: llevan a MariFer. */}
      <nav aria-label={t('home.indicators')} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicator
          href="#hoy"
          label={t('home.indTodayTasks')}
          value={String(d.todaysWork.length)}
          sub={d.overdue.length > 0 ? tPlural('home.indOverdue', d.overdue.length) : t('home.indNothingOverdue')}
          tone={d.overdue.length > 0 ? 'danger' : undefined}
        />
        <Indicator
          href="#agenda"
          label={t('home.indEvents')}
          value={String(d.todaysEvents.length)}
          sub={nextEventLabel(d.todaysEvents)}
        />
        <Indicator
          href="#atencion"
          label={t('home.indAttention')}
          value={String(d.attention.length)}
          sub={d.attention.length > 0 ? t('home.indAttentionSome') : t('home.indAttentionNone')}
          tone={d.attention.some((a) => a.severity === 'high') ? 'danger' : d.attention.length > 0 ? 'warning' : undefined}
        />
        <Indicator
          href="/marifer?tab=facturas"
          label={t('home.indPendingIncome')}
          value={outstanding ? formatMoney(outstanding.amount, outstanding.currency) : formatMoney(0, 'EUR')}
          sub={
            outstanding && outstanding.count > 0
              ? `${tPlural('home.indInvoices', outstanding.count)}${
                  outstanding.overdueCount > 0 ? ` · ${tPlural('home.indInvoicesOverdue', outstanding.overdueCount)}` : ''
                }`
              : t('home.indNoInvoices')
          }
          tone={outstanding && outstanding.overdueCount > 0 ? 'danger' : undefined}
        />
      </nav>

      {/* LO DE HOY, dentro del primer pantallazo (criterio de la fase 4, a 1512×821): el trabajo a la izquierda (65 %)
          y la agenda a la derecha (35 %). */}
      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]">
        <Section
          id="hoy"
          title={t('home.todaysWork')}
          action={
            <Link className="text-sm text-link underline-offset-2 hover:underline" href="/tasks">
              {t('home.allTasks')}
            </Link>
          }
        >
          {d.overdue.length === 0 && d.todaysWork.length === 0 ? (
            <EmptyState title={t('home.todaysWorkEmpty')} />
          ) : (
            <div className="flex flex-col gap-5">
              {d.overdue.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className={`${BLOCK_TITLE} text-danger`}>{t('home.overdue')}</h3>
                  <ul className="flex flex-col gap-2">
                    {d.overdue.map((task) => (
                      <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-surface border-danger-border px-3 py-2 text-sm">
                        <span className="min-w-0">
                          <Link className="hover:underline" href={`/tasks/${task.id}`}>{task.title}</Link>
                          <span className="ml-2 text-xs text-danger">{formatDate(task.dueDate)}</span>
                          <TaskProject task={task} />
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <TaskCompleteButton id={task.id} />
                          <TaskDueDateControl id={task.id} current={task.dueDate} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {d.todaysWork.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className={BLOCK_TITLE}>{t('common.today')}</h3>
                  <ul className="flex flex-col gap-2">
                    {d.todaysWork.map((task) => (
                      <li key={task.id} className="flex items-center justify-between gap-3 rounded-lg border bg-surface border-line px-3 py-2 text-sm">
                        <span className="min-w-0">
                          <Link className="hover:underline" href={`/tasks/${task.id}`}>{task.title}</Link>
                          <TaskProject task={task} />
                        </span>
                        <TaskCompleteButton id={task.id} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </Section>

        <Section
          id="agenda"
          title={t('home.agenda')}
          action={
            <Link className="text-sm text-link underline-offset-2 hover:underline" href="/calendar">
              {t('home.openCalendar')}
            </Link>
          }
        >
          {/* Eventos de hoy (Google Calendar) primero: es lo que tiene hora. */}
          <section className="flex flex-col gap-2">
            <h3 className={BLOCK_TITLE}>{t('home.todaysEvents')}</h3>
            {d.todaysEvents.length === 0 ? (
              <p className="text-sm text-fg-muted">{t('home.todaysEventsEmpty')}</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {d.todaysEvents.map((e) => (
                  <li key={e.id} className="flex items-baseline gap-3 text-sm">
                    <span className="w-12 shrink-0 text-xs tabular-nums text-fg-muted">
                      {e.isAllDay ? t('home.allDay') : e.time}
                    </span>
                    <span className="min-w-0 truncate">
                      {e.href ? (
                        <a className="hover:underline" href={e.href} target="_blank" rel="noreferrer noopener">
                          {e.title ?? t('common.untitled')}
                        </a>
                      ) : (
                        (e.title ?? t('common.untitled'))
                      )}
                      {e.location && <span className="text-xs text-fg-subtle"> · {e.location}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* PRÓXIMOS 30 DÍAS: tareas, vencimientos fiscales, fines de contrato y cobros, por día. En la columna
              estrecha se enseñan los primeros AGENDA_SHOWN; el resto, en el calendario. */}
          <section className="flex flex-col gap-2">
            <h3 className={BLOCK_TITLE}>{t('home.upcoming', { n: d.horizonDays })}</h3>
            {d.agenda.length === 0 ? (
              <p className="text-sm text-fg-muted">{t('home.upcomingEmpty', { n: d.horizonDays })}</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {d.agenda.slice(0, AGENDA_SHOWN).map((item) => (
                  <AgendaRow key={`${item.kind}-${item.id}`} item={item} />
                ))}
              </ul>
            )}
            {d.agenda.length > AGENDA_SHOWN && (
              <Link className="text-xs text-link underline-offset-2 hover:underline" href="/calendar">
                {tPlural('home.agendaMore', d.agenda.length - AGENDA_SHOWN)}
              </Link>
            )}
            {d.tasksNoDue > 0 && (
              <Link className="text-xs text-fg-muted underline-offset-2 hover:underline" href="/tasks?view=nodate">
                {tPlural('home.tasksNoDue', d.tasksNoDue)}
              </Link>
            )}
          </section>
        </Section>
      </div>

      {/* COLABORACIONES ACTIVAS (ADR-011): cliente, servicio, punto actual y próxima acción de cada encargo. */}
      <Collaborations rows={d.activeProjects} today={d.today} />

      {/* SEGUIMIENTO: lo que no es «de hoy» pero conviene mirar. Izquierda, lo que pide algo (atención, decisiones);
          derecha, el dinero del año y lo que ha pasado (estado del sistema, actividad). */}
      <Section title={t('home.sectionFollowUp')}>
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-2">
          <div className="flex flex-col gap-6">
            <section id="atencion" className="flex scroll-mt-6 flex-col gap-3">
              <h3 className={BLOCK_TITLE}>{t('home.attention')}</h3>
              {d.attention.length === 0 ? (
                <p className="text-sm text-fg-muted">{t('home.attentionEmpty')}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {d.attention.map((a, i) => (
                    <li key={`${a.kind}-${i}`}>
                      <Link
                        href={a.href}
                        className={`flex items-center gap-2 rounded-lg border bg-surface px-3 py-2 text-sm hover:bg-surface-muted/40 ${
                          a.severity === 'high' ? 'border-danger-border' : 'border-warning-border'
                        }`}
                      >
                        <span aria-hidden>{a.severity === 'high' ? '■' : '◐'}</span>
                        {/* El texto se compone AQUÍ (F-40): la capa de aplicación manda el código y sus datos. */}
                        {attentionLabel(a.kind, a.params)}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Decisiones EN REVISIÓN (antes eran «las últimas», que era lectura y no pedía nada). */}
            <section className="flex flex-col gap-3">
              <h3 className={BLOCK_TITLE}>{t('home.decisionsInReview')}</h3>
              {d.decisionsInReview.length === 0 ? (
                <p className="text-sm text-fg-muted">{t('home.decisionsInReviewEmpty')}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {d.decisionsInReview.map((dec) => (
                    <li key={dec.id} className="flex items-center justify-between gap-3 rounded-lg border bg-surface border-line px-3 py-2 text-sm">
                      {/* `decision` es panel-only: su ficha ES el panel lateral. */}
                      <RecordLink entity="decision" id={dec.id} className="min-w-0 truncate hover:underline">
                        {dec.title}
                      </RecordLink>
                      <StatusBadge status={dec.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="flex flex-col gap-6">
            <MoneyStrip finance={d.finance} pending={d.money.pending} />

            {/* Estado del sistema: si todo va bien, UNA línea discreta (fase 4: «contraído cuando todo va bien»); si
                algo falla, la caja con el detalle y en rojo. */}
            {systemOk ? (
              <Link
                href="/automation/health"
                className="inline-flex items-center gap-2 self-start text-sm text-fg-muted hover:text-fg"
              >
                <span className="text-success" aria-hidden>●</span>
                {t('home.healthOk')} · <span className="underline-offset-2 hover:underline">{t('home.systemHealth')}</span>
              </Link>
            ) : (
              <section className="flex flex-col gap-2">
                <h3 className={BLOCK_TITLE}>{t('home.systemHealth')}</h3>
                <Link
                  href="/automation/health"
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-danger-border bg-surface px-3 py-2 text-sm hover:bg-surface-muted"
                >
                  <span className="text-danger" aria-hidden>●</span>
                  <span className="font-medium">{t('home.healthDbDown')}</span>
                  <span className="text-xs text-fg-muted">
                    {t('home.jobsPending')}: {d.systemHealth.jobsPending} · {t('home.outboxPending')}:{' '}
                    {d.systemHealth.outboxPending} · {t('home.integrations')}: {d.systemHealth.integrations}
                  </span>
                </Link>
              </section>
            )}

            {/* Actividad reciente: «qué ha pasado», al final. */}
            <section className="flex flex-col gap-3">
              <h3 className={BLOCK_TITLE}>{t('home.recentActivity')}</h3>
              {d.recentActivity.length === 0 ? (
                <p className="text-sm text-fg-muted">{t('home.recentActivityEmpty')}</p>
              ) : (
                <ul className="flex flex-col gap-1 text-sm">
                  {d.recentActivity.map((a, i) => (
                    <li key={i} className="flex items-start justify-between gap-3 border-b border-line-subtle py-1">
                      <span className="min-w-0">
                        <span className="font-medium">{enumLabel(a.action)}</span> {enumLabel(a.entityType)}
                        <ActivityTarget entry={a} />
                        {a.detail && <span className="text-fg-muted">{` → ${enumLabel(a.detail)}`}</span>}
                      </span>
                      <span className="shrink-0 text-xs text-fg-subtle">
                        {enumLabel(a.actorType)} · {formatDateTime(a.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </Section>
    </div>
  );
}

/** Cuántas entradas de la agenda caben en la columna estrecha; el resto, en el calendario. */
const AGENDA_SHOWN = 8;

/** «Buenos días / Buenas tardes / Buenas noches» según la hora en la zona de la organización. */
function greetingKey(tz: string): MessageKey {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(new Date()));
  return hour >= 6 && hour < 14 ? 'home.greetingMorning' : hour >= 14 && hour < 21 ? 'home.greetingAfternoon' : 'home.greetingEvening';
}

/** «lunes, 29 de diciembre de 2026», en la zona de la organización. */
function longDate(tz: string): string {
  return new Intl.DateTimeFormat('es-ES', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(),
  );
}

/** El primer evento con hora (los de día completo no dicen «a qué hora»). */
function nextEventLabel(events: { time: string | null; isAllDay: boolean; title: string | null }[]): string {
  const timed = events.find((e) => !e.isAllDay && e.time);
  if (timed) return t('home.indFirstEvent', { time: timed.time!, title: timed.title ?? t('common.untitled') });
  return events.length > 0 ? t('home.indAllDayOnly') : t('home.indNoEvents');
}

/** Lo pendiente de cobro en la moneda principal (EUR si la hay): importe, nº de facturas y cuántas vencidas. */
function mainOutstanding(finance: FinanceSummary) {
  const rows = [...finance.byCurrency].sort((a, b) => (a.currencyCode === 'EUR' ? -1 : b.currencyCode === 'EUR' ? 1 : 0));
  const c = rows.find((r) => r.outstandingCount > 0) ?? rows[0];
  if (!c) return null;
  return { amount: c.outstanding, currency: c.currencyCode, count: c.outstandingCount, overdueCount: c.overdueCount };
}

/** Un indicador de arriba: etiqueta, cifra y una línea que la explica. Es un enlace (al bloque o a su sección). */
function Indicator({
  href,
  label,
  value,
  sub,
  tone,
}: {
  href: string;
  label: string;
  value: string;
  sub: string;
  tone?: 'danger' | 'warning';
}) {
  const border = tone === 'danger' ? 'border-danger-border' : tone === 'warning' ? 'border-warning-border' : 'border-line';
  const subTone = tone === 'danger' ? 'text-danger' : tone === 'warning' ? 'text-warning' : 'text-fg-subtle';
  return (
    <Link href={href} className={`flex flex-col gap-0.5 rounded-xl border bg-surface px-4 py-3 hover:bg-surface-muted/40 ${border}`}>
      <span className="text-sm text-fg-muted">{label}</span>
      <span className="text-metric font-semibold tabular-nums">{value}</span>
      <span className={`truncate text-xs ${subTone}`}>{sub}</span>
    </Link>
  );
}

/**
 * Proyecto al que pertenece una tarea de Home, junto a su título. Sin esto, con varios proyectos activos las listas
 * de «Vencidas» y «Trabajo de hoy» no decían de cuál era cada tarea (petición del owner). Una tarea personal o de
 * preventa no tiene proyecto: ahí no se pinta nada, en vez de un «—» que no aporta.
 */
function TaskProject({ task }: { task: { projectId: string | null; projectName: string | null } }) {
  if (!task.projectId || !task.projectName) return null;
  return (
    <>
      {' '}
      <Link
        href={`/projects/${task.projectId}`}
        className="text-xs text-fg-muted underline-offset-2 hover:underline"
      >
        {task.projectName}
      </Link>
    </>
  );
}

/** Caja de «Estado del sistema»: ahora es un enlace, con el mismo aspecto que tenía como `div`. */

/**
 * Nombre del registro de una entrada de «Actividad reciente», **abrible** cuando se puede.
 *
 * `linkTo` lo decide la capa de aplicación (ya con el nombre resuelto): un DELETE no lleva a ningún sitio —el
 * registro ya no existe— y una NOTA lleva al registro del que habla, no a la nota, que no tiene ficha. Aquí sólo
 * se traduce a ruta: panel (`RecordLink`) para lo que está en el registro, página para lo que no (documentos), y
 * texto plano para lo que no se puede abrir (integración, organización, usuario…).
 */
function ActivityTarget({
  entry,
}: {
  entry: {
    entityName: string | null;
    linkTo: { entityType: string; entityId: string; label: string } | null;
  };
}) {
  const link = entry.linkTo;
  if (!link) return entry.entityName ? <span className="text-fg">{` «${entry.entityName}»`}</span> : null;
  const target = auditEntityTarget(link.entityType);
  if (!target) return <span className="text-fg">{` «${link.label}»`}</span>;
  const inner = `«${link.label}»`;
  return (
    <>
      {' '}
      {'rec' in target ? (
        <RecordLink entity={target.rec} id={link.entityId} className="text-fg underline-offset-2 hover:underline">
          {inner}
        </RecordLink>
      ) : (
        <Link href={target.href(link.entityId)} className="text-fg underline-offset-2 hover:underline">
          {inner}
        </Link>
      )}
    </>
  );
}

/** Una fila de totales de dinero (los devuelve `getHomeDashboard` ya agrupados por dirección y moneda). */
interface MoneyTotal {
  direction: string;
  currencyCode: string;
  total: number;
  count: number;
}

/**
 * **Dinero** (MariFer, M49 — ADR-011). Una línea por moneda con lo que importa de un vistazo:
 * - **facturado** en el año,
 * - lo que queda **por apartar** para impuestos (el 30 % de lo facturado menos lo ya pagado en F24/INPS) — la owner
 *   lo pidió así: «necesito ver lo facturado y el 30 % de ese facturado, que es lo que tengo que guardar»,
 * - (lo que **te deben** de las facturas está arriba, en el indicador «Cobros pendientes», desde la fase 4),
 * - y lo que **debes** (gastos pendientes).
 * La regla es la misma función que usa MariFer (`financeSummary`), así que las dos pantallas no pueden discrepar.
 *
 * NO se suman monedas distintas: cada una va en su fila.
 */
function MoneyStrip({ finance, pending }: { finance: FinanceSummary; pending: MoneyTotal[] }) {
  const currencies = [
    ...new Set([...finance.byCurrency.map((c) => c.currencyCode), ...pending.filter((p) => p.direction === 'OUT').map((p) => p.currencyCode)]),
  ].sort((a, b) => (a === 'EUR' ? -1 : b === 'EUR' ? 1 : a.localeCompare(b)));

  return (
    <section className="flex flex-col gap-2">
      <h3 className={BLOCK_TITLE}>{t('home.moneyTitle')}</h3>
      {currencies.length === 0 ? (
        <Link href="/marifer" className="rounded-lg border bg-surface border-line px-3 py-2 text-sm text-fg-muted hover:bg-surface-muted">
          {t('home.moneyEmpty')}
        </Link>
      ) : (
        <div className="flex flex-col gap-2">
          {currencies.map((currency) => {
            const c = finance.byCurrency.find((r) => r.currencyCode === currency);
            const out = pending.find((r) => r.currencyCode === currency && r.direction === 'OUT');
            return (
              <div key={currency} className="flex flex-wrap items-baseline gap-x-6 gap-y-1 rounded-lg border bg-surface border-line px-3 py-2 text-sm">
                <Link className="hover:underline" href="/marifer">
                  <span className="text-fg-muted">{t('home.moneyInvoiced', { year: String(finance.year) })}: </span>
                  <span className="font-medium tabular-nums">{formatMoney(c?.invoiced ?? 0, currency)}</span>
                </Link>
                {!!c && c.toSetAside > 0 && (
                  <Link className="hover:underline" href="/marifer" title={t('marifer.reserveHint', { pct: finance.pct })}>
                    <span className="text-fg-muted">{t('home.moneyToSetAside')} ({finance.pct}%): </span>
                    <span className="font-medium tabular-nums text-warning">{formatMoney(c.toSetAside, currency)}</span>
                  </Link>
                )}
                {/* Lo pendiente de cobro (y lo vencido) ya no va aquí: es el indicador «Cobros pendientes» de arriba. */}
                {!!out?.count && (
                  <Link className="hover:underline" href="/marifer?tab=movimientos">
                    <span className="text-fg-muted">{t('home.moneyYouOwe')}: </span>
                    <span className="font-medium tabular-nums">{formatMoney(out.total, currency)}</span>
                    <span className="text-xs text-fg-subtle"> ({out.count})</span>
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/**
 * Texto de un aviso de «Requiere atención» a partir de su código y sus datos (F-40). La capa de aplicación ya no
 * escribe frases: manda `kind` + `params`, y el diccionario decide cómo se lee. Un código sin clave se muestra tal
 * cual —feo pero visible— en vez de dejar el aviso en blanco.
 */
function attentionLabel(kind: string, params?: Record<string, string | number>): string {
  // Un vencimiento fiscal se nombra por su tipo (o por el nombre que le diste, si lo añadiste a mano), y su fecha se
  // formatea aquí: las dos cosas son de la vista, no de la consulta (F-40).
  if (typeof params?.fiscalKind === 'string') {
    params = {
      ...params,
      name: params.fiscalKind === 'CUSTOM' && params.name ? params.name : enumLabel(params.fiscalKind),
      date: formatDate(String(params.date ?? '')),
    };
  }
  const n = typeof params?.n === 'number' ? params.n : null;
  const key = (n !== null ? `attention.${kind}.${n === 1 ? 'one' : 'other'}` : `attention.${kind}`) as MessageKey;
  const vars = params ? Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) : undefined;
  const label = t(key, vars);
  return label === key ? kind : label;
}

/**
 * Colaboraciones activas (Fase 4, ADR-011). Por cada encargo: cliente · servicio, el **punto actual** (con la fecha
 * en que se escribió, para saber si está al día) y la **próxima acción** con su fecha, en rojo si ya pasó. Una
 * colaboración sin próxima acción lo dice: un encargo vivo sin siguiente paso es justo lo que se olvida.
 */
function Collaborations({ rows, today }: { rows: ProjectWithDerived[]; today: string }) {
  return (
    <Section
      title={t('home.activeProjects')}
      action={
        <Link className="text-sm text-link underline-offset-2 hover:underline" href="/projects">
          {t('home.collabAll')}
        </Link>
      }
    >
      {rows.length === 0 ? (
        <EmptyState title={t('home.activeProjectsEmpty')} hint={t('home.activeProjectsEmptyHint')} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((p) => {
            const late = p.nextActionDate != null && p.nextActionDate < today;
            const who = [p.clientName, p.serviceName].filter(Boolean).join(' · ');
            return (
              <li key={p.id} className="flex flex-col gap-1.5 rounded-lg border bg-surface border-line px-3 py-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <Link className="min-w-0 truncate font-medium underline-offset-2 hover:underline" href={`/projects/${p.id}`}>
                    {p.name}
                  </Link>
                  <span className="flex shrink-0 items-center gap-2">
                    {p.status !== 'ACTIVE' && <StatusBadge status={p.status} />}
                    {p.health === 'AT_RISK' && <HealthBadge health={p.health} />}
                    {/* Sin tareas, «0 %» parecía «no ha avanzado»; en realidad es que no hay nada planificado. */}
                    {p.taskTotal > 0 ? (
                      <ProgressBar value={p.progress} />
                    ) : (
                      <span className="text-xs text-fg-subtle">{t('home.collabNoPlan')}</span>
                    )}
                  </span>
                </div>
                {who && <span className="text-xs text-fg-muted">{who}</span>}
                {p.statusSummary && (
                  <p className="line-clamp-2 text-fg-muted">
                    {p.statusSummary}
                    {p.statusSummaryAt && (
                      <span className="text-xs text-fg-subtle"> · {formatDate(p.statusSummaryAt)}</span>
                    )}
                  </p>
                )}
                {p.nextAction ? (
                  <p className={late ? 'text-danger' : ''}>
                    <span className="text-fg-muted">→ </span>
                    {p.nextAction}
                    {p.nextActionDate && (
                      <span className={`text-xs ${late ? 'font-medium' : 'text-fg-subtle'}`}> · {formatDate(p.nextActionDate)}</span>
                    )}
                  </p>
                ) : (
                  // El encargo vivo sin siguiente paso es justo lo que se olvida: se define desde aquí, con el
                  // panel abierto y el cursor ya en el campo (dos gestos: pulsar y escribir).
                  <RecordLink
                    entity="project"
                    id={p.id}
                    focus="nextAction"
                    className="self-start text-xs font-medium text-warning underline-offset-2 hover:underline"
                  >
                    {t('home.collabDefineNext')}
                  </RecordLink>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

/** Una línea de la agenda de 30 días: fecha · qué es · nombre (abrible) · contexto e importe. */
function AgendaRow({ item }: { item: AgendaItem }) {
  const name =
    item.kind === 'fiscal'
      ? item.fiscalKind === 'CUSTOM' && item.title
        ? item.title
        : enumLabel(item.fiscalKind ?? 'CUSTOM')
      : item.kind === 'invoice_due'
        ? t('home.agendaInvoice', { number: item.title ?? '' })
        : (item.title ?? t('common.untitled'));
  const link =
    item.kind === 'task' ? (
      <Link className="hover:underline" href={`/tasks/${item.id}`}>{name}</Link>
    ) : (
      <RecordLink
        entity={item.kind === 'fiscal' ? 'fiscal_obligation' : item.kind === 'contract_end' ? 'contract' : 'invoice'}
        id={item.id}
        className="hover:underline"
      >
        {name}
      </RecordLink>
    );
  // Compacta (fase 4): vive en la columna estrecha, así que es una línea sin caja, con la fecha delante.
  return (
    <li className="flex items-baseline gap-3 text-sm">
      <span className="w-12 shrink-0 text-xs tabular-nums text-fg-muted">{formatDayMonth(item.date)}</span>
      <span className="min-w-0 flex-1 truncate">
        {item.kind !== 'task' && (
          <span className="mr-1.5 rounded bg-surface-muted px-1.5 py-0.5 text-xs text-fg-muted">
            {t(`home.agendaKind.${item.kind}` as MessageKey)}
          </span>
        )}
        {link}
        {item.context &&
          (item.kind === 'task' && item.contextId ? (
            <Link className="ml-1 text-xs text-fg-muted underline-offset-2 hover:underline" href={`/projects/${item.contextId}`}>
              {item.context}
            </Link>
          ) : (
            <span className="ml-1 text-xs text-fg-muted">{item.context}</span>
          ))}
      </span>
      {item.amount != null && item.currencyCode && (
        <span className="shrink-0 text-xs tabular-nums text-fg">{formatMoney(item.amount, item.currencyCode)}</span>
      )}
    </li>
  );
}

/** «29/12» de una fecha `YYYY-MM-DD`: en la agenda de 30 días el año sobra. */
function formatDayMonth(iso: string): string {
  return formatDate(iso).slice(0, 5);
}
