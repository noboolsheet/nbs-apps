import { notFound } from 'next/navigation';
import { getDb } from '@ct/db';
import {
  getProjectDetail,
  listDocuments,
  listDecisions,
  listResourcesByProject,
  listProjectAssets,
  listAssets,
  listInvoices,
  getOrganization,
} from '@ct/application';
import { InvoiceTable } from '@/components/finance/tables';
import { isAppError } from '@ct/shared';
import { getCurrentContext } from '@/lib/auth-context';
import { StatusBadge } from '@/components/ui/status-badge';
import { HealthBadge } from '@/components/ui/health-badge';
import { ProgressBar } from '@/components/ui/progress-bar';
import { EmptyState } from '@/components/ui/empty-state';
import { Tabs } from '@/components/ui/tabs';
import { type Column } from '@/components/ui/entity-table';
import { RecordTable } from '@/components/ui/record-table';
import { DescriptionList } from '@/components/ui/description-list';
import { ResourceList } from '@/components/resources/resource-list';
import { ProjectAssets } from '@/components/projects/project-assets';
import {
  ProjectStatusControl,
  TaskStatusControl,
  DeliverableStatusControl,
  PhaseActions,
} from '@/components/projects/forms';
import { DecisionStatusControl, CreateDocumentForm } from '@/components/knowledge/forms';
import { ContextNewButton } from '@/components/ui/context-new-button';
import { RecordLink } from '@/components/ui/record-link';
import { SourceBadge } from '@/components/ui/source-badge';
import { ExternalSourceLink } from '@/components/ui/external-source-link';
import { enumLabel } from '@/lib/labels';
import { t, type MessageKey } from '@/lib/i18n';
import Link from 'next/link';
import { formatDate, formatDateTime, formatMoney } from '@/lib/i18n/format';
import { Card } from '@/components/ui/card';
import { RecordNotes } from '@/components/ui/record-notes';
import { RecordHistory } from '@/components/ui/record-history';
import { RECORDS } from '@/lib/record-registry';
import { projectDates } from '@/lib/project-dates';

export const dynamic = 'force-dynamic';

/** Pestañas de la ficha (fase 5 del plan UI/UX), en el orden en que se pintan. `?tab=` abre una concreta. */
const PROJECT_TABS = ['resumen', 'tareas', 'calendario', 'documentos', 'recursos', 'finanzas', 'notas', 'actividad'] as const;

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const tabParam = (await searchParams).tab;
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;

  let detail: Awaited<ReturnType<typeof getProjectDetail>>;
  try {
    detail = await getProjectDetail(getDb(), ctx.org, id);
  } catch (e) {
    if (isAppError(e) && e.kind === 'NOT_FOUND') notFound();
    throw e;
  }
  const { project, phases, tasks, deliverables, contract } = detail;
  // Fase(s) EN CURSO = las que están en ACTIVE. Sustituye a `project.currentPhaseId`, retirado el 2026-09-27: el
  // estado de la fase es la única fuente, y pueden solaparse dos (diseño y desarrollo a la vez) sin mentir.
  const activePhases = phases.filter((p) => p.status === 'ACTIVE');
  const db = getDb();
  const [documents, decisions, projectResources, linkedAssets, assetCatalog, projectInvoices, org] = await Promise.all([
    listDocuments(db, ctx.org, { projectId: project.id }),
    listDecisions(db, ctx.org, { projectId: project.id }),
    listResourcesByProject(db, ctx.org, project.id),
    listProjectAssets(db, ctx.org, project.id), // A-3 (ADR-007): reutilizables enlazados
    listAssets(db, ctx.org), // catálogo de la org, para el selector de enlace
    listInvoices(db, ctx.org, { projectId: project.id }), // M49: lo facturado y cobrado de esta colaboración
    getOrganization(db, ctx.org),
  ]);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: org.settings.timezone || 'UTC' }).format(new Date());
  // Facturado / cobrado / pendiente por moneda (sin las anuladas). Junto a lo acordado, dice cuánto queda por facturar.
  const money = new Map<string, { invoiced: number; paid: number; outstanding: number }>();
  for (const inv of projectInvoices) {
    if (inv.status === 'CANCELLED') continue;
    const m = money.get(inv.currencyCode) ?? { invoiced: 0, paid: 0, outstanding: 0 };
    m.invoiced += Number(inv.total);
    m.paid += inv.paid;
    m.outstanding += inv.outstanding;
    money.set(inv.currencyCode, m);
  }
  // Proyecto cerrado = congelado: estado no editable, y sus tareas de solo lectura (estado + fecha).
  const closed = project.status === 'CLOSED';
  const fmtDate = (d: string | null | undefined) => (d ? formatDate(d) : '—');

  const taskCols: Column<(typeof tasks)[number]>[] = [
    {
      header: t('entity.task'),
      cell: (task) => (
        <RecordLink entity="task" id={task.id} className="font-medium underline-offset-2 hover:underline">{task.title}</RecordLink>
      ),
    },
    {
      header: t('field.priority'),
      className: 'w-24',
      value: (task) => enumLabel(task.priority),
      facet: true,
      cell: (task) => enumLabel(task.priority),
    },
    {
      header: t('field.status'),
      className: 'w-40',
      value: (task) => enumLabel(task.status),
      facet: true,
      cell: (task) => (closed ? <StatusBadge status={task.status} /> : <TaskStatusControl id={task.id} current={task.status} />),
    },
    {
      header: t('field.dueDate'),
      className: 'w-32',
      value: (task) => task.dueDate,
      cell: (task) => <span className="text-xs text-fg-muted">{fmtDate(task.dueDate)}</span>,
    },
  ];
  const delivCols: Column<(typeof deliverables)[number]>[] = [
    {
      header: t('entity.deliverable'),
      cell: (d) => (
        <RecordLink entity="deliverable" id={d.id} className="font-medium underline-offset-2 hover:underline">{d.name}</RecordLink>
      ),
    },
    { header: t('field.status'), cell: (d) => <DeliverableStatusControl id={d.id} current={d.status} /> },
    // El enlace del entregable (lo entregado: el documento, el repo, el despliegue). Sólo se pinta si lo tiene:
    // una columna llena de «—» no informa de nada.
    {
      header: t('deliverables.externalLinkLabel'),
      className: 'w-28',
      cell: (d) =>
        d.externalUrl ? (
          <ExternalSourceLink url={d.externalUrl} label={t('common.open')} />
        ) : (
          <span className="text-fg-subtle">—</span>
        ),
    },
  ];
  const phaseCols: Column<(typeof phases)[number]>[] = [
    {
      header: t('entity.project_phase'),
      value: (ph) => ph.name,
      cell: (ph) => (
        <RecordLink entity="project_phase" id={ph.id} className="underline-offset-2 hover:underline">
          {ph.name}
        </RecordLink>
      ),
    },
    { header: t('field.status'), value: (ph) => enumLabel(ph.status), className: 'w-36', cell: (ph) => <StatusBadge status={ph.status} /> },
    { header: t('common.actions'), className: 'w-24', cell: (ph) => <PhaseActions phaseId={ph.id} frozen={closed} /> },
  ];

  const dates = projectDates({ project, tasks, invoices: projectInvoices, contract, today });
  const tabIndex = Math.max(0, PROJECT_TABS.indexOf((tabParam ?? '') as (typeof PROJECT_TABS)[number]));
  const sub = (title: string, action: React.ReactNode, children: React.ReactNode) => (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-block font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-title font-semibold tracking-tight">{project.name}</h1>
        {/* Junto al nombre sólo lo que avisa de algo (owner 2026-12-30): «Activo», «Saludable» y «Sin planificación»
            son lo normal y no dicen nada nuevo; el estado y la salud siguen en Resumen. Si se sale de lo normal
            (bloqueada, en riesgo, cerrada…), la etiqueta vuelve. */}
        {project.status !== 'ACTIVE' && <StatusBadge status={project.status} />}
        {project.health !== 'ON_TRACK' && <HealthBadge health={project.health} />}
        {project.taskTotal > 0 && <ProgressBar value={project.progress} />}
        <RecordLink entity="project" id={project.id} className="ml-auto rounded-lg border bg-surface border-line px-3 py-1.5 text-sm text-fg-muted hover:bg-surface-muted">
          {t('common.edit')}
        </RecordLink>
      </div>

      {/* ADR-011 — lo que hay que saber de la colaboración de un vistazo, antes de las pestañas. Se edita en el panel;
          la próxima acción, con un enlace que abre el panel con el cursor en su campo (fase 5: ≤2 interacciones). */}
      <section aria-label={t('projects.engagement')} className="grid gap-3 md:grid-cols-3">
        <Card className="p-4">
          <h2 className="text-sm font-semibold">{t('projects.nextAction')}</h2>
          {project.nextAction || project.nextActionDate ? (
            <p className={`mt-2 text-sm ${project.nextActionDate && project.nextActionDate < today ? 'text-danger' : ''}`}>
              {project.nextAction ?? '—'}
              {project.nextActionDate ? <span className="ml-2 text-xs text-fg-muted">{formatDate(project.nextActionDate)}</span> : null}
            </p>
          ) : (
            <p className="mt-2 text-sm text-fg-muted">{t('projects.nextActionEmpty')}</p>
          )}
          <RecordLink entity="project" id={project.id} focus="nextAction" className="mt-2 inline-block text-xs font-medium text-link underline-offset-2 hover:underline">
            {project.nextAction ? t('projects.nextActionChange') : t('home.collabDefineNext')}
          </RecordLink>
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-semibold">{t('projects.statusSummary')}</h2>
          {project.statusSummary ? (
            <>
              <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm">{project.statusSummary}</p>
              {project.statusSummaryAt ? (
                <p className="mt-1 text-xs text-fg-muted">{t('projects.statusSummaryAt', { fecha: formatDateTime(project.statusSummaryAt) })}</p>
              ) : null}
            </>
          ) : (
            <p className="mt-2 text-sm text-fg-muted">{t('projects.statusSummaryEmpty')}</p>
          )}
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-semibold">{t('projects.objectives')}</h2>
          <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm">
            {project.objectives ?? <span className="text-fg-muted">{t('projects.objectivesEmpty')}</span>}
          </p>
        </Card>
      </section>

      <Tabs
        urlParam="tab"
        defaultIndex={tabIndex}
        tabs={[
          {
            key: 'resumen',
            label: t('common.summary'),
            // Un dato por línea (`DescriptionList`): antes iban encadenados con «·» y salían líneas larguísimas.
            content: (
              <DescriptionList
                items={[
                  {
                    label: t('field.status'),
                    value: closed ? (
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <StatusBadge status={project.status} />
                        <span className="text-xs text-fg-subtle">{t('projects.closedNotice')}</span>
                      </span>
                    ) : (
                      <ProjectStatusControl id={project.id} current={project.status} />
                    ),
                  },
                  { label: t('field.projectService'), value: project.serviceName },
                  {
                    label: t('projects.contract'),
                    value: contract ? (
                      <span className="inline-flex items-center gap-2">
                        <RecordLink entity="contract" id={contract.id} className="underline-offset-2 hover:underline">{contract.title}</RecordLink>
                        <StatusBadge status={contract.status} />
                      </span>
                    ) : null,
                  },
                  { label: t('field.projectScope'), value: enumLabel(project.type) },
                  { label: t('projects.colRelated'), value: project.clientName ?? project.contactName ?? null },
                  // La salud es derivada, así que el MOTIVO también: «En riesgo» a secas no dice qué mirar.
                  ...(project.healthReason
                    ? [
                        {
                          label: t('health.reasonLabel'),
                          value: (
                            <span className="inline-flex flex-wrap items-center gap-2">
                              <HealthBadge health={project.health} />
                              <span className="text-fg">
                                {project.healthReason === 'TARGET_DATE_PASSED'
                                  ? t('health.reasonTargetDatePassed', { fecha: formatDate(project.healthTargetDate) })
                                  : project.healthReason === 'STATUS_BLOCKED'
                                    ? t('health.reasonStatusBlocked')
                                    : t('health.reasonStatusWaiting')}
                              </span>
                            </span>
                          ),
                        },
                      ]
                    : []),
                  { label: t('projects.activePhases'), value: activePhases.map((p) => p.name).join(' · ') || null },
                  { label: t('projects.tasks'), value: `${project.taskDone}/${project.taskTotal}` },
                  { label: t('field.startDate'), value: project.startDate ? formatDate(project.startDate) : null },
                  { label: t('projects.targetDate'), value: formatDate(project.targetDate) },
                  { label: t('field.description'), value: project.description },
                ]}
              />
            ),
          },
          {
            // Tareas, con sus fases y entregables: es «el trabajo» de la colaboración, en una sola pestaña.
            key: 'tareas',
            label: `${t('projects.tasks')} (${tasks.length})`,
            content: (
              <div className="flex flex-col gap-8">
                {sub(
                  t('projects.tasks'),
                  !closed && <ContextNewButton entity="task" ctxKey="project" parentId={project.id} label={t('projects.newTask')} />,
                  tasks.length === 0 ? (
                    <EmptyState title={t('projects.tasksEmpty')} hint={t('projects.tasksEmptyHint')} />
                  ) : (
                    <RecordTable
                      columns={taskCols}
                      rows={tasks}
                      getKey={(task) => task.id}
                      selectable
                      archive={{ entityType: 'task' }}
                      remove={{ entityType: 'task' }}
                    />
                  ),
                )}
                {sub(
                  `${t('projects.phases')} (${phases.length})`,
                  !closed && <ContextNewButton entity="project_phase" ctxKey="project" parentId={project.id} label={t('projects.newPhase')} />,
                  phases.length === 0 ? (
                    <EmptyState title={t('projects.phasesEmpty')} hint={t('projects.phasesEmptyHint')} />
                  ) : (
                    <RecordTable columns={phaseCols} rows={phases} getKey={(ph) => ph.id} reorder={{ entityType: 'project_phase' }} />
                  ),
                )}
                {sub(
                  `${t('projects.deliverables')} (${deliverables.length})`,
                  <ContextNewButton entity="deliverable" ctxKey="project" parentId={project.id} label={t('projects.newDeliverable')} />,
                  deliverables.length === 0 ? (
                    <EmptyState title={t('projects.deliverablesEmpty')} />
                  ) : (
                    <RecordTable
                      columns={delivCols}
                      rows={deliverables}
                      getKey={(d) => d.id}
                      selectable
                      archive={{ entityType: 'deliverable' }}
                      reorder={{ entityType: 'deliverable' }}
                    />
                  ),
                )}
              </div>
            ),
          },
          {
            // Lo que tiene fecha en esta colaboración: inicio y objetivo, próxima acción, tareas, cobros y fin del
            // contrato. Primero lo que viene; lo pasado, debajo.
            key: 'calendario',
            label: `${t('projects.tabCalendar')} (${dates.upcoming.length})`,
            content: (
              <div className="flex flex-col gap-6">
                {[
                  { title: t('projects.datesUpcoming'), rows: dates.upcoming, empty: t('projects.datesUpcomingEmpty') },
                  { title: t('projects.datesPast'), rows: dates.past, empty: null },
                ].map((g) =>
                  g.rows.length === 0 && !g.empty ? null : (
                    <section key={g.title} className="flex flex-col gap-2">
                      <h3 className="text-block font-semibold">{g.title}</h3>
                      {g.rows.length === 0 ? (
                        <p className="text-sm text-fg-muted">{g.empty}</p>
                      ) : (
                        <ul className="flex flex-col gap-1.5">
                          {g.rows.map((d) => (
                            <li key={`${d.kind}-${d.id}`} className={`flex items-baseline gap-3 text-sm ${d.done ? 'text-fg-subtle line-through' : ''}`}>
                              <span className={`w-24 shrink-0 text-xs tabular-nums ${d.late ? 'font-medium text-danger' : 'text-fg-muted'}`}>
                                {formatDate(d.date)}
                              </span>
                              <span className="w-28 shrink-0 text-xs text-fg-muted">{t(`projects.dateKind.${d.kind}` as MessageKey)}</span>
                              {d.kind === 'task' ? (
                                <RecordLink entity="task" id={d.id} className="min-w-0 truncate hover:underline">{d.title}</RecordLink>
                              ) : d.kind === 'invoice_due' ? (
                                <RecordLink entity="invoice" id={d.id} className="min-w-0 truncate hover:underline">
                                  {t('home.agendaInvoice', { number: d.title ?? '' })}
                                </RecordLink>
                              ) : d.kind === 'contract_end' ? (
                                <RecordLink entity="contract" id={d.id} className="min-w-0 truncate hover:underline">{d.title}</RecordLink>
                              ) : (
                                <RecordLink entity="project" id={project.id} focus={d.kind === 'next_action' ? 'nextAction' : d.kind === 'start' ? 'startDate' : 'targetDate'} className="min-w-0 truncate hover:underline">
                                  {d.title ?? project.name}
                                </RecordLink>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  ),
                )}
                <Link className="self-start text-sm text-link underline-offset-2 hover:underline" href="/calendar">
                  {t('home.openCalendar')}
                </Link>
              </div>
            ),
          },
          {
            // Lo documental: documentos, decisiones y reutilizables enlazados.
            key: 'documentos',
            label: `${t('documents.title')} (${documents.length + decisions.length + linkedAssets.length})`,
            content: (
              <div className="flex flex-col gap-8">
                {sub(
                  `${t('documents.title')} (${documents.length})`,
                  null,
                  <div className="flex flex-col gap-3">
                    <CreateDocumentForm projectId={project.id} />
                    {documents.length === 0 ? (
                      <EmptyState title={t('documents.empty')} hint={t('documents.emptyHint')} />
                    ) : (
                      <ul className="flex flex-col gap-2">
                        {documents.map((doc) => (
                          <li key={doc.id} className="flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-2 text-sm">
                            <span>{doc.name}</span>
                            <SourceBadge source={doc.externalProvider} url={doc.externalUrl} linkLabel={t('common.open')} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>,
                )}
                {sub(
                  `${t('decisions.title')} (${decisions.length})`,
                  <ContextNewButton entity="decision" ctxKey="project" parentId={project.id} label={t('decisions.new')} />,
                  decisions.length === 0 ? (
                    <EmptyState title={t('decisions.empty')} />
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {decisions.map((d) => (
                        <li key={d.id} className="flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-2 text-sm">
                          <RecordLink entity="decision" id={d.id} className="font-medium underline-offset-2 hover:underline">{d.title}</RecordLink>
                          <DecisionStatusControl id={d.id} current={d.status} />
                        </li>
                      ))}
                    </ul>
                  ),
                )}
                {/* A-3 (ADR-007): los REUTILIZABLES del catálogo (plantillas, repos), no los recursos del proyecto. */}
                {sub(
                  `${t('projects.reusables')} (${linkedAssets.length})`,
                  !closed && <ContextNewButton entity="asset" ctxKey="project" parentId={project.id} label={t('projects.newReusable')} />,
                  <ProjectAssets
                    projectId={project.id}
                    linked={linkedAssets}
                    catalog={assetCatalog.map((a) => ({ id: a.id, name: a.name }))}
                    frozen={closed}
                  />,
                )}
              </div>
            ),
          },
          {
            key: 'recursos',
            label: `${t('resources.title')} (${projectResources.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex justify-end">
                  <ContextNewButton entity="resource" ctxKey="project" parentId={project.id} label={t('resources.new')} />
                </div>
                <ResourceList rows={projectResources} />
              </div>
            ),
          },
          {
            // Horas y dinero acordados, lo facturado/cobrado/pendiente y las facturas (M49).
            key: 'finanzas',
            label: `${t('projects.tabFinance')} (${projectInvoices.length})`,
            content: (
              <div className="flex flex-col gap-6">
                <dl className="grid max-w-xl grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
                  <dt className="text-fg-muted">{t('projects.contractedHours')}</dt>
                  <dd className="tabular-nums">{project.contractedHours != null ? Number(project.contractedHours) : '—'}</dd>
                  <dt className="text-fg-muted">{t('projects.agreedAmount')}</dt>
                  <dd className="tabular-nums">{project.agreedAmount != null ? formatMoney(project.agreedAmount, project.currencyCode) : '—'}</dd>
                  {money.size === 0 ? (
                    <>
                      <dt className="text-fg-muted">{t('projects.moneyInvoiced')}</dt>
                      <dd className="text-fg-subtle">{t('projects.moneyNone')}</dd>
                    </>
                  ) : (
                    [...money.entries()].map(([cur, m]) => (
                      <span key={cur} className="contents">
                        <dt className="text-fg-muted">{t('projects.moneyInvoiced')}</dt>
                        <dd className="tabular-nums">{formatMoney(m.invoiced, cur)}</dd>
                        <dt className="text-fg-muted">{t('projects.moneyPaid')}</dt>
                        <dd className="tabular-nums">{formatMoney(m.paid, cur)}</dd>
                        <dt className="text-fg-muted">{t('projects.moneyOutstanding')}</dt>
                        <dd className="tabular-nums">{formatMoney(m.outstanding, cur)}</dd>
                      </span>
                    ))
                  )}
                </dl>
                {sub(
                  `${t('marifer.tabInvoices')} (${projectInvoices.length})`,
                  <ContextNewButton entity="invoice" ctxKey="project" parentId={project.id} label={t('crm.newInvoice')} />,
                  <InvoiceTable rows={projectInvoices} today={today} showClient={false} empty={{ title: t('projects.moneyNone') }} />,
                )}
              </div>
            ),
          },
          {
            key: 'notas',
            label: t('notes.title'),
            content: (
              <div className="max-w-2xl">
                <RecordNotes entity="project" id={project.id} />
              </div>
            ),
          },
          {
            key: 'actividad',
            label: t('projects.tabActivity'),
            content: (
              <div className="max-w-2xl">
                <RecordHistory
                  entity="project"
                  id={project.id}
                  standalone
                  labels={Object.fromEntries((RECORDS.project?.fields ?? []).map((f) => [f.name, f.label]))}
                />
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
