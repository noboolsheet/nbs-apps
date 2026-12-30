import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { sql } from 'drizzle-orm';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import { deleteSavedView, listSavedViews, saveView, type OrgContext } from '@ct/application';

/** M52 — Vistas guardadas de las tablas (plan UI/UX, fase 3), contra PostgreSQL real (aislado por transacción). */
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

async function makeUser(tx: typeof db, organizationId: string, role: OrgContext['role'] = 'OWNER'): Promise<OrgContext> {
  const userId = crypto.randomUUID();
  const tag = `view-${userId.slice(0, 8)}`;
  await tx.insert(s.users).values({ id: userId, name: tag, email: `${tag}@ex.com` });
  await tx.insert(s.organizationMembers).values({ organizationId, userId, role });
  return { userId, organizationId, role };
}

async function makeOrg(tx: typeof db): Promise<string> {
  const id = crypto.randomUUID();
  const slug = `view-${id.slice(0, 8)}`;
  await tx.insert(s.organizations).values({ id, name: slug, slug, status: 'ACTIVE' });
  return id;
}

beforeAll(async () => {
  await db.execute(sql`select 1`);
});
afterAll(async () => {
  await closeDb();
});

describe('vistas guardadas (M52)', () => {
  const key = '/crm/clients|Nombre|Estado';

  it('guardar con el mismo nombre sustituye la vista; cada tabla tiene las suyas', async () => {
    await inRollback(async (tx) => {
      const me = await makeUser(tx, await makeOrg(tx));
      const a = await saveView(tx, me, { viewKey: key, name: 'Activos', state: { query: 'a' } });
      const again = await saveView(tx, me, { viewKey: key, name: 'Activos', state: { query: 'b' } });
      await saveView(tx, me, { viewKey: '/otra|X', name: 'Activos', state: {} });
      expect(again.id).toBe(a.id);
      const mine = await listSavedViews(tx, me, { viewKey: key });
      expect(mine).toHaveLength(1);
      expect(mine[0]!.state).toEqual({ query: 'b' });
    });
  });

  it('son de cada persona: otra no las ve ni las borra', async () => {
    await inRollback(async (tx) => {
      const org = await makeOrg(tx);
      const me = await makeUser(tx, org);
      const other = await makeUser(tx, org, 'VIEWER');
      const v = await saveView(tx, me, { viewKey: key, name: 'Mía', state: {} });
      expect(await listSavedViews(tx, other, { viewKey: key })).toEqual([]);
      await expect(deleteSavedView(tx, other, v.id)).rejects.toMatchObject({ kind: 'NOT_FOUND' });
      // Un VIEWER también guarda las suyas: es una preferencia de interfaz, no un dato.
      await saveView(tx, other, { viewKey: key, name: 'Suya', state: {} });
      await deleteSavedView(tx, me, v.id);
      expect(await listSavedViews(tx, me, { viewKey: key })).toEqual([]);
    });
  });
});
