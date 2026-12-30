import { and, count, desc, eq, gte, inArray, max, or } from 'drizzle-orm';
import { checkDbHealth, type Database } from '@ct/db';
import { automationRuns, jobs, outboxEvents } from '@ct/db/schema';
import { orgEq, type OrgContext } from '../auth/index';
import { jobStatusCounts } from '../jobs/index';
import { outboxStatusCounts } from '../outbox/index';
import { listIntegrations } from '../integrations/index';

/** System Health (doc 7 pantalla 25 / doc old_9 §23). Todo derivado. */
export async function getSystemHealth(db: Database, ctx: OrgContext) {
  const [dbHealth, jobCounts, outboxCounts, integrations, recentJobErrors] = await Promise.all([
    checkDbHealth(),
    jobStatusCounts(db),
    outboxStatusCounts(db),
    listIntegrations(db, ctx),
    db
      .select({ id: jobs.id, jobType: jobs.jobType, lastError: jobs.lastError, updatedAt: jobs.updatedAt })
      .from(jobs)
      .where(or(eq(jobs.status, 'FAILED'), eq(jobs.status, 'PENDING')))
      .orderBy(desc(jobs.updatedAt))
      .limit(10),
  ]);

  // Heartbeat del worker (proxy; no hay tabla de heartbeat): lo último que hizo, sea un job, un barrido o un envío
  // del outbox (F-50 #18). Con sólo los jobs, un worker que barre y despacha pero lleva un día sin syncs salía parado.
  const [[lastJob], [lastRun], [lastPush]] = await Promise.all([
    db.select({ at: max(jobs.updatedAt) }).from(jobs),
    db.select({ at: max(automationRuns.finishedAt) }).from(automationRuns),
    db.select({ at: max(outboxEvents.processedAt) }).from(outboxEvents),
  ]);
  const seen = [lastJob?.at, lastRun?.at, lastPush?.at]
    .filter((d): d is Date => d != null)
    .map((d) => new Date(d))
    .sort((a, b) => b.getTime() - a.getTime());
  // Sólo lo que sigue por enviar (F-50 #8): antes contaba cualquier fila, y con siete ya procesadas decía siempre «Sí».
  const [pendingOutbox] = await db
    .select({ id: outboxEvents.id })
    .from(outboxEvents)
    .where(and(orgEq(outboxEvents.organizationId, ctx), inArray(outboxEvents.status, ['PENDING', 'PROCESSING'])))
    .limit(1);

  // Fase 9 UI/UX: los fallos de la última semana, no los de siempre. Un trabajo que falló hace un mes y ya se
  // reintentó no pide nada hoy, y un aviso permanente deja de leerse.
  const [failedWeek] = await db
    .select({ n: count() })
    .from(jobs)
    .where(and(eq(jobs.status, 'FAILED'), gte(jobs.updatedAt, new Date(Date.now() - 7 * 24 * 60 * 60 * 1000))));

  return {
    failedJobsLastWeek: Number(failedWeek?.n ?? 0),
    db: { ok: dbHealth.ok, latencyMs: dbHealth.latencyMs ?? null, error: dbHealth.error ?? null },
    jobs: jobCounts,
    outbox: outboxCounts,
    integrations: integrations.map((i) => ({ id: i.id, provider: i.provider, displayName: i.displayName, status: i.status, lastHealthCheckAt: i.lastHealthCheckAt })),
    worker: { lastJobActivityAt: seen[0] ?? null },
    recentErrors: recentJobErrors.filter((j) => j.lastError).map((j) => ({ jobType: j.jobType, error: j.lastError, at: j.updatedAt })),
    hasPendingOutbox: Boolean(pendingOutbox),
  };
}
