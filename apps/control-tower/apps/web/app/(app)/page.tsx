import type { ReactNode } from 'react';
import Link from 'next/link';
import { getDb } from '@ct/db';
import { getHomeDashboard, type FinanceSummary, type AgendaItem, type ProjectWithDerived } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { MetricCard } from '@/components/ui/metric-card';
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
function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5">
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

  return (
    <div className="flex flex-col gap-10">
      <div>
        <h1 className="text-title font-semibold tracking-tight">{t('nav.home')}</h1>
      </div>

      {/* JERARQUÍA (owner 2026-12-27: «no queda claro cuáles son las diferentes secciones»). Tres niveles y sólo tres:
          título de página (h1) → SECCIÓN (h2 grande, con línea debajo: `Section`) → bloque (h3 en negrita, sin
          mayúsculas: `BLOCK_TITLE`) → contenido en texto normal. Antes todos los títulos eran el mismo rótulo gris
          en mayúsculas y la página se leía como una lista plana de trece cosas. */}

      {/* RESUMEN — el dinero primero, porque es lo que no estaba en ninguna parte: cuánto te deben y cuánto debes; y
          las tres cifras que NO tienen su lista en esta página (carga, embudo y bandeja). */}
      <Section title={t('home.sectionSummary')}>
        <MoneyStrip finance={d.finance} pending={d.money.pending} />
        <div className="grid grid-cols-3 gap-3">
          <MetricCard label={t('home.metricOpenTasks')} value={d.snapshot.tasksOpen} href="/tasks" />
          <MetricCard label={t('home.metricOpenOpportunities')} value={d.snapshot.opportunitiesOpen} href="/crm/opportunities" />
          <MetricCard label={t('home.metricInboxPending')} value={d.snapshot.inboxPending} href="/knowledge/inbox" />
        </div>
      </Section>

      {/* COLABORACIONES ACTIVAS (Fase 4, ADR-011): una fila por encargo con lo que hace falta para saber cómo va sin
          entrar en su ficha — cliente, servicio, en qué punto está y cuál es la próxima acción. A todo el ancho porque
          es la «vista general» que pidió la owner, y ya no se repite en la columna de abajo. */}
      <Collaborations rows={d.activeProjects} today={d.today} />

      {/* El bloc de notas rápidas se fue a la barra lateral (owner 2026-12-27): así está a mano en cualquier página. */}

      {/* DOS columnas continuas (no una rejilla por fila): así cada columna fluye con el alto de su contenido y no
          quedan huecos cuando una lista es más larga que la de al lado.
          Izquierda: atención → decisiones → estado del sistema → actividad reciente.
          Derecha (lo que hay que hacer): vencidas → hoy → próximos 30 días → eventos del día. */}
      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-2">
        {/* Columna izquierda */}
        <Section title={t('home.sectionFollowUp')}>
          {/* Attention Required */}
          <section className="flex flex-col gap-3">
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
                        a.severity === 'high'
                          ? 'border-danger-border'
                          : 'border-warning-border'
                      }`}
                    >
                      <span aria-hidden>{a.severity === 'high' ? '■' : '◐'}</span>
                      {/* El texto se compone AQUÍ (F-40): la capa de aplicación manda el código del aviso y sus
                          datos, no la frase. Un `kind` nuevo sin clave en el diccionario se ve como su propio código
                          en vez de desaparecer, y hay un test que lo caza. */}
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
              <EmptyState title={t('home.decisionsInReviewEmpty')} hint={t('home.decisionsInReviewHint')} />
            ) : (
              <ul className="flex flex-col gap-2">
                {d.decisionsInReview.map((dec) => (
                  <li key={dec.id} className="flex items-center justify-between gap-3 rounded-lg border bg-surface border-line px-3 py-2 text-sm">
                    {/* `decision` es panel-only en el registro: su ficha ES el panel lateral, así que se entra con
                        `RecordLink` (abre el drawer sobre Home) en vez de navegar a una página que no existe. */}
                    <RecordLink entity="decision" id={dec.id} className="min-w-0 truncate hover:underline">
                      {dec.title}
                    </RecordLink>
                    <StatusBadge status={dec.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Estado del sistema en UNA línea: es una señal de salud, no un panel. Deja de ocupar cuatro cajas y sigue
              llevando a donde se mira/arregla cada cosa. Si algo va mal, el punto se pone en rojo y el texto lo dice. */}
          <section className="flex flex-col gap-2">
            <h3 className={BLOCK_TITLE}>{t('home.systemHealth')}</h3>
            <Link
              href="/automation/health"
              className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-surface px-3 py-2 text-sm hover:bg-surface-muted ${
                d.systemHealth.db ? 'border-line' : 'border-danger-border'
              }`}
            >
              <span className={d.systemHealth.db ? 'text-success' : 'text-danger'} aria-hidden>
                ●
              </span>
              <span className="font-medium">{d.systemHealth.db ? t('home.healthOk') : t('home.healthDbDown')}</span>
              {d.systemHealth.dbLatencyMs != null && (
                <span className="text-xs text-fg-muted">{d.systemHealth.dbLatencyMs}ms</span>
              )}
              <span className="text-xs text-fg-muted">
                {t('home.jobsPending')}: {d.systemHealth.jobsPending} · {t('home.outboxPending')}:{' '}
                {d.systemHealth.outboxPending} · {t('home.integrations')}: {d.systemHealth.integrations}
              </span>
            </Link>
          </section>

          {/* Actividad reciente, debajo del estado del sistema (owner 2026-09-27): las dos son «qué ha pasado», no «qué
              tengo que hacer», así que van juntas al final de esta columna y la derecha se queda sólo con el trabajo. */}
          <section className="flex flex-col gap-3">
            <h3 className={BLOCK_TITLE}>{t('home.recentActivity')}</h3>
            {d.recentActivity.length === 0 ? (
              <EmptyState title={t('home.recentActivityEmpty')} />
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {d.recentActivity.map((a, i) => (
                  <li key={i} className="flex items-start justify-between gap-3 border-b border-line-subtle py-1">
                    <span className="min-w-0">
                      <span className="font-medium">{enumLabel(a.action)}</span> {enumLabel(a.entityType)}
                      {/* El nombre es lo que convierte «Actualizó proyecto» en información útil, y ahora además
                          se puede ABRIR (una nota lleva al registro del que habla; un DELETE no lleva a nada). */}
                      <ActivityTarget entry={a} />
                      {a.detail && <span className="text-fg-muted">{` → ${enumLabel(a.detail)}`}</span>}
                    </span>
                    <span className="text-xs text-fg-subtle">
                      {enumLabel(a.actorType)} · {formatDateTime(a.at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </Section>

        {/* Columna derecha */}
        <Section title={t('home.sectionToDo')}>
          {/* Overdue */}
          <section className="flex flex-col gap-3">
            <h3 className={`${BLOCK_TITLE} text-danger`}>{t('home.overdue')}</h3>
            {d.overdue.length === 0 ? (
              <EmptyState title={t('home.overdueEmpty')} />
            ) : (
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
            )}
          </section>

          {/* Today's Work */}
          <section className="flex flex-col gap-3">
            <h3 className={BLOCK_TITLE}>{t('home.todaysWork')}</h3>
            {d.todaysWork.length === 0 ? (
              <EmptyState title={t('home.todaysWorkEmpty')} />
            ) : (
              <ul className="flex flex-col gap-2">
                {d.todaysWork.map((task) => (
                  <li key={task.id} className="flex items-center justify-between gap-3 rounded-lg border bg-surface border-line px-3 py-2 text-sm">
                    <span className="min-w-0">
                      <Link className="hover:underline" href={`/tasks/${task.id}`}>{task.title}</Link>
                      <TaskProject task={task} />
                    </span>
                    <span className="shrink-0 text-xs text-fg-muted">{formatDate(task.dueDate)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* PRÓXIMOS 30 DÍAS (Fase 4): una sola agenda con todo lo que tiene fecha — tareas, vencimientos fiscales,
              fines de contrato y cobros de facturas —, ordenada por día. Antes eran 7 días y sólo tareas, así que un
              F24 o un contrato que vence no aparecían hasta que ya era tarde. Al final, cuántas tareas no tienen fecha. */}
          <section className="flex flex-col gap-3">
            <h3 className={BLOCK_TITLE}>{t('home.upcoming', { n: d.horizonDays })}</h3>
            {d.agenda.length === 0 ? (
              <EmptyState title={t('home.upcomingEmpty', { n: d.horizonDays })} />
            ) : (
              <ul className="flex flex-col gap-2">
                {d.agenda.map((item) => (
                  <AgendaRow key={`${item.kind}-${item.id}`} item={item} />
                ))}
              </ul>
            )}
            {d.tasksNoDue > 0 && (
              <Link className="text-xs text-fg-muted underline-offset-2 hover:underline" href="/tasks">
                {tPlural('home.tasksNoDue', d.tasksNoDue)}
              </Link>
            )}
          </section>

          {/* Today's Events (Google Calendar) */}
          <section className="flex flex-col gap-3">
            <h3 className={BLOCK_TITLE}>{t('home.todaysEvents')}</h3>
            {d.todaysEvents.length === 0 ? (
              <EmptyState title={t('home.todaysEventsEmpty')} />
            ) : (
              <ul className="flex flex-col gap-2">
                {d.todaysEvents.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 rounded-lg border bg-surface border-line px-3 py-2 text-sm">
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
                    <span className="shrink-0 text-xs tabular-nums text-fg-muted">
                      {e.isAllDay ? t('home.allDay') : e.time}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

        </Section>
      </div>
    </div>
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
 * - lo que **te deben** de las facturas (con lo vencido en rojo y su importe),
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
                <Link className="hover:underline" href="/marifer?tab=facturas">
                  <span className="text-fg-muted">{t('home.moneyOutstanding')}: </span>
                  <span className="font-medium tabular-nums">{formatMoney(c?.outstanding ?? 0, currency)}</span>
                  {!!c?.outstandingCount && <span className="text-xs text-fg-subtle"> ({c.outstandingCount})</span>}
                </Link>
                {!!c?.overdueCount && (
                  <Link className="text-danger hover:underline" href="/marifer?tab=facturas">
                    ⚠ {t('home.moneyOverdue')}: <span className="font-medium tabular-nums">{formatMoney(c.overdue, currency)}</span>
                    <span className="text-xs"> ({c.overdueCount})</span>
                  </Link>
                )}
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
                    <ProgressBar value={p.progress} />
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
                  <p className="text-xs text-warning">{t('home.collabNoNextAction')}</p>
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
  return (
    <li className="flex items-center justify-between gap-3 rounded-lg border bg-surface border-line px-3 py-2 text-sm">
      <span className="min-w-0">
        {item.kind !== 'task' && (
          <span className="mr-2 rounded bg-surface-muted px-1.5 py-0.5 text-xs text-fg-muted">{t(`home.agendaKind.${item.kind}` as MessageKey)}</span>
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
      <span className="flex shrink-0 items-baseline gap-2 text-xs text-fg-muted">
        {item.amount != null && item.currencyCode && (
          <span className="tabular-nums text-fg">{formatMoney(item.amount, item.currencyCode)}</span>
        )}
        <span className="tabular-nums">{formatDate(item.date)}</span>
      </span>
    </li>
  );
}
