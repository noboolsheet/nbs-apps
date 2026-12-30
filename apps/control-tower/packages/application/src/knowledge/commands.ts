import { and, eq, inArray, ne, notInArray } from 'drizzle-orm';
import { deleteRecordTraces } from '../maintenance/archive';
import type { Database, DbOrTx } from '@ct/db';
import {
  knowledgeInbox,
  knowledgeItems,
  decisions,
  documents,
  assets,
  projects,
  clients,
  services,
} from '@ct/db/schema';
import {
  assertKnowledgeItemTransition,
  assertDecisionTransition,
  assertAssetTransition,
  type KnowledgeItemStatus,
  type DecisionStatus,
  type AssetStatus,
} from '@ct/domain';
import {
  captureKnowledgeSchema,
  promoteInboxSchema,
  updateInboxSchema,
  createKnowledgeItemSchema,
  updateKnowledgeItemSchema,
  createDecisionSchema,
  updateDecisionSchema,
  createDocumentSchema,
  createAssetSchema,
  updateAssetSchema,
} from '@ct/validation';
import { AppError } from '@ct/shared';
import { requireCan, orgEq, type OrgContext } from '../auth/index';
import { recordAudit, recordChangeEvent, recordFieldChanges } from '../audit/index';
import { assertNotEditingOwnedFields } from '../integrations/identity';
import { mapDbError, notFound, decisionAlreadySuperseded, decisionSupersedeCycle } from '../errors';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** created_by_user_id: los syncs corren con ctx.userId='system' (no es UUID) → debe ser null. */
function creatorId(ctx: OrgContext): string | null {
  return UUID_RE.test(ctx.userId) ? ctx.userId : null;
}

async function assertRefInOrg(
  db: Database,
  ctx: OrgContext,
  table: typeof projects | typeof clients | typeof services,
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

// --- Knowledge Inbox ---
export async function captureKnowledge(db: Database, ctx: OrgContext, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = captureKnowledgeSchema.parse(input);
  try {
    const [row] = await db
      .insert(knowledgeInbox)
      .values({ organizationId: ctx.organizationId, status: 'NEW', ...data })
      .returning();
    await recordAudit(db, ctx, { action: 'CAPTURE', entityType: 'knowledge_inbox', entityId: row!.id });
    return row!;
  } catch (e) {
    throw mapDbError(e, { entity: 'knowledge_inbox' });
  }
}

/** Convierte una captura del inbox en un KnowledgeItem (DRAFT) y marca el inbox PROCESSED. */
export async function promoteInboxToItem(db: Database, ctx: OrgContext, inboxId: string, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = promoteInboxSchema.parse(input);
  return db.transaction(async (tx) => {
    const [inbox] = await tx
      .select()
      .from(knowledgeInbox)
      .where(and(eq(knowledgeInbox.id, inboxId), orgEq(knowledgeInbox.organizationId, ctx)))
      // Bloqueada (F-49 #20): con dos promociones a la vez las dos veían la captura sin resolver y salían dos
      // ítems en la Biblioteca. Ahora la segunda espera y ve PROCESSED.
      .for('update');
    if (!inbox) throw notFound('knowledge_inbox');
    if (inbox.status === 'PROCESSED' || inbox.status === 'DISCARDED') {
      throw new AppError({
        code: 'INBOX_ALREADY_RESOLVED',
        kind: 'CONFLICT',
        message: `La captura ya está ${inbox.status}`,
      });
    }
    // Los metadatos se editan y guardan en la propia captura (panel); aquí se leen de la fila con fallbacks.
    const [item] = await tx
      .insert(knowledgeItems)
      .values({
        organizationId: ctx.organizationId,
        title: data.title ?? inbox.title ?? inbox.rawContent.slice(0, 120),
        // El texto capturado pasa a ser el "Resumen" del elemento (se espeja a Notion). El cuerpo largo
        // lo escribe el owner en la página de Notion; CT no gestiona "content".
        summary: data.summary ?? inbox.rawContent,
        knowledgeType: data.knowledgeType ?? inbox.knowledgeType ?? 'NOTE',
        sector: data.sector ?? inbox.sector ?? undefined,
        status: 'DRAFT',
        sourceType: inbox.sourceType,
        sourceUrl: inbox.sourceUrl,
        sourceExternalId: inbox.sourceExternalId,
        createdByUserId: creatorId(ctx),
      })
      .returning();
    await tx
      .update(knowledgeInbox)
      .set({ status: 'PROCESSED', processedAt: new Date(), updatedAt: new Date() })
      .where(eq(knowledgeInbox.id, inboxId));
    // C-1: promover deja rastro en las DOS entidades (el item nuevo y la captura resuelta).
    await recordAudit(tx, ctx, { action: 'CREATE', entityType: 'knowledge_item', entityId: item!.id });
    await recordChangeEvent(tx, ctx, {
      entityType: 'knowledge_inbox',
      entityId: inboxId,
      changeType: 'STATUS',
      previousState: { status: inbox.status },
      newState: { status: 'PROCESSED', promotedTo: item!.id },
    });
    await recordAudit(tx, ctx, {
      action: 'UPDATE',
      entityType: 'knowledge_inbox',
      entityId: inboxId,
      metadata: { status: 'PROCESSED', promotedTo: item!.id },
    });
    return item!;
  });
}

/** Edita una captura desde el panel lateral. Solo mientras está NEW (procesadas/descartadas = solo lectura). */
export async function updateInboxItem(db: Database, ctx: OrgContext, inboxId: string, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = updateInboxSchema.parse(input);
  const [current] = await db
    .select()
    .from(knowledgeInbox)
    .where(and(eq(knowledgeInbox.id, inboxId), orgEq(knowledgeInbox.organizationId, ctx)));
  if (!current) throw notFound('knowledge_inbox');
  if (current.status !== 'NEW') {
    throw new AppError({
      code: 'INBOX_NOT_EDITABLE',
      kind: 'CONFLICT',
      message: 'La captura ya está resuelta; es de solo lectura.',
    });
  }
  return await db.transaction(async (tx) => {
    const [row] = await tx
      .update(knowledgeInbox)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(knowledgeInbox.id, inboxId), orgEq(knowledgeInbox.organizationId, ctx)))
      .returning();
    // F-4: diff campo a campo.
    await recordFieldChanges(tx, ctx, {
      entityType: 'knowledge_inbox',
      entityId: inboxId,
      before: current,
      changed: data,
    });
    await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'knowledge_inbox', entityId: inboxId });
    return row!;
  });
}

export async function discardInboxItem(db: Database, ctx: OrgContext, inboxId: string) {
  requireCan(ctx.role, 'write');
  return await db.transaction(async (tx) => {
    const [row] = await tx
      .update(knowledgeInbox)
      .set({ status: 'DISCARDED', processedAt: new Date(), updatedAt: new Date() })
      // Sólo lo que sigue sin resolver (F-50 #9): una captura ya PROCESSED pasaba a DISCARDED y la purga diaria se
      // llevaba la fila con la que la Biblioteca enlaza su origen.
      .where(
        and(
          eq(knowledgeInbox.id, inboxId),
          orgEq(knowledgeInbox.organizationId, ctx),
          notInArray(knowledgeInbox.status, ['PROCESSED', 'DISCARDED']),
        ),
      )
      .returning();
    if (!row) {
      const [exists] = await tx
        .select({ status: knowledgeInbox.status })
        .from(knowledgeInbox)
        .where(and(eq(knowledgeInbox.id, inboxId), orgEq(knowledgeInbox.organizationId, ctx)));
      if (!exists) throw notFound('knowledge_inbox');
      throw new AppError({ code: 'INBOX_ALREADY_RESOLVED', kind: 'CONFLICT', message: `La captura ya está ${exists.status}` });
    }
    // C-1: descartar una captura también deja rastro.
    await recordAudit(tx, ctx, {
      action: 'UPDATE',
      entityType: 'knowledge_inbox',
      entityId: inboxId,
      metadata: { status: 'DISCARDED' },
    });
    return row;
  });
}

/** Borra (definitivo) una captura del inbox. Acción manual del usuario (botón Eliminar del panel). */
export async function deleteInboxItem(db: Database, ctx: OrgContext, inboxId: string) {
  requireCan(ctx.role, 'delete'); // borrado definitivo, como los demás (F-50 #16)
  return db.transaction(async (tx) => {
    const [row] = await tx
      .delete(knowledgeInbox)
      .where(and(eq(knowledgeInbox.id, inboxId), orgEq(knowledgeInbox.organizationId, ctx)))
      .returning();
    if (!row) throw notFound('knowledge_inbox');
    await deleteRecordTraces(tx, ctx, 'knowledge_inbox', inboxId); // sus notas (F-49)
    await recordAudit(tx, ctx, { action: 'DELETE', entityType: 'knowledge_inbox', entityId: inboxId });
    return row;
  });
}

/**
 * Purga (borrado definitivo) las capturas ya resueltas de una org (estados terminales `PROCESSED` y
 * `DISCARDED`): las procesadas viven completas en la biblioteca (la copia en la bandeja sobra) y las
 * descartadas ya no interesan, así que ambas se retiran de la bandeja con la misma frecuencia. Idempotente
 * (una vez borradas, no hay nada que purgar). Contexto SYSTEM (barrido del worker); sin audit por fila.
 */
export async function purgeProcessedInbox(db: Database, ctx: OrgContext): Promise<{ deleted: number }> {
  // Sin ventana de retención A PROPÓSITO (decisión del owner, 2026-09-01): una captura ya procesada vive completa en
  // la biblioteca —su texto pasó al Resumen del elemento en la misma transacción del promote—, así que conservarla
  // sería una segunda copia de la misma información y la bandeja se llenaría. Las descartadas tampoco se guardan.
  // NO añadir aquí una política de retención "por seguridad": ya se propuso y se rechazó (ver FINDINGS F-23).
  return db.transaction(async (tx) => {
    const rows = await tx
      .delete(knowledgeInbox)
      .where(and(inArray(knowledgeInbox.status, ['PROCESSED', 'DISCARDED']), orgEq(knowledgeInbox.organizationId, ctx)))
      .returning({ id: knowledgeInbox.id });
    // Sus notas se van con ellas (F-49): la tabla es polimórfica y no hay FK que las arrastre.
    for (const r of rows) await deleteRecordTraces(tx, ctx, 'knowledge_inbox', r.id);
    return { deleted: rows.length };
  });
}

// --- Knowledge Item ---
export async function createKnowledgeItem(db: Database, ctx: OrgContext, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = createKnowledgeItemSchema.parse(input);
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(knowledgeItems)
        .values({
          organizationId: ctx.organizationId,
          createdByUserId: creatorId(ctx),
          ...data,
          // Lo que nace ya revisado o aprobado lleva su fecha (F-50), como al cambiarle el estado: todo lo que entra
          // desde «Por revisar» salía con «Aprobado el» vacío.
          reviewedAt: data.status === 'REVIEW' || data.status === 'APPROVED' ? new Date() : null,
          approvedAt: data.status === 'APPROVED' ? new Date() : null,
        })
        .returning();
      await recordAudit(tx, ctx, { action: 'CREATE', entityType: 'knowledge_item', entityId: row!.id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'knowledge_item' });
  }
}

export async function updateKnowledgeItemStatus(
  db: Database,
  ctx: OrgContext,
  id: string,
  status: KnowledgeItemStatus,
) {
  requireCan(ctx.role, 'write');
  const [current] = await db
    .select()
    .from(knowledgeItems)
    .where(and(eq(knowledgeItems.id, id), orgEq(knowledgeItems.organizationId, ctx)));
  if (!current) throw notFound('knowledge_item');
  assertKnowledgeItemTransition(current.status as KnowledgeItemStatus, status);
  const now = new Date();
  // C-1: el cambio de estado deja rastro (audit + change_event). El audit, además, encola el push a Notion.
  return await db.transaction(async (tx) => {
    const [row] = await tx
      .update(knowledgeItems)
      .set({
        status,
        reviewedAt: status === 'REVIEW' ? (current.reviewedAt ?? now) : current.reviewedAt,
        approvedAt: status === 'APPROVED' ? (current.approvedAt ?? now) : current.approvedAt,
        updatedAt: now,
      })
      .where(and(eq(knowledgeItems.id, id), orgEq(knowledgeItems.organizationId, ctx)))
      .returning();
    await recordChangeEvent(tx, ctx, {
      entityType: 'knowledge_item',
      entityId: id,
      changeType: 'STATUS',
      previousState: { status: current.status },
      newState: { status },
    });
    await recordAudit(tx, ctx, {
      action: status === 'APPROVED' ? 'APPROVE' : 'UPDATE',
      entityType: 'knowledge_item',
      entityId: id,
      metadata: { status },
    });
    return row!;
  });
}

export async function updateKnowledgeItem(db: Database, ctx: OrgContext, id: string, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = updateKnowledgeItemSchema.parse(input);
  const [current] = await db
    .select()
    .from(knowledgeItems)
    .where(and(eq(knowledgeItems.id, id), orgEq(knowledgeItems.organizationId, ctx)));
  if (!current) throw notFound('knowledge_item');
  return await db.transaction(async (tx) => {
    const [row] = await tx
      .update(knowledgeItems)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(knowledgeItems.id, id), orgEq(knowledgeItems.organizationId, ctx)))
      .returning();
    // F-4: diff campo a campo de la edición.
    await recordFieldChanges(tx, ctx, { entityType: 'knowledge_item', entityId: id, before: current, changed: data });
    await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'knowledge_item', entityId: id });
    return row!;
  });
}

// --- Decision ---
export async function createDecision(db: Database, ctx: OrgContext, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = createDecisionSchema.parse(input);
  await assertRefInOrg(db, ctx, projects, data.projectId, 'project');
  await assertRefInOrg(db, ctx, services, data.serviceId, 'service');
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(decisions)
        .values({
          organizationId: ctx.organizationId,
          ...data,
          // Creada ya aprobada (F-49 #15): con fecha y quien decide, como si hubiera pasado por `updateDecisionStatus`.
          ...(data.status === 'APPROVED' ? { decidedAt: new Date(), decidedByUserId: creatorId(ctx) } : {}),
        })
        .returning();
      await recordAudit(tx, ctx, { action: 'CREATE', entityType: 'decision', entityId: row!.id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'decision' });
  }
}

export async function updateDecisionStatus(
  db: Database,
  ctx: OrgContext,
  id: string,
  status: DecisionStatus,
) {
  requireCan(ctx.role, 'write');
  const [current] = await db
    .select()
    .from(decisions)
    .where(and(eq(decisions.id, id), orgEq(decisions.organizationId, ctx)));
  if (!current) throw notFound('decision');
  assertDecisionTransition(current.status as DecisionStatus, status);
  const decidedAt = status === 'APPROVED' ? (current.decidedAt ?? new Date()) : current.decidedAt;
  const decidedByUserId = status === 'APPROVED' ? (current.decidedByUserId ?? creatorId(ctx)) : current.decidedByUserId;
  return await db.transaction(async (tx) => {
    const [row] = await tx
      .update(decisions)
      .set({ status, decidedAt, decidedByUserId, updatedAt: new Date() })
      .where(and(eq(decisions.id, id), orgEq(decisions.organizationId, ctx)))
      .returning();
    await recordChangeEvent(tx, ctx, { entityType: 'decision', entityId: id, changeType: 'STATUS', previousState: { status: current.status }, newState: { status } });
    await recordAudit(tx, ctx, { action: status === 'APPROVED' ? 'APPROVE' : 'UPDATE', entityType: 'decision', entityId: id, metadata: { status } });
    return row!;
  });
}

/**
 * Una decisión reemplazada lo está POR otra (ADR-006, cadena 1→1). Si deja de apuntarla nadie —se desenlaza o el
 * reemplazo pasa a apuntar a otra—, vuelve a APROBADA, que es el único estado del que se llega a SUPERSEDED
 * (`DECISION_TRANSITIONS`). Antes se quedaba reemplazada sin nada vigente en su lugar (F-49 #9).
 */
async function releaseSuperseded(tx: DbOrTx, ctx: OrgContext, prevId: string, byId: string) {
  const [stillPointed] = await tx
    .select({ id: decisions.id })
    .from(decisions)
    .where(and(eq(decisions.supersedesDecisionId, prevId), orgEq(decisions.organizationId, ctx), ne(decisions.id, byId)));
  if (stillPointed) return;
  const rows = await tx
    .update(decisions)
    .set({ status: 'APPROVED', updatedAt: new Date() })
    .where(and(eq(decisions.id, prevId), orgEq(decisions.organizationId, ctx), eq(decisions.status, 'SUPERSEDED')))
    .returning({ id: decisions.id });
  if (rows.length === 0) return;
  await recordChangeEvent(tx, ctx, {
    entityType: 'decision',
    entityId: prevId,
    changeType: 'STATUS',
    previousState: { status: 'SUPERSEDED' },
    newState: { status: 'APPROVED', reason: 'supersede-released', by: byId },
  });
  await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'decision', entityId: prevId, metadata: { status: 'APPROVED', reason: 'supersede-released' } });
}

/** Edita campos de una decisión (título/contexto/decisión/rationale/relaciones). Emite audit. */
export async function updateDecision(db: Database, ctx: OrgContext, id: string, input: unknown) {
  requireCan(ctx.role, 'write');
  const { supersedesDecisionId, ...data } = updateDecisionSchema.parse(input);
  const [current] = await db
    .select()
    .from(decisions)
    .where(and(eq(decisions.id, id), orgEq(decisions.organizationId, ctx)));
  if (!current) throw notFound('decision');
  await assertRefInOrg(db, ctx, projects, data.projectId ?? undefined, 'project');
  await assertRefInOrg(db, ctx, services, data.serviceId ?? undefined, 'service');

  // A-2 (ADR-006): fijar "reemplaza a" marca la ANTIGUA como SUPERSEDED y escribe el enlace (`supersedeDecision`).
  // Ponerlo a null desenlaza y la que estaba reemplazada vuelve a aprobada (`releaseSuperseded`). Todo en la MISMA
  // transacción que el resto de la edición (F-49 #9): antes el reemplazo iba en otra y podía quedar a medias.
  return await db.transaction(async (tx) => {
    if (supersedesDecisionId) await supersedeDecision(tx as unknown as Database, ctx, supersedesDecisionId, id);
    else if (supersedesDecisionId === null && current.supersedesDecisionId) {
      await releaseSuperseded(tx, ctx, current.supersedesDecisionId, id);
    }
    const [row] = await tx
      .update(decisions)
      .set({
        ...data,
        ...(supersedesDecisionId === null ? { supersedesDecisionId: null } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(decisions.id, id), orgEq(decisions.organizationId, ctx)))
      .returning();
    // F-4: diff campo a campo de la edición.
    await recordFieldChanges(tx, ctx, {
      entityType: 'decision',
      entityId: id,
      before: current,
      // El enlace «reemplaza a» también es un cambio de la ficha: sin esto no salía en el Historial.
      changed: supersedesDecisionId !== undefined ? { ...data, supersedesDecisionId } : data,
    });
    await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'decision', entityId: id });
    return row!;
  });
}

/**
 * Marca una decisión como SUPERSEDED y, si se indica `bySupersedingId`, **registra el enlace**: la decisión NUEVA
 * apunta a la ANTIGUA vía `supersedes_decision_id` (A-2 / ADR-006). Ambas cosas en la misma transacción, para que
 * no quede el estado sin el vínculo. Sin `bySupersedingId` se comporta como antes (sólo el estado).
 */
export async function supersedeDecision(
  db: Database,
  ctx: OrgContext,
  id: string,
  bySupersedingId?: string,
) {
  if (!bySupersedingId) return updateDecisionStatus(db, ctx, id, 'SUPERSEDED');
  requireCan(ctx.role, 'write');
  if (bySupersedingId === id) {
    throw new AppError({
      code: 'DECISION_SELF_SUPERSEDE',
      kind: 'VALIDATION',
      message: 'Una decisión no puede reemplazarse a sí misma.',
    });
  }
  const [current] = await db
    .select()
    .from(decisions)
    .where(and(eq(decisions.id, id), orgEq(decisions.organizationId, ctx)));
  if (!current) throw notFound('decision');
  const [superseding] = await db
    .select({ id: decisions.id, supersedesDecisionId: decisions.supersedesDecisionId })
    .from(decisions)
    .where(and(eq(decisions.id, bySupersedingId), orgEq(decisions.organizationId, ctx)));
  if (!superseding) throw notFound('decision');
  // ¿La antigua ya la reemplazó OTRA decisión? (la cadena es 1→1; dos reemplazos compiten)
  const [other] = await db
    .select({ id: decisions.id })
    .from(decisions)
    .where(
      and(
        eq(decisions.supersedesDecisionId, id),
        orgEq(decisions.organizationId, ctx),
        ne(decisions.id, bySupersedingId),
      ),
    );
  if (other) throw decisionAlreadySuperseded();
  // Ciclo (F-49 #9): si siguiendo «reemplaza a» desde la antigua se llega a la nueva, las dos acabarían reemplazadas
  // y no quedaría ninguna vigente (B reemplaza a A, y luego A a B).
  let cursor: string | null = current.supersedesDecisionId;
  for (let hops = 0; cursor && hops < 1000; hops++) {
    if (cursor === bySupersedingId) throw decisionSupersedeCycle();
    const [next] = await db
      .select({ sup: decisions.supersedesDecisionId })
      .from(decisions)
      .where(and(eq(decisions.id, cursor), orgEq(decisions.organizationId, ctx)));
    cursor = next?.sup ?? null;
  }
  assertDecisionTransition(current.status as DecisionStatus, 'SUPERSEDED');

  return await db.transaction(async (tx) => {
    const [row] = await tx
      .update(decisions)
      .set({ status: 'SUPERSEDED', updatedAt: new Date() })
      .where(and(eq(decisions.id, id), orgEq(decisions.organizationId, ctx)))
      .returning();
    await tx
      .update(decisions)
      .set({ supersedesDecisionId: id, updatedAt: new Date() })
      .where(and(eq(decisions.id, bySupersedingId), orgEq(decisions.organizationId, ctx)));
    // La que reemplazaba ANTES (si pasa a reemplazar a otra) ya no tiene quién la sustituya: vuelve a aprobada.
    if (superseding.supersedesDecisionId && superseding.supersedesDecisionId !== id) {
      await releaseSuperseded(tx, ctx, superseding.supersedesDecisionId, bySupersedingId);
    }
    await recordChangeEvent(tx, ctx, {
      entityType: 'decision',
      entityId: id,
      changeType: 'STATUS',
      previousState: { status: current.status },
      newState: { status: 'SUPERSEDED', supersededBy: bySupersedingId },
    });
    await recordAudit(tx, ctx, {
      action: 'UPDATE',
      entityType: 'decision',
      entityId: id,
      metadata: { status: 'SUPERSEDED', supersededBy: bySupersedingId },
    });
    await recordAudit(tx, ctx, {
      action: 'UPDATE',
      entityType: 'decision',
      entityId: bySupersedingId,
      metadata: { supersedes: id },
    });
    return row!;
  });
}

// --- Document (metadata + referencia externa; doc 5 §23 / ERRATA-014) ---
export async function createDocument(db: Database, ctx: OrgContext, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = createDocumentSchema.parse(input);
  await assertRefInOrg(db, ctx, projects, data.projectId, 'project');
  await assertRefInOrg(db, ctx, clients, data.clientId, 'client');
  try {
    const [row] = await db
      .insert(documents)
      .values({ organizationId: ctx.organizationId, ...data })
      .returning();
    await recordAudit(db, ctx, { action: 'CREATE', entityType: 'document', entityId: row!.id });
    return row!;
  } catch (e) {
    throw mapDbError(e, { entity: 'document' });
  }
}

// --- Asset ---
export async function createAsset(db: Database, ctx: OrgContext, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = createAssetSchema.parse(input);
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(assets)
        .values({ organizationId: ctx.organizationId, ...data })
        .returning();
      await recordAudit(tx, ctx, { action: 'CREATE', entityType: 'asset', entityId: row!.id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'asset' });
  }
}

export async function updateAsset(db: Database, ctx: OrgContext, id: string, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = updateAssetSchema.parse(input);
  const [current] = await db
    .select()
    .from(assets)
    .where(and(eq(assets.id, id), orgEq(assets.organizationId, ctx)));
  if (!current) throw notFound('asset');
  // Inmutabilidad por procedencia: si el asset vino de GitHub, sus campos propiedad de GitHub no se editan aquí.
  await assertNotEditingOwnedFields(db, ctx, 'asset', id, data);
  return await db.transaction(async (tx) => {
    const [row] = await tx
      .update(assets)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(assets.id, id), orgEq(assets.organizationId, ctx)))
      .returning();
    // F-4: diff campo a campo de la edición.
    await recordFieldChanges(tx, ctx, { entityType: 'asset', entityId: id, before: current, changed: data });
    await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'asset', entityId: id });
    return row!;
  });
}

export async function updateAssetStatus(db: Database, ctx: OrgContext, id: string, status: AssetStatus) {
  requireCan(ctx.role, 'write');
  const [current] = await db
    .select()
    .from(assets)
    .where(and(eq(assets.id, id), orgEq(assets.organizationId, ctx)));
  if (!current) throw notFound('asset');
  assertAssetTransition(current.status as AssetStatus, status);
  // C-1: el cambio de estado deja rastro (audit + change_event) y propaga a Notion vía el audit.
  return await db.transaction(async (tx) => {
    const [row] = await tx
      .update(assets)
      .set({ status, updatedAt: new Date() })
      .where(and(eq(assets.id, id), orgEq(assets.organizationId, ctx)))
      .returning();
    await recordChangeEvent(tx, ctx, {
      entityType: 'asset',
      entityId: id,
      changeType: 'STATUS',
      previousState: { status: current.status },
      newState: { status },
    });
    await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'asset', entityId: id, metadata: { status } });
    return row!;
  });
}
