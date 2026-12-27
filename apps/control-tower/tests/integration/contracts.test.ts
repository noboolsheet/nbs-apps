import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import {
  createContract,
  updateContract,
  updateContractStatus,
  listContracts,
  createProject,
  updateProject,
  changeProjectStatus,
  getProjectDetail,
  createClient,
  archiveRecords,
  purgeArchivedByIds,
  type OrgContext,
} from '@ct/application';

/** M48 (ADR-011) — contratos, gestionados desde la ficha del cliente, que cubren una o varias colaboraciones. */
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
  const slug = `ctr-${crypto.randomUUID().slice(0, 8)}`;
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

describe('contratos', () => {
  it('crea un contrato de un cliente, en borrador y en euros por defecto', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'Tempsa' });
      const k = await createContract(tx, ctx, { clientId: c.id, title: 'Marco 2027', amount: 3000, hours: 40, startDate: '2027-01-08' });
      expect(k.status).toBe('DRAFT');
      expect(k.currencyCode).toBe('EUR');
      expect(Number(k.amount)).toBe(3000);
      expect(k.startDate).toBe('2027-01-08');
    });
  });

  it('no se crea con un cliente de otra organización', async () => {
    await inRollback(async (tx) => {
      const a = await makeOrg(tx);
      const b = await makeOrg(tx);
      const ajeno = await createClient(tx, b, { name: 'Ajeno' });
      await expect(createContract(tx, a, { clientId: ajeno.id, title: 'X' })).rejects.toMatchObject({ kind: 'NOT_FOUND' });
    });
  });

  it('edita metadatos y cambia de estado dejando historial', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'MA' });
      const k = await createContract(tx, ctx, { clientId: c.id, title: 'Orden 1' });
      const u = await updateContract(tx, ctx, k.id, { endDate: '2027-06-30', documentUrl: 'https://drive.google.com/x' });
      expect(u.endDate).toBe('2027-06-30');
      await updateContractStatus(tx, ctx, k.id, 'ACTIVE');
      const events = await tx.select().from(s.changeEvents).where(eq(s.changeEvents.entityId, k.id));
      expect(events.some((e) => (e.newState as { status?: string }).status === 'ACTIVE')).toBe(true);
    });
  });

  it('un contrato cubre dos colaboraciones independientes (cerrar una no toca la otra)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'Entidad A' });
      const k = await createContract(tx, ctx, { clientId: c.id, title: 'Marco' });
      const c1 = await createProject(tx, ctx, { name: 'C-01', type: 'CLIENT', clientId: c.id, contractId: k.id, status: 'ACTIVE' });
      const c2 = await createProject(tx, ctx, { name: 'C-02', type: 'CLIENT', clientId: c.id, contractId: k.id, status: 'ACTIVE', contractedHours: 12 });
      await changeProjectStatus(tx, ctx, c1.id, 'CLOSED');
      const [row] = await listContracts(tx, ctx, { clientId: c.id });
      expect(row!.projects.map((p) => p.name)).toEqual(['C-01', 'C-02']);
      const { project, contract } = await getProjectDetail(tx, ctx, c2.id);
      expect(project.status).toBe('ACTIVE');
      expect(Number(project.contractedHours)).toBe(12);
      expect(contract?.title).toBe('Marco');
    });
  });

  it('una colaboración sin cliente hereda el del contrato', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'Cataldo' });
      const k = await createContract(tx, ctx, { clientId: c.id, title: 'Paquete 10 h' });
      const p = await createProject(tx, ctx, { name: 'Curso IA', contractId: k.id });
      expect(p.clientId).toBe(c.id);
    });
  });

  it('rechaza un contrato de otro cliente, al crear y al cambiar el cliente', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const a = await createClient(tx, ctx, { name: 'A' });
      const b = await createClient(tx, ctx, { name: 'B' });
      const kA = await createContract(tx, ctx, { clientId: a.id, title: 'de A' });
      await expect(createProject(tx, ctx, { name: 'P', clientId: b.id, contractId: kA.id })).rejects.toMatchObject({
        code: 'CONTRACT_CLIENT_MISMATCH',
      });
      const p = await createProject(tx, ctx, { name: 'P', clientId: a.id, contractId: kA.id });
      await expect(updateProject(tx, ctx, p.id, { clientId: b.id })).rejects.toMatchObject({ code: 'CONTRACT_CLIENT_MISMATCH' });
      // Quitando el contrato a la vez, el cambio de cliente sí pasa.
      const moved = await updateProject(tx, ctx, p.id, { clientId: b.id, contractId: null });
      expect(moved.clientId).toBe(b.id);
      expect(moved.contractId).toBeNull();
    });
  });

  it('la lista pone lo vivo antes que lo terminado', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'C' });
      await createContract(tx, ctx, { clientId: c.id, title: 'Vencido', status: 'EXPIRED' });
      await createContract(tx, ctx, { clientId: c.id, title: 'Borrador', status: 'DRAFT' });
      await createContract(tx, ctx, { clientId: c.id, title: 'En vigor', status: 'ACTIVE' });
      const rows = await listContracts(tx, ctx, { clientId: c.id });
      expect(rows.map((r) => r.title)).toEqual(['En vigor', 'Borrador', 'Vencido']);
    });
  });

  it('purgar un contrato archivado deja vivas sus colaboraciones, sin enlace', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'C' });
      const k = await createContract(tx, ctx, { clientId: c.id, title: 'K' });
      const p = await createProject(tx, ctx, { name: 'P', clientId: c.id, contractId: k.id });
      expect(await archiveRecords(tx, ctx, { entityType: 'contract', ids: [k.id] })).toBe(1);
      expect(await listContracts(tx, ctx, { clientId: c.id })).toEqual([]);
      const res = await purgeArchivedByIds(tx, ctx, { entityType: 'contract', ids: [k.id] });
      expect(res).toMatchObject({ deleted: 1, blocked: 0 });
      const [after] = await tx.select().from(s.projects).where(eq(s.projects.id, p.id));
      expect(after!.archivedAt).toBeNull();
      expect(after!.contractId).toBeNull();
    });
  });
});
