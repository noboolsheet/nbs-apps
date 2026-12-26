import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import {
  connectIntegration,
  disconnectIntegration,
  listIntegrations,
  recordSyncRun,
  latestSyncRunByProvider,
  type OrgContext,
} from '@ct/application';

/**
 * Desconectar una integración CON historial de syncs.
 *
 * El bug (owner 2026-12-26): «estoy tratando de desconectar la integración con Notion para que regrese a
 * disponible y me está diciendo que ocurre un error interno». `sync_runs.integration_id` apunta a
 * `integrations` y NO lleva `ON DELETE`, así que la FK bloqueaba el `DELETE` y salía un 500 sin texto. Las
 * otras cuatro integraciones se desconectaban sin problema porque no tenían ni un run: el síntoma no
 * apuntaba a la causa, y por eso hace falta este test y no sólo el arreglo.
 */
const db = getDb();
const ROLLBACK = new Error('__rollback__');

async function inRollback(fn: (tx: typeof db) => Promise<void>) {
  try {
    await db.transaction(async (tx) => {
      await fn(tx as typeof db);
      throw ROLLBACK;
    });
  } catch (e) {
    if (e !== ROLLBACK) throw e;
  }
}

async function makeOrg(tx: typeof db): Promise<OrgContext> {
  const organizationId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const slug = `idis-${crypto.randomUUID().slice(0, 8)}`;
  await tx.insert(s.organizations).values({ id: organizationId, name: slug, slug, status: 'ACTIVE' });
  await tx.insert(s.users).values({ id: userId, name: slug, email: `${slug}@ex.com` });
  await tx.insert(s.organizationMembers).values({ organizationId, userId, role: 'OWNER' });
  return { userId, organizationId, role: 'OWNER' };
}

beforeAll(async () => {
  await db.execute(sql`select 1`);
});
afterAll(async () => {
  await closeDb();
});

describe('desconectar una integración', () => {
  it('se desconecta aunque tenga historial de syncs, y el historial sobrevive', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const integration = await connectIntegration(tx, ctx, { provider: 'NOTION', displayName: 'Notion' });

      // Lo que hacía fallar el borrado: runs apuntando a la integración. Tres, como en la vida real.
      for (let i = 0; i < 3; i++) {
        await recordSyncRun(tx, ctx, {
          provider: 'NOTION',
          jobType: 'integration.notion.sync',
          integrationId: integration.id,
          startedAt: new Date(Date.now() - (i + 1) * 60_000),
          outcome: { created: i, updated: 0, deleted: 0, archived: 0, skipped: [] },
        });
      }
      const antes = await tx
        .select()
        .from(s.syncRuns)
        .where(and(eq(s.syncRuns.organizationId, ctx.organizationId), eq(s.syncRuns.integrationId, integration.id)));
      expect(antes).toHaveLength(3);

      // Antes del arreglo, esto lanzaba 23503 → AppError INTERNAL → 500 «error interno».
      const res = await disconnectIntegration(tx, ctx, integration.id);
      expect(res.provider).toBe('NOTION');

      // Vuelve a «Disponibles»: su fila ya no está.
      expect(await listIntegrations(tx, ctx)).toHaveLength(0);

      // Y el historial NO se ha borrado: sigue entero, sólo que sin puntero.
      const despues = await tx
        .select()
        .from(s.syncRuns)
        .where(eq(s.syncRuns.organizationId, ctx.organizationId));
      expect(despues).toHaveLength(3);
      expect(despues.every((r) => r.integrationId === null)).toBe(true);

      // Lo que lo lee va por `provider`, así que se sigue viendo la última sync.
      const ultimo = await latestSyncRunByProvider(tx, ctx);
      expect(ultimo.get('NOTION')).toBeDefined();
    });
  });

  it('una integración sin historial se desconecta igual (no había regresión que arreglar aquí)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const integration = await connectIntegration(tx, ctx, { provider: 'GITHUB', displayName: 'GitHub' });
      await disconnectIntegration(tx, ctx, integration.id);
      expect(await listIntegrations(tx, ctx)).toHaveLength(0);
    });
  });
});
