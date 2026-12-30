import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { and, eq, not, sql } from 'drizzle-orm';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import {
  createDecision,
  supersedeDecision,
  archiveRecords,
  purgeArchivedByIds,
  createClient,
  createProject,
  updateProject,
  createInvoice,
  updateInvoice,
  createPayment,
  updatePayment,
  restoreRecords,
  createOpportunity,
  pendingPushExists,
  type OrgContext,
} from '@ct/application';

/** Pasada de limpieza del 2026-12-30 (F-52): un test por arreglo que toca la base. */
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
  const slug = `f52-${crypto.randomUUID().slice(0, 8)}`;
  await tx.insert(s.organizations).values({ id: organizationId, name: slug, slug, status: 'ACTIVE', settings: { timezone: 'Europe/Rome' } });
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

describe('F-52 — decisiones', () => {
  it('el sync (actor «system») importa una decisión ya aprobada', async () => {
    await inRollback(async (tx) => {
      const owner = await makeOrg(tx);
      const system: OrgContext = { ...owner, userId: 'system' };
      const d = await createDecision(tx, system, { title: 'De Notion', decision: 'x', status: 'APPROVED' });
      expect(d.status).toBe('APPROVED');
      expect(d.decidedByUserId).toBeNull();
    });
  });

  it('no se crea una decisión ya sustituida', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await expect(createDecision(tx, ctx, { title: 'x', decision: 'x', status: 'SUPERSEDED' })).rejects.toMatchObject({
        issues: [expect.objectContaining({ path: ['status'] })],
      });
    });
  });

  it('una decisión sustituida y archivada se purga aunque la que la reemplaza siga viva', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const a = await createDecision(tx, ctx, { title: 'A', decision: 'a', status: 'APPROVED' });
      const b = await createDecision(tx, ctx, { title: 'B', decision: 'b', status: 'APPROVED' });
      await supersedeDecision(tx, ctx, a.id, b.id);
      await archiveRecords(tx, ctx, { entityType: 'decision', ids: [a.id] });
      const r = await purgeArchivedByIds(tx, ctx, { entityType: 'decision', ids: [a.id] });
      expect(r).toMatchObject({ deleted: 1, blocked: 0 });
      const [rowB] = await tx.select().from(s.decisions).where(eq(s.decisions.id, b.id));
      expect(rowB!.supersedesDecisionId).toBeNull();
    });
  });
});

describe('F-52 — facturas', () => {
  it('editar las notas no falla porque la colaboración cambiara de cliente después', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const ca = await createClient(tx, ctx, { name: 'A' });
      const cb = await createClient(tx, ctx, { name: 'B' });
      const p = await createProject(tx, ctx, { name: 'P', type: 'CLIENT', clientId: ca.id });
      const inv = await createInvoice(tx, ctx, { number: '1', issueDate: '2027-01-10', clientId: ca.id, projectId: p.id, taxableAmount: 100 });
      await updateProject(tx, ctx, p.id, { clientId: cb.id });
      await updateInvoice(tx, ctx, inv.id, { notes: 'ok' });
      // Pero volver a enlazarla, o cambiar su cliente, sí se comprueba.
      await expect(updateInvoice(tx, ctx, inv.id, { projectId: p.id })).rejects.toMatchObject({ code: 'CONTRACT_CLIENT_MISMATCH' });
    });
  });
});

describe('F-52 — cobros y facturas archivadas', () => {
  it('un cobro enlazado a una factura que se archivó después se sigue pudiendo editar', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'C' });
      const inv = await createInvoice(tx, ctx, { number: '1', issueDate: '2027-01-10', clientId: c.id, taxableAmount: 1000 });
      const p = await createPayment(tx, ctx, { concept: 'x', direction: 'IN', amount: 400, invoiceId: inv.id });
      await archiveRecords(tx, ctx, { entityType: 'invoice', ids: [inv.id] });
      await updatePayment(tx, ctx, p.id, { amount: 500 });
      const [row] = await tx.select().from(s.payments).where(eq(s.payments.id, p.id));
      expect(Number(row!.amount)).toBe(500);
    });
  });

  it('restaurar un cobro que ya no cabe en su factura se rechaza', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'C' });
      const inv = await createInvoice(tx, ctx, { number: '1', issueDate: '2027-01-10', clientId: c.id, taxableAmount: 1000 });
      const a = await createPayment(tx, ctx, { concept: 'A', direction: 'IN', amount: 1000, invoiceId: inv.id });
      await archiveRecords(tx, ctx, { entityType: 'payment', ids: [a.id] });
      await createPayment(tx, ctx, { concept: 'B', direction: 'IN', amount: 1000, invoiceId: inv.id });
      await expect(restoreRecords(tx, ctx, { entityType: 'payment', ids: [a.id] })).rejects.toMatchObject({ code: 'INVOICE_OVERPAID' });
    });
  });
});

describe('F-52 — Twenty no pisa un cambio de etapa hecho durante el sync', () => {
  it('el UPDATE del sync no toca una oportunidad con un envío pendiente', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const sys = { ...ctx, userId: 'system' };
      const opp = await createOpportunity(tx, sys, { name: 'Deal', stage: 'LEAD' });
      const guard = not(pendingPushExists(ctx.organizationId, 'twenty.push', 'opportunity', opp.id));
      const touch = () =>
        tx.update(s.opportunities).set({ name: 'De Twenty' }).where(and(eq(s.opportunities.id, opp.id), guard)).returning({ id: s.opportunities.id });
      expect(await touch()).toHaveLength(1);
      await tx.insert(s.outboxEvents).values({ organizationId: ctx.organizationId, eventType: 'twenty.push', aggregateType: 'opportunity', aggregateId: opp.id, payload: {}, status: 'PENDING' });
      expect(await touch()).toHaveLength(0);
    });
  });
});
