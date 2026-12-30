import { and, eq, asc } from 'drizzle-orm';
import type { Database } from '@ct/db';
import { integrations, calendarEvents, syncRuns, jobs } from '@ct/db/schema';
import { requireCan, orgEq, type OrgContext } from '../auth/index';
import { recordAudit } from '../audit/index';
import { checkIntegrationConfiguration } from '@ct/domain';
import { invalidIntegrationConfiguration, mapDbError, notFound } from '../errors';
import { enqueueJob } from '../jobs/index';

/** Gestión de integraciones configuradas (doc 5 §26). Secretos en env, NUNCA en `configuration`. */

export function listIntegrations(db: Database, ctx: OrgContext) {
  return db
    .select()
    .from(integrations)
    .where(orgEq(integrations.organizationId, ctx))
    .orderBy(asc(integrations.provider));
}

export async function getIntegrationByProvider(db: Database, ctx: OrgContext, provider: string) {
  const [row] = await db
    .select()
    .from(integrations)
    .where(and(orgEq(integrations.organizationId, ctx), eq(integrations.provider, provider)));
  return row ?? null;
}

/** Crea/actualiza la fila de integración de un provider (idempotente por org+provider). */
export async function connectIntegration(
  db: Database,
  ctx: OrgContext,
  input: { provider: string; displayName: string; configuration?: unknown },
) {
  requireCan(ctx.role, 'write');
  const existing = await getIntegrationByProvider(db, ctx, input.provider);
  if (existing) {
    const [row] = await db
      .update(integrations)
      .set({ displayName: input.displayName, configuration: (input.configuration as object) ?? existing.configuration, status: 'CONFIGURED', updatedAt: new Date() })
      .where(eq(integrations.id, existing.id))
      .returning();
    // Reconectar también deja huella (F-50): antes sólo la primera conexión.
    await recordAudit(db, ctx, { action: 'CONNECT', entityType: 'integration', entityId: existing.id, metadata: { provider: input.provider, reconnected: true } });
    return row!;
  }
  const [row] = await db
    .insert(integrations)
    .values({
      organizationId: ctx.organizationId,
      provider: input.provider,
      displayName: input.displayName,
      status: 'CONFIGURED',
      configuration: (input.configuration as object) ?? null,
    })
    // Dos altas a la vez (F-50 #17, M57): la segunda no duplica; se queda con la que ganó.
    .onConflictDoNothing({ target: [integrations.organizationId, integrations.provider] })
    .returning();
  if (!row) return (await getIntegrationByProvider(db, ctx, input.provider))!;
  await recordAudit(db, ctx, { action: 'CONNECT', entityType: 'integration', entityId: row!.id, metadata: { provider: input.provider } });
  return row!;
}

export async function setIntegrationHealth(
  db: Database,
  ctx: OrgContext,
  id: string,
  status: 'CONFIGURED' | 'ACTIVE' | 'ERROR' | 'DISABLED',
) {
  const [row] = await db
    .update(integrations)
    .set({ status, lastHealthCheckAt: new Date(), updatedAt: new Date() })
    .where(and(eq(integrations.id, id), orgEq(integrations.organizationId, ctx)))
    .returning();
  if (!row) throw notFound('integration');
  return row;
}

/**
 * Desconecta una integración: borra su fila (deja de sincronizarse y vuelve a "Disponibles"). Para
 * proveedores cuya caché no tiene otro dueño en CT (GCALENDAR → calendar_events), también la limpia
 * para no dejar datos obsoletos. NO borra external_identities (así un reconnect + re-sync re-vincula).
 *
 * ⚠ **`sync_runs.integration_id` apunta aquí y NO lleva `ON DELETE`**, así que la FK bloqueaba el borrado y
 * la desconexión moría con un 500 opaco («ocurre un error interno»). Lo contó el owner el 2026-12-26: las
 * cuatro integraciones sin un solo run se desconectaban bien y **Notion, con 50, no había manera** — el
 * síntoma no señalaba a la causa en absoluto. El historial **no se borra**: se le suelta el puntero. Nada lo
 * lee (`listSyncRuns`, `latestSyncRunByProvider` y `purgeOldSyncRuns` van todas por `provider`, y la columna
 * es nullable), así que al reconectar se sigue viendo la última sync del proveedor.
 */
export async function disconnectIntegration(db: Database, ctx: OrgContext, id: string) {
  requireCan(ctx.role, 'write');
  const [existing] = await db
    .select()
    .from(integrations)
    .where(and(eq(integrations.id, id), orgEq(integrations.organizationId, ctx)));
  if (!existing) throw notFound('integration');

  try {
    // Todo o nada (F-50): antes, si el DELETE de la integración fallaba, la caché del calendario ya estaba borrada.
    await db.transaction(async (tx) => {
      if (existing.provider === 'GCALENDAR') {
        await tx
          .delete(calendarEvents)
          .where(and(orgEq(calendarEvents.organizationId, ctx), eq(calendarEvents.provider, 'GCALENDAR')));
      }
      await tx
        .update(syncRuns)
        .set({ integrationId: null })
        .where(and(orgEq(syncRuns.organizationId, ctx), eq(syncRuns.integrationId, existing.id)));
      await tx.delete(integrations).where(eq(integrations.id, existing.id));
      // Los syncs que esperaban en la cola ya no tienen a qué sincronizar (F-49 #7). El worker también lo comprueba
      // al empezar, para el que ya estuviera en marcha.
      await tx
        .update(jobs)
        .set({ status: 'CANCELLED', updatedAt: new Date() })
        .where(
          and(
            orgEq(jobs.organizationId, ctx),
            eq(jobs.jobType, `integration.${existing.provider.toLowerCase()}.sync`),
            eq(jobs.status, 'PENDING'),
          ),
        );
      await recordAudit(tx, ctx, { action: 'DISCONNECT', entityType: 'integration', entityId: existing.id, metadata: { provider: existing.provider } });
    });
  } catch (e) {
    // Si mañana aparece otra FK hacia `integrations`, que al menos el fallo diga de qué va en vez de
    // devolver un 500 sin texto: eso es lo que hizo falta depurar esto a mano.
    throw mapDbError(e, { entity: 'integration' });
  }
  return { id: existing.id, provider: existing.provider };
}

/**
 * Actualiza la `configuration` (jsonb no sensible) de una integración: p. ej. `folderId` de Drive o el mapa
 * `databases` de Notion. Los SECRETOS NUNCA van aquí (viven en env). Reemplaza la config completa.
 */
export async function updateIntegrationConfiguration(db: Database, ctx: OrgContext, id: string, configuration: unknown) {
  requireCan(ctx.role, 'write');
  // Fase 9 UI/UX: antes se guardaba cualquier JSON. Ahora se comprueba contra el proveedor de la integración.
  const [current] = await db
    .select({ provider: integrations.provider })
    .from(integrations)
    .where(and(eq(integrations.id, id), orgEq(integrations.organizationId, ctx)));
  if (!current) throw notFound('integration');
  const problems = checkIntegrationConfiguration(current.provider, configuration);
  if (problems.length > 0) throw invalidIntegrationConfiguration(problems);
  const [row] = await db
    .update(integrations)
    .set({ configuration: (configuration as object) ?? null, updatedAt: new Date() })
    .where(and(eq(integrations.id, id), orgEq(integrations.organizationId, ctx)))
    .returning();
  if (!row) throw notFound('integration');
  await recordAudit(db, ctx, { action: 'UPDATE', entityType: 'integration', entityId: id, metadata: { configuration: true } });
  return row;
}

/**
 * «Sincronizar ahora»: encola el sync de una integración, marcado como manual (se salta la pausa de su
 * automatización). Es una escritura (F-50 #16): un VIEWER no lanza syncs.
 */
export async function requestIntegrationSync(db: Database, ctx: OrgContext, id: string) {
  requireCan(ctx.role, 'write');
  const [integration] = await db
    .select({ id: integrations.id, provider: integrations.provider })
    .from(integrations)
    .where(and(eq(integrations.id, id), orgEq(integrations.organizationId, ctx)));
  if (!integration) throw notFound('integration');
  return enqueueJob(db, {
    jobType: `integration.${integration.provider.toLowerCase()}.sync`,
    payload: { organizationId: ctx.organizationId, integrationId: id, manual: true },
    organizationId: ctx.organizationId,
  });
}
