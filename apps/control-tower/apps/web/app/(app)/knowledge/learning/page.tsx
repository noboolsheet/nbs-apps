import { getDb } from '@ct/db';
import { listLearningItems } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { EmptyState } from '@/components/ui/empty-state';
import { NewRecordButton } from '@/components/ui/new-record-button';
import { RecordLink } from '@/components/ui/record-link';
import { ExternalSourceLink } from '@/components/ui/external-source-link';
import { ViewSwitch } from '@/components/ui/view-switch';
import { LearningList } from '@/components/learning/learning-list';
import { LEARNING_COLUMNS, learningTopics } from '@/lib/knowledge-views';
import { enumLabel } from '@/lib/labels';
import { t } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

/**
 * **Ruta de aprendizaje visual** (plan UI/UX, fase 7). Arriba, el avance de cada tema; debajo, la ruta en columnas
 * Planificado → En curso → Completado (lo pausado, aparte). El % **se deriva del estado** —completados sobre el
 * total del tema—: la owner quitó el «Progreso (%)» por ítem el 2026-09-27 y confirmó el 2026-12-29 que no vuelva.
 * La tabla de siempre sigue en `?view=table`.
 */
export default async function LearningPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const sp = await searchParams;
  const view = sp.view === 'table' ? 'table' : 'path';
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const items = await listLearningItems(getDb(), ctx.org);
  const topics = learningTopics(items);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-3">
        <h1 className="text-title font-semibold tracking-tight">
          {t('knowledge.learningPathTitle')} <span className="font-normal text-fg-subtle">({items.length})</span>
        </h1>
        <span className="flex items-center gap-3">
          <ViewSwitch
            label={t('common.view')}
            active={view}
            views={[
              { key: 'path', label: t('learning.view.path'), href: '/knowledge/learning' },
              { key: 'table', label: t('learning.view.table'), href: '/knowledge/learning?view=table' },
            ]}
          />
          <NewRecordButton entity="learning" />
        </span>
      </div>
      {items.length === 0 ? (
        <EmptyState title={t('knowledge.learningEmpty')} hint={t('knowledge.learningEmptyHint')} />
      ) : view === 'table' ? (
        <LearningList items={items} />
      ) : (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="border-b border-line pb-2 text-lg font-semibold">{t('learning.topicsTitle')}</h2>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {topics.map((tp) => (
                <li key={tp.sector ?? '∅'} className="flex flex-col gap-2 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={tp.sector ? 'font-medium' : 'text-fg-muted'}>{tp.sector ?? t('learning.noTopic')}</span>
                    <span className="text-xs tabular-nums text-fg-muted">{t('learning.topicDone', { done: tp.completed, total: tp.total })}</span>
                  </span>
                  <span
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={tp.pct}
                    aria-label={tp.sector ?? t('learning.noTopic')}
                    className="h-2 overflow-hidden rounded-full bg-line"
                  >
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${tp.pct}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="border-b border-line pb-2 text-lg font-semibold">{t('learning.pathTitle')}</h2>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {LEARNING_COLUMNS.map((status) => {
                const col = items.filter((i) => i.status === status);
                return (
                  <div key={status} className="flex min-w-56 flex-1 flex-col gap-2 rounded-lg bg-surface-muted/50 p-2">
                    <h3 className="flex items-center justify-between px-1 text-sm font-semibold">
                      {enumLabel(status)} <span className="text-xs font-normal tabular-nums text-fg-subtle">{col.length}</span>
                    </h3>
                    {col.length === 0 ? (
                      <p className="px-1 text-xs text-fg-subtle">{t('learning.columnEmpty')}</p>
                    ) : (
                      <ul className="flex flex-col gap-2">
                        {col.map((i) => (
                          <li key={i.id} className="flex flex-col gap-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
                            <RecordLink entity="learning" id={i.id} className="font-medium hover:underline">{i.title}</RecordLink>
                            <span className="text-xs text-fg-muted">{[i.kind, i.sector].filter(Boolean).join(' · ')}</span>
                            {i.url && <ExternalSourceLink url={i.url} label={t('common.open')} />}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
