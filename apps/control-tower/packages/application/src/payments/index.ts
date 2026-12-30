import { and, asc, count, desc, eq, inArray, isNull, ne, sum } from 'drizzle-orm';
import type { Database } from '@ct/db';
import { payments, clients, contacts, invoices, projects, fiscalObligations } from '@ct/db/schema';
import { categoryDirection, type PaymentStatus, type PaymentCategory } from '@ct/domain';
import { createPaymentSchema, updatePaymentSchema } from '@ct/validation';
import { requireCan, orgEq, type OrgContext } from '../auth/index';
import { recordAudit, recordChangeEvent, recordFieldChanges } from '../audit/index';
import { mapDbError, notFound, invoiceOverpaid, invoiceNotCollectable, invoiceCurrencyMismatch } from '../errors';
import { rowCap } from '../list-limit';

/**
 * **Movimientos** de MariFer (antes la sección Pagos): dinero que entra (IN) o sale (OUT). CT-nativo, sin espejo a
 * Notion/Twenty. Desde M49 cada movimiento tiene **categoría** (que decide la dirección), y un cobro puede pagar una
 * **factura** —total o parcialmente— y colgar de una **colaboración**.
 *
 * Regla de coherencia (la aplica este módulo, no la tabla): un pago **IN** apunta a un cliente o a un contacto del
 * CRM; un pago **OUT** lleva `payeeLabel` (texto libre) y no arrastra cliente/contacto. Al cambiar de dirección se
 * limpia lo que deja de tener sentido, para no dejar datos huérfanos de la dirección anterior.
 */

async function assertRefInOrg(
  db: Database,
  ctx: OrgContext,
  table: typeof clients | typeof contacts,
  id: string | undefined,
  entity: string,
) {
  if (!id) return;
  const [row] = await db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.id, id), orgEq(table.organizationId, ctx)));
  if (!row) throw notFound(entity);
}

/** Categoría por defecto de una dirección: lo que había antes de M49 era «cobro» o «gasto». */
const defaultCategory = (direction: 'IN' | 'OUT'): PaymentCategory => (direction === 'IN' ? 'INCOME' : 'EXPENSE');

/**
 * Comprueba que un cobro se puede enlazar a esa factura y devuelve su cliente: la factura es de la organización, no
 * está anulada, es del mismo cliente que el cobro (si el cobro ya tiene uno) y **lo cobrado no supera su total**.
 * Se cuentan todos los cobros enlazados no archivados, pendientes incluidos: un cobro previsto también «ocupa» parte
 * de la factura. `exceptPaymentId` excluye el propio cobro al editarlo.
 */
async function assertInvoiceCollectable(
  db: Database,
  ctx: OrgContext,
  invoiceId: string,
  amount: number,
  currencyCode: string,
  clientId: string | null | undefined,
  exceptPaymentId?: string,
): Promise<string> {
  const [inv] = await db
    .select({ id: invoices.id, clientId: invoices.clientId, status: invoices.status, total: invoices.total, currencyCode: invoices.currencyCode })
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), orgEq(invoices.organizationId, ctx), isNull(invoices.archivedAt)));
  if (!inv) throw notFound('invoice');
  if (inv.status === 'CANCELLED' || (clientId && clientId !== inv.clientId)) throw invoiceNotCollectable();
  if (currencyCode !== inv.currencyCode) throw invoiceCurrencyMismatch();
  const [agg] = await db
    .select({ s: sum(payments.amount) })
    .from(payments)
    .where(
      and(
        eq(payments.invoiceId, invoiceId),
        isNull(payments.archivedAt),
        exceptPaymentId ? ne(payments.id, exceptPaymentId) : undefined,
      ),
    );
  if (Number(agg?.s ?? 0) + amount > Number(inv.total) + 0.005) throw invoiceOverpaid();
  return inv.clientId;
}

async function assertProjectInOrg(db: Database, ctx: OrgContext, id: string | null | undefined) {
  if (!id) return;
  const [row] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, id), orgEq(projects.organizationId, ctx)));
  if (!row) throw notFound('project');
}

async function loadPayment(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(payments)
    .where(and(eq(payments.id, id), orgEq(payments.organizationId, ctx)));
  if (!row) throw notFound('payment');
  return row;
}

export async function createPayment(db: Database, ctx: OrgContext, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = createPaymentSchema.parse(input);
  // M49: la categoría manda sobre la dirección (un F24 siempre sale); sin categoría, se deduce de la dirección.
  const category = data.category ?? defaultCategory(data.direction);
  data.direction = categoryDirection(category) ?? data.direction;
  if (data.direction === 'OUT') {
    data.clientId = undefined;
    data.contactId = undefined;
    data.invoiceId = undefined;
  } else {
    data.payeeLabel = undefined;
  }
  await assertRefInOrg(db, ctx, clients, data.clientId, 'client');
  await assertRefInOrg(db, ctx, contacts, data.contactId, 'contact');
  await assertProjectInOrg(db, ctx, data.projectId);
  // Un cobro de una factura hereda su cliente si no traía uno.
  if (data.invoiceId) data.clientId = await assertInvoiceCollectable(db, ctx, data.invoiceId, data.amount, data.currencyCode, data.clientId);
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(payments)
        .values({
          organizationId: ctx.organizationId,
          concept: data.concept,
          direction: data.direction,
          status: data.status,
          amount: data.amount.toFixed(2),
          currencyCode: data.currencyCode,
          clientId: data.clientId,
          contactId: data.contactId,
          payeeLabel: data.payeeLabel,
          dueDate: data.dueDate?.toISOString().slice(0, 10),
          notes: data.notes,
          category,
          invoiceId: data.invoiceId,
          projectId: data.projectId,
          paidAt: data.status === 'PAID' ? (data.paidAt ?? new Date()) : null,
        })
        .returning();
      await recordAudit(tx, ctx, { action: 'CREATE', entityType: 'payment', entityId: row!.id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'payment' });
  }
}

export async function updatePayment(db: Database, ctx: OrgContext, id: string, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = updatePaymentSchema.parse(input);
  const current = await loadPayment(db, ctx, id);
  // M49: la categoría resultante decide la dirección. Si sólo cambia la dirección, la categoría vuelve a la de por
  // defecto de esa dirección (salvo `OTHER`, que admite las dos).
  const currentDirection = current.direction as 'IN' | 'OUT';
  let nextCategory = (data.category ?? current.category) as PaymentCategory;
  if (data.category === undefined && data.direction !== undefined && data.direction !== currentDirection && nextCategory !== 'OTHER') {
    nextCategory = defaultCategory(data.direction);
  }
  const nextDirection = categoryDirection(nextCategory) ?? data.direction ?? currentDirection;
  if (nextDirection !== currentDirection) data.direction = nextDirection;
  if (nextCategory !== current.category) data.category = nextCategory;
  // Cambiar de dirección limpia lo que ya no aplica (un cobro no tiene "para quién", un gasto no tiene cliente).
  if (nextDirection === 'OUT') {
    data.clientId = null;
    data.contactId = null;
    data.invoiceId = null;
  } else if (data.direction === 'IN') {
    data.payeeLabel = null;
  }
  await assertRefInOrg(db, ctx, clients, data.clientId ?? undefined, 'client');
  await assertRefInOrg(db, ctx, contacts, data.contactId ?? undefined, 'contact');
  await assertProjectInOrg(db, ctx, data.projectId);
  // La factura se comprueba con los valores RESULTANTES: cambiar el importe de un cobro ya enlazado también puede
  // pasarse del total.
  const nextInvoiceId = data.invoiceId !== undefined ? data.invoiceId : current.invoiceId;
  if (
    nextInvoiceId &&
    nextDirection === 'IN' &&
    (data.invoiceId !== undefined || data.amount !== undefined || data.clientId !== undefined || data.currencyCode !== undefined)
  ) {
    const nextClientId = data.clientId !== undefined ? data.clientId : current.clientId;
    const invoiceClient = await assertInvoiceCollectable(
      db,
      ctx,
      nextInvoiceId,
      data.amount ?? Number(current.amount),
      data.currencyCode ?? current.currencyCode,
      nextClientId,
      id,
    );
    if (!nextClientId) data.clientId = invoiceClient;
  }

  const set: Record<string, unknown> = { updatedAt: new Date() };
  if (data.concept !== undefined) set.concept = data.concept;
  if (data.direction !== undefined) set.direction = data.direction;
  if (data.category !== undefined) set.category = data.category;
  if (data.invoiceId !== undefined) set.invoiceId = data.invoiceId;
  if (data.projectId !== undefined) set.projectId = data.projectId;
  if (data.amount !== undefined) set.amount = data.amount.toFixed(2);
  if (data.currencyCode !== undefined) set.currencyCode = data.currencyCode;
  if (data.clientId !== undefined) set.clientId = data.clientId;
  if (data.contactId !== undefined) set.contactId = data.contactId;
  if (data.payeeLabel !== undefined) set.payeeLabel = data.payeeLabel;
  if (data.dueDate !== undefined) set.dueDate = data.dueDate === null ? null : data.dueDate.toISOString().slice(0, 10);
  if (data.notes !== undefined) set.notes = data.notes;
  // El día de pago sólo existe en un movimiento pagado: en uno pendiente se ignora (lo pone el paso a PAID).
  if (data.paidAt !== undefined && current.status === 'PAID') set.paidAt = data.paidAt;

  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .update(payments)
        .set(set)
        .where(and(eq(payments.id, id), orgEq(payments.organizationId, ctx)))
        .returning();
      await recordFieldChanges(tx, ctx, { entityType: 'payment', entityId: id, before: current, changed: set });
      await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'payment', entityId: id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'payment' });
  }
}

/**
 * Marca pagado/pendiente. `paid_at` se rellena al marcar PAID (con `paidAt` si se pagó otro día) y se limpia al volver
 * a PENDING.
 */
export async function updatePaymentStatus(
  db: Database,
  ctx: OrgContext,
  id: string,
  status: PaymentStatus,
  paidAt?: Date,
) {
  requireCan(ctx.role, 'write');
  const current = await loadPayment(db, ctx, id);
  return await db.transaction(async (tx) => {
    const [row] = await tx
      .update(payments)
      .set({ status, paidAt: status === 'PAID' ? (paidAt ?? current.paidAt ?? new Date()) : null, updatedAt: new Date() })
      .where(and(eq(payments.id, id), orgEq(payments.organizationId, ctx)))
      .returning();
    // El vencimiento fiscal de este movimiento está pagado si y sólo si lo está su movimiento: volverlo a pendiente
    // desde Movimientos dejaba el F24 en verde en el calendario mientras «Por apartar» subía (F-49 #2).
    await tx
      .update(fiscalObligations)
      .set({ status, updatedAt: new Date() })
      .where(and(eq(fiscalObligations.paymentId, id), orgEq(fiscalObligations.organizationId, ctx)));
    await recordChangeEvent(tx, ctx, {
      entityType: 'payment',
      entityId: id,
      changeType: 'STATUS',
      previousState: { status: current.status },
      newState: { status },
    });
    await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'payment', entityId: id, metadata: { status } });
    return row!;
  });
}

type PaymentRecord = typeof payments.$inferSelect;
export interface PaymentRow extends PaymentRecord {
  /** A quién corresponde el pago, ya resuelto: nombre del cliente/contacto (IN) o la etiqueta libre (OUT). */
  counterparty: string | null;
}

/** Nombre mostrable de un contacto: "Nombre Apellido" o su email. */
function contactLabel(c: { firstName: string | null; lastName: string | null; email: string | null }): string | null {
  // Sin nombre ni email: `null`, y la vista pone su raya (F-40; antes se escribía «(contacto)» aquí, F-49 #20).
  return [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.email || null;
}

/** Lista de pagos (sin archivar), opcionalmente filtrada por estado. Ordena por vencimiento y luego por creación. */
export async function listPayments(
  db: Database,
  ctx: OrgContext,
  filter?: { status?: PaymentStatus; ids?: string[] },
  limit?: number,
): Promise<PaymentRow[]> {
  if (filter?.ids && filter.ids.length === 0) return [];
  // Se piden los N MÁS NUEVOS y se dan la vuelta (F-49 #17): ordenar ascendente y topar perdía justo los últimos
  // movimientos en cuanto había más que el tope. El orden que ve la vista no cambia (fecha prevista ascendente).
  const newest = await db
    .select()
    .from(payments)
    .where(
      and(
        orgEq(payments.organizationId, ctx),
        isNull(payments.archivedAt),
        filter?.status ? eq(payments.status, filter.status) : undefined,
        filter?.ids ? inArray(payments.id, filter.ids) : undefined,
      ),
    )
    .orderBy(desc(payments.dueDate), asc(payments.createdAt))
    .limit(rowCap(limit));
  const rows = newest.reverse();

  const [clientRows, contactRows] = await Promise.all([
    db.select({ id: clients.id, name: clients.name }).from(clients).where(orgEq(clients.organizationId, ctx)),
    db
      .select({ id: contacts.id, firstName: contacts.firstName, lastName: contacts.lastName, email: contacts.email })
      .from(contacts)
      .where(orgEq(contacts.organizationId, ctx)),
  ]);
  const clientById = new Map(clientRows.map((c) => [c.id, c.name]));
  const contactById = new Map(contactRows.map((c) => [c.id, contactLabel(c)]));

  return rows.map((p) => ({
    ...p,
    counterparty:
      p.direction === 'OUT'
        ? p.payeeLabel
        : ((p.clientId ? (clientById.get(p.clientId) ?? null) : null) ??
          (p.contactId ? (contactById.get(p.contactId) ?? null) : null)),
  }));
}

export async function getPayment(db: Database, ctx: OrgContext, id: string) {
  return loadPayment(db, ctx, id);
}

/**
 * Totales de lo PENDIENTE por dirección y moneda: "cuánto me deben" y "cuánto debo". Se agrupa por moneda porque
 * sumar euros con dólares no significaría nada.
 */
export async function pendingPaymentTotals(db: Database, ctx: OrgContext) {
  const rows = await db
    .select({
      direction: payments.direction,
      currencyCode: payments.currencyCode,
      total: sum(payments.amount),
      n: count(),
    })
    .from(payments)
    .where(and(orgEq(payments.organizationId, ctx), isNull(payments.archivedAt), eq(payments.status, 'PENDING')))
    .groupBy(payments.direction, payments.currencyCode);
  return rows.map((r) => ({
    direction: r.direction,
    currencyCode: r.currencyCode,
    total: Number(r.total ?? 0),
    count: Number(r.n),
  }));
}

/**
 * Pagos **retrasados**: pendientes cuya fecha prevista ya pasó. `todayIso` se recibe (no se calcula aquí) porque el
 * "hoy" depende de la zona horaria de la organización, igual que en las tareas vencidas.
 */
export async function listOverduePayments(db: Database, ctx: OrgContext, todayIso: string): Promise<PaymentRow[]> {
  const all = await listPayments(db, ctx, { status: 'PENDING' });
  return all.filter((p) => p.dueDate != null && p.dueDate < todayIso);
}
