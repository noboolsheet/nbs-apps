import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { sql } from 'drizzle-orm';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import {
  createFavorite,
  deleteFavorite,
  listFavorites,
  reorderFavorites,
  type OrgContext,
} from '@ct/application';

/** M51 — Favoritos de la barra lateral (plan UI/UX, fase 2), contra PostgreSQL real (aislado por transacción). */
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
  const tag = `fav-${userId.slice(0, 8)}`;
  await tx.insert(s.users).values({ id: userId, name: tag, email: `${tag}@ex.com` });
  await tx.insert(s.organizationMembers).values({ organizationId, userId, role });
  return { userId, organizationId, role };
}

async function makeOrg(tx: typeof db): Promise<string> {
  const id = crypto.randomUUID();
  const slug = `fav-${id.slice(0, 8)}`;
  await tx.insert(s.organizations).values({ id, name: slug, slug, status: 'ACTIVE' });
  return id;
}

beforeAll(async () => {
  await db.execute(sql`select 1`);
});
afterAll(async () => {
  await closeDb();
});

describe('favoritos (M51)', () => {
  it('fijar dos veces la misma página no la duplica, y se apilan al final', async () => {
    await inRollback(async (tx) => {
      const me = await makeUser(tx, await makeOrg(tx));
      const a = await createFavorite(tx, me, { path: '/crm/clients', label: 'Clientes' });
      const again = await createFavorite(tx, me, { path: '/crm/clients', label: 'Clientes' });
      const b = await createFavorite(tx, me, { path: '/projects/abc', label: 'Web y redes' });
      expect(again.id).toBe(a.id);
      expect((await listFavorites(tx, me)).map((f) => f.id)).toEqual([a.id, b.id]);
    });
  });

  it('son de cada persona: otra de la misma organización no los ve, no los borra y no los reordena', async () => {
    await inRollback(async (tx) => {
      const org = await makeOrg(tx);
      const me = await makeUser(tx, org);
      const other = await makeUser(tx, org, 'VIEWER');
      const mine = await createFavorite(tx, me, { path: '/tasks', label: 'Tareas' });
      expect(await listFavorites(tx, other)).toEqual([]);
      await expect(deleteFavorite(tx, other, mine.id)).rejects.toMatchObject({ kind: 'NOT_FOUND' });
      await expect(reorderFavorites(tx, other, { ids: [mine.id] })).rejects.toMatchObject({ kind: 'NOT_FOUND' });
      expect(await listFavorites(tx, me)).toHaveLength(1);
      // Un VIEWER también tiene los suyos: fijar una página no cambia ningún dato.
      await createFavorite(tx, other, { path: '/calendar', label: 'Calendario' });
      expect(await listFavorites(tx, other)).toHaveLength(1);
    });
  });

  it('reordena con la lista entera', async () => {
    await inRollback(async (tx) => {
      const me = await makeUser(tx, await makeOrg(tx));
      const a = await createFavorite(tx, me, { path: '/a', label: 'A' });
      const b = await createFavorite(tx, me, { path: '/b', label: 'B' });
      const c = await createFavorite(tx, me, { path: '/c', label: 'C' });
      await reorderFavorites(tx, me, { ids: [c.id, a.id, b.id] });
      expect((await listFavorites(tx, me)).map((f) => f.label)).toEqual(['C', 'A', 'B']);
    });
  });

  it('sólo acepta páginas de Control Tower: nada que lleve fuera', async () => {
    await inRollback(async (tx) => {
      const me = await makeUser(tx, await makeOrg(tx));
      // `/\\evil.example`: el navegador lo lee como `//evil.example` (F-50).
      for (const path of ['//evil.example', 'https://evil.example', 'crm', '/con espacio', '/\\evil.example']) {
        await expect(createFavorite(tx, me, { path, label: 'x' }), path).rejects.toMatchObject({ name: 'ZodError' });
      }
    });
  });
});
