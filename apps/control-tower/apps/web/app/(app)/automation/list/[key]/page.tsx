import { notFound } from 'next/navigation';
import { getDb } from '@ct/db';
import { getAutomation, listAutomationRuns, listSyncRuns } from '@ct/application';
import { isAppError } from '@ct/shared';
import { getCurrentContext } from '@/lib/auth-context';
import { StatusBadge } from '@/components/ui/status-badge';
import { DescriptionList, type DLItem } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { AutomationActions } from '@/components/automation/automation-actions';
import { ToneIcon } from '@/components/automation/health-tone';
import { runSummary, runTone } from '@/lib/system-health';
import { enumLabel } from '@/lib/labels';
import { t, type MessageKey } from '@/lib/i18n';
import { formatDateTime } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

type HistoryRow = { id: string; status: string; startedAt: Date; what: string };

/**
 * Ficha de una automatización (fase 9 UI/UX): qué hace, sus botones y su **historial**. Los barridos lo sacan de
 * `automation_runs` (E-8) y las sincronizaciones de `sync_runs` (F-16); el núcleo y las de evento no tienen historial
 * propio —sus fallos están en Estado del sistema— y lo dicen. El detalle técnico va plegado debajo.
 */
export default async function AutomationDetailPage({ params }: { params: Promise<{ key: string }> }) {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const { key } = await params;
  const db = getDb();
  let detail;
  try {
    detail = await getAutomation(db, ctx.org, decodeURIComponent(key));
  } catch (e) {
    if (isAppError(e) && e.kind === 'NOT_FOUND') notFound();
    throw e;
  }

  let history: HistoryRow[] | null = null;
  if (detail.kind === 'sweep') {
    const runs = await listAutomationRuns(db, ctx.org, detail.key);
    history = runs.map((r, i) => ({ id: `${i}`, status: r.status, startedAt: r.startedAt, what: runSummary(r.result, r.error) }));
  } else if (detail.kind === 'sync' && detail.provider) {
    const runs = await listSyncRuns(db, ctx.org, 50, detail.provider);
    history = runs.map((r) => ({
      id: r.id,
      status: r.status,
      startedAt: r.startedAt,
      what:
        r.error ??
        t('automation.syncCounts', { created: r.created, updated: r.updated, archived: r.archived, skipped: r.skippedCount }),
    }));
  }

  const doesKey = `automation.does.${detail.key}` as MessageKey;
  const does = t(doesKey) === doesKey ? null : t(doesKey);
  const technical: DLItem[] = [
    { label: t('automation.panelWhat'), value: detail.description },
    { label: t('automation.panelFrequency'), value: detail.frequencyLabel },
    { label: t('automation.panelTrigger'), value: detail.triggerLabel },
    { label: t('automation.panelScope'), value: detail.scope === 'org' ? t('automation.scopeOrg') : t('automation.scopeGlobal') },
    {
      label: t('automation.panelRequirements'),
      value: (
        <ul className="list-disc pl-4">
          {detail.requirements.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      ),
    },
    { label: t('automation.panelPauseEffect'), value: detail.pauseEffect },
    ...(detail.notes ? [{ label: t('field.notes'), value: detail.notes }] : []),
    { label: t('automation.keyLabel'), value: <code>{detail.key}</code> },
  ];

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-title font-semibold tracking-tight">{detail.title}</h1>
          <StatusBadge status={detail.status} />
        </div>
        <p className="text-sm text-fg-muted">{does ?? detail.description}</p>
        <AutomationActions
          automationKey={detail.key}
          status={detail.status}
          toggleable={detail.toggleable}
          runnable={detail.runnable}
        />
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="border-b border-line pb-2 text-section font-semibold tracking-tight">{t('automation.historyTitle')}</h2>
        {history === null ? (
          <p className="text-sm text-fg-muted">{t('automation.historyHintOther')}</p>
        ) : history.length === 0 ? (
          <EmptyState title={t('automation.historyEmpty')} />
        ) : (
          <>
            <p className="mb-2 text-xs text-fg-subtle">
              {detail.kind === 'sweep' ? t('automation.historyHintSweep') : t('automation.historyHintSync')}
            </p>
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full text-sm">
                <thead className="bg-surface-muted text-left text-xs text-fg-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">{t('automation.colWhen')}</th>
                    <th scope="col" className="px-3 py-2 font-medium">{t('field.status')}</th>
                    <th scope="col" className="px-3 py-2 font-medium">{t('automation.colResult')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {history.map((h) => (
                    <tr key={h.id}>
                      <td className="whitespace-nowrap px-3 py-2">{formatDateTime(h.startedAt)}</td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <span className="inline-flex items-center gap-1.5">
                          <ToneIcon tone={runTone(h.status)} className="size-3.5" />
                          {enumLabel(h.status)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-fg-muted">{h.what}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <details className="rounded-lg border border-line bg-surface px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium">{t('automation.technical')}</summary>
        <div className="mt-3">
          <DescriptionList items={technical} />
        </div>
      </details>
    </div>
  );
}
