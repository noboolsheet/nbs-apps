import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq, sql, and } from 'drizzle-orm';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import { runNotionSync, createAsset, type OrgContext } from '@ct/application';
import type { NotionDataSource, NotionPage, NotionDatabaseInfo } from '@ct/integrations';

/** Motor genérico de sync tipado (Fase 3) con fixture — cubre entidad Assets (url/select/text). */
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
  const slug = `ne-${crypto.randomUUID().slice(0, 8)}`;
  await tx.insert(s.organizations).values({ id: organizationId, name: slug, slug, status: 'ACTIVE' });
  await tx.insert(s.users).values({ id: userId, name: slug, email: `${slug}@ex.com` });
  await tx.insert(s.organizationMembers).values({ organizationId, userId, role: 'OWNER' });
  return { userId, organizationId, role: 'OWNER' };
}

function assetRow(name: string, type: string, url: string | null): NotionPage {
  return {
    id: crypto.randomUUID(),
    url: `https://notion.so/${name.replace(/\s/g, '-')}`,
    properties: {
      Nome: { type: 'title', title: [{ plain_text: name }] },
      Type: { type: 'rich_text', rich_text: [{ plain_text: type }] },
      Description: { type: 'rich_text', rich_text: [] },
      Status: { type: 'select', select: { name: 'ACTIVE' } },
      Version: { type: 'rich_text', rich_text: [] },
      'External URL': { type: 'url', url },
      'Repository URL': { type: 'url', url: null },
    },
  };
}

class FixtureNotion implements NotionDataSource {
  createdCalls = 0;
  updatedCalls = 0;
  constructor(public store: NotionPage[]) {}
  async ping() {
    return true;
  }
  /** Las propiedades que tiene la base: el push sólo manda las declaradas (con `{}` no mandaba nada y el test
   *  no veía si el mapeo se rompía). */
  propertyTypes: Record<string, string> = {
    Nome: 'title',
    Type: 'rich_text',
    Status: 'select',
    'External URL': 'url',
  };
  async retrieveDatabase(dbId: string): Promise<NotionDatabaseInfo> {
    if (dbId === 'db-broken') throw new Error('Notion 404: database not found');
    return { titlePropName: 'Nome', propertyTypes: this.propertyTypes } as NotionDatabaseInfo;
  }
  async queryDatabase(dbId: string): Promise<NotionPage[]> {
    if (dbId === 'db-broken') throw new Error('Notion 404: database not found');
    return this.store;
  }
  async createPage(_dbId: string, properties: Record<string, unknown>): Promise<NotionPage> {
    this.createdCalls++;
    const page: NotionPage = { id: crypto.randomUUID(), url: 'https://notion.so/new', properties };
    this.store.push(page);
    return page;
  }
  archived: string[] = [];
  async archivePage(pageId: string): Promise<void> {
    this.archived.push(pageId);
  }
  async updatePage(pageId: string, properties: Record<string, unknown>): Promise<NotionPage> {
    this.updatedCalls++;
    const p = this.store.find((x) => x.id === pageId);
    if (p) p.properties = properties;
    return p ?? { id: pageId, url: '', properties };
  }
}

beforeAll(async () => {
  await db.execute(sql`select 1`);
});
afterAll(async () => {
  await closeDb();
});

describe('runNotionSync — motor genérico (assets)', () => {
  it('importa asset de Notion y empuja el nativo de CT; re-sync idempotente', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await createAsset(tx, ctx, { name: 'Asset CT', assetType: 'TEMPLATE', externalUrl: 'https://ct/asset' });
      const fx = new FixtureNotion([assetRow('Asset Notion', 'REPOSITORY', 'https://notion/asset')]);

      const res = await runNotionSync(tx, ctx, fx, { assets: 'db-assets' });
      expect(res.assets.imported).toBe(1);
      expect(res.assets.pushedCreated).toBe(1);
      expect(res.assets.skipped).toHaveLength(0);

      const [imported] = await tx.select().from(s.assets).where(and(eq(s.assets.organizationId, ctx.organizationId), eq(s.assets.name, 'Asset Notion')));
      expect(imported).toBeTruthy();
      const ids = await tx.select().from(s.externalIdentities).where(and(eq(s.externalIdentities.organizationId, ctx.organizationId), eq(s.externalIdentities.provider, 'NOTION'), eq(s.externalIdentities.internalType, 'asset')));
      expect(ids).toHaveLength(2);

      // Lo que llega a Notion es lo de CT, en las propiedades que existen en la base (y nada más).
      const created = fx.store.find((p) => p.url === 'https://notion.so/new')!;
      for (const k of Object.keys(created.properties)) expect(fx.propertyTypes, k).toHaveProperty([k]);
      expect(created.properties).toMatchObject({
        Nome: { title: [{ text: { content: 'Asset CT' } }] },
        'External URL': { url: 'https://ct/asset' },
      });
      expect(created.properties).not.toHaveProperty('Repository URL');

      const second = await runNotionSync(tx, ctx, fx, { assets: 'db-assets' });
      expect(second.assets.imported).toBe(0);
      expect(second.assets.pushedCreated).toBe(0);
      expect(second.assets.pushedUpdated).toBe(2);
    });
  });

  it('una base rota no corta las demás: se apunta como saltada; si fallan todas, el sync falla', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const fx = new FixtureNotion([assetRow('Asset Notion', 'REPOSITORY', 'https://notion/asset')]);
      // `decisions` va delante en el mapa: antes su 404 dejaba `assets` sin sincronizar.
      const res = await runNotionSync(tx, ctx, fx, { decisions: 'db-broken', assets: 'db-assets' });
      expect(res.assets!.imported).toBe(1);
      expect(res.decisions!.skipped).toEqual([expect.objectContaining({ entity: 'decisions', externalId: 'db-broken' })]);

      await expect(runNotionSync(tx, ctx, fx, { decisions: 'db-broken' })).rejects.toThrow(/404/);
    });
  });

  it('lo que sólo vive en Notion y se borra allí se archiva; si vuelve, se restaura; restaurado a mano no se re-archiva', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const page = assetRow('Sólo en Notion', 'REPOSITORY', null);
      const otra = assetRow('Sigue', 'REPOSITORY', null);
      const fx = new FixtureNotion([page, otra]);
      await runNotionSync(tx, ctx, fx, { assets: 'db-assets' });
      const archivedAt = async () =>
        (await tx.select().from(s.assets).where(and(eq(s.assets.organizationId, ctx.organizationId), eq(s.assets.name, 'Sólo en Notion'))))[0]!.archivedAt;

      fx.store = [otra];
      const gone = await runNotionSync(tx, ctx, fx, { assets: 'db-assets' });
      expect(gone.assets.archived).toBe(1);
      expect(await archivedAt()).not.toBeNull();

      fx.store = [otra, page];
      const back = await runNotionSync(tx, ctx, fx, { assets: 'db-assets' });
      expect(back.assets.restored).toBe(1);
      expect(await archivedAt()).toBeNull();

      // Desaparece otra vez, la owner lo restaura a mano y el siguiente sync (sigue sin venir) lo deja en paz: la
      // desaparición ya está apuntada (`missing_since`) y sólo se archiva una vez por desaparición.
      fx.store = [otra];
      await runNotionSync(tx, ctx, fx, { assets: 'db-assets' });
      await tx.update(s.assets).set({ archivedAt: null }).where(and(eq(s.assets.organizationId, ctx.organizationId), eq(s.assets.name, 'Sólo en Notion')));
      const again = await runNotionSync(tx, ctx, fx, { assets: 'db-assets' });
      expect(again.assets.archived).toBe(0);
      expect(await archivedAt()).toBeNull();
    });
  });
});
