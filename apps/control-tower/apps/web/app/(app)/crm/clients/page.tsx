import { getDb } from '@ct/db';
import { listClients, listIdentitiesByInternalType, listOpportunities, listProjects, listInvoices, getOrganization, LIST_LIMIT } from '@ct/application';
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
import { t, type MessageKey } from '@/lib/i18n';
import { formatDate, formatMoney } from '@/lib/i18n/format';
import { ViewSwitch } from '@/components/ui/view-switch';
import { clientFigures, moneyText, moneyValue, type ClientFigures } from '@/lib/crm-summary';

export const dynamic = 'force-dynamic';

type Client = Awaited<ReturnType<typeof listClients>>[number];

// Filtros de la lista (estado sólo de CT). Active primero y por defecto (son los que interesan).
const FILTERS = [
  { key: 'ACTIVE', label: t('filter.active'), status: 'ACTIVE' },
  { key: 'INACTIVE', label: t('crm.tabInactive'), status: 'INACTIVE' },
  { key: 'all', label: t('projects.tabAll'), status: undefined },
] as const;

/**
 * Vistas de Clientes (plan UI/UX, fase 6): las mismas filas con otras columnas según lo que se quiere mirar.
 * General = quiénes son (lo que identifica, ADR-009); Comercial = oportunidades abiertas; Operativa = colaboraciones
 * vivas y su próxima acción; Financiera = facturado este año, cobrado, pendiente y vencido. Las tres últimas se
 * **derivan** de oportunidades, colaboraciones y facturas (`lib/crm-summary.ts`): nada nuevo se guarda.
 */
const CLIENT_VIEWS = ['general', 'commercial', 'operations', 'finance'] as const;
type ClientView = (typeof CLIENT_VIEWS)[number];

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ status?: string; view?: string }> }) {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const db = getDb();
  const sp = await searchParams;
  const active = FILTERS.find((f) => f.key === sp.status) ?? FILTERS[0]; // sin/desconocido → Active
  const view: ClientView = (CLIENT_VIEWS as readonly string[]).includes(sp.view ?? '') ? (sp.view as ClientView) : 'general';
  const [allClients, identities, opps, projects, invoices, org] = await Promise.all([
    listClients(db, ctx.org, undefined, LIST_LIMIT),
    listIdentitiesByInternalType(db, ctx.org, 'client'),
    // Las tres siguientes sólo las usan las vistas no generales; sin tope, porque son sumas: recortar daría cifras falsas.
    view === 'general' ? Promise.resolve([]) : listOpportunities(db, ctx.org),
    view === 'general' ? Promise.resolve([]) : listProjects(db, ctx.org),
    view === 'general' ? Promise.resolve([]) : listInvoices(db, ctx.org, {}),
    getOrganization(db, ctx.org),
  ]);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: org.settings.timezone || 'UTC' }).format(new Date());
  const figures = clientFigures({ opps, projects, invoices, today });
  const fig = (id: string): ClientFigures | undefined => figures.get(id);
  const money = (m: ClientFigures['pipeline'] | undefined) => moneyText(m, formatMoney);
  const href = (next: { status?: string; view?: ClientView }) => {
    const q = new URLSearchParams();
    q.set('status', next.status ?? active.key);
    const v = next.view ?? view;
    if (v !== 'general') q.set('view', v);
    return `/crm/clients?${q.toString()}`;
  };
  // Filtramos en JS por el estado del filtro activo (ACTIVE/INACTIVE; 'all' = todos).
  const rows = active.status ? allClients.filter((c) => c.status === active.status) : allClients;
  // Un cliente es nativo salvo que exista una identidad externa (p. ej. sincronizado desde Twenty).
  // URL del registro en Twenty («Open in CRM», F-1). Sustituye a la columna de procedencia: con todo el CRM
  // viniendo de Twenty, saber que viene de Twenty no informa — poder abrirlo allí, sí.
  const crmUrlByClient = new Map(
    identities.map((i) => [i.internalId, (i.metadata as { url?: string } | null)?.url ?? null]),
  );
  // **Empresa o particular**, DERIVADO de la identidad: un cliente que llega de una `company` de Twenty es una
  // empresa; el que llega de una `person` con el rol `INDIVIDUAL_CLIENT` es un particular (ADR-010). No se guarda en
  // ninguna columna a propósito: sería un tercer valor que podría quedarse viejo respecto a Twenty, que es su dueño.
  const externalTypeByClient = new Map(identities.map((i) => [i.internalId, i.externalType]));
  const clientKind = (id: string) =>
    externalTypeByClient.get(id) === 'person' ? t('crm.kindIndividual') : t('crm.kindCompany');
  // Lo que enseñan «Tipo de organización» y «Relación»: de una empresa, lo que guardó el pull; de una persona, lo que
  // le corresponde por ser cliente individual (owner 2026-10-04). Ver `lib/client-crm-display.ts`.
  const display = (r: Client) =>
    clientCrmDisplay({
      externalType: externalTypeByClient.get(r.id),
      industry: r.industry,
      relationshipRoles: r.relationshipRoles,
    });
  const rolesText = (r: Client) =>
    display(r)
      .relationshipRoles.map((x) => enumLabel(x))
      .join(' · ');

  const nameCol: Column<Client> = {
    header: t('entity.client'),
    value: (r) => r.name,
    cell: (r) => (
      <RecordLink entity="client" id={r.id} className="font-medium underline-offset-2 hover:underline">
        {r.name}
      </RecordLink>
    ),
  };
  const moneyCol = (header: string, pick: (f: ClientFigures) => ClientFigures['pipeline'], tone?: string): Column<Client> => ({
    header,
    className: 'w-40 text-right',
    value: (r) => moneyValue(fig(r.id) && pick(fig(r.id)!)),
    cell: (r) => {
      const text = money(fig(r.id) && pick(fig(r.id)!));
      return text ? <span className={`tabular-nums ${tone ?? ''}`}>{text}</span> : <span className="text-fg-subtle">—</span>;
    },
  });
  const byView: Record<Exclude<ClientView, 'general'>, Column<Client>[]> = {
    commercial: [
      nameCol,
      { header: t('field.relationshipRoles'), value: (r) => rolesText(r) || null, facet: true, cell: (r) => <span className="text-xs text-fg-muted">{rolesText(r) || '—'}</span> },
      { header: t('crm.colOpenOpps'), className: 'w-36 text-right', value: (r) => fig(r.id)?.openOpps ?? 0, cell: (r) => <span className="tabular-nums">{fig(r.id)?.openOpps || '—'}</span> },
      moneyCol(t('crm.colPipeline'), (f) => f.pipeline),
      {
        header: t('crm.colNextClose'),
        className: 'w-36',
        value: (r) => fig(r.id)?.nextClose ?? null,
        cell: (r) => {
          const d = fig(r.id)?.nextClose;
          return d ? <span className={`text-xs ${d < today ? 'font-medium text-danger' : 'text-fg-muted'}`}>{formatDate(d)}</span> : <span className="text-fg-subtle">—</span>;
        },
      },
    ],
    operations: [
      nameCol,
      { header: t('crm.colLiveCollabs'), className: 'w-40 text-right', value: (r) => fig(r.id)?.liveCollabs ?? 0, cell: (r) => <span className="tabular-nums">{fig(r.id)?.liveCollabs || '—'}</span> },
      {
        header: t('projects.colNextAction'),
        value: (r) => fig(r.id)?.nextAction?.text ?? null,
        cell: (r) => {
          const na = fig(r.id)?.nextAction;
          if (!na) return <span className="text-fg-subtle">—</span>;
          return (
            <span className="text-sm">
              <RecordLink entity="project" id={na.projectId} focus="nextAction" className="underline-offset-2 hover:underline">{na.text}</RecordLink>
              {na.date && <span className={`ml-2 text-xs ${na.date < today ? 'font-medium text-danger' : 'text-fg-muted'}`}>{formatDate(na.date)}</span>}
              <span className="ml-2 text-xs text-fg-subtle">{na.projectName}</span>
            </span>
          );
        },
      },
    ],
    finance: [
      nameCol,
      moneyCol(t('crm.colInvoicedYear', { year: today.slice(0, 4) }), (f) => f.invoiced),
      moneyCol(t('projects.moneyPaid'), (f) => f.paid),
      moneyCol(t('projects.moneyOutstanding'), (f) => f.outstanding),
      moneyCol(t('crm.colOverdue'), (f) => f.overdue, 'text-danger'),
    ],
  };

  const generalColumns: Column<Client>[] = [
    {
      header: t('entity.client'),
      value: (r) => r.name,
      cell: (r) => (
        <RecordLink entity="client" id={r.id} className="font-medium underline-offset-2 hover:underline">
          {r.name}
        </RecordLink>
      ),
    },
    {
      header: t('field.kind'),
      className: 'w-28',
      value: (r) => clientKind(r.id),
      facet: true,
      cell: (r) => <span className="text-xs text-fg-muted">{clientKind(r.id)}</span>,
    },
    { header: t('field.status'), value: (r) => enumLabel(r.status), facet: true, cell: (r) => <ClientStatusControl id={r.id} current={r.status} /> },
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
    // **Relación** (M46): qué es esta ficha para el negocio —cuenta comercial, proveedor, colaborador, prescriptor—,
    // tal como lo marca Twenty, que es su dueño. Lo pidió el owner (2026-10-03) porque en la lista de Clientes
    // conviven empresas que no son clientes y hasta ahora nada las distinguía. Los clientes particulares salen como
    // «Cuenta comercial» (derivado, 2026-10-04); los nativos de CT, vacíos.
    // Con varios roles el valor es la combinación: la faceta compara la celda entera, así que «Proveedor ·
    // Colaborador» es su propia opción — lo que se ve en la columna es lo que se puede elegir en el filtro.
    {
      header: t('field.relationshipRoles'),
      value: (r) => rolesText(r) || null,
      facet: true,
      cell: (r) => {
        const text = rolesText(r);
        return text ? <span className="text-xs text-fg-muted">{text}</span> : '—';
      },
    },
    {
      header: t('crm.openInCrm'),
      className: 'w-28',
      cell: (r) => {
        const url = crmUrlByClient.get(r.id);
        return url ? <ExternalSourceLink url={url} label={t('crm.openInCrm')} /> : <span className="text-fg-subtle">—</span>;
      },
    },
  ];

  const columns = view === 'general' ? generalColumns : byView[view];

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
            href: href({ status: f.key }),
            count: f.status ? allClients.filter((c) => c.status === f.status).length : allClients.length,
          }))}
          trailing={
            <ViewSwitch
              label={t('projects.viewLabel')}
              active={view}
              views={CLIENT_VIEWS.map((v) => ({ key: v, label: t(`crm.clientView.${v}` as MessageKey), href: href({ view: v }) }))}
            />
          }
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
