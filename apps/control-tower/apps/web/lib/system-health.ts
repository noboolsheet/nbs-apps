import { t, type MessageKey } from './i18n';
import { formatDateTime } from './i18n/format';

/**
 * Lenguaje claro para Sistema (plan UI/UX, fase 9): qué le pasa a una integración y qué hizo una automatización, en
 * una frase. Puro (sin IO), con test. El objetivo de la fase: **ver qué integración falla en menos de 5 s**.
 */

export type HealthTone = 'ok' | 'warning' | 'error' | 'idle';

export interface IntegrationHealthInput {
  status: string; // INTEGRATION_STATUS
  lastRun?: { status: string; startedAt: Date | string; skippedCount?: number | null; error?: string | null } | null;
}

/**
 * Estado de una integración. Manda lo peor: la integración en error, después la última sync fallida, después los
 * registros saltados. «Desactivada» no es un fallo; «sin sincronizar todavía», tampoco.
 */
export function integrationHealth(i: IntegrationHealthInput): { tone: HealthTone; text: string } {
  const run = i.lastRun ?? null;
  const when = run ? formatDateTime(run.startedAt) : '';
  if (i.status === 'DISABLED') return { tone: 'idle', text: t('system.health.disabled') };
  if (i.status === 'ERROR' || run?.status === 'FAILED') {
    const why = run?.status === 'FAILED' && run.error ? run.error : null;
    return {
      tone: 'error',
      text: why ? t('system.health.failedWhy', { when, why }) : run ? t('system.health.failedAt', { when }) : t('system.health.failed'),
    };
  }
  if (!run) return { tone: 'idle', text: t('system.health.neverSynced') };
  if (run.status === 'COMPLETED_WITH_WARNINGS') return { tone: 'warning', text: t('system.health.warnings', { when, n: run.skippedCount ?? 0 }) };
  return { tone: 'ok', text: t('system.health.ok', { when }) };
}

/**
 * Lo que hizo un barrido, legible: `{ archived: 3, skipped: 0 }` → «archivados: 3». Los ceros se ocultan (son ruido)
 * y un contador desconocido sale con su nombre, mejor que esconderlo. Vivía dentro del panel de automatización.
 */
export function runSummary(result: Record<string, unknown> | null, error?: string | null): string {
  if (error) return error;
  if (!result) return t('automation.countNothing');
  if (typeof result.error === 'string') return result.error;
  const parts = Object.entries(result)
    .filter(([, v]) => typeof v === 'number' && v > 0)
    .map(([k, v]) => {
      const key = `automation.count.${k}` as MessageKey;
      const label = t(key);
      return `${label === key ? k : label}: ${v as number}`;
    });
  return parts.length > 0 ? parts.join(' · ') : t('automation.countNothing');
}

/** Tono de una ejecución (automation_runs / sync_runs comparten estados). */
export function runTone(status: string | null | undefined): HealthTone {
  if (status === 'FAILED') return 'error';
  if (status === 'COMPLETED_WITH_WARNINGS') return 'warning';
  if (status === 'COMPLETED') return 'ok';
  return 'idle';
}

/** Una línea del primer nivel de Estado del sistema: qué se mira, cómo está y adónde ir si hay que hacer algo. */
export interface SystemCheck {
  key: 'db' | 'worker' | 'integrations' | 'pushes' | 'jobs';
  tone: HealthTone;
  text: string;
  href?: string;
}

/** El worker sincroniza cada día a las 07:00: más de 26 h sin mover un trabajo es que no está corriendo. */
export const WORKER_STALE_MS = 26 * 60 * 60 * 1000;

/**
 * Primer nivel de Estado del sistema (fase 9 UI/UX): cinco frases que responden «¿va todo bien?». Lo peor va
 * primero; el detalle técnico (contadores por estado, logs, lotes) queda en el segundo nivel, plegado.
 */
export function systemChecks(input: {
  db: { ok: boolean; latencyMs: number | null };
  workerLastSeen: Date | null;
  integrationTones: HealthTone[];
  failedPushes: number;
  failedJobs: number;
  now?: Date;
}): SystemCheck[] {
  const now = input.now ?? new Date();
  const failingIntegrations = input.integrationTones.filter((x) => x === 'error').length;
  const warnIntegrations = input.integrationTones.filter((x) => x === 'warning').length;
  const workerStale = !input.workerLastSeen || now.getTime() - input.workerLastSeen.getTime() > WORKER_STALE_MS;
  const checks: SystemCheck[] = [
    input.db.ok
      ? { key: 'db', tone: 'ok', text: t('system.check.dbOk', { ms: input.db.latencyMs ?? 0 }) }
      : { key: 'db', tone: 'error', text: t('system.check.dbDown') },
    workerStale
      ? {
          key: 'worker',
          tone: 'warning',
          text: input.workerLastSeen
            ? t('system.check.workerStale', { when: formatDateTime(input.workerLastSeen) })
            : t('system.check.workerNever'),
        }
      : { key: 'worker', tone: 'ok', text: t('system.check.workerOk', { when: formatDateTime(input.workerLastSeen!) }) },
    failingIntegrations > 0
      ? { key: 'integrations', tone: 'error', text: t('system.integrations.problems', { n: failingIntegrations }), href: '/automation/integrations' }
      : warnIntegrations > 0
        ? { key: 'integrations', tone: 'warning', text: t('system.check.integrationsWarn', { n: warnIntegrations }), href: '/automation/integrations' }
        : { key: 'integrations', tone: 'ok', text: t('system.integrations.allOk') },
    input.failedPushes > 0
      ? { key: 'pushes', tone: 'error', text: t('system.check.pushesFailed', { n: input.failedPushes }), href: '#envios' }
      : { key: 'pushes', tone: 'ok', text: t('system.check.pushesOk') },
    input.failedJobs > 0
      ? { key: 'jobs', tone: 'warning', text: t('system.check.jobsFailed', { n: input.failedJobs }), href: '#tecnico' }
      : { key: 'jobs', tone: 'ok', text: t('system.check.jobsOk') },
  ];
  const order: Record<HealthTone, number> = { error: 0, warning: 1, idle: 2, ok: 3 };
  return checks.sort((a, b) => order[a.tone] - order[b.tone]);
}
