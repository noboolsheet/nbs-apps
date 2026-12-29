import { getDb } from '@ct/db';
import { listDecisions , LIST_LIMIT } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { type Column } from '@/components/ui/entity-table';
import { RecordTable } from '@/components/ui/record-table';
import { ListPage } from '@/components/ui/list-page';
import { DecisionStatusControl } from '@/components/knowledge/forms';
import { NewRecordButton } from '@/components/ui/new-record-button';
import { RecordLink } from '@/components/ui/record-link';
import { StatusBadge } from '@/components/ui/status-badge';
import { ViewSwitch } from '@/components/ui/view-switch';
import { EmptyState } from '@/components/ui/empty-state';
import { byMonth, decisionChains, decisionDate } from '@/lib/knowledge-views';
import { enumLabel } from '@/lib/labels';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

type Decision = Awaited<ReturnType<typeof listDecisions>>[number];

/** Mes `YYYY-MM` → «diciembre de 2026», con la misma convención de idioma que el resto de fechas. */
function monthLabel(month: string): string {
  return new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
}

/**
 * Decisiones (plan UI/UX, fase 7): por defecto en **línea temporal** —por mes, lo más reciente arriba— con la
 * **cadena** de cada decisión (ADR-006: cuál reemplaza a cuál) dibujada de la más antigua a la vigente. La tabla de
 * siempre sigue en `?view=table`.
 */
export default async function DecisionsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const view = (await searchParams).view === 'table' ? 'table' : 'timeline';
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const rows = await listDecisions(getDb(), ctx.org, undefined, LIST_LIMIT);
  // A-2 (ADR-006): la cadena de reemplazo se resuelve en memoria con las filas ya cargadas (la relación es
  // decisión→decisión dentro de la misma lista, así que no hace falta otra query).
  const titleById = new Map(rows.map((r) => [r.id, r.title]));
  const supersededBy = new Map<string, string>();
  for (const r of rows) if (r.supersedesDecisionId) supersededBy.set(r.supersedesDecisionId, r.id);

  const columns: Column<Decision>[] = [
    {
      header: t('entity.decision'),
      value: (r) => r.title,
      cell: (r) => (
        <RecordLink entity="decision" id={r.id} className="font-medium underline-offset-2 hover:underline">
          {r.title}
        </RecordLink>
      ),
    },
    { header: t('knowledge.detailLink'), value: (r) => r.decision, cell: (r) => <span className="line-clamp-1 text-fg-muted">{r.decision}</span> },
    {
      header: t('knowledge.chainLink'),
      className: 'w-56',
      cell: (r) => {
        const olderId = r.supersedesDecisionId;
        const newerId = supersededBy.get(r.id);
        if (!olderId && !newerId) return <span className="text-fg-subtle">—</span>;
        return (
          <span className="flex flex-col gap-0.5 text-xs">
            {olderId && (
              <span className="text-fg-muted">
                {t('knowledge.supersedes')}{' '}
                <RecordLink entity="decision" id={olderId} className="underline-offset-2 hover:underline">
                  {titleById.get(olderId) ?? t('knowledge.decisionFallback')}
                </RecordLink>
              </span>
            )}
            {newerId && (
              <span className="text-fg-muted">
                {t('knowledge.supersededBy')}{' '}
                <RecordLink entity="decision" id={newerId} className="underline-offset-2 hover:underline">
                  {titleById.get(newerId) ?? t('knowledge.decisionFallback')}
                </RecordLink>
              </span>
            )}
          </span>
        );
      },
    },
    { header: t('field.status'), value: (r) => enumLabel(r.status), facet: true, cell: (r) => <DecisionStatusControl id={r.id} current={r.status} /> },
  ];

  const chains = decisionChains(rows);
  const action = (
    <span className="flex items-center gap-3">
      <ViewSwitch
        label={t('common.view')}
        active={view}
        views={[
          { key: 'timeline', label: t('decisions.view.timeline'), href: '/knowledge/decisions' },
          { key: 'table', label: t('decisions.view.table'), href: '/knowledge/decisions?view=table' },
        ]}
      />
      <NewRecordButton entity="decision" />
    </span>
  );

  if (view === 'timeline') {
    return (
      <ListPage title={t('decisions.title')} count={rows.length} action={action}>
        {rows.length === 0 ? (
          <EmptyState title={t('knowledge.decisionsEmpty')} hint={t('knowledge.decisionsEmptyHint')} />
        ) : (
          <div className="flex max-w-4xl flex-col gap-6">
            {byMonth(rows).map((g) => (
              <section key={g.month} className="flex flex-col gap-3">
                <h2 className="text-sm font-semibold text-fg-muted first-letter:uppercase">{monthLabel(g.month)}</h2>
                <ol className="flex flex-col gap-3 border-l-2 border-line pl-5">
                  {g.items.map((r) => {
                    const chain = chains.get(r.id);
                    return (
                      <li key={r.id} className="relative flex flex-col gap-1.5 rounded-lg border border-line bg-surface px-4 py-3 text-sm">
                        <span
                          aria-hidden
                          className={`absolute -left-[1.6rem] top-4 size-3 rounded-full border-2 border-canvas ${r.status === 'APPROVED' ? 'bg-success' : r.status === 'SUPERSEDED' ? 'bg-fg-subtle' : 'bg-warning'}`}
                        />
                        <span className="flex flex-wrap items-start justify-between gap-2">
                          <RecordLink entity="decision" id={r.id} className={`min-w-0 font-medium hover:underline ${r.status === 'SUPERSEDED' ? 'text-fg-muted line-through decoration-fg-subtle' : ''}`}>
                            {r.title}
                          </RecordLink>
                          <span className="flex shrink-0 items-center gap-2">
                            <span className="text-xs tabular-nums text-fg-subtle">{formatDate(decisionDate(r))}</span>
                            <StatusBadge status={r.status} />
                          </span>
                        </span>
                        <p className="line-clamp-2 text-fg-muted">{r.decision}</p>
                        {chain && (
                          <p className="flex flex-wrap items-center gap-1 text-xs text-fg-muted">
                            <span>{t('decisions.chainLabel')}</span>
                            {chain.map((c, i) => (
                              <span key={c.id} className="flex items-center gap-1">
                                {i > 0 && <span aria-hidden>→</span>}
                                {c.id === r.id ? (
                                  <span className="font-medium text-fg" aria-current="true">{c.title}</span>
                                ) : (
                                  <RecordLink entity="decision" id={c.id} className="hover:underline">{c.title}</RecordLink>
                                )}
                              </span>
                            ))}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        )}
      </ListPage>
    );
  }

  return (
    <ListPage
      title={t('decisions.title')}
      count={rows.length}
      action={action}
    >
      <RecordTable
        columns={columns}
        rows={rows}
        getKey={(r) => r.id}
        truncatedAt={LIST_LIMIT}
        empty={{ title: t('knowledge.decisionsEmpty'), hint: t('knowledge.decisionsEmptyHint') }}
        selectable
        archive={{ entityType: 'decision' }}
      />
    </ListPage>
  );
}
