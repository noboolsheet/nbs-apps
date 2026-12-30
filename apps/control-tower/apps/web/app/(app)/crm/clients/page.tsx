import { getDb } from '@ct/db';
import {
  listClients,
  listIdentitiesByInternalType,
  listProjects,
  LIST_LIMIT,
} from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { type Column } from '@/components/ui/entity-table';
import { RecordTable } from '@/components/ui/record-table';
import { ExternalSourceLink } from '@/components/ui/external-source-link';
import { ListPage } from '@/components/ui/list-page';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { ClientStatusControl } from '@/components/crm/forms';
import { RecordLink } from '@/components/ui/record-link';
import { enumLabel } from '@/lib/labels';
import { clientCrmDisplay } from '@/lib/client-crm-display';
import { t } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

type Client = Awaited<ReturnType<typeof listClients>>[number];

// Filtros de la lista (estado sólo de CT). Active primero y por defecto (son los que interesan).
const FILTERS = [
  { key: 'ACTIVE', label: t('filter.active'), status: 'ACTIVE' },
  { key: 'INACTIVE', label: t('crm.tabInactive'), status: 'INACTIVE' },
  { key: 'all', label: t('projects.tabAll'), status: undefined },
] as const;

/**
 * Clientes: una sola vista (owner 2026-12-30; hasta entonces había General · Comercial · Operativa · Financiera).
 * Sin las columnas «Tipo» (empresa/particular) ni «Relación»; con el número de **colaboraciones activas** (estado
 * `ACTIVE`, lo mismo que la pestaña «Activas» de Colaboraciones), contado aquí y sin guardarse.
 */
export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const db = getDb();
  const sp = await searchParams;
  const active = FILTERS.find((f) => f.key === sp.status) ?? FILTERS[0]; // sin/desconocido → Active
  const [allClients, identities, projects] = await Promise.all([
    listClients(db, ctx.org, undefined, LIST_LIMIT),
    listIdentitiesByInternalType(db, ctx.org, 'client'),
    // Sin tope: es un recuento, y recortar daría cifras falsas.
    listProjects(db, ctx.org),
  ]);
  const activeCollabs = new Map<string, number>();
  for (const p of projects) {
    if (p.clientId && p.status === 'ACTIVE')
      activeCollabs.set(p.clientId, (activeCollabs.get(p.clientId) ?? 0) + 1);
  }
  const href = (status: string) => `/crm/clients?status=${status}`;
  // Filtramos en JS por el estado del filtro activo (ACTIVE/INACTIVE; 'all' = todos).
  const rows = active.status ? allClients.filter((c) => c.status === active.status) : allClients;
  // Un cliente es nativo salvo que exista una identidad externa (p. ej. sincronizado desde Twenty).
  // URL del registro en Twenty («Open in CRM», F-1). Sustituye a la columna de procedencia: con todo el CRM
  // viniendo de Twenty, saber que viene de Twenty no informa — poder abrirlo allí, sí.
  const crmUrlByClient = new Map(
    identities.map((i) => [i.internalId, (i.metadata as { url?: string } | null)?.url ?? null]),
  );
  // Empresa o particular sale de la identidad (ADR-010), no de una columna.
  const externalTypeByClient = new Map(identities.map((i) => [i.internalId, i.externalType]));
  // «Tipo de organización»: de una empresa, lo que guardó el pull; de una persona, el de cliente individual.
  const display = (r: Client) =>
    clientCrmDisplay({
      externalType: externalTypeByClient.get(r.id),
      industry: r.industry,
      relationshipRoles: r.relationshipRoles,
    });

  const columns: Column<Client>[] = [
    {
      header: t('entity.client'),
      value: (r) => r.name,
      cell: (r) => (
        <RecordLink
          entity="client"
          id={r.id}
          className="font-medium underline-offset-2 hover:underline"
        >
          {r.name}
        </RecordLink>
      ),
    },
    {
      header: t('field.status'),
      value: (r) => enumLabel(r.status),
      facet: true,
      cell: (r) => <ClientStatusControl id={r.id} current={r.status} />,
    },
    // `clients.industry` guarda el **Organization Type** de Twenty (Empresa, Centro educativo, Autónomo…), así que
    // la columna se llama por lo que es. `enumLabel` traduce los códigos del contrato y deja pasar una etiqueta propia.
    {
      header: t('field.organizationType'),
      value: (r) => {
        const code = display(r).organizationType;
        return code ? enumLabel(code) : null;
      },
      facet: true,
      cell: (r) => {
        const code = display(r).organizationType;
        return code ? enumLabel(code) : '—';
      },
    },
    {
      header: t('crm.colActiveCollabs'),
      className: 'w-44 text-right',
      value: (r) => activeCollabs.get(r.id) ?? 0,
      cell: (r) => <span className="tabular-nums">{activeCollabs.get(r.id) || '—'}</span>,
    },
    {
      header: t('crm.openInCrm'),
      className: 'w-28',
      cell: (r) => {
        const url = crmUrlByClient.get(r.id);
        return url ? (
          <ExternalSourceLink url={url} label={t('crm.openInCrm')} />
        ) : (
          <span className="text-fg-subtle">—</span>
        );
      },
    },
  ];

  return (
    <ListPage
      title={t('home.metricClients')}
      // Sin botón de «Nuevo»: los clientes nacen en Twenty (ADR-009/ADR-010) y crear uno aquí sería un registro
      // que no existe en el CRM. El panel tampoco ofrece creación (el registro no tiene `createPath`).
      filters={
        <FilterTabs
          activeKey={active.key}
          tabs={FILTERS.map((f) => ({
            key: f.key,
            label: f.label,
            href: href(f.key),
            count: f.status
              ? allClients.filter((c) => c.status === f.status).length
              : allClients.length,
          }))}
        />
      }
    >
      {/* Sin «Archivar»: los clientes los gobierna Twenty y aparecen o desaparecen según lo que exista allí
          (owner 2026-09-27, ADR-009/ADR-010). Lo que el sync archive por haber desaparecido del CRM se ve en
          Ajustes › Archivados, y desde ahí sólo se puede eliminar. */}
      <RecordTable
        columns={columns}
        rows={rows}
        getKey={(r) => r.id}
        truncatedAt={LIST_LIMIT}
        empty={{
          title: t('crm.clientsEmptyView'),
          hint: active.key === 'ACTIVE' ? t('crm.clientsEmptyHint') : undefined,
        }}
      />
    </ListPage>
  );
}
