import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { sql, getTableColumns, is } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import {
  globalSearch,
  SEARCH_TYPES,
  SEARCH_NAME_ONLY_TYPES,
  searchHref,
  createClient,
  createProject,
  createDecision,
  createReviewItem,
  createLearningItem,
  createResource,
  createPayment,
  createAsset,
  archiveRecords,
  type OrgContext,
} from '@ct/application';

/** M10 — Global Search (FTS) contra PostgreSQL real (aislado por transacción). */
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
  const slug = `srch-${crypto.randomUUID().slice(0, 8)}`;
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

describe('global search (FTS)', () => {
  it('encuentra por palabra completa (FTS) agrupado por tipo', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await createClient(tx, ctx, { name: 'Zentauro Robotics' });
      await createProject(tx, ctx, { name: 'Zentauro website' });
      const res = await globalSearch(tx, ctx, 'zentauro');
      const types = res.groups.map((g) => g.type);
      expect(types).toContain('client');
      expect(types).toContain('project');
      expect(res.total).toBeGreaterThanOrEqual(2);
    });
  });

  it('encuentra documentos por su nombre y lleva al explorador con él abierto (fase 11)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const [doc] = await tx
        .insert(s.documents)
        .values({ organizationId: ctx.organizationId, name: 'Contrato marco Zentauro', status: 'ACTIVE' })
        .returning({ id: s.documents.id });
      // Por subcadena del nombre, como lo recuerda quien lo busca: no tiene índice de texto.
      const hit = (await globalSearch(tx, ctx, 'marco zent')).groups.find((g) => g.type === 'document')?.items[0];
      expect(hit?.id).toBe(doc!.id);
      expect(hit?.href).toBe(`/knowledge/documents?doc=${doc!.id}`);
    });
  });

  it('encuentra por subcadena (fallback ILIKE)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await createClient(tx, ctx, { name: 'Northwind' });
      const res = await globalSearch(tx, ctx, 'northw'); // prefijo parcial
      // 'northw' es prefijo de 'Northwind'? No exactamente; probamos subcadena real:
      const res2 = await globalSearch(tx, ctx, 'orthw');
      expect(res.total + res2.total).toBeGreaterThanOrEqual(1);
    });
  });

  it('busca en decisiones por el texto de la decisión', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await createDecision(tx, ctx, { title: 'Infra', decision: 'Usar kubernetes-lite en la Pi' });
      const res = await globalSearch(tx, ctx, 'kubernetes');
      expect(res.groups.some((g) => g.type === 'decision')).toBe(true);
    });
  });

  it('no cruza organizaciones', async () => {
    await inRollback(async (tx) => {
      const a = await makeOrg(tx);
      const b = await makeOrg(tx);
      await createClient(tx, b, { name: 'SecretoB' });
      const res = await globalSearch(tx, a, 'SecretoB');
      expect(res.total).toBe(0);
    });
  });

  it('query vacía devuelve sin resultados', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const res = await globalSearch(tx, ctx, '   ');
      expect(res.total).toBe(0);
    });
  });

  /**
   * **El test que faltaba.** Cuatro entidades (review_item, learning_item, resource, payment) tenían su
   * `search_vector` y su índice GIN desde el principio pero nadie las añadió a `TARGETS`, así que la búsqueda
   * «universal» ignoraba en silencio 4 de las 15 entidades indexadas. Nada lo detectaba: el índice se crea solo
   * y una búsqueda sin resultados no parece un fallo. Esto ata las dos listas.
   */
  it('cada resultado lleva al REGISTRO, no a su lista', () => {
    // Antes del 2026-09-27, diez de los quince tipos ignoraban el id y devolvían la ruta de la lista: buscabas un
    // contacto, pulsabas y acababas en «Contactos» buscándolo otra vez a mano. Un enlace así no parece roto, así
    // que sólo un test lo sostiene.
    const id = '11111111-2222-3333-4444-555555555555';
    const sinId = SEARCH_TYPES.filter((type) => !(searchHref(type, id) ?? '').includes(id));
    expect(sinId).toEqual([]);
  });

  it('cubre TODAS las tablas que tienen search_vector', async () => {
    const conVector = Object.entries(s)
      .filter(([, v]) => is(v, PgTable) && 'searchVector' in getTableColumns(v as PgTable))
      .map(([name]) => name)
      .sort();
    // 15 tablas indexadas ⇒ 15 objetivos de búsqueda. Si añades una y olvidas `TARGETS`, esto falla.
    expect(conVector.length).toBeGreaterThanOrEqual(15);
    // Los documentos se buscan sólo por nombre (no tienen índice): no cuentan aquí.
    expect(SEARCH_TYPES.length - SEARCH_NAME_ONLY_TYPES.length).toBe(conVector.length);
    expect(SEARCH_NAME_ONLY_TYPES).toEqual(['document']);
  });

  it('encuentra lo que está en «Por revisar» (lo que reportó el owner)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const item = await createReviewItem(tx, ctx, { title: 'Charla sobre Kafka y outbox' });
      const res = await globalSearch(tx, ctx, 'kafka');
      const grupo = res.groups.find((g) => g.type === 'review_item');
      expect(grupo?.items[0]?.title).toBe('Charla sobre Kafka y outbox');
      // Desde el 2026-09-27 el resultado lleva al REGISTRO, no a su lista: «Por revisar» no tiene página propia,
      // así que abre su panel sobre la lista (`?rec=`). Este assert pinchaba el comportamiento viejo.
      expect(grupo?.items[0]?.href).toBe(`/knowledge/review?rec=review_item:${item.id}`);
    });
  });

  it('encuentra aprendizaje, recursos y pagos', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await createLearningItem(tx, ctx, { title: 'Curso de Rust avanzado', kind: 'Curso' });
      const cli = await createClient(tx, ctx, { name: 'Cliente del recurso' });
      await createResource(tx, ctx, { name: 'Servidor Rust de pruebas', type: 'hosting', clientId: cli.id });
      await createPayment(tx, ctx, { concept: 'Licencia Rust IDE', direction: 'OUT', amount: '10', currencyCode: 'EUR', payeeLabel: 'JetBrains' });
      const res = await globalSearch(tx, ctx, 'rust');
      const tipos = res.groups.map((g) => g.type);
      expect(tipos).toContain('learning_item');
      expect(tipos).toContain('resource');
      expect(tipos).toContain('payment');
    });
  });

  it('trae contexto para distinguir dos registros que se llaman igual (F-44)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await createAsset(tx, ctx, { name: 'alondra', assetType: 'TEMPLATE', status: 'ACTIVE', version: '2' });
      await createAsset(tx, ctx, { name: 'alondra', assetType: 'REPOSITORY' });
      const res = await globalSearch(tx, ctx, 'alondra');
      const metas = res.groups.find((g) => g.type === 'asset')!.items.map((i) => i.meta);
      expect(metas).toHaveLength(2);
      expect(metas).toEqual(
        expect.arrayContaining([
          { kind: 'TEMPLATE', status: 'ACTIVE', version: '2', provider: null },
          { kind: 'REPOSITORY', status: 'DRAFT', version: null, provider: null },
        ]),
      );
    });
  });

  it('no devuelve lo archivado (está oculto de su lista; el resultado no llevaría a ninguna parte)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const cli = await createClient(tx, ctx, { name: 'Vanishing Corp' });
      expect((await globalSearch(tx, ctx, 'Vanishing')).total).toBe(1);
      // Como lo archiva la reconciliación del sync (actor SYSTEM): desde el 2026-09-27 una persona no archiva el CRM.
      await archiveRecords(tx, { ...ctx, userId: 'system' }, { entityType: 'client', ids: [cli.id] });
      expect((await globalSearch(tx, ctx, 'Vanishing')).total).toBe(0);
    });
  });
});
