import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { sql } from 'drizzle-orm';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import {
  connectIntegration,
  updateIntegrationConfiguration,
  recordAutomationRun,
  lastAutomationRuns,
  listAutomationRuns,
  type OrgContext,
} from '@ct/application';

/** Fase 9 UI/UX: la configuración de una integración se comprueba al guardar, y el historial por automatización. */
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
  const slug = `sys9-${crypto.randomUUID().slice(0, 8)}`;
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

const NID = '0123456789abcdef0123456789abcdef';

describe('configuración de integraciones (fase 9)', () => {
  it('guarda una configuración válida y rechaza una clave de Notion que CT no conoce', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const notion = await connectIntegration(tx, ctx, { provider: 'NOTION', displayName: 'Notion' });
      const ok = await updateIntegrationConfiguration(tx, ctx, notion.id, { databases: { decisions: NID } });
      expect(ok.configuration).toEqual({ databases: { decisions: NID } });
      await expect(
        updateIntegrationConfiguration(tx, ctx, notion.id, { databases: { decision: NID } }),
      ).rejects.toMatchObject({ code: 'INVALID_INTEGRATION_CONFIGURATION' });
    });
  });
});

describe('historial de automatizaciones (fase 9)', () => {
  it('da la última ejecución de cada barrido y su historial, lo más reciente primero', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const t0 = new Date('2026-12-27T03:00:00Z');
      const t1 = new Date('2026-12-28T03:00:00Z');
      await recordAutomationRun(tx, ctx, { automationKey: 'sweep.terminal_archive', result: { archived: 1 }, startedAt: t0 });
      await recordAutomationRun(tx, ctx, { automationKey: 'sweep.terminal_archive', result: { archived: 4 }, startedAt: t1 });
      await recordAutomationRun(tx, ctx, { automationKey: 'sweep.inbox_purge', result: { deleted: 0 }, startedAt: t0 });

      const last = await lastAutomationRuns(tx, ctx);
      expect(last.get('sweep.terminal_archive')?.result).toEqual({ archived: 4 });
      expect(last.get('sweep.inbox_purge')?.startedAt.toISOString()).toBe(t0.toISOString());

      const history = await listAutomationRuns(tx, ctx, 'sweep.terminal_archive');
      expect(history.map((r) => r.result)).toEqual([{ archived: 4 }, { archived: 1 }]);
    });
  });
});
