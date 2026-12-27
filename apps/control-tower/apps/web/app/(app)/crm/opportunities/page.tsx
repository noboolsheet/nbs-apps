import type { ReactNode } from 'react';
import Link from 'next/link';
import { getDb } from '@ct/db';
import { LIST_LIMIT, listOpportunities, listArchivedOpportunities, listClients, listIdentitiesByInternalType } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { EmptyState } from '@/components/ui/empty-state';
import { SourceBadge } from '@/components/ui/source-badge';
import { StatusBadge } from '@/components/ui/status-badge';
import { RecordTable } from '@/components/ui/record-table';
import { type Column } from '@/components/ui/entity-table';
import { Tabs } from '@/components/ui/tabs';
import { OpportunityStageControl } from '@/components/crm/forms';
import { RecordLink } from '@/components/ui/record-link';
import { OpportunityBoard } from '@/components/crm/opportunity-board';
import { OPPORTUNITY_COLUMNS } from '@/lib/opportunity-columns';
import { enumLabel } from '@/lib/labels';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

function fmtDate(d: Date | string | null): string {
  if (!d) return '—';
  return formatDate(d);
}

export default async function OpportunitiesPage() {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const db = getDb();
  const [rows, archived, clients, identities] = await Promise.all([
    listOpportunities(db, ctx.org, LIST_LIMIT),
    listArchivedOpportunities(db, ctx.org, LIST_LIMIT),
    listClients(db, ctx.org),
    listIdentitiesByInternalType(db, ctx.org, 'opportunity'),
  ]);
  const clientById = new Map(clients.map((c) => [c.id, c.name]));
  const providerByOpp = new Map(identities.map((i) => [i.internalId, i.provider]));
  const urlByOpp = new Map(
    identities.map((i) => [i.internalId, (i.metadata as { url?: string } | null)?.url ?? null] as const),
  );
  /**
   * Quién es la otra parte. Si la oportunidad cuelga de un cliente del CRM, su nombre; si no, la empresa escrita a
   * mano en la oportunidad de Twenty (`companyName`, F-44): un prospecto que todavía no es empresa del CRM.
   */
  const counterpart = (o: { clientId: string | null; companyName: string | null }) =>
    o.clientId ? (clientById.get(o.clientId) ?? '—') : (o.companyName ?? t('crm.noClient'));
  const money = (v: string | null, cur: string | null) => (v ? `${v} ${cur ?? ''}`.trim() : '—');

  // ─── Vista ACTIVAS: el Kanban de 4 columnas ──────────────────────────────────────────────────────────
  const activas: ReactNode =
    rows.length === 0 ? (
      <EmptyState title={t('crm.opportunitiesEmpty')} hint={t('crm.opportunitiesFromTwentyHint')} />
    ) : (
      // E-12/B-1: el tablero es un componente cliente para poder ARRASTRAR las cards entre columnas; el
      // contenido de cada card se sigue renderizando en el servidor y se le pasa como `content`.
      <OpportunityBoard
        columns={OPPORTUNITY_COLUMNS}
        cards={rows.map((o) => ({
          id: o.id,
          stage: o.stage,
          content: (
            <>
              {/* F-44: la etapa se ve UNA vez, en el desplegable (antes también como badge, y la columna la repetía). */}
              <RecordLink entity="opportunity" id={o.id} className="font-medium underline-offset-2 hover:underline">
                {o.name}
              </RecordLink>
              <div className="text-xs text-fg-muted">
                {counterpart(o)}
                {o.estimatedValue ? ` · ${o.estimatedValue} ${o.currencyCode ?? ''}` : ''}
              </div>
              {o.expectedCloseDate && (
                <div className="text-xs text-fg-subtle">
                  {t('crm.expectedClose')} · {fmtDate(o.expectedCloseDate)}
                </div>
              )}
              <OpportunityStageControl id={o.id} current={o.stage} />
              {urlByOpp.get(o.id) ? (
                <a
                  href={urlByOpp.get(o.id)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-link underline-offset-2 hover:underline"
                >
                  {t('crm.openInTwenty')} ↗
                </a>
              ) : (
                <SourceBadge source={providerByOpp.get(o.id) ?? 'NATIVE'} />
              )}
            </>
          ),
        }))}
      />
    );

  // ─── Vista ARCHIVADAS: lista de oportunidades cerradas y retiradas del tablero (restaurables) ─────────
  // Columnas tipadas (antes eran cabeceras sueltas con las celdas ya pintadas): así la lista de archivadas tiene
  // orden por columna, buscador y facetas, que es lo único que no tenía de todas las listas de la app.
  const archivadasColumns: Column<(typeof archived)[number]>[] = [
    {
      header: t('entity.opportunity'),
      value: (o) => o.name,
      cell: (o) => (
        <RecordLink entity="opportunity" id={o.id} className="font-medium underline-offset-2 hover:underline">
          {o.name}
        </RecordLink>
      ),
    },
    {
      header: t('entity.client'),
      className: 'w-48',
      value: (o) => counterpart(o),
      facet: true,
      cell: (o) => <span className="text-fg-muted">{counterpart(o)}</span>,
    },
    {
      header: t('field.stage'),
      className: 'w-40',
      value: (o) => enumLabel(o.stage),
      facet: true,
      cell: (o) => <StatusBadge status={o.stage} />,
    },
    {
      header: t('crm.amount'),
      className: 'w-32',
      value: (o) => Number(o.estimatedValue ?? 0),
      cell: (o) => <span className="text-fg-muted">{money(o.estimatedValue, o.currencyCode)}</span>,
    },
    {
      header: t('crm.closedAt'),
      className: 'w-32',
      value: (o) => o.closedAt,
      cell: (o) => <span className="text-xs text-fg-muted">{fmtDate(o.closedAt)}</span>,
    },
    {
      header: t('crm.archivedAt'),
      className: 'w-32',
      value: (o) => o.archivedAt,
      cell: (o) => <span className="text-xs text-fg-muted">{fmtDate(o.archivedAt)}</span>,
    },
  ];
  const archivadas: ReactNode =
    archived.length === 0 ? (
      <EmptyState
        title={t('crm.opportunitiesArchivedEmpty')}
        hint={t('crm.opportunitiesArchivedHint')}
      />
    ) : (
      // Sin «Restaurar»: una oportunidad vuelve al Kanban si vuelve a estar abierta en Twenty, no a mano.
      <RecordTable
        columns={archivadasColumns}
        rows={archived}
        getKey={(o) => o.id}
      />
    );

  return (
    <div className="flex flex-col gap-4">
      <nav className="text-sm text-fg-muted">
        <Link className="hover:underline" href="/crm">{t('nav.crm')}</Link> / {t('crm.opportunitiesTitle')}
      </nav>
      <h1 className="text-title font-semibold tracking-tight">{t('crm.opportunitiesTitle')}</h1>

      <Tabs
        tabs={[
          { label: `${t('filter.active')} (${rows.length})`, content: activas },
          { label: `${t('settings.archivedTitle')} (${archived.length})`, content: archivadas },
        ]}
        actions={
          <Link href="/crm/opportunities/tasks" className="text-sm text-link underline-offset-2 hover:underline">
            {t('crm.viewTasksLink')}
          </Link>
        }
      />
    </div>
  );
}
