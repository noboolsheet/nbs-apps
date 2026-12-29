import Link from 'next/link';
import { getDb } from '@ct/db';
import { LIST_LIMIT, getOrganization, listProjects, type ProjectWithDerived } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { type Column } from '@/components/ui/entity-table';
import { RecordTable } from '@/components/ui/record-table';
import { HealthBadge, healthLabel } from '@/components/ui/health-badge';
import { StatusBadge } from '@/components/ui/status-badge';
import { ProgressBar } from '@/components/ui/progress-bar';
import { ListPage } from '@/components/ui/list-page';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { ProjectStatusControl } from '@/components/projects/forms';
import { NewRecordButton } from '@/components/ui/new-record-button';
import { RecordLink } from '@/components/ui/record-link';
import { enumLabel } from '@/lib/labels';
import { t, type MessageKey } from '@/lib/i18n';
import { CollabCard } from '@/components/projects/collab-card';
import { EmptyState } from '@/components/ui/empty-state';
import { PROJECT_VIEWS, boardColumns, buildTimeline, parseProjectView, type ProjectView } from '@/lib/project-views';
import { formatDate } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

// Las keys de TABS son claves lógicas (filtrado + query `?tab=`); NO se traducen. Sólo se traduce su etiqueta visible.
// Orden: Activos primero (vista por defecto al entrar); "Todos" al final.
const TABS = ['Active', 'At Risk', 'Blocked', 'Completed', 'All'] as const;
const TAB_LABEL: Record<string, string> = {
  All: t('projects.tabAll'),
  Active: t('filter.active'),
  'At Risk': t('health.atRisk'),
  Blocked: t('projects.tabBlocked'),
  Completed: t('projects.tabCompleted'),
};
const COMPLETED = ['DELIVERED', 'CLOSED', 'ARCHIVED'];

function matchesTab(p: ProjectWithDerived, tab: string): boolean {
  switch (tab) {
    case 'Active':
      return p.status === 'ACTIVE';
    case 'At Risk':
      return p.health === 'AT_RISK';
    case 'Blocked':
      return p.status === 'BLOCKED' || p.status === 'WAITING';
    case 'Completed':
      return COMPLETED.includes(p.status);
    default:
      return true;
  }
}

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; view?: string }>;
}) {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const db = getDb();
  const [all, org] = await Promise.all([listProjects(db, ctx.org, undefined, LIST_LIMIT), getOrganization(db, ctx.org)]);
  const sp = await searchParams;
  const tab = sp.tab ?? 'Active'; // sin query → Activos (vista por defecto)
  const view = parseProjectView(sp.view);
  const rows = all.filter((p) => matchesTab(p, tab));
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: org.settings.timezone || 'UTC' }).format(new Date());
  // La URL de una pestaña o una vista conserva la otra mitad (`?tab=` y `?view=` son independientes).
  const qs = (next: { tab?: string; view?: ProjectView }) => {
    const q = new URLSearchParams();
    const tb = next.tab ?? tab;
    const vw = next.view ?? view;
    if (tb !== 'Active') q.set('tab', tb);
    if (vw !== 'table') q.set('view', vw);
    const str = q.toString();
    return str ? `/projects?${str}` : '/projects';
  };
  // Tablero: reparte por estado, así que no filtra por pestaña; los cerrados (entregadas/cerradas) sólo si hay.
  const boardRows = all.filter((p) => p.status !== 'ARCHIVED');

  const columns: Column<ProjectWithDerived>[] = [
    {
      header: t('entity.project'),
      value: (r) => r.name,
      cell: (r) => (
        <RecordLink entity="project" id={r.id} className="font-medium underline-offset-2 hover:underline">
          {r.name}
        </RecordLink>
      ),
    },
    {
      header: t('projects.colRelated'),
      // ADR-011: una sola lista para todos los encargos; el cliente es el filtro natural para verlos por cliente.
      facet: true,
      value: (r) => (r.personal ? t('projects.personal') : (r.clientName ?? r.contactName ?? null)),
      cell: (r) =>
        r.personal ? (
          <span className="inline-flex items-center rounded-full bg-neutral-soft px-2 py-0.5 text-xs font-medium text-neutral-soft-fg">
            {t('projects.personal')}
          </span>
        ) : (
          (r.clientName ?? r.contactName ?? '—')
        ),
    },
    // El «tipo» de la colaboración es su servicio (ADR-011). Dato del usuario: no se traduce.
    { header: t('projects.colService'), value: (r) => r.serviceName, facet: true, cell: (r) => <span className="text-xs text-fg-muted">{r.serviceName ?? '—'}</span> },
    { header: t('field.status'), value: (r) => enumLabel(r.status), facet: true, cell: (r) => (r.status === 'CLOSED' ? <StatusBadge status={r.status} /> : <ProjectStatusControl id={r.id} current={r.status} />) },
    {
      header: t('projects.colNextAction'),
      value: (r) => r.nextAction,
      cell: (r) =>
        r.nextAction || r.nextActionDate ? (
          <span className="text-sm">
            {r.nextAction ?? '—'}
            {r.nextActionDate ? <span className="ml-2 text-xs text-fg-muted">{formatDate(r.nextActionDate)}</span> : null}
          </span>
        ) : (
          <span className="text-fg-muted">—</span>
        ),
    },
    { header: t('projects.colHealth'), value: (r) => healthLabel(r.health), facet: true, cell: (r) => <HealthBadge health={r.health} /> },
    { header: t('projects.colProgress'), value: (r) => r.progress, cell: (r) => <ProgressBar value={r.progress} /> },
  ];

  const switcher = (
    <span className="inline-flex overflow-hidden rounded-lg border border-line text-sm" role="group" aria-label={t('projects.viewLabel')}>
      {PROJECT_VIEWS.map((v) => (
        <Link
          key={v}
          href={qs({ view: v })}
          aria-current={v === view ? 'page' : undefined}
          className={`px-2.5 py-1 ${v === view ? 'bg-surface-muted font-medium text-fg' : 'text-fg-muted hover:bg-surface-muted'}`}
        >
          {t(`projects.view.${v}` as MessageKey)}
        </Link>
      ))}
    </span>
  );
  const tasksLink = (
    <Link className="text-sm text-link underline-offset-2 hover:underline" href="/tasks">
      {t('projects.allTasksLink')}
    </Link>
  );

  return (
    <ListPage
      title={t('nav.projects')}
      action={<NewRecordButton entity="project" />}
      filters={
        view === 'board' ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-fg-muted">{t('projects.boardHint')}</span>
            <span className="flex items-center gap-4">
              {switcher}
              {tasksLink}
            </span>
          </div>
        ) : (
          <FilterTabs
            activeKey={tab}
            tabs={TABS.map((tab_) => ({
              key: tab_,
              label: TAB_LABEL[tab_] ?? tab_,
              href: qs({ tab: tab_ }),
              count: all.filter((p) => matchesTab(p, tab_)).length,
            }))}
            // El enlace a la vista global de tareas va en la fila de los filtros, no pegado al botón de crear.
            trailing={
              <span className="flex items-center gap-4">
                {switcher}
                {tasksLink}
              </span>
            }
          />
        )
      }
    >
      {view === 'table' && (
        <RecordTable
          columns={columns}
          rows={rows}
          truncatedAt={LIST_LIMIT}
          getKey={(r) => r.id}
          empty={{ title: t('projects.emptyView'), hint: t('common.createWithNewButton') }}
          selectable
          archive={{ entityType: 'project' }}
        />
      )}

      {view === 'cards' &&
        (rows.length === 0 ? (
          <EmptyState title={t('projects.emptyView')} hint={t('common.createWithNewButton')} />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((p) => (
              <li key={p.id}>
                <CollabCard p={p} today={today} />
              </li>
            ))}
          </ul>
        ))}

      {view === 'board' && (
        // Sin arrastrar (como en Oportunidades): el estado se cambia con el selector de cada tarjeta.
        <div className="flex gap-3 overflow-x-auto pb-2">
          {boardColumns(boardRows).map((col) => (
            <section key={col.status} className="flex min-w-56 flex-1 flex-col gap-2 rounded-xl bg-surface-muted/50 p-2">
              <h2 className="flex items-center justify-between px-1 text-sm font-semibold">
                {enumLabel(col.status)}
                <span className="text-xs font-normal text-fg-subtle">{col.rows.length}</span>
              </h2>
              {col.rows.length === 0 ? (
                <p className="px-1 py-2 text-xs text-fg-subtle">{t('projects.boardEmpty')}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {col.rows.map((p) => (
                    <li key={p.id} className="flex flex-col gap-1.5">
                      <CollabCard p={p} today={today} showStatus={false} />
                      {p.status !== 'CLOSED' && (
                        <div className="px-1">
                          <ProjectStatusControl id={p.id} current={p.status} />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}

      {view === 'timeline' && <TimelineView rows={rows} today={today} />}
    </ListPage>
  );
}

/** Cronograma: una barra por colaboración, de su inicio a su fecha objetivo, sobre un eje de meses. */
function TimelineView({ rows, today }: { rows: ProjectWithDerived[]; today: string }) {
  if (rows.length === 0) return <EmptyState title={t('projects.emptyView')} hint={t('common.createWithNewButton')} />;
  const tl = buildTimeline(rows, today);
  const monthFmt = new Intl.DateTimeFormat('es-ES', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  return (
    <div className="flex flex-col gap-4">
      {tl.bars.length === 0 ? (
        <EmptyState title={t('projects.timelineNoDates')} hint={t('projects.timelineNoDatesHint')} />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <div className="min-w-[48rem]">
            <div className="grid grid-cols-[14rem_1fr] border-b border-line text-xs text-fg-muted">
              <span className="px-3 py-2">{t('entity.project')}</span>
              <div className="relative h-8">
                {tl.months.map((m) => (
                  <span key={m.date} className="absolute top-0 h-full border-l border-line-subtle pl-1.5 pt-2" style={{ left: `${m.left}%` }}>
                    {monthFmt.format(new Date(`${m.date}T00:00:00Z`))}
                  </span>
                ))}
              </div>
            </div>
            <ul>
              {tl.bars.map((b) => (
                <li key={b.row.id} className="grid grid-cols-[14rem_1fr] items-center border-b border-line-subtle last:border-b-0">
                  <span className="min-w-0 px-3 py-2 text-sm">
                    <RecordLink entity="project" id={b.row.id} className="block truncate font-medium underline-offset-2 hover:underline">
                      {b.row.name}
                    </RecordLink>
                    <span className="block truncate text-xs text-fg-muted">
                      {[b.row.clientName ?? b.row.contactName, enumLabel(b.row.status)].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <div className="relative h-10">
                    {tl.months.map((m) => (
                      <span key={m.date} aria-hidden className="absolute top-0 h-full border-l border-line-subtle" style={{ left: `${m.left}%` }} />
                    ))}
                    {tl.todayAt != null && (
                      <span aria-hidden className="absolute top-0 z-10 h-full border-l-2 border-primary" style={{ left: `${tl.todayAt}%` }} />
                    )}
                    {b.milestone ? (
                      <span
                        className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-primary"
                        style={{ left: `${b.left}%` }}
                        title={t('projects.timelineTarget', { date: formatDate(b.row.targetDate) })}
                      />
                    ) : (
                      <span
                        className={`absolute top-1/2 h-4 -translate-y-1/2 rounded ${
                          b.row.health === 'AT_RISK' ? 'bg-danger/70' : 'bg-primary/70'
                        } ${b.openEnd ? 'rounded-r-none bg-gradient-to-r from-primary/70 to-transparent' : ''}`}
                        style={{ left: `${b.left}%`, width: `${b.width}%` }}
                        title={`${formatDate(b.row.startDate)} – ${b.row.targetDate ? formatDate(b.row.targetDate) : t('projects.timelineOpen')}`}
                      />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {tl.undated.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">{t('projects.timelineUndated', { n: tl.undated.length })}</h2>
          <p className="text-xs text-fg-muted">{t('projects.timelineUndatedHint')}</p>
          <ul className="flex flex-wrap gap-2">
            {tl.undated.map((p) => (
              <li key={p.id}>
                <RecordLink entity="project" id={p.id} focus="startDate" className="rounded-lg border border-line bg-surface px-2.5 py-1 text-sm hover:bg-surface-muted">
                  {p.name}
                </RecordLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
