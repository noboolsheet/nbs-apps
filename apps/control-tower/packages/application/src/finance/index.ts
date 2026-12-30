import { and, asc, desc, eq, gte, inArray, isNull, lt, lte, ne, sql, sum } from 'drizzle-orm';
import type { Database } from '@ct/db';
import { invoices, fiscalObligations, payments, clients, projects, contracts, organizations } from '@ct/db/schema';
import {
  forfettarioCalendar,
  fiscalKindCategory,
  invoicePaymentState,
  taxReserveSummary,
  TAX_RESERVE_PCT,
  type FiscalObligationStatus,
  type InvoicePaymentState,
  type InvoiceStatus,
  type TaxReserveSummary,
} from '@ct/domain';
import {
  createInvoiceSchema,
  updateInvoiceSchema,
  createFiscalObligationSchema,
  updateFiscalObligationSchema,
  type OrganizationSettings,
} from '@ct/validation';
import { requireCan, orgEq, type OrgContext } from '../auth/index';
import { recordAudit, recordChangeEvent, recordFieldChanges } from '../audit/index';
import {
  mapDbError,
  notFound,
  contractClientMismatch,
  invoiceHasPayments,
  invoiceOverpaid,
  fiscalAmountRequired,
  invoiceClientRequired,
} from '../errors';
import { rowCap } from '../list-limit';
import { zonedWallToUtc } from '../integrations/sync-calendar';

/**
 * **MariFer** (M49, ADR-011): la actividad de la owner como autónoma en Italia, en régimen forfettario. Sustituye a
 * la sección Pagos.
 *
 * - **Facturas**: referencias manuales a las emitidas en el software externo. Lo cobrado se deriva de los cobros.
 * - **Calendario fiscal**: vencimientos de la plantilla del forfettario + los añadidos a mano. Al marcar uno pagado se
 *   crea su movimiento (TAX/INPS/STAMP_DUTY), que es lo que descuenta de la reserva.
 * - **Resumen del año**: facturado, 30 % a apartar, cobrado, pendiente de cobro e impuestos ya pagados. La regla es
 *   `taxReserveSummary` (dominio), la misma que usa Inicio.
 *
 * CT-nativo: nada de esto viaja a Twenty ni a Notion.
 */

const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const money2 = (n: number) => n.toFixed(2);

// ── Facturas ─────────────────────────────────────────────────────────────────

async function loadInvoice(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, id), orgEq(invoices.organizationId, ctx)));
  if (!row) throw notFound('invoice');
  return row;
}

/** Cliente de una colaboración / un contrato de la organización (o `notFound`). */
async function ownerClientOf(
  db: Database,
  ctx: OrgContext,
  table: typeof projects | typeof contracts,
  id: string,
  entity: string,
): Promise<string | null> {
  const [row] = await db
    .select({ clientId: table.clientId })
    .from(table)
    .where(and(eq(table.id, id), orgEq(table.organizationId, ctx)));
  if (!row) throw notFound(entity);
  return row.clientId;
}

/**
 * Una factura sólo se enlaza a una colaboración o a un contrato **de su mismo cliente** — la misma regla que
 * contrato↔colaboración (M48). Una colaboración sin cliente se acepta: es un encargo aún sin asignar.
 */
async function assertLinksMatchClient(
  db: Database,
  ctx: OrgContext,
  clientId: string,
  projectId: string | null | undefined,
  contractId: string | null | undefined,
) {
  if (projectId) {
    const c = await ownerClientOf(db, ctx, projects, projectId, 'project');
    if (c && c !== clientId) throw contractClientMismatch();
  }
  if (contractId) {
    const c = await ownerClientOf(db, ctx, contracts, contractId, 'contract');
    if (c !== clientId) throw contractClientMismatch();
  }
}

async function linkedPaymentsCount(db: Database, invoiceId: string): Promise<number> {
  const rows = await db
    .select({ id: payments.id })
    .from(payments)
    .where(and(eq(payments.invoiceId, invoiceId), isNull(payments.archivedAt)))
    .limit(1);
  return rows.length;
}

export async function createInvoice(db: Database, ctx: OrgContext, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = createInvoiceSchema.parse(input);
  // Creada desde la ficha de una colaboración (o de un contrato), el cliente se hereda de ella.
  const clientId =
    data.clientId ??
    (data.projectId ? await ownerClientOf(db, ctx, projects, data.projectId, 'project') : null) ??
    (data.contractId ? await ownerClientOf(db, ctx, contracts, data.contractId, 'contract') : null);
  if (!clientId) throw invoiceClientRequired();
  const [client] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.id, clientId), orgEq(clients.organizationId, ctx)));
  if (!client) throw notFound('client');
  await assertLinksMatchClient(db, ctx, clientId, data.projectId, data.contractId);
  const stamp = data.stampDuty ?? 0;
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(invoices)
        .values({
          organizationId: ctx.organizationId,
          number: data.number,
          issueDate: isoDate(data.issueDate),
          fiscalYear: data.issueDate.getUTCFullYear(),
          clientId,
          projectId: data.projectId,
          contractId: data.contractId,
          taxableAmount: money2(data.taxableAmount),
          stampDuty: money2(stamp),
          total: money2(data.taxableAmount + stamp),
          currencyCode: data.currencyCode,
          dueDate: data.dueDate ? isoDate(data.dueDate) : undefined,
          externalUrl: data.externalUrl,
          notes: data.notes,
        })
        .returning();
      await recordAudit(tx, ctx, { action: 'CREATE', entityType: 'invoice', entityId: row!.id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'invoice' });
  }
}

export async function updateInvoice(db: Database, ctx: OrgContext, id: string, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = updateInvoiceSchema.parse(input);
  const current = await loadInvoice(db, ctx, id);
  const nextClientId = data.clientId ?? current.clientId;
  if (data.clientId !== undefined && data.clientId !== current.clientId) {
    // Los cobros enlazados son de ese cliente: cambiarlo dejaría cobros de un cliente pagando facturas de otro.
    if ((await linkedPaymentsCount(db, id)) > 0) throw invoiceHasPayments();
    const [client] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.id, data.clientId), orgEq(clients.organizationId, ctx)));
    if (!client) throw notFound('client');
  }
  // Se comprueba con los valores RESULTANTES: cliente, colaboración y contrato pueden cambiar en el mismo PATCH.
  // Pero sólo los enlaces que este PATCH toca: si la colaboración cambió de cliente después, editar las notas de la
  // factura no puede fallar con «no es del mismo cliente».
  const clientChanged = data.clientId !== undefined;
  await assertLinksMatchClient(
    db,
    ctx,
    nextClientId,
    clientChanged || data.projectId !== undefined ? (data.projectId !== undefined ? data.projectId : current.projectId) : null,
    clientChanged || data.contractId !== undefined ? (data.contractId !== undefined ? data.contractId : current.contractId) : null,
  );

  const set: Record<string, unknown> = { updatedAt: new Date() };
  if (data.number !== undefined) set.number = data.number;
  if (data.issueDate !== undefined) {
    set.issueDate = isoDate(data.issueDate);
    set.fiscalYear = data.issueDate.getUTCFullYear();
  }
  if (data.clientId !== undefined) set.clientId = data.clientId;
  if (data.projectId !== undefined) set.projectId = data.projectId;
  if (data.contractId !== undefined) set.contractId = data.contractId;
  if (data.taxableAmount !== undefined || data.stampDuty !== undefined) {
    const taxable = data.taxableAmount ?? Number(current.taxableAmount);
    const stamp = data.stampDuty ?? Number(current.stampDuty);
    // El total se recalcula siempre: nunca puede quedar distinto de base + bollo.
    set.taxableAmount = money2(taxable);
    set.stampDuty = money2(stamp);
    set.total = money2(taxable + stamp);
    // Bajar el total por debajo de lo ya cobrado dejaría la factura «sobrepagada».
    const [agg] = await db
      .select({ s: sum(payments.amount) })
      .from(payments)
      .where(and(eq(payments.invoiceId, id), isNull(payments.archivedAt)));
    if (Number(agg?.s ?? 0) > taxable + stamp + 0.005) throw invoiceOverpaid();
  }
  if (data.currencyCode !== undefined && data.currencyCode !== current.currencyCode) {
    // Los cobros enlazados van en la moneda de la factura (`assertInvoiceCollectable`): cambiarla los descuadra.
    if ((await linkedPaymentsCount(db, id)) > 0) throw invoiceHasPayments();
    set.currencyCode = data.currencyCode;
  }
  if (data.dueDate !== undefined) set.dueDate = data.dueDate === null ? null : isoDate(data.dueDate);
  if (data.externalUrl !== undefined) set.externalUrl = data.externalUrl;
  if (data.notes !== undefined) set.notes = data.notes;
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .update(invoices)
        .set(set)
        .where(and(eq(invoices.id, id), orgEq(invoices.organizationId, ctx)))
        .returning();
      await recordFieldChanges(tx, ctx, { entityType: 'invoice', entityId: id, before: current, changed: set });
      await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'invoice', entityId: id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'invoice' });
  }
}

/** Emitida ↔ anulada. Una factura con cobros no se anula: habría que desenlazarlos antes. */
export async function updateInvoiceStatus(db: Database, ctx: OrgContext, id: string, status: InvoiceStatus) {
  requireCan(ctx.role, 'write');
  const current = await loadInvoice(db, ctx, id);
  if (status === 'CANCELLED' && current.status !== 'CANCELLED' && (await linkedPaymentsCount(db, id)) > 0) {
    throw invoiceHasPayments();
  }
  return await db.transaction(async (tx) => {
    const [row] = await tx
      .update(invoices)
      .set({ status, updatedAt: new Date() })
      .where(and(eq(invoices.id, id), orgEq(invoices.organizationId, ctx)))
      .returning();
    await recordChangeEvent(tx, ctx, {
      entityType: 'invoice',
      entityId: id,
      changeType: 'STATUS',
      previousState: { status: current.status },
      newState: { status },
    });
    await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'invoice', entityId: id, metadata: { status } });
    return row!;
  });
}

export async function getInvoice(db: Database, ctx: OrgContext, id: string) {
  return loadInvoice(db, ctx, id);
}

type InvoiceRecord = typeof invoices.$inferSelect;
export interface InvoiceRow extends InvoiceRecord {
  clientName: string | null;
  projectName: string | null;
  /** Suma de los cobros enlazados ya PAGADOS. */
  paid: number;
  /** `total − paid` (0 si está anulada). */
  outstanding: number;
  /** Derivado de `paid` frente a `total`. En una factura anulada no significa nada: la vista enseña «Anulada». */
  paymentState: InvoicePaymentState;
}

/** Cobrado (PAID) por factura, para un conjunto de facturas. */
async function paidByInvoice(db: Database, ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ invoiceId: payments.invoiceId, s: sum(payments.amount) })
    .from(payments)
    .where(and(inArray(payments.invoiceId, ids), isNull(payments.archivedAt), eq(payments.status, 'PAID')))
    .groupBy(payments.invoiceId);
  return new Map(rows.map((r) => [r.invoiceId!, Number(r.s ?? 0)]));
}

/** Facturas (sin archivar), las más recientes primero, con su cliente, colaboración y lo cobrado. */
export async function listInvoices(
  db: Database,
  ctx: OrgContext,
  filter?: { year?: number; clientId?: string; projectId?: string; outstanding?: boolean },
  limit?: number,
): Promise<InvoiceRow[]> {
  const rows = await db
    .select({ inv: invoices, clientName: clients.name, projectName: projects.name })
    .from(invoices)
    .leftJoin(clients, eq(clients.id, invoices.clientId))
    .leftJoin(projects, eq(projects.id, invoices.projectId))
    .where(
      and(
        orgEq(invoices.organizationId, ctx),
        isNull(invoices.archivedAt),
        filter?.year ? eq(invoices.fiscalYear, filter.year) : undefined,
        filter?.clientId ? eq(invoices.clientId, filter.clientId) : undefined,
        filter?.projectId ? eq(invoices.projectId, filter.projectId) : undefined,
        // Sólo lo que falta por cobrar, filtrado EN la base (F-49 #17): filtrarlo después del tope dejaba fuera las
        // pendientes más viejas en cuanto había más facturas que el tope. Misma regla que `paidByInvoice`.
        filter?.outstanding
          ? sql`${invoices.status} <> 'CANCELLED' and ${invoices.total} - coalesce((select sum(p.amount) from ${payments} p where p.invoice_id = ${invoices.id} and p.archived_at is null and p.status = 'PAID'), 0) > 0.005`
          : undefined,
      ),
    )
    .orderBy(desc(invoices.issueDate), desc(invoices.number))
    .limit(rowCap(limit));
  const paid = await paidByInvoice(
    db,
    rows.map((r) => r.inv.id),
  );
  return rows.map(({ inv, clientName, projectName }) => {
    const p = paid.get(inv.id) ?? 0;
    const total = Number(inv.total);
    return {
      ...inv,
      clientName,
      projectName,
      paid: p,
      outstanding: inv.status === 'CANCELLED' ? 0 : Math.max(0, total - p),
      paymentState: invoicePaymentState(total, p),
    };
  });
}

// ── Calendario fiscal ────────────────────────────────────────────────────────

async function loadObligation(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(fiscalObligations)
    .where(and(eq(fiscalObligations.id, id), orgEq(fiscalObligations.organizationId, ctx)));
  if (!row) throw notFound('fiscal_obligation');
  return row;
}

/**
 * Crea los vencimientos de la plantilla del forfettario para un año. **Idempotente**: el índice único parcial
 * (org, año, tipo) hace que repetirlo no duplique nada, y un vencimiento ya editado (fecha movida, importe puesto)
 * no se toca. Devuelve cuántos ha creado.
 */
export async function generateFiscalCalendar(db: Database, ctx: OrgContext, year: number) {
  requireCan(ctx.role, 'write');
  const template = forfettarioCalendar(year);
  return await db.transaction(async (tx) => {
    const created = await tx
      .insert(fiscalObligations)
      .values(
        template.map((t) => ({
          organizationId: ctx.organizationId,
          fiscalYear: year,
          kind: t.kind,
          dueDate: t.dueDate,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: fiscalObligations.id });
    for (const row of created) {
      await recordAudit(tx, ctx, { action: 'CREATE', entityType: 'fiscal_obligation', entityId: row.id });
    }
    return { created: created.length };
  });
}

/** Un vencimiento añadido a mano (`CUSTOM`). El año fiscal es el de su fecha. */
export async function createFiscalObligation(db: Database, ctx: OrgContext, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = createFiscalObligationSchema.parse(input);
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(fiscalObligations)
        .values({
          organizationId: ctx.organizationId,
          fiscalYear: data.dueDate.getUTCFullYear(),
          kind: 'CUSTOM',
          label: data.label,
          dueDate: isoDate(data.dueDate),
          estimatedAmount: data.estimatedAmount === undefined ? undefined : money2(data.estimatedAmount),
          currencyCode: data.currencyCode,
          notes: data.notes,
        })
        .returning();
      await recordAudit(tx, ctx, { action: 'CREATE', entityType: 'fiscal_obligation', entityId: row!.id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'fiscal_obligation' });
  }
}

export async function updateFiscalObligation(db: Database, ctx: OrgContext, id: string, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = updateFiscalObligationSchema.parse(input);
  const current = await loadObligation(db, ctx, id);
  const set: Record<string, unknown> = { updatedAt: new Date() };
  // El nombre sólo lo tienen los añadidos a mano: los de plantilla se nombran por su tipo.
  if (data.label !== undefined && current.kind === 'CUSTOM') set.label = data.label;
  if (data.dueDate !== undefined) {
    set.dueDate = isoDate(data.dueDate);
    // Uno añadido a mano es del año de su fecha, como al crearlo (F-50): movido de diciembre a enero seguía en el
    // calendario del año anterior. Los de plantilla son del año fiscal que liquidan (el saldo de junio es del año
    // anterior), así que ésos no se tocan.
    if (current.kind === 'CUSTOM' && data.dueDate) set.fiscalYear = data.dueDate.getUTCFullYear();
  }
  if (data.estimatedAmount !== undefined) {
    set.estimatedAmount = data.estimatedAmount === null ? null : money2(data.estimatedAmount);
  }
  if (data.currencyCode !== undefined) set.currencyCode = data.currencyCode;
  if (data.notes !== undefined) set.notes = data.notes;
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .update(fiscalObligations)
        .set(set)
        .where(and(eq(fiscalObligations.id, id), orgEq(fiscalObligations.organizationId, ctx)))
        .returning();
      // Su movimiento es el mismo dinero: si se queda en la moneda vieja, la tabla pinta «500 $» como confirmado
      // y el resumen lo sigue sumando en euros.
      if (data.currencyCode !== undefined && current.paymentId) {
        await tx
          .update(payments)
          .set({ currencyCode: data.currencyCode, updatedAt: new Date() })
          .where(and(eq(payments.id, current.paymentId), orgEq(payments.organizationId, ctx)));
      }
      await recordFieldChanges(tx, ctx, { entityType: 'fiscal_obligation', entityId: id, before: current, changed: set });
      await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'fiscal_obligation', entityId: id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'fiscal_obligation' });
  }
}

/**
 * Marca un vencimiento pagado o pendiente, y lleva su **movimiento** a la par:
 * - a PAID: si no tiene movimiento, crea uno de salida con la categoría del vencimiento (TAX/INPS/STAMP_DUTY/OTHER)
 *   por el `amount` indicado o, si no, el estimado; si ya lo tiene (se pagó, se deshizo y se vuelve a pagar), lo
 *   reutiliza y lo marca pagado. La declaración (`TAX_RETURN`) no es un pago: cambia de estado y nada más.
 * - a PENDING: su movimiento vuelve a pendiente (no se borra), así deja de descontar de la reserva sin perder lo que
 *   se hubiera editado en él.
 *
 * `concept` lo pone la vista (es texto de interfaz traducido, F-40); si no llega, se usa el nombre o el tipo.
 */
export async function updateFiscalObligationStatus(
  db: Database,
  ctx: OrgContext,
  id: string,
  input: { status: FiscalObligationStatus; amount?: number; concept?: string; paidAt?: Date },
) {
  requireCan(ctx.role, 'write');
  const current = await loadObligation(db, ctx, id);
  const category = fiscalKindCategory(current.kind as never);
  const amount = input.amount ?? (current.estimatedAmount != null ? Number(current.estimatedAmount) : undefined);
  if (input.status === 'PAID' && category && !current.paymentId && (amount === undefined || !(amount > 0))) {
    throw fiscalAmountRequired();
  }
  return await db.transaction(async (tx) => {
    let paymentId = current.paymentId;
    if (category) {
      if (input.status === 'PAID' && !paymentId) {
        const [p] = await tx
          .insert(payments)
          .values({
            organizationId: ctx.organizationId,
            concept: (input.concept?.trim() || current.label || current.kind).slice(0, 500),
            direction: 'OUT',
            category,
            status: 'PAID',
            amount: money2(amount!),
            currencyCode: current.currencyCode,
            dueDate: current.dueDate,
            paidAt: input.paidAt ?? new Date(),
          })
          .returning({ id: payments.id });
        paymentId = p!.id;
        await recordAudit(tx, ctx, { action: 'CREATE', entityType: 'payment', entityId: paymentId });
      } else if (paymentId) {
        const [before] = await tx
          .select({ status: payments.status, paidAt: payments.paidAt })
          .from(payments)
          .where(eq(payments.id, paymentId));
        await tx
          .update(payments)
          .set({
            status: input.status,
            // Conserva la fecha si ya la tenía (movimiento archivado y vuelto a pagar): si no, un F24 de junio pasaba
            // a contar como pagado el día que se reactivaba, y la reserva del año cambiaba.
            paidAt: input.status === 'PAID' ? (input.paidAt ?? before?.paidAt ?? new Date()) : null,
            // Volver a pagar un vencimiento cuyo movimiento se archivó lo saca del archivo: si no, sigue «pagado»
            // pero su importe no descuenta de la reserva.
            ...(input.status === 'PAID' ? { archivedAt: null } : {}),
            ...(input.status === 'PAID' && input.amount !== undefined ? { amount: money2(input.amount) } : {}),
            updatedAt: new Date(),
          })
          .where(and(eq(payments.id, paymentId), orgEq(payments.organizationId, ctx)));
        // El movimiento cambia de estado: su Historial y la auditoría lo cuentan (F-50), como si se cambiara desde
        // MariFer. Antes sólo quedaba constancia en el vencimiento.
        await recordChangeEvent(tx, ctx, {
          entityType: 'payment',
          entityId: paymentId,
          changeType: 'STATUS',
          previousState: { status: before?.status ?? null },
          newState: { status: input.status },
        });
        await recordAudit(tx, ctx, {
          action: 'UPDATE',
          entityType: 'payment',
          entityId: paymentId,
          metadata: { status: input.status, via: 'fiscal_obligation' },
        });
      }
    }
    const [row] = await tx
      .update(fiscalObligations)
      .set({ status: input.status, paymentId, updatedAt: new Date() })
      .where(and(eq(fiscalObligations.id, id), orgEq(fiscalObligations.organizationId, ctx)))
      .returning();
    await recordChangeEvent(tx, ctx, {
      entityType: 'fiscal_obligation',
      entityId: id,
      changeType: 'STATUS',
      previousState: { status: current.status },
      newState: { status: input.status },
    });
    await recordAudit(tx, ctx, {
      action: 'UPDATE',
      entityType: 'fiscal_obligation',
      entityId: id,
      metadata: { status: input.status },
    });
    return row!;
  });
}

export async function getFiscalObligation(db: Database, ctx: OrgContext, id: string) {
  return loadObligation(db, ctx, id);
}

export type FiscalObligationRow = typeof fiscalObligations.$inferSelect;

/** Vencimientos (sin archivar) por fecha. Filtra por año fiscal o por una ventana de fechas `[from, to]`. */
export async function listFiscalObligations(
  db: Database,
  ctx: OrgContext,
  filter?: { year?: number; from?: string; to?: string; status?: FiscalObligationStatus },
  limit?: number,
): Promise<FiscalObligationRow[]> {
  return db
    .select()
    .from(fiscalObligations)
    .where(
      and(
        orgEq(fiscalObligations.organizationId, ctx),
        isNull(fiscalObligations.archivedAt),
        filter?.year ? eq(fiscalObligations.fiscalYear, filter.year) : undefined,
        filter?.from ? gte(fiscalObligations.dueDate, filter.from) : undefined,
        filter?.to ? lte(fiscalObligations.dueDate, filter.to) : undefined,
        filter?.status ? eq(fiscalObligations.status, filter.status) : undefined,
      ),
    )
    .orderBy(asc(fiscalObligations.dueDate), asc(fiscalObligations.kind))
    .limit(rowCap(limit));
}

// ── Resumen del año ──────────────────────────────────────────────────────────

export interface FinanceCurrencySummary extends TaxReserveSummary {
  currencyCode: string;
  /** Total facturado con bollo (lo que los clientes tienen que pagar). */
  invoicedTotal: number;
  invoiceCount: number;
  /** Cobros pagados en el año (todos los ingresos, enlazados a factura o no). */
  collected: number;
  /** Pendiente de cobro de TODAS las facturas emitidas, sean del año que sean: es una foto de hoy. */
  outstanding: number;
  outstandingCount: number;
  /** De lo pendiente, lo que ya pasó su vencimiento. */
  overdue: number;
  overdueCount: number;
}

export interface FinanceSummary {
  year: number;
  pct: number;
  /** Una fila por moneda (sumar euros con dólares no significaría nada). EUR primero. */
  byCurrency: FinanceCurrencySummary[];
}

/** Porcentaje de reserva de la organización (Ajustes), o el de por defecto. */
export async function taxReservePctOf(db: Database, ctx: OrgContext): Promise<number> {
  const [org] = await db
    .select({ settings: organizations.settings })
    .from(organizations)
    .where(eq(organizations.id, ctx.organizationId));
  const pct = (org?.settings as OrganizationSettings | null)?.taxReservePct;
  return typeof pct === 'number' && Number.isFinite(pct) ? pct : TAX_RESERVE_PCT;
}

/**
 * Zona horaria de la organización (Ajustes), validada: va **literal** en el `at time zone` del agrupado mensual (un
 * parámetro no sirve ahí, porque Postgres vería distintos el del SELECT y el del GROUP BY). Sin zona, UTC.
 */
/** Zona de la organización, validada; `UTC` si no hay o no vale. */
export async function orgTimezoneOf(db: Database, ctx: OrgContext): Promise<string> {
  const [org] = await db
    .select({ settings: organizations.settings })
    .from(organizations)
    .where(eq(organizations.id, ctx.organizationId));
  const tz = (org?.settings as { timezone?: string } | null)?.timezone;
  if (!tz || !/^[A-Za-z0-9_+\-/]+$/.test(tz)) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

/**
 * El año natural **en la zona de la organización**, como instantes: un pago de las 00:30 del 1 de enero en Roma es
 * del año nuevo aunque en UTC aún sea 31 de diciembre (y así coincide con el «hoy» de Inicio).
 */
function yearBounds(year: number, tz: string): { yearStart: Date; yearEnd: Date } {
  return {
    yearStart: zonedWallToUtc(`${year}-01-01T00:00:00`, tz),
    yearEnd: zonedWallToUtc(`${year + 1}-01-01T00:00:00`, tz),
  };
}

/**
 * El resumen de MariFer para un año: **facturado** (base imponible de las facturas no anuladas del año), **reserva**
 * (`pct` de lo facturado) y lo que **queda por apartar** tras restar los F24 e INPS ya pagados en el año; además
 * cobrado en el año y pendiente de cobro (de todas las facturas, con lo vencido aparte). `todayIso` llega de fuera
 * porque el «hoy» depende de la zona horaria de la organización.
 */
export async function financeSummary(db: Database, ctx: OrgContext, year: number, todayIso: string): Promise<FinanceSummary> {
  const [pct, tz] = await Promise.all([taxReservePctOf(db, ctx), orgTimezoneOf(db, ctx)]);
  const { yearStart, yearEnd } = yearBounds(year, tz);

  const [invoicedRows, collectedRows, taxRows, openInvoices] = await Promise.all([
    db
      .select({
        currencyCode: invoices.currencyCode,
        taxable: sum(invoices.taxableAmount),
        total: sum(invoices.total),
        n: sql<number>`count(*)::int`,
      })
      .from(invoices)
      .where(
        and(
          orgEq(invoices.organizationId, ctx),
          isNull(invoices.archivedAt),
          ne(invoices.status, 'CANCELLED'),
          eq(invoices.fiscalYear, year),
        ),
      )
      .groupBy(invoices.currencyCode),
    db
      .select({ currencyCode: payments.currencyCode, s: sum(payments.amount) })
      .from(payments)
      .where(
        and(
          orgEq(payments.organizationId, ctx),
          isNull(payments.archivedAt),
          eq(payments.status, 'PAID'),
          eq(payments.direction, 'IN'),
          gte(payments.paidAt, yearStart),
          lt(payments.paidAt, yearEnd),
        ),
      )
      .groupBy(payments.currencyCode),
    db
      .select({ currencyCode: payments.currencyCode, s: sum(payments.amount) })
      .from(payments)
      .where(
        and(
          orgEq(payments.organizationId, ctx),
          isNull(payments.archivedAt),
          eq(payments.status, 'PAID'),
          inArray(payments.category, ['TAX', 'INPS']),
          gte(payments.paidAt, yearStart),
          lt(payments.paidAt, yearEnd),
        ),
      )
      .groupBy(payments.currencyCode),
    db
      .select({ id: invoices.id, total: invoices.total, currencyCode: invoices.currencyCode, dueDate: invoices.dueDate })
      .from(invoices)
      .where(and(orgEq(invoices.organizationId, ctx), isNull(invoices.archivedAt), eq(invoices.status, 'ISSUED'))),
  ]);
  const paid = await paidByInvoice(
    db,
    openInvoices.map((i) => i.id),
  );

  const currencies = new Set<string>([
    ...invoicedRows.map((r) => r.currencyCode),
    ...collectedRows.map((r) => r.currencyCode),
    ...taxRows.map((r) => r.currencyCode),
    ...openInvoices.map((r) => r.currencyCode),
  ]);
  const byCurrency = [...currencies]
    .sort((a, b) => (a === 'EUR' ? -1 : b === 'EUR' ? 1 : a.localeCompare(b)))
    .map((currencyCode): FinanceCurrencySummary => {
      const inv = invoicedRows.find((r) => r.currencyCode === currencyCode);
      const taxesPaid = Number(taxRows.find((r) => r.currencyCode === currencyCode)?.s ?? 0);
      let outstanding = 0;
      let outstandingCount = 0;
      let overdue = 0;
      let overdueCount = 0;
      for (const i of openInvoices) {
        if (i.currencyCode !== currencyCode) continue;
        const left = Math.max(0, Number(i.total) - (paid.get(i.id) ?? 0));
        if (left <= 0.005) continue;
        outstanding += left;
        outstandingCount += 1;
        if (i.dueDate != null && i.dueDate < todayIso) {
          overdue += left;
          overdueCount += 1;
        }
      }
      return {
        currencyCode,
        ...taxReserveSummary(Number(inv?.taxable ?? 0), taxesPaid, pct),
        invoicedTotal: Number(inv?.total ?? 0),
        invoiceCount: Number(inv?.n ?? 0),
        collected: Number(collectedRows.find((r) => r.currencyCode === currencyCode)?.s ?? 0),
        outstanding,
        outstandingCount,
        overdue,
        overdueCount,
      };
    });
  return { year, pct, byCurrency };
}

// ── Serie mensual (fase 8 del plan UI/UX) ────────────────────────────────────

export interface FinanceMonth {
  /** 1–12. */
  month: number;
  /** Base imponible de las facturas emitidas ese mes (sin anuladas), como «Facturado». */
  invoiced: number;
  /** Cobros pagados ese mes. */
  collected: number;
  /** Salidas pagadas ese mes que NO son impuestos (gastos, bollo, otros): los impuestos van en la reserva. */
  expenses: number;
}

/**
 * Facturado, cobrado y gastos **mes a mes** del año, por moneda (EUR primero), para el gráfico de MariFer y la cifra
 * de «Gastos». Mismas reglas que `financeSummary`: año natural en la zona de la organización, sin archivados, lo facturado por su
 * `fiscal_year` y fecha de emisión, lo pagado por su `paid_at`. Los doce meses vienen siempre, aunque estén a cero.
 */
export async function financeMonthly(
  db: Database,
  ctx: OrgContext,
  year: number,
): Promise<{ currencyCode: string; months: FinanceMonth[] }[]> {
  const tz = await orgTimezoneOf(db, ctx);
  const { yearStart, yearEnd } = yearBounds(year, tz);
  const paidMonth = sql<number>`extract(month from ${payments.paidAt} at time zone ${sql.raw(`'${tz}'`)})::int`;
  const issueMonth = sql<number>`extract(month from ${invoices.issueDate})::int`;
  const [inv, pay] = await Promise.all([
    db
      .select({ currencyCode: invoices.currencyCode, month: issueMonth, s: sum(invoices.taxableAmount) })
      .from(invoices)
      .where(
        and(
          orgEq(invoices.organizationId, ctx),
          isNull(invoices.archivedAt),
          ne(invoices.status, 'CANCELLED'),
          eq(invoices.fiscalYear, year),
        ),
      )
      .groupBy(invoices.currencyCode, issueMonth),
    db
      .select({ currencyCode: payments.currencyCode, month: paidMonth, direction: payments.direction, category: payments.category, s: sum(payments.amount) })
      .from(payments)
      .where(
        and(
          orgEq(payments.organizationId, ctx),
          isNull(payments.archivedAt),
          eq(payments.status, 'PAID'),
          gte(payments.paidAt, yearStart),
          lt(payments.paidAt, yearEnd),
        ),
      )
      .groupBy(payments.currencyCode, paidMonth, payments.direction, payments.category),
  ]);
  const byCur = new Map<string, FinanceMonth[]>();
  const months = (c: string) => {
    let m = byCur.get(c);
    if (!m) {
      m = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, invoiced: 0, collected: 0, expenses: 0 }));
      byCur.set(c, m);
    }
    return m;
  };
  for (const r of inv) {
    const m = months(r.currencyCode)[r.month - 1];
    // Va al mes de su emisión: así la suma de los doce meses es exactamente «Facturado» (que cuenta por `fiscal_year`).
    if (m) m.invoiced += Number(r.s ?? 0);
  }
  for (const r of pay) {
    const m = months(r.currencyCode)[r.month - 1];
    if (!m) continue;
    if (r.direction === 'IN') m.collected += Number(r.s ?? 0);
    else if (r.category !== 'TAX' && r.category !== 'INPS') m.expenses += Number(r.s ?? 0);
  }
  return [...byCur.entries()]
    .sort(([a], [b]) => (a === 'EUR' ? -1 : b === 'EUR' ? 1 : a.localeCompare(b)))
    .map(([currencyCode, m]) => ({ currencyCode, months: m }));
}
