import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@ct/db';
import {
  getOpportunity,
  getProjectByOpportunity,
  listClients,
  listContacts,
  listOpportunityTasks,
  getIdentityForInternal,
} from '@ct/application';
import { isAppError } from '@ct/shared';
import { getCurrentContext } from '@/lib/auth-context';
import { StatusBadge } from '@/components/ui/status-badge';
import { SourceBadge } from '@/components/ui/source-badge';
import { ExternalSourceLink } from '@/components/ui/external-source-link';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Tabs } from '@/components/ui/tabs';
import { RecordTable } from '@/components/ui/record-table';
import { type Column } from '@/components/ui/entity-table';
import { ContextNewButton } from '@/components/ui/context-new-button';
import { RecordLink } from '@/components/ui/record-link';
import { TaskStatusControl } from '@/components/projects/forms';
import { CreateProjectFromOpportunityButton, OpportunityStageControl } from '@/components/crm/forms';
import { enumLabel } from '@/lib/labels';
import { t } from '@/lib/i18n';
import { formatDate, formatDateTime } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

export default async function OpportunityDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;

  let opp: Awaited<ReturnType<typeof getOpportunity>>;
  try {
    opp = await getOpportunity(getDb(), ctx.org, id);
  } catch (e) {
    if (isAppError(e) && e.kind === 'NOT_FOUND') notFound();
    throw e;
  }
  const [clients, contacts, tasks, identity, linkedProject] = await Promise.all([
    listClients(getDb(), ctx.org),
    listContacts(getDb(), ctx.org),
    listOpportunityTasks(getDb(), ctx.org, id),
    getIdentityForInternal(getDb(), ctx.org, 'opportunity', id),
    getProjectByOpportunity(getDb(), ctx.org, id),
  ]);
  const crmUrl = (identity?.metadata as { url?: string } | null)?.url ?? null;
  const clientName = opp.clientId ? clients.find((c) => c.id === opp.clientId)?.name : null;
  const contact = opp.primaryContactId ? contacts.find((c) => c.id === opp.primaryContactId) : null;
  const contactName = contact ? [contact.firstName, contact.lastName].filter(Boolean).join(' ') : null;
  // Sin sección de Contactos (owner 2026-12-30): el contacto se abre en Twenty, su dueño.
  const contactIdentity = opp.primaryContactId
    ? await getIdentityForInternal(getDb(), ctx.org, 'contact', opp.primaryContactId)
    : null;
  const contactUrl = (contactIdentity?.metadata as { url?: string } | null)?.url ?? null;
  // Archivada = congelada: no editable y sin poder añadir tareas (se restaura para volver a tocarla).
  const archived = !!opp.archivedAt;
  const frozenHint = t('crm.opportunityArchivedReadOnly');
  const fmtDate = (d: string | null | undefined) => (d ? formatDate(d) : '—');

  const taskCols: Column<(typeof tasks)[number]>[] = [
    {
      header: t('entity.task'),
      cell: (t) => (
        <RecordLink entity="task" id={t.id} className="font-medium underline-offset-2 hover:underline">{t.title}</RecordLink>
      ),
    },
    { header: t('field.priority'), className: 'w-24', value: (t) => enumLabel(t.priority), cell: (t) => enumLabel(t.priority) },
    {
      header: t('field.status'),
      className: 'w-40',
      cell: (t) => (archived ? <StatusBadge status={t.status} /> : <TaskStatusControl id={t.id} current={t.status} />),
    },
    { header: t('field.dueDate'), className: 'w-32', cell: (t) => <span className="text-xs text-fg-muted">{fmtDate(t.dueDate)}</span> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-title font-semibold tracking-tight">{opp.name}</h1>
        {crmUrl && <ExternalSourceLink url={crmUrl} label={t('crm.openInCrm')} />}
        {archived && (
          <span className="rounded-full border border-warning-border bg-warning-soft px-2 py-0.5 text-xs text-warning-soft-fg">
            {t('crm.archivedReadOnlyBadge')}
          </span>
        )}
      </div>

      <Tabs
        tabs={[
          {
            label: t('common.summary'),
            content: (
              <div className="flex flex-col gap-6">
                {/*
                  Owner 2026-09-02: la ficha es de SOLO LECTURA. La oportunidad se crea y se edita en Twenty; lo
                  único que se toca en CT es la etapa (el control de abajo). Antes esto era un `InlineEditSection`
                  con todos los campos editables — ahora sería mentir sobre lo que la app puede hacer.
                */}
                <DescriptionList
                  items={[
                    { label: t('field.name'), value: opp.name },
                    { label: t('entity.client'), value: clientName ?? null },
                    { label: t('field.primaryContactId'), value: contactName || null },
                    { label: t('field.estimatedValue'), value: opp.estimatedValue ? `${opp.estimatedValue} ${opp.currencyCode ?? ''}`.trim() : null },
                    { label: t('crm.expectedClose'), value: opp.expectedCloseDate ? formatDate(opp.expectedCloseDate) : null },
                    { label: t('field.source'), value: opp.source },
                    { label: t('field.notes'), value: opp.notes ? <span className="whitespace-pre-wrap">{opp.notes}</span> : null },
                  ]}
                />

                <section className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-fg-muted">{t('crm.stageLabel')}</span>
                    {archived ? <StatusBadge status={opp.stage} /> : <OpportunityStageControl id={opp.id} current={opp.stage} />}
                  </div>
                  {archived && <p className="text-xs text-fg-subtle">{frozenHint}</p>}
                  <DescriptionList
                    items={[
                      {
                        label: t('crm.viewClient'),
                        value: opp.clientId ? (
                          <Link className="underline underline-offset-2" href={`/crm/clients/${opp.clientId}`}>
                            {clientName ?? opp.clientId.slice(0, 8) + '…'}
                          </Link>
                        ) : (opp.companyName ?? null),
                      },
                      {
                        label: t('crm.viewContact'),
                        value: opp.primaryContactId ? (
                          contactUrl ? (
                            <a className="underline underline-offset-2" href={contactUrl} target="_blank" rel="noopener noreferrer">
                              {contactName || opp.primaryContactId.slice(0, 8) + '…'} ↗
                            </a>
                          ) : (
                            contactName || null
                          )
                        ) : (opp.contactName ?? null),
                      },
                      {
                        // Ganada → proyecto. La automatización está SUSPENDIDA (owner 2026-09-27): aquí se ve si
                        // ya tiene proyecto, y si no, se ofrece crearlo preguntando antes.
                        label: t('crm.projectOfOpportunity'),
                        value: linkedProject ? (
                          <Link className="underline underline-offset-2" href={`/projects/${linkedProject.id}`}>
                            {linkedProject.name}
                          </Link>
                        ) : opp.status === 'WON' && !archived ? (
                          <span className="flex flex-col gap-1">
                            <CreateProjectFromOpportunityButton id={opp.id} name={opp.name} />
                            <span className="text-xs text-fg-subtle">{t('crm.createProjectHint')}</span>
                          </span>
                        ) : null,
                      },
                      { label: t('crm.closedAt'), value: opp.closedAt ? formatDateTime(opp.closedAt) : null },
                      { label: t('crm.archivedAt'), value: opp.archivedAt ? formatDateTime(opp.archivedAt) : null },
                      { label: t('meta.sourceOfTruth'), value: <SourceBadge source={identity?.provider ?? 'NATIVE'} url={crmUrl} linkLabel={t('crm.openInCrm')} /> },
                      { label: t('meta.createdAtFem'), value: formatDateTime(opp.createdAt) },
                    ]}
                  />
                </section>
              </div>
            ),
          },
          {
            label: `${t('projects.tasks')} (${tasks.length})`,
            content: (
              <div className="flex flex-col gap-3">
                {!archived && (
                  <div className="flex justify-end">
                    <ContextNewButton entity="task" ctxKey="opportunity" parentId={opp.id} label={t('projects.newTask')} />
                  </div>
                )}
                {tasks.length === 0 ? (
                  <EmptyState
                    title={t('projects.tasksEmpty')}
                    hint={archived ? t('crm.opportunityArchivedNotice') : undefined}
                  />
                ) : (
                  <RecordTable
                    columns={taskCols}
                    rows={tasks}
                    getKey={(t) => t.id}
                    selectable
                    remove={{ entityType: 'task' }}
                  />
                )}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
