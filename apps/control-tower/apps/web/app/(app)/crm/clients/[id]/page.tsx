import { notFound } from 'next/navigation';
import { getDb } from '@ct/db';
import { getClientDetail, listDocuments, getIdentityForInternal, listProjects, listResourcesByClient, listContracts, listInvoices, getOrganization, listIdentitiesByInternalType } from '@ct/application';
import { InvoiceTable } from '@/components/finance/tables';
import { ContractList } from '@/components/crm/contract-list';
import { formatDate } from '@/lib/i18n/format';
import { isAppError } from '@ct/shared';
import { getCurrentContext } from '@/lib/auth-context';
import { StatusBadge } from '@/components/ui/status-badge';
import { SourceBadge } from '@/components/ui/source-badge';
import { ExternalSourceLink } from '@/components/ui/external-source-link';
import { websiteHref } from '@/lib/external-url';
import { ProgressBar } from '@/components/ui/progress-bar';
import { EmptyState } from '@/components/ui/empty-state';
import { Tabs } from '@/components/ui/tabs';
import { ResourceList } from '@/components/resources/resource-list';
import { type Column } from '@/components/ui/entity-table';
import { RecordTable } from '@/components/ui/record-table';
import { OpportunityStageControl, ClientStatusControl } from '@/components/crm/forms';
import { CreateDocumentForm } from '@/components/knowledge/forms';
import { ContextNewButton } from '@/components/ui/context-new-button';
import { RecordLink } from '@/components/ui/record-link';
import { t } from '@/lib/i18n';
import { enumLabel } from '@/lib/labels';
import { clientCrmDisplay } from '@/lib/client-crm-display';
import { dayIn } from '@ct/domain';

export const dynamic = 'force-dynamic';

export default async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;

  let detail: Awaited<ReturnType<typeof getClientDetail>>;
  try {
    detail = await getClientDetail(getDb(), ctx.org, id);
  } catch (e) {
    if (isAppError(e) && e.kind === 'NOT_FOUND') notFound();
    throw e;
  }
  const { client, contacts, opportunities } = detail;
  // Independientes → en paralelo (antes eran 4 await en serie). La "fuente de verdad" (identity) es nativo
  // salvo que exista identidad externa (Twenty); sin pull, solo lo ya sincronizado.
  const db = getDb();
  const [documents, clientProjects, clientResources, identity, clientContracts, clientInvoices, org, contactIdentities] = await Promise.all([
    listDocuments(db, ctx.org, { clientId: client.id }),
    listProjects(db, ctx.org, { clientId: client.id }),
    listResourcesByClient(db, ctx.org, client.id),
    getIdentityForInternal(db, ctx.org, 'client', client.id),
    listContracts(db, ctx.org, { clientId: client.id }),
    listInvoices(db, ctx.org, { clientId: client.id }), // M49: la facturación de este cliente
    getOrganization(db, ctx.org),
    listIdentitiesByInternalType(db, ctx.org, 'contact'),
  ]);
  const today = dayIn(org.settings.timezone);
  // ADR-011: el resumen del cliente enseña lo que está en marcha con él — contratos en vigor y colaboraciones activas.
  const liveContracts = clientContracts.filter((c) => c.status === 'ACTIVE' || c.status === 'SIGNED');
  const activeProjects = clientProjects.filter((p) => p.status === 'ACTIVE' || p.status === 'BLOCKED' || p.status === 'WAITING' || p.status === 'REVIEW');
  const crmUrl = (identity?.metadata as { url?: string } | null)?.url ?? null;
  const contactUrl = new Map(
    contactIdentities.flatMap((i) => {
      const url = (i.metadata as { url?: string } | null)?.url;
      return url ? [[i.internalId, url] as const] : [];
    }),
  );
  const crmDisplay = clientCrmDisplay({
    externalType: identity?.externalType,
    industry: client.industry,
    relationshipRoles: client.relationshipRoles,
  });

  // Sin sección de Contactos (owner 2026-12-30): nombre, cargo y el enlace a su ficha en Twenty, que es su dueño.
  const contactCols: Column<(typeof contacts)[number]>[] = [
    {
      header: t('field.name'),
      value: (c) => [c.firstName, c.lastName].filter(Boolean).join(' '),
      cell: (c) => <span className="font-medium">{[c.firstName, c.lastName].filter(Boolean).join(' ') || '—'}</span>,
    },
    { header: t('field.jobTitle'), value: (c) => c.jobTitle, cell: (c) => c.jobTitle ?? '—' },
    {
      header: 'Twenty',
      cell: (c) => {
        const url = contactUrl.get(c.id);
        return url ? <ExternalSourceLink url={url} label={t('crm.openInCrm')} /> : null;
      },
    },
  ];
  const oppCols: Column<(typeof opportunities)[number]>[] = [
    {
      header: t('entity.opportunity'),
      value: (o) => o.name,
      cell: (o) => (
        <RecordLink entity="opportunity" id={o.id} className="font-medium underline-offset-2 hover:underline">
          {o.name}
        </RecordLink>
      ),
    },
    { header: t('field.stage'), cell: (o) => <OpportunityStageControl id={o.id} current={o.stage} /> },
    { header: t('field.status'), value: (o) => enumLabel(o.status), cell: (o) => <StatusBadge status={o.status} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Sólo el nombre y el enlace a Twenty (owner 2026-12-30): el estado se cambia en el resumen y el tipo
          (empresa/particular) ya lo dice «Tipo de organización». */}
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-title font-semibold tracking-tight">{client.name}</h1>
        {crmUrl && <ExternalSourceLink url={crmUrl} label={t('crm.openInCrm')} />}
      </div>

      <Tabs
        tabs={[
          {
            label: t('common.summary'),
            content: (
              <div className="flex flex-col gap-1 text-sm text-fg-muted">
                <div className="flex items-center gap-2">
                  {t('field.status')}: <ClientStatusControl id={client.id} current={client.status} />
                </div>
                {/* Mismo criterio que la lista (`lib/client-crm-display.ts`): de una empresa, lo que guardó el pull;
                    de una persona, lo que le corresponde por ser cliente individual (owner 2026-10-04). Y la etiqueta
                    es «Tipo de organización», que es lo que la columna guarda de verdad — «Industria» era el nombre
                    viejo del campo en el CRM anterior. */}
                <div>
                  {t('field.organizationType')}:{' '}
                  {crmDisplay.organizationType ? enumLabel(crmDisplay.organizationType) : '—'}
                </div>
                <div>
                  {t('field.relationshipRoles')}:{' '}
                  {crmDisplay.relationshipRoles.length
                    ? crmDisplay.relationshipRoles.map((r) => enumLabel(r)).join(' · ')
                    : '—'}
                </div>
                <div>
                  {t('field.websiteUrl')}:{' '}
                  {websiteHref(client.websiteUrl) ? (
                    <a
                      href={websiteHref(client.websiteUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-link underline-offset-2 hover:underline"
                    >
                      {client.websiteUrl}
                    </a>
                  ) : (
                    (client.websiteUrl ?? '—')
                  )}
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <section className="rounded-lg border bg-surface border-line p-3">
                    <h2 className="text-sm font-semibold text-fg">{t('crm.liveContracts')}</h2>
                    {liveContracts.length === 0 ? (
                      <p className="mt-1">{t('crm.liveContractsEmpty')}</p>
                    ) : (
                      <ul className="mt-1 flex flex-col gap-1">
                        {liveContracts.map((c) => (
                          <li key={c.id} className="flex flex-wrap items-center gap-2">
                            <RecordLink entity="contract" id={c.id} className="text-fg underline-offset-2 hover:underline">{c.title}</RecordLink>
                            {c.endDate ? <span className="text-xs">{formatDate(c.endDate)}</span> : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                  <section className="rounded-lg border bg-surface border-line p-3">
                    <h2 className="text-sm font-semibold text-fg">{t('crm.activeCollaborations')}</h2>
                    {activeProjects.length === 0 ? (
                      <p className="mt-1">{t('crm.activeCollaborationsEmpty')}</p>
                    ) : (
                      <ul className="mt-1 flex flex-col gap-1">
                        {activeProjects.map((p) => (
                          <li key={p.id} className="flex flex-wrap items-center gap-2">
                            <RecordLink entity="project" id={p.id} className="text-fg underline-offset-2 hover:underline">{p.name}</RecordLink>
                            {p.nextAction ? <span className="text-xs">{p.nextAction}</span> : null}
                            {p.nextActionDate ? <span className="text-xs">{formatDate(p.nextActionDate)}</span> : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              </div>
            ),
          },
          {
            label: `${t('crm.contractsTab')} (${clientContracts.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex justify-end">
                  <ContextNewButton entity="contract" ctxKey="client" parentId={client.id} label={t('crm.newContract')} />
                </div>
                <ContractList rows={clientContracts} />
              </div>
            ),
          },
          {
            label: `${t('crm.billingTab')} (${clientInvoices.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex justify-end">
                  <ContextNewButton entity="invoice" ctxKey="client" parentId={client.id} label={t('crm.newInvoice')} />
                </div>
                <InvoiceTable rows={clientInvoices} today={today} showClient={false} empty={{ title: t('crm.billingEmpty') }} />
              </div>
            ),
          },
          {
            label: `${t('crm.contactsTitle')} (${contacts.length})`,
            content: (
              <div className="flex flex-col gap-3">
                {/* Sin «Nuevo contacto»: los contactos nacen en Twenty (ADR-009) y llegan con el sync. */}
                {contacts.length === 0 ? (
                  <EmptyState title={t('crm.contactsEmptyShort')} />
                ) : (
                  <RecordTable
                    columns={contactCols}
                    rows={contacts}
                    getKey={(c) => c.id}
                  />
                )}
              </div>
            ),
          },
          {
            label: `${t('crm.opportunitiesTitle')} (${opportunities.length})`,
            content: (
              <div className="flex flex-col gap-3">
                {/* Sin botón de crear: las oportunidades nacen en Twenty (owner 2026-09-02). */}
                {opportunities.length === 0 ? (
                  <EmptyState title={t('crm.opportunitiesEmptyShort')} hint={t('crm.opportunitiesFromTwentyHint')} />
                ) : (
                  <RecordTable
                    columns={oppCols}
                    rows={opportunities}
                    getKey={(o) => o.id}
                  />
                )}
              </div>
            ),
          },
          {
            label: `${t('nav.projects')} (${clientProjects.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex justify-end">
                  <ContextNewButton entity="project" ctxKey="client" parentId={client.id} label={t('crm.newProject')} />
                </div>
                {clientProjects.length === 0 ? (
                  <EmptyState title={t('crm.projectsEmpty')} />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {clientProjects.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-3 rounded border border-line px-3 py-2 text-sm">
                        <RecordLink entity="project" id={p.id} className="font-medium underline-offset-2 hover:underline">{p.name}</RecordLink>
                        <span className="flex items-center gap-2">
                          <StatusBadge status={p.status} />
                          <ProgressBar value={p.progress} />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ),
          },
          {
            label: `${t('resources.title')} (${clientResources.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex justify-end">
                  <ContextNewButton entity="resource" ctxKey="client" parentId={client.id} label={t('resources.new')} />
                </div>
                <ResourceList rows={clientResources} />
              </div>
            ),
          },
          {
            label: `${t('documents.title')} (${documents.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <CreateDocumentForm clientId={client.id} />
                {documents.length === 0 ? (
                  <EmptyState title={t('documents.empty')} />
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
        ]}
      />
    </div>
  );
}
