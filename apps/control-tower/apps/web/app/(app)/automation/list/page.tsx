import Link from 'next/link';
import { getDb } from '@ct/db';
import { lastAutomationRuns, latestSyncRunByProvider, listAutomations, type AutomationRow } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState } from '@/components/ui/empty-state';
import { ViewSwitch } from '@/components/ui/view-switch';
import { AutomationLink } from '@/components/automation/automation-link';
import { ToneIcon } from '@/components/automation/health-tone';
import { runSummary, runTone } from '@/lib/system-health';
import { t, type MessageKey } from '@/lib/i18n';
import { formatDateTime } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

const TECH_SECTIONS: { kind: AutomationRow['kind']; title: string; hint?: string }[] = [
  { kind: 'core', title: t('automation.groupCore'), hint: t('automation.groupCoreHint') },
  { kind: 'event', title: t('automation.groupEvent'), hint: t('automation.groupEventHint') },
  { kind: 'sync', title: t('automation.groupSync'), hint: t('automation.groupSyncHint') },
  { kind: 'sweep', title: t('automation.groupSweep'), hint: t('automation.groupSweepHint') },
];

/** Vista de negocio (fase 9 UI/UX): agrupadas por lo que hacen por ti, sin el núcleo del motor (está en la técnica). */
const BUSINESS_SECTIONS: { kind: AutomationRow['kind']; title: string; hint: string }[] = [
  { kind: 'sync', title: t('automation.bizGroup.sync'), hint: t('automation.bizGroup.syncHint') },
  { kind: 'event', title: t('automation.bizGroup.event'), hint: t('automation.bizGroup.eventHint') },
  { kind: 'sweep', title: t('automation.bizGroup.sweep'), hint: t('automation.bizGroup.sweepHint') },
];

/** Frase corta de lo que hace; si una automatización nueva no la tiene aún, su descripción del catálogo. */
function purpose(r: AutomationRow): string {
  const key = `automation.does.${r.key}` as MessageKey;
  const text = t(key);
  return text === key ? r.description : text;
}

type LastRun = { status: string; startedAt: Date; what: string };

export default async function AutomationsListPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const { view } = await searchParams;
  const technical = view === 'tech';
  const db = getDb();
  const [rows, sweepRuns, syncRuns] = await Promise.all([
    listAutomations(db, ctx.org),
    lastAutomationRuns(db, ctx.org),
    latestSyncRunByProvider(db, ctx.org),
  ]);

  // Qué hizo cada una la última vez: los barridos, de `automation_runs`; las sincronizaciones, de `sync_runs`.
  const last = new Map<string, LastRun>();
  for (const [key, r] of sweepRuns) last.set(key, { status: r.status, startedAt: r.startedAt, what: runSummary(r.result, r.error) });
  for (const [provider, r] of syncRuns) {
    last.set(`sync.${provider.toLowerCase()}`, {
      status: r.status,
      startedAt: r.startedAt,
      what:
        r.error ??
        t('automation.syncCounts', { created: r.created, updated: r.updated, archived: r.archived, skipped: r.skippedCount }),
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-title font-semibold tracking-tight">{t('automation.listTitle')}</h1>
          <p className="text-sm text-fg-muted">{t('automation.listHint')}</p>
        </div>
        <ViewSwitch
          label={t('common.view')}
          active={technical ? 'tech' : 'business'}
          views={[
            { key: 'business', label: t('automation.viewBusiness'), href: '/automation/list' },
            { key: 'tech', label: t('automation.viewTechnical'), href: '/automation/list?view=tech' },
          ]}
        />
      </div>

      {rows.length === 0 ? (
        <EmptyState title={t('automation.listEmpty')} />
      ) : technical ? (
        TECH_SECTIONS.map((section) => {
          const items = rows.filter((r) => r.kind === section.kind);
          if (items.length === 0) return null;
          return (
            <section key={section.kind} className="flex flex-col gap-2">
              <div>
                <h2 className="text-block font-semibold">{section.title}</h2>
                {section.hint && <p className="text-xs text-fg-subtle">{section.hint}</p>}
              </div>
              <ul className="flex flex-col gap-2">
                {items.map((r) => (
                  <li key={r.key}>
                    <AutomationLink
                      automationKey={r.key}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-surface border-line px-3 py-2 text-sm hover:bg-surface-muted"
                    >
                      <span className="flex flex-col">
                        <span className="font-medium">{r.title}</span>
                        <code className="text-xs text-fg-subtle">{r.key}</code>
                      </span>
                      <span className="flex items-center gap-3">
                        <span className="text-xs text-fg-muted">{r.frequencyLabel}</span>
                        <StatusBadge status={r.status} />
                      </span>
                    </AutomationLink>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      ) : (
        BUSINESS_SECTIONS.map((section) => {
          const items = rows.filter((r) => r.kind === section.kind);
          if (items.length === 0) return null;
          return (
            <section key={section.kind} className="flex flex-col gap-2">
              <div>
                <h2 className="text-block font-semibold">{section.title}</h2>
                <p className="text-xs text-fg-subtle">{section.hint}</p>
              </div>
              <ul className="grid gap-2 md:grid-cols-2">
                {items.map((r) => {
                  const run = last.get(r.key);
                  const tone = r.status === 'PAUSED' ? 'idle' : runTone(run?.status);
                  return (
                    <li key={r.key}>
                      <Link
                        href={`/automation/list/${r.key}`}
                        className="flex h-full flex-col gap-1 rounded-lg border border-line bg-surface px-4 py-3 text-sm hover:bg-surface-muted"
                      >
                        <span className="flex items-start justify-between gap-2">
                          <span className="font-medium">{r.title}</span>
                          <StatusBadge status={r.status} />
                        </span>
                        <span className="text-fg-muted">{purpose(r)}</span>
                        <span className="mt-1 flex items-start gap-1.5 text-xs text-fg-subtle">
                          <ToneIcon tone={tone} className="mt-px size-3.5" />
                          <span className="min-w-0 break-words">
                            {r.kind === 'event'
                              ? t('automation.onEvent')
                              : run
                                ? t('automation.lastTime', { when: formatDateTime(run.startedAt), what: run.what })
                                : t('automation.neverRan')}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
