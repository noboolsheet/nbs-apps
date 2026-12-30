import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import {
  createInvoice,
  updateInvoice,
  updateInvoiceStatus,
  listInvoices,
  createPayment,
  updatePayment,
  updatePaymentStatus,
  generateFiscalCalendar,
  listFiscalObligations,
  updateFiscalObligation,
  updateFiscalObligationStatus,
  createFiscalObligation,
  financeSummary,
  financeMonthly,
  updateOrganization,
  createClient,
  createProject,
  createProjectPhase,
  createTask,
  archiveRecords,
  restoreRecords,
  purgeArchivedByIds,
  type OrgContext,
} from '@ct/application';

/** M49 (ADR-011) — MariFer: facturas, cobros enlazados, calendario fiscal y la reserva del 30 % sobre lo facturado. */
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
  const slug = `fin-${crypto.randomUUID().slice(0, 8)}`;
  await tx.insert(s.organizations).values({ id: organizationId, name: slug, slug, status: 'ACTIVE' });
  await tx.insert(s.users).values({ id: userId, name: slug, email: `${slug}@ex.com` });
  await tx.insert(s.organizationMembers).values({ organizationId, userId, role: 'OWNER' });
  return { userId, organizationId, role: 'OWNER' };
}

const TODAY = '2027-07-15';

beforeAll(async () => {
  await db.execute(sql`select 1`);
});
afterAll(async () => {
  await closeDb();
});

describe('facturas y cobros', () => {
  it('1.000 € con un cobro de 400 € queda «cobrada en parte»; con otro de 600 €, cobrada', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'Management Academy' });
      const inv = await createInvoice(tx, ctx, { number: '1', issueDate: '2027-03-01', clientId: c.id, taxableAmount: 1000 });
      expect(inv.fiscalYear).toBe(2027);
      expect(Number(inv.total)).toBe(1000);

      const p1 = await createPayment(tx, ctx, { concept: 'Cobro 1', direction: 'IN', amount: 400, invoiceId: inv.id, status: 'PAID' });
      // El cobro hereda el cliente de la factura y es un ingreso.
      expect(p1.clientId).toBe(c.id);
      expect(p1.category).toBe('INCOME');
      let [row] = await listInvoices(tx, ctx, { clientId: c.id });
      expect(row!.paymentState).toBe('PARTIALLY_PAID');
      expect(row!.outstanding).toBe(600);

      await createPayment(tx, ctx, { concept: 'Cobro 2', direction: 'IN', amount: 600, invoiceId: inv.id, status: 'PAID' });
      [row] = await listInvoices(tx, ctx, { clientId: c.id });
      expect(row!.paymentState).toBe('PAID');
      expect(row!.outstanding).toBe(0);
    });
  });

  it('lo cobrado nunca supera el total: ni al crear el cobro ni al subirle el importe', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'Tempsa' });
      const inv = await createInvoice(tx, ctx, { number: '7', issueDate: '2027-02-01', clientId: c.id, taxableAmount: 500, stampDuty: 2 });
      expect(Number(inv.total)).toBe(502);
      await expect(createPayment(tx, ctx, { concept: 'x', direction: 'IN', amount: 503, invoiceId: inv.id })).rejects.toMatchObject({ code: 'INVOICE_OVERPAID' });
      const p = await createPayment(tx, ctx, { concept: 'x', direction: 'IN', amount: 502, invoiceId: inv.id });
      await expect(updatePayment(tx, ctx, p.id, { amount: 600 })).rejects.toMatchObject({ code: 'INVOICE_OVERPAID' });
      // Editar el mismo cobro sin cambiar el total no choca consigo mismo.
      await expect(updatePayment(tx, ctx, p.id, { amount: 502, concept: 'y' })).resolves.toBeTruthy();
    });
  });

  it('un cobro no paga facturas de otro cliente ni anuladas; una factura con cobros no se anula', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const a = await createClient(tx, ctx, { name: 'A' });
      const b = await createClient(tx, ctx, { name: 'B' });
      const inv = await createInvoice(tx, ctx, { number: '1', issueDate: '2027-01-10', clientId: a.id, taxableAmount: 100 });
      await expect(createPayment(tx, ctx, { concept: 'x', direction: 'IN', amount: 50, clientId: b.id, invoiceId: inv.id })).rejects.toMatchObject({ code: 'INVOICE_NOT_COLLECTABLE' });
      await createPayment(tx, ctx, { concept: 'x', direction: 'IN', amount: 50, invoiceId: inv.id });
      await expect(updateInvoiceStatus(tx, ctx, inv.id, 'CANCELLED')).rejects.toMatchObject({ code: 'INVOICE_HAS_PAYMENTS' });
      await expect(updateInvoice(tx, ctx, inv.id, { clientId: b.id })).rejects.toMatchObject({ code: 'INVOICE_HAS_PAYMENTS' });

      const inv2 = await createInvoice(tx, ctx, { number: '2', issueDate: '2027-01-11', clientId: a.id, taxableAmount: 100 });
      await updateInvoiceStatus(tx, ctx, inv2.id, 'CANCELLED');
      await expect(createPayment(tx, ctx, { concept: 'x', direction: 'IN', amount: 10, invoiceId: inv2.id })).rejects.toMatchObject({ code: 'INVOICE_NOT_COLLECTABLE' });
    });
  });

  it('la numeración es única por año, y el total se recalcula al cambiar base o bollo', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'C' });
      const inv = await createInvoice(tx, ctx, { number: '3', issueDate: '2027-04-01', clientId: c.id, taxableAmount: 100 });
      // El mismo número otro año sí vale (en Italia la numeración se reinicia cada año).
      await createInvoice(tx, ctx, { number: '3', issueDate: '2026-04-01', clientId: c.id, taxableAmount: 100 });
      const updated = await updateInvoice(tx, ctx, inv.id, { stampDuty: 2 });
      expect(Number(updated.total)).toBe(102);
      await expect(
        tx.transaction(async (t2) => {
          await createInvoice(t2 as typeof db, ctx, { number: '3', issueDate: '2027-09-01', clientId: c.id, taxableAmount: 1 });
        }),
      ).rejects.toMatchObject({ code: 'DUPLICATE' });
    });
  });

  it('creada desde una colaboración, hereda su cliente; y no acepta una colaboración de otro cliente', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const a = await createClient(tx, ctx, { name: 'A' });
      const b = await createClient(tx, ctx, { name: 'B' });
      const pa = await createProject(tx, ctx, { name: 'Curso A', type: 'CLIENT', clientId: a.id });
      const inv = await createInvoice(tx, ctx, { number: '1', issueDate: '2027-05-01', projectId: pa.id, taxableAmount: 300 });
      expect(inv.clientId).toBe(a.id);
      await expect(
        createInvoice(tx, ctx, { number: '2', issueDate: '2027-05-01', clientId: b.id, projectId: pa.id, taxableAmount: 1 }),
      ).rejects.toMatchObject({ code: 'CONTRACT_CLIENT_MISMATCH' });
      await expect(createInvoice(tx, ctx, { number: '3', issueDate: '2027-05-01', taxableAmount: 1 })).rejects.toMatchObject({ code: 'INVOICE_CLIENT_REQUIRED' });
    });
  });
});

describe('la categoría decide la dirección', () => {
  it('un F24 siempre sale, aunque se mande como entrada, y suelta el cliente y la factura', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'A' });
      const p = await createPayment(tx, ctx, { concept: 'F24', direction: 'IN', category: 'TAX', amount: 200, clientId: c.id });
      expect(p.direction).toBe('OUT');
      expect(p.clientId).toBeNull();
      const back = await updatePayment(tx, ctx, p.id, { category: 'INCOME' });
      expect(back.direction).toBe('IN');
      // Sin categoría, se deduce de la dirección.
      const g = await createPayment(tx, ctx, { concept: 'Hosting', direction: 'OUT', amount: 10 });
      expect(g.category).toBe('EXPENSE');
    });
  });
});

describe('reserva del 30 % sobre lo facturado', () => {
  it('3.000 € facturados → 900 € de reserva; con un F24 de 200 € pagado, 700 € por apartar; una anulada no cuenta', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'A' });
      await createInvoice(tx, ctx, { number: '1', issueDate: '2027-02-01', clientId: c.id, taxableAmount: 1000, stampDuty: 2, dueDate: '2027-03-01' });
      await createInvoice(tx, ctx, { number: '2', issueDate: '2027-05-01', clientId: c.id, taxableAmount: 2000 });
      const x = await createInvoice(tx, ctx, { number: '3', issueDate: '2027-06-01', clientId: c.id, taxableAmount: 5000 });
      await updateInvoiceStatus(tx, ctx, x.id, 'CANCELLED');
      // Otro año: no entra en 2027.
      await createInvoice(tx, ctx, { number: '1', issueDate: '2026-12-01', clientId: c.id, taxableAmount: 9999 });
      const f24 = await createPayment(tx, ctx, { concept: 'F24', direction: 'OUT', category: 'TAX', amount: 200 });
      await updatePaymentStatus(tx, ctx, f24.id, 'PAID');
      // Un F24 todavía pendiente no descuenta.
      await createPayment(tx, ctx, { concept: 'INPS', direction: 'OUT', category: 'INPS', amount: 300 });

      const sum = await financeSummary(tx, ctx, 2027, TODAY);
      const eur = sum.byCurrency.find((r) => r.currencyCode === 'EUR')!;
      expect(sum.pct).toBe(30);
      expect(eur.invoiced).toBe(3000);
      expect(eur.reserve).toBe(900);
      expect(eur.invoiceCount).toBe(2);
      // Lo pagado cuenta por el año de `paid_at`: se fija en 2027 para que el test no dependa del día en que corre.
      await tx.update(s.payments).set({ paidAt: new Date('2027-06-16T10:00:00Z') }).where(eq(s.payments.id, f24.id));
      const again = (await financeSummary(tx, ctx, 2027, TODAY)).byCurrency.find((r) => r.currencyCode === 'EUR')!;
      expect(again.taxesPaid).toBe(200);
      expect(again.toSetAside).toBe(700);
      // Pendiente de cobro: todas las facturas emitidas, de cualquier año; la del 1/3 ya venció.
      expect(again.outstanding).toBe(1002 + 2000 + 9999);
      // Vencida sólo la que tiene fecha y ya pasó (la n.º 1 de 2027); sin fecha de cobro no hay retraso.
      expect(again.overdueCount).toBe(1);
      expect(again.overdue).toBe(1002);
    });
  });

  it('el porcentaje sale de Ajustes', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'A' });
      await createInvoice(tx, ctx, { number: '1', issueDate: '2027-02-01', clientId: c.id, taxableAmount: 1000 });
      await updateOrganization(tx, ctx, { taxReservePct: 25 });
      const sum = await financeSummary(tx, ctx, 2027, TODAY);
      expect(sum.pct).toBe(25);
      expect(sum.byCurrency[0]!.reserve).toBe(250);
    });
  });
});

describe('serie mensual (fase 8 UI/UX)', () => {
  it('reparte facturado por mes de emisión y cobros/gastos por mes de pago; los impuestos no son gastos', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'A' });
      await createInvoice(tx, ctx, { number: '1', issueDate: '2027-02-10', clientId: c.id, taxableAmount: 1000 });
      await createInvoice(tx, ctx, { number: '2', issueDate: '2027-02-20', clientId: c.id, taxableAmount: 500 });
      const x = await createInvoice(tx, ctx, { number: '3', issueDate: '2027-03-01', clientId: c.id, taxableAmount: 700 });
      await updateInvoiceStatus(tx, ctx, x.id, 'CANCELLED');
      const pay = async (input: Record<string, unknown>, paidAt: string) => {
        const p = await createPayment(tx, ctx, input);
        await updatePaymentStatus(tx, ctx, p.id, 'PAID');
        await tx.update(s.payments).set({ paidAt: new Date(paidAt) }).where(eq(s.payments.id, p.id));
      };
      await pay({ concept: 'Cobro', direction: 'IN', category: 'INCOME', amount: 800 }, '2027-04-05T10:00:00Z');
      await pay({ concept: 'Hosting', direction: 'OUT', category: 'EXPENSE', amount: 30 }, '2027-04-10T10:00:00Z');
      await pay({ concept: 'F24', direction: 'OUT', category: 'TAX', amount: 200 }, '2027-04-16T10:00:00Z');
      // De otro año: fuera.
      await pay({ concept: 'Viejo', direction: 'IN', category: 'INCOME', amount: 99 }, '2026-12-31T10:00:00Z');

      const [eur] = await financeMonthly(tx, ctx, 2027);
      expect(eur!.currencyCode).toBe('EUR');
      expect(eur!.months).toHaveLength(12);
      expect(eur!.months[1]).toEqual({ month: 2, invoiced: 1500, collected: 0, expenses: 0 });
      expect(eur!.months[2]!.invoiced).toBe(0);
      expect(eur!.months[3]).toEqual({ month: 4, invoiced: 0, collected: 800, expenses: 30 });
      // La suma de los meses es «Facturado».
      const sum = (await financeSummary(tx, ctx, 2027, TODAY)).byCurrency[0]!;
      expect(eur!.months.reduce((n, m) => n + m.invoiced, 0)).toBe(sum.invoiced);
    });
  });
});

describe('calendario fiscal', () => {
  it('generar 2027 dos veces no duplica, y no pisa un vencimiento ya editado', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      expect((await generateFiscalCalendar(tx, ctx, 2027)).created).toBe(9);
      const rows = await listFiscalObligations(tx, ctx, { year: 2027 });
      const first = rows.find((r) => r.kind === 'TAX_SECOND_ADVANCE')!;
      await updateFiscalObligation(tx, ctx, first.id, { dueDate: '2027-12-01', estimatedAmount: 450 });
      expect((await generateFiscalCalendar(tx, ctx, 2027)).created).toBe(0);
      const after = await listFiscalObligations(tx, ctx, { year: 2027 });
      expect(after).toHaveLength(9);
      expect(after.find((r) => r.id === first.id)!.dueDate).toBe('2027-12-01');
      // Uno a mano sí se puede repetir (no entra en el índice único).
      await createFiscalObligation(tx, ctx, { label: 'Diritto camerale', dueDate: '2027-06-30', estimatedAmount: 53 });
      await createFiscalObligation(tx, ctx, { label: 'Diritto camerale', dueDate: '2027-06-30', estimatedAmount: 53 });
      expect(await listFiscalObligations(tx, ctx, { year: 2027 })).toHaveLength(11);
    });
  });

  it('pagar un vencimiento crea su movimiento (que descuenta de la reserva); volver a pendiente no lo borra', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await generateFiscalCalendar(tx, ctx, 2027);
      const ob = (await listFiscalObligations(tx, ctx, { year: 2027 })).find((r) => r.kind === 'INPS_SECOND_ADVANCE')!;
      // Sin importe no se puede marcar pagado.
      await expect(updateFiscalObligationStatus(tx, ctx, ob.id, { status: 'PAID' })).rejects.toMatchObject({ code: 'FISCAL_AMOUNT_REQUIRED' });
      const paid = await updateFiscalObligationStatus(tx, ctx, ob.id, { status: 'PAID', amount: 380, concept: 'INPS: 2.º anticipo 2027' });
      const [mov] = await tx.select().from(s.payments).where(eq(s.payments.id, paid.paymentId!));
      expect(mov!.category).toBe('INPS');
      expect(mov!.direction).toBe('OUT');
      expect(mov!.status).toBe('PAID');
      expect(mov!.concept).toBe('INPS: 2.º anticipo 2027');

      const back = await updateFiscalObligationStatus(tx, ctx, ob.id, { status: 'PENDING' });
      expect(back.paymentId).toBe(paid.paymentId);
      const [mov2] = await tx.select().from(s.payments).where(eq(s.payments.id, paid.paymentId!));
      expect(mov2!.status).toBe('PENDING');
      // La declaración no es un pago: se marca sin crear movimiento.
      const decl = (await listFiscalObligations(tx, ctx, { year: 2027 })).find((r) => r.kind === 'TAX_RETURN')!;
      const d = await updateFiscalObligationStatus(tx, ctx, decl.id, { status: 'PAID' });
      expect(d.paymentId).toBeNull();
    });
  });
  it('un cobro apuntado días después cuenta el día en que se pagó, no el del clic', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      // Cobrado el 20/12/2026 y apuntado ya en 2027: tiene que contar en 2026.
      const p = await createPayment(tx, ctx, { concept: 'x', direction: 'IN', amount: 100, status: 'PAID', paidAt: '2026-12-20' });
      expect(p.paidAt!.toISOString().slice(0, 10)).toBe('2026-12-20');
      const y2026 = (await financeSummary(tx, ctx, 2026, '2026-12-31')).byCurrency.find((r) => r.currencyCode === 'EUR');
      expect(y2026?.collected).toBe(100);
      // Se corrige desde el panel; y en uno pendiente el día no se guarda (lo pone el paso a pagado).
      const fixed = await updatePayment(tx, ctx, p.id, { paidAt: '2026-12-21' });
      expect(fixed.paidAt!.toISOString().slice(0, 10)).toBe('2026-12-21');
      const q = await createPayment(tx, ctx, { concept: 'y', direction: 'IN', amount: 50 });
      expect((await updatePayment(tx, ctx, q.id, { paidAt: '2026-12-01' })).paidAt).toBeNull();
      const paid = await updatePaymentStatus(tx, ctx, q.id, 'PAID', new Date('2026-12-02'));
      expect(paid.paidAt!.toISOString().slice(0, 10)).toBe('2026-12-02');
    });
  });

  it('el año y el mes se cortan en la zona de la organización, no en UTC', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await updateOrganization(tx, ctx, { timezone: 'Europe/Rome' });
      // 00:30 del 1 de enero de 2027 en Roma = 23:30 del 31 de diciembre de 2026 en UTC.
      await createPayment(tx, ctx, { concept: 'x', direction: 'IN', amount: 100, status: 'PAID', paidAt: '2026-12-31T23:30:00Z' });
      const eur = (y: number) => financeSummary(tx, ctx, y, `${y}-06-01`).then((r) => r.byCurrency.find((c) => c.currencyCode === 'EUR'));
      expect((await eur(2027))?.collected).toBe(100);
      expect((await eur(2026))?.collected ?? 0).toBe(0);
      const months = (await financeMonthly(tx, ctx, 2027)).find((c) => c.currencyCode === 'EUR')!.months;
      expect(months[0]!.collected).toBe(100);
    });
  });

  it('un cobro sólo salda facturas de su misma moneda, y una factura con cobros no cambia de moneda ni baja de lo cobrado', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'A' });
      const inv = await createInvoice(tx, ctx, { number: '1', issueDate: '2027-01-10', clientId: c.id, taxableAmount: 1000 });
      await expect(
        createPayment(tx, ctx, { concept: 'x', direction: 'IN', amount: 1000, currencyCode: 'USD', invoiceId: inv.id }),
      ).rejects.toMatchObject({ code: 'INVOICE_CURRENCY_MISMATCH' });
      const p = await createPayment(tx, ctx, { concept: 'x', direction: 'IN', amount: 600, invoiceId: inv.id });
      await expect(updatePayment(tx, ctx, p.id, { currencyCode: 'USD' })).rejects.toMatchObject({ code: 'INVOICE_CURRENCY_MISMATCH' });
      await expect(updateInvoice(tx, ctx, inv.id, { currencyCode: 'USD' })).rejects.toMatchObject({ code: 'INVOICE_HAS_PAYMENTS' });
      await expect(updateInvoice(tx, ctx, inv.id, { taxableAmount: 500 })).rejects.toMatchObject({ code: 'INVOICE_OVERPAID' });
      await expect(updateInvoice(tx, ctx, inv.id, { taxableAmount: 600 })).resolves.toBeTruthy();
    });
  });

  it('archivar el movimiento de un vencimiento pagado lo devuelve a pendiente; restaurarlo, a pagado; volver a pagarlo lo desarchiva', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const ob = await createFiscalObligation(tx, ctx, { label: 'F24 saldo', dueDate: '2027-06-30', estimatedAmount: 200 });
      const paid = await updateFiscalObligationStatus(tx, ctx, ob.id, { status: 'PAID' });
      const statusOf = async () => (await tx.select().from(s.fiscalObligations).where(eq(s.fiscalObligations.id, ob.id)))[0]!.status;

      await archiveRecords(tx, ctx, { entityType: 'payment', ids: [paid.paymentId!] });
      expect(await statusOf()).toBe('PENDING');
      await restoreRecords(tx, ctx, { entityType: 'payment', ids: [paid.paymentId!] });
      expect(await statusOf()).toBe('PAID');

      // Archivado otra vez y pagado desde el calendario: el movimiento sale del archivo y vuelve a descontar.
      await archiveRecords(tx, ctx, { entityType: 'payment', ids: [paid.paymentId!] });
      await updateFiscalObligationStatus(tx, ctx, ob.id, { status: 'PAID' });
      const [mov] = await tx.select().from(s.payments).where(eq(s.payments.id, paid.paymentId!));
      expect(mov!.archivedAt).toBeNull();
      expect(mov!.status).toBe('PAID');
    });
  });
});

describe('archivado', () => {
  it('purgar una factura deja vivos sus cobros, sin enlace', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createClient(tx, ctx, { name: 'A' });
      const inv = await createInvoice(tx, ctx, { number: '1', issueDate: '2027-01-10', clientId: c.id, taxableAmount: 100 });
      const p = await createPayment(tx, ctx, { concept: 'x', direction: 'IN', amount: 100, invoiceId: inv.id });
      expect(await archiveRecords(tx, ctx, { entityType: 'invoice', ids: [inv.id] })).toBe(1);
      const res = await purgeArchivedByIds(tx, ctx, { entityType: 'invoice', ids: [inv.id] });
      expect(res.deleted).toBe(1);
      const [left] = await tx.select().from(s.payments).where(eq(s.payments.id, p.id));
      expect(left).toBeTruthy();
      expect(left!.invoiceId).toBeNull();
    });
  });

  it('si la purga de un proyecto la bloquea una tarea viva, el proyecto se conserva entero (con sus fases)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const p = await createProject(tx, ctx, { name: 'P', type: 'INTERNAL' });
      await createProjectPhase(tx, ctx, p.id, { name: 'Fase 1' });
      const t = await createTask(tx, ctx, { title: 'T', projectId: p.id });
      await archiveRecords(tx, ctx, { entityType: 'project', ids: [p.id] });
      // La tarea vuelve a estar viva: su FK bloquea el borrado del proyecto.
      await tx.update(s.tasks).set({ archivedAt: null }).where(eq(s.tasks.id, t.id));
      const res = await purgeArchivedByIds(tx, ctx, { entityType: 'project', ids: [p.id] });
      expect(res.deleted).toBe(0);
      const phases = await tx.select().from(s.projectPhases).where(eq(s.projectPhases.projectId, p.id));
      expect(phases).toHaveLength(1);
    });
  });
});
