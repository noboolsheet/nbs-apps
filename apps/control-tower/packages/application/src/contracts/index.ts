import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Database } from '@ct/db';
import { contracts, clients, projects } from '@ct/db/schema';
import type { ContractStatus } from '@ct/domain';
import { createContractSchema, updateContractSchema } from '@ct/validation';
import { requireCan, orgEq, type OrgContext } from '../auth/index';
import { recordAudit, recordChangeEvent, recordFieldChanges } from '../audit/index';
import { mapDbError, notFound } from '../errors';
import { rowCap } from '../list-limit';

/**
 * **Contratos** (M48, ADR-011). Se gestionan desde la ficha del cliente y pueden cubrir varias colaboraciones
 * (`projects.contract_id`). CT-nativo: no viaja a Twenty ni a Notion.
 */

const isoDate = (d: Date | undefined) => d?.toISOString().slice(0, 10);
const isoDateOrNull = (d: Date | null) => (d === null ? null : d.toISOString().slice(0, 10));

async function loadContract(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(contracts)
    .where(and(eq(contracts.id, id), orgEq(contracts.organizationId, ctx)));
  if (!row) throw notFound('contract');
  return row;
}

export async function createContract(db: Database, ctx: OrgContext, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = createContractSchema.parse(input);
  const [client] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.id, data.clientId), orgEq(clients.organizationId, ctx)));
  if (!client) throw notFound('client');
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(contracts)
        .values({
          organizationId: ctx.organizationId,
          clientId: data.clientId,
          title: data.title,
          kind: data.kind,
          status: data.status,
          signedAt: isoDate(data.signedAt),
          startDate: isoDate(data.startDate),
          endDate: isoDate(data.endDate),
          amount: data.amount?.toFixed(2),
          currencyCode: data.currencyCode,
          hours: data.hours?.toFixed(2),
          documentUrl: data.documentUrl,
          notes: data.notes,
        })
        .returning();
      await recordAudit(tx, ctx, { action: 'CREATE', entityType: 'contract', entityId: row!.id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'contract' });
  }
}

export async function updateContract(db: Database, ctx: OrgContext, id: string, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = updateContractSchema.parse(input);
  const current = await loadContract(db, ctx, id);
  const set: Record<string, unknown> = { updatedAt: new Date() };
  if (data.title !== undefined) set.title = data.title;
  if (data.kind !== undefined) set.kind = data.kind;
  if (data.signedAt !== undefined) set.signedAt = isoDateOrNull(data.signedAt);
  if (data.startDate !== undefined) set.startDate = isoDateOrNull(data.startDate);
  if (data.endDate !== undefined) set.endDate = isoDateOrNull(data.endDate);
  if (data.amount !== undefined) set.amount = data.amount === null ? null : data.amount.toFixed(2);
  if (data.currencyCode !== undefined) set.currencyCode = data.currencyCode;
  if (data.hours !== undefined) set.hours = data.hours === null ? null : data.hours.toFixed(2);
  if (data.documentUrl !== undefined) set.documentUrl = data.documentUrl;
  if (data.notes !== undefined) set.notes = data.notes;
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .update(contracts)
        .set(set)
        .where(and(eq(contracts.id, id), orgEq(contracts.organizationId, ctx)))
        .returning();
      await recordFieldChanges(tx, ctx, { entityType: 'contract', entityId: id, before: current, changed: set });
      await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'contract', entityId: id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'contract' });
  }
}

/** Cambio de estado. Libre entre los cinco: un contrato puede volver a borrador si se renegocia. */
export async function updateContractStatus(db: Database, ctx: OrgContext, id: string, status: ContractStatus) {
  requireCan(ctx.role, 'write');
  const current = await loadContract(db, ctx, id);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(contracts)
      .set({ status, updatedAt: new Date() })
      .where(and(eq(contracts.id, id), orgEq(contracts.organizationId, ctx)))
      .returning();
    await recordChangeEvent(tx, ctx, {
      entityType: 'contract',
      entityId: id,
      changeType: 'STATUS',
      previousState: { status: current.status },
      newState: { status },
    });
    await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'contract', entityId: id, metadata: { status } });
    return row!;
  });
}

export async function getContract(db: Database, ctx: OrgContext, id: string) {
  return loadContract(db, ctx, id);
}

type ContractRecord = typeof contracts.$inferSelect;
export interface ContractRow extends ContractRecord {
  clientName: string | null;
  /** Las colaboraciones (sin archivar) que cuelgan de este contrato. */
  projects: { id: string; name: string; status: string }[];
}

/** Orden de la lista: lo vivo antes que lo terminado y, dentro de cada grupo, lo que acaba antes arriba. */
const STATUS_RANK = sql<number>`case ${contracts.status} when 'ACTIVE' then 0 when 'SIGNED' then 1 when 'DRAFT' then 2 else 3 end`;

/**
 * Contratos sin archivar, opcionalmente de un cliente. Cada uno trae sus colaboraciones. Sin `limit` no hay tope:
 * la usa también el desplegable de contratos del panel de una colaboración.
 */
export async function listContracts(
  db: Database,
  ctx: OrgContext,
  filter?: { clientId?: string },
  limit?: number,
): Promise<ContractRow[]> {
  const rows = await db
    .select({ contract: contracts, clientName: clients.name })
    .from(contracts)
    .leftJoin(clients, eq(clients.id, contracts.clientId))
    .where(
      and(
        orgEq(contracts.organizationId, ctx),
        isNull(contracts.archivedAt),
        filter?.clientId ? eq(contracts.clientId, filter.clientId) : undefined,
      ),
    )
    .orderBy(asc(STATUS_RANK), sql`${contracts.endDate} asc nulls last`, desc(contracts.createdAt))
    .limit(rowCap(limit));
  const ids = rows.map((r) => r.contract.id);
  const linked = ids.length
    ? await db
        .select({ id: projects.id, name: projects.name, status: projects.status, contractId: projects.contractId })
        .from(projects)
        .where(and(orgEq(projects.organizationId, ctx), inArray(projects.contractId, ids), isNull(projects.archivedAt)))
        .orderBy(asc(projects.name))
    : [];
  return rows.map((r) => ({
    ...r.contract,
    clientName: r.clientName,
    projects: linked.filter((p) => p.contractId === r.contract.id).map(({ id, name, status }) => ({ id, name, status })),
  }));
}
