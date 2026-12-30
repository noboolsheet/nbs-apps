import { getDb } from '@ct/db';
import { listDecisions, LIST_LIMIT } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { ListPage } from '@/components/ui/list-page';
import { NewRecordButton } from '@/components/ui/new-record-button';
import { RecordLink } from '@/components/ui/record-link';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState } from '@/components/ui/empty-state';
import { byMonth, decisionChains, decisionDate } from '@/lib/knowledge-views';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

/** Mes `YYYY-MM` → «diciembre de 2026», con la misma convención de idioma que el resto de fechas. */
function monthLabel(month: string): string {
  return new Intl.DateTimeFormat('es-ES', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T00:00:00Z`));
}

/**
 * Decisiones (plan UI/UX, fase 7): en **línea temporal** —por mes, lo más reciente arriba— con la **cadena** de
 * cada decisión (ADR-006: cuál reemplaza a cuál) dibujada de la más antigua a la vigente. Es la única vista desde el
 * 2026-12-30 (owner): la tabla se retiró; el estado se cambia en el panel de cada decisión.
 */
export default async function DecisionsPage() {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const rows = await listDecisions(getDb(), ctx.org, undefined, LIST_LIMIT);
  const chains = decisionChains(rows);
  const action = <NewRecordButton entity="decision" />;

  return (
    <ListPage title={t('decisions.title')} count={rows.length} action={action}>
      {rows.length === 0 ? (
        <EmptyState title={t('knowledge.decisionsEmpty')} />
      ) : (
        <div className="flex max-w-4xl flex-col gap-6">
          {byMonth(rows).map((g) => (
            <section key={g.month} className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-fg-muted first-letter:uppercase">
                {monthLabel(g.month)}
              </h2>
              <ol className="flex flex-col gap-3 border-l-2 border-line pl-5">
                {g.items.map((r) => {
                  const chain = chains.get(r.id);
                  return (
                    <li
                      key={r.id}
                      className="relative flex flex-col gap-1.5 rounded-lg border border-line bg-surface px-4 py-3 text-sm"
                    >
                      <span
                        aria-hidden
                        className={`absolute -left-[1.6rem] top-4 size-3 rounded-full border-2 border-canvas ${r.status === 'APPROVED' ? 'bg-success' : r.status === 'SUPERSEDED' ? 'bg-fg-subtle' : 'bg-warning'}`}
                      />
                      <span className="flex flex-wrap items-start justify-between gap-2">
                        <RecordLink
                          entity="decision"
                          id={r.id}
                          className={`min-w-0 font-medium hover:underline ${r.status === 'SUPERSEDED' ? 'text-fg-muted line-through decoration-fg-subtle' : ''}`}
                        >
                          {r.title}
                        </RecordLink>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className="text-xs tabular-nums text-fg-subtle">
                            {formatDate(decisionDate(r))}
                          </span>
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
                                <span className="font-medium text-fg" aria-current="true">
                                  {c.title}
                                </span>
                              ) : (
                                <RecordLink entity="decision" id={c.id} className="hover:underline">
                                  {c.title}
                                </RecordLink>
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
