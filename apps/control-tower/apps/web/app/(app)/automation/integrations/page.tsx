import { getDb } from '@ct/db';
import { listInboxChannels, listIntegrations, latestSyncRunByProvider } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState } from '@/components/ui/empty-state';
import Link from 'next/link';
import { ConnectProviderButton, SyncNowButton, IntegrationMenu } from '@/components/integrations/controls';
import { IntegrationConfig } from '@/components/integrations/integration-config';
import { ToneIcon, TONE_BORDER } from '@/components/automation/health-tone';
import { integrationHealth, type HealthTone } from '@/lib/system-health';
import { SyncRunSummary } from '@/components/integrations/sync-run-summary';
import { InboxChannels } from '@/components/knowledge/inbox-channels';
import { t } from '@/lib/i18n';
import { formatDateTime } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

// Proveedores cuya configuración (no sensible) se edita en la UI: Drive (folderId) y Notion (databases) con campos
// visuales; Twenty sólo en «avanzada» (`fields.*`: los nombres de sus campos de roles). GitHub y Calendar, por env.
const CONFIGURABLE = new Set(['GDRIVE', 'NOTION', 'TWENTY']);

const TONE_ORDER: Record<HealthTone, number> = { error: 0, warning: 1, idle: 2, ok: 3 };

// Providers soportados: Twenty, Notion, GitHub, Google Drive, Google Calendar.
const KNOWN = [
  { provider: 'TWENTY', displayName: 'Twenty CRM' },
  { provider: 'NOTION', displayName: 'Notion' },
  { provider: 'GITHUB', displayName: 'GitHub' },
  { provider: 'GDRIVE', displayName: 'Google Drive' },
  { provider: 'GCALENDAR', displayName: 'Google Calendar' },
];

export default async function IntegrationsPage() {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const db = getDb();
  const [rows, lastRuns, channels] = await Promise.all([
    listIntegrations(db, ctx.org),
    latestSyncRunByProvider(db, ctx.org), // F-16: último run por proveedor
    listInboxChannels(db, ctx.org),
  ]);
  const connectedProviders = new Set(rows.map((r) => r.provider));
  // Fase 9 UI/UX: cada integración con su estado en una frase, y **lo que falla primero** (criterio: verlo en <5 s).
  const cards = rows
    .map((r) => {
      const run = lastRuns.get(r.provider) ?? null;
      return { r, run, health: integrationHealth({ status: r.status, lastRun: run }) };
    })
    .sort((a, b) => TONE_ORDER[a.health.tone] - TONE_ORDER[b.health.tone]);
  const failing = cards.filter((c) => c.health.tone === 'error').length;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-title font-semibold tracking-tight">{t('home.integrations')}</h1>
        <p className="text-sm text-fg-muted">{t('system.integrations.hint')}</p>
      </div>

      {rows.length === 0 ? (
        <EmptyState title={t('automation.connectedEmpty')} />
      ) : (
        <>
          <p
            role="status"
            className={`flex items-center gap-2 text-sm font-medium ${failing > 0 ? 'text-danger' : 'text-success'}`}
          >
            <ToneIcon tone={failing > 0 ? 'error' : 'ok'} />
            {failing > 0 ? t('system.integrations.problems', { n: failing }) : t('system.integrations.allOk')}
          </p>
          <ul className="flex flex-col gap-2">
            {cards.map(({ r, run, health }) => (
              <li
                key={r.id}
                className={`flex flex-col gap-2 rounded-lg border border-l-4 border-line px-4 py-3 text-sm ${TONE_BORDER[health.tone]} ${
                  health.tone === 'error' ? 'bg-danger-soft' : 'bg-surface'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-semibold">{r.displayName}</span>
                    <span className={`flex items-start gap-1.5 ${health.tone === 'error' ? 'font-medium text-danger-soft-fg' : 'text-fg-muted'}`}>
                      <ToneIcon tone={health.tone} className="mt-0.5 size-4" />
                      <span className="min-w-0 break-words">{health.text}</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <SyncNowButton id={r.id} />
                    <IntegrationMenu id={r.id} displayName={r.displayName} />
                  </div>
                </div>
                {/* El detalle técnico (contadores, saltados con su motivo, comprobación) queda debajo, plegado. */}
                <details className="text-xs">
                  <summary className="cursor-pointer text-fg-muted">{t('system.technicalDetail')}</summary>
                  <div className="mt-2 flex flex-col gap-2">
                    <span className="flex flex-wrap items-center gap-2 text-fg-muted">
                      <StatusBadge status={r.status} />
                      {r.lastHealthCheckAt
                        ? t('automation.healthCheckAt', { fecha: formatDateTime(r.lastHealthCheckAt) })
                        : t('automation.healthCheckNever')}
                      <Link className="text-link underline-offset-2 hover:underline" href={`/automation/list/sync.${r.provider.toLowerCase()}`}>
                        {t('system.syncHistoryLink')}
                      </Link>
                    </span>
                    {run ? (
                      <SyncRunSummary
                        run={{
                          status: run.status,
                          created: run.created,
                          updated: run.updated,
                          deleted: run.deleted,
                          archived: run.archived,
                          skippedCount: run.skippedCount,
                          skips: run.skips as { entity: string; externalId: string; error: string }[] | null,
                          error: run.error,
                          startedAt: run.startedAt.toISOString(),
                        }}
                      />
                    ) : (
                      <span className="text-fg-subtle">{t('automation.noRunsYet')}</span>
                    )}
                  </div>
                </details>
                {CONFIGURABLE.has(r.provider) ? (
                  <IntegrationConfig id={r.id} provider={r.provider} configuration={r.configuration} />
                ) : (
                  <p className="text-xs text-fg-subtle">
                    {r.provider === 'GCALENDAR' ? t('system.config.calendarHint') : t('system.config.envOnly')}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="flex flex-col gap-2">
        <h2 className="text-block font-semibold">{t('automation.available')}</h2>
        <div className="flex flex-wrap gap-2">
          {KNOWN.filter((k) => !connectedProviders.has(k.provider)).map((k) => (
            <ConnectProviderButton key={k.provider} provider={k.provider} displayName={k.displayName} />
          ))}
          {KNOWN.every((k) => connectedProviders.has(k.provider)) && (
            <span className="text-sm text-fg-muted">{t('automation.availableEmpty')}</span>
          )}
        </div>
      </div>

      {/* Fase 7 UI/UX: los canales de captura de la Bandeja vivían en la propia Bandeja; son configuración (tokens
          para n8n, correo, la extensión) y por eso están aquí, con el resto de conexiones. */}
      <section id="canales" className="flex scroll-mt-4 flex-col gap-2 rounded-lg border border-line bg-surface p-4">
        <h2 className="text-block font-semibold">{t('knowledge.captureChannelsTitle')}</h2>
        <p className="text-xs text-fg-muted">{t('knowledge.captureChannelsHint')}</p>
        <InboxChannels channels={channels} canManage={ctx.org.role === 'OWNER'} />
      </section>
    </div>
  );
}
