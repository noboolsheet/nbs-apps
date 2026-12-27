import Link from 'next/link';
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
import { t } from '@/lib/i18n';
import { formatDate, formatDateTime, formatMoney } from '@/lib/i18n/format';
import { Card } from '@/components/ui/card';

export const dynamic = 'force-dynamic';

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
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

  return (
    <div className="flex flex-col gap-6">
      <nav className="text-sm text-fg-muted">
        <Link className="hover:underline" href="/projects">{t('nav.projects')}</Link> / {project.name}
      </nav>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-title font-semibold tracking-tight">{project.name}</h1>
        <StatusBadge status={project.status} />
        <HealthBadge health={project.health} />
        <ProgressBar value={project.progress} />
        <RecordLink entity="project" id={project.id} className="ml-auto rounded-lg border bg-surface border-line px-3 py-1.5 text-sm text-fg-muted hover:bg-surface-muted">
          {t('common.edit')}
        </RecordLink>
      </div>

      {/* ADR-011 — lo que hay que saber de la colaboración de un vistazo, antes de las pestañas. Se edita en el panel. */}
      <section aria-label={t('projects.engagement')} className="grid gap-3 md:grid-cols-2">
        <Card className="p-4">
          <h2 className="text-sm font-semibold">{t('projects.objectives')}</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm">
            {project.objectives ?? <span className="text-fg-muted">{t('projects.objectivesEmpty')}</span>}
          </p>
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-semibold">{t('projects.statusSummary')}</h2>
          {project.statusSummary ? (
            <>
              <p className="mt-2 whitespace-pre-wrap text-sm">{project.statusSummary}</p>
              {project.statusSummaryAt ? (
                <p className="mt-1 text-xs text-fg-muted">{t('projects.statusSummaryAt', { fecha: formatDateTime(project.statusSummaryAt) })}</p>
              ) : null}
            </>
          ) : (
            <p className="mt-2 text-sm text-fg-muted">{t('projects.statusSummaryEmpty')}</p>
          )}
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-semibold">{t('projects.nextAction')}</h2>
          {project.nextAction || project.nextActionDate ? (
            <p className="mt-2 text-sm">
              {project.nextAction ?? '—'}
              {project.nextActionDate ? <span className="ml-2 text-xs text-fg-muted">{formatDate(project.nextActionDate)}</span> : null}
            </p>
          ) : (
            <p className="mt-2 text-sm text-fg-muted">{t('projects.nextActionEmpty')}</p>
          )}
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-semibold">{t('projects.hoursAndMoney')}</h2>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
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
        </Card>
      </section>

      <Tabs
        tabs={[
          {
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
                  // Sólo se pinta la fila si el proyecto no está saludable (si lo está, no hay nada que explicar).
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
                  { label: t('projects.phases'), value: String(phases.length) },
                  { label: t('projects.tasks'), value: `${project.taskDone}/${project.taskTotal}` },
                  { label: t('projects.targetDate'), value: formatDate(project.targetDate) },
                  { label: t('field.description'), value: project.description },
                ]}
              />
            ),
          },
          {
            label: `${t('projects.phases')} (${phases.length})`,
            content: (
              <div className="flex flex-col gap-3">
                {!closed && (
                  <div className="flex justify-end">
                    <ContextNewButton entity="project_phase" ctxKey="project" parentId={project.id} label={t('projects.newPhase')} />
                  </div>
                )}
                {phases.length === 0 ? (
                  <EmptyState title={t('projects.phasesEmpty')} hint={t('projects.phasesEmptyHint')} />
                ) : (
                  <RecordTable
                    columns={phaseCols}
                    rows={phases}
                    getKey={(ph) => ph.id}
                    reorder={{ entityType: 'project_phase' }}
                  />
                )}
              </div>
            ),
          },
          {
            label: `${t('projects.tasks')} (${tasks.length})`,
            content: (
              <div className="flex flex-col gap-3">
                {!closed && (
                  <div className="flex justify-end">
                    <ContextNewButton entity="task" ctxKey="project" parentId={project.id} label={t('projects.newTask')} />
                  </div>
                )}
                {tasks.length === 0 ? (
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
                )}
              </div>
            ),
          },
          {
            label: `${t('marifer.tabInvoices')} (${projectInvoices.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex justify-end">
                  <ContextNewButton entity="invoice" ctxKey="project" parentId={project.id} label={t('crm.newInvoice')} />
                </div>
                <InvoiceTable rows={projectInvoices} today={today} showClient={false} empty={{ title: t('projects.moneyNone') }} />
              </div>
            ),
          },
          {
            label: `${t('projects.deliverables')} (${deliverables.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex justify-end">
                  <ContextNewButton entity="deliverable" ctxKey="project" parentId={project.id} label={t('projects.newDeliverable')} />
                </div>
                {deliverables.length === 0 ? (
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
                )}
              </div>
            ),
          },
          {
            label: `${t('decisions.title')} (${decisions.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex justify-end">
                  <ContextNewButton entity="decision" ctxKey="project" parentId={project.id} label={t('decisions.new')} />
                </div>
                {decisions.length === 0 ? (
                  <EmptyState title={t('decisions.empty')} />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {decisions.map((d) => (
                      <li key={d.id} className="flex items-center justify-between rounded border border-line px-3 py-2 text-sm">
                        <RecordLink entity="decision" id={d.id} className="font-medium underline-offset-2 hover:underline">{d.title}</RecordLink>
                        <DecisionStatusControl id={d.id} current={d.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ),
          },
          {
            label: `${t('documents.title')} (${documents.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <CreateDocumentForm projectId={project.id} />
                {documents.length === 0 ? (
                  <EmptyState title={t('documents.empty')} hint={t('documents.emptyHint')} />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {documents.map((doc) => (
                      <li key={doc.id} className="flex items-center justify-between rounded border border-line px-3 py-2 text-sm">
                        <span>{doc.name}</span>
                        <SourceBadge source={doc.externalProvider} url={doc.externalUrl} linkLabel={t('common.open')} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ),
          },
          {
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
            // A-3 (ADR-007). Distinto de la pestaña «Activos» (resources = accesos/apps del proyecto):
            // aquí van los activos REUTILIZABLES del catálogo (plantillas, repos, componentes).
            label: `${t('projects.reusables')} (${linkedAssets.length})`,
            content: (
              <div className="flex flex-col gap-3">
                {!closed && (
                  <div className="flex justify-end">
                    <ContextNewButton entity="asset" ctxKey="project" parentId={project.id} label={t('projects.newReusable')} />
                  </div>
                )}
                <ProjectAssets
                  projectId={project.id}
                  linked={linkedAssets}
                  catalog={assetCatalog.map((a) => ({ id: a.id, name: a.name }))}
                  frozen={closed}
                />
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
