import { and, eq, asc, desc, isNull, getTableColumns } from 'drizzle-orm';
import type { Database } from '@ct/db';
import { portfolioItems, projects, assets } from '@ct/db/schema';
import {
  PORTFOLIO_CONFIDENTIALITY_CHECKS,
  assertPortfolioItemTransition,
  confidentialityProgress,
  portfolioBlocker,
  type PortfolioItemStatus,
} from '@ct/domain';
import {
  createPortfolioItemSchema,
  updatePortfolioItemSchema,
  updatePortfolioItemVisibilitySchema,
  updatePortfolioConfidentialitySchema,
} from '@ct/validation';
import { requireCan, orgEq, type OrgContext } from '../auth/index';
import { recordAudit, recordChangeEvent, recordFieldChanges } from '../audit/index';
import { mapDbError, notFound, portfolioConfidentialityPending, portfolioNotPublishable } from '../errors';
import { rowCap } from '../list-limit';

/** Módulo Portfolio (ADR-001). Catálogo/gobierno simple; project/asset opcionales. */

async function assertRefInOrg(
  db: Database,
  ctx: OrgContext,
  table: typeof projects | typeof assets,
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

export async function createPortfolioItem(db: Database, ctx: OrgContext, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = createPortfolioItemSchema.parse(input);
  // Fase 10: un elemento nuevo no tiene comprobación hecha, así que no puede nacer publicable ni publicado.
  // Crear es ir desde la nada hasta su estado y su visibilidad: se valida como un cambio hacia ellos.
  assertPortfolioAllowed({ status: '', visibility: '', confidentialityChecks: null }, { status: data.status, visibility: data.visibility });
  await assertRefInOrg(db, ctx, projects, data.projectId, 'project');
  await assertRefInOrg(db, ctx, assets, data.assetId, 'asset');
  try {
    // C-1: portfolio no registraba NADA en la auditoría; ahora create/update/status/visibilidad sí.
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(portfolioItems)
        .values({ organizationId: ctx.organizationId, ...data })
        .returning();
      await recordAudit(tx, ctx, { action: 'CREATE', entityType: 'portfolio_item', entityId: row!.id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'portfolio_item' });
  }
}

function assertPortfolioAllowed(
  item: { status: string; visibility: string; confidentialityChecks: unknown },
  change: { status?: string; visibility?: string },
) {
  const blocker = portfolioBlocker(item, change);
  if (blocker === 'CONFIDENTIALITY_PENDING') throw portfolioConfidentialityPending();
  if (blocker === 'NOT_PUBLISHABLE') throw portfolioNotPublishable();
}

async function loadItem(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(portfolioItems)
    .where(and(eq(portfolioItems.id, id), orgEq(portfolioItems.organizationId, ctx)));
  if (!row) throw notFound('portfolio_item');
  return row;
}

export async function updatePortfolioItemStatus(
  db: Database,
  ctx: OrgContext,
  id: string,
  status: PortfolioItemStatus,
) {
  requireCan(ctx.role, 'write');
  const current = await loadItem(db, ctx, id);
  assertPortfolioItemTransition(current.status as PortfolioItemStatus, status);
  assertPortfolioAllowed(current, { status });
  return await db.transaction(async (tx) => {
    const [row] = await tx
      .update(portfolioItems)
      .set({ status, updatedAt: new Date() })
      .where(and(eq(portfolioItems.id, id), orgEq(portfolioItems.organizationId, ctx)))
      .returning();
    await recordChangeEvent(tx, ctx, {
      entityType: 'portfolio_item',
      entityId: id,
      changeType: 'STATUS',
      previousState: { status: current.status },
      newState: { status },
    });
    await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'portfolio_item', entityId: id, metadata: { status } });
    return row!;
  });
}

/** Edición de metadatos del item (estado y visibilidad tienen sus propios comandos). */
export async function updatePortfolioItem(db: Database, ctx: OrgContext, id: string, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = updatePortfolioItemSchema.parse(input);
  const current = await loadItem(db, ctx, id);
  await assertRefInOrg(db, ctx, projects, data.projectId ?? undefined, 'project');
  await assertRefInOrg(db, ctx, assets, data.assetId ?? undefined, 'asset');
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .update(portfolioItems)
        .set({ ...data, updatedAt: new Date() })
        .where(and(eq(portfolioItems.id, id), orgEq(portfolioItems.organizationId, ctx)))
        .returning();
      // F-4: diff campo a campo.
      // La portada no se copia al historial (es la imagen entera): queda como «imagen de N KB».
      const coverMark = (v: string | null | undefined) => (v ? `imagen (${Math.max(1, Math.round(v.length / 1024))} KB)` : null);
      await recordFieldChanges(tx, ctx, {
        entityType: 'portfolio_item',
        entityId: id,
        before: { ...current, coverImage: coverMark(current.coverImage) },
        changed: 'coverImage' in data ? { ...data, coverImage: coverMark(data.coverImage) } : data,
      });
      await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'portfolio_item', entityId: id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'portfolio_item' });
  }
}

export async function updatePortfolioItemVisibility(db: Database, ctx: OrgContext, id: string, input: unknown) {
  requireCan(ctx.role, 'write');
  const { visibility } = updatePortfolioItemVisibilitySchema.parse(input);
  const current = await loadItem(db, ctx, id);
  assertPortfolioAllowed(current, { visibility });
  // Retirar el permiso a algo publicado lo dejaría «publicado sin ser publicable»: primero hay que despublicarlo.
  if (current.status === 'PUBLISHED' && visibility !== 'PUBLISHABLE') throw portfolioNotPublishable();
  return await db.transaction(async (tx) => {
    const [row] = await tx
      .update(portfolioItems)
      .set({ visibility, updatedAt: new Date() })
      .where(and(eq(portfolioItems.id, id), orgEq(portfolioItems.organizationId, ctx)))
      .returning();
    await recordFieldChanges(tx, ctx, {
      entityType: 'portfolio_item',
      entityId: id,
      before: current,
      changed: { visibility },
    });
    await recordAudit(tx, ctx, {
      action: 'UPDATE',
      entityType: 'portfolio_item',
      entityId: id,
      metadata: { visibility },
    });
    return row!;
  });
}

export function listPortfolioItems(db: Database, ctx: OrgContext, limit?: number) {
  return db
    // Fase 10: la galería enseña de qué colaboración sale cada elemento.
    .select({ ...getTableColumns(portfolioItems), projectName: projects.name })
    .from(portfolioItems)
    .leftJoin(projects, eq(projects.id, portfolioItems.projectId))
    .where(and(orgEq(portfolioItems.organizationId, ctx), isNull(portfolioItems.archivedAt)))
    // E-12: el portafolio se ordena a mano (es una vitrina: el orden lo decide quien la enseña).
    .orderBy(asc(portfolioItems.sortOrder), desc(portfolioItems.createdAt), asc(portfolioItems.name))
    .limit(rowCap(limit));
}

/** La ficha: el elemento con el nombre de su colaboración y de su reutilizable (fase 10: antes salían los ids). */
export async function getPortfolioItem(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select({ ...getTableColumns(portfolioItems), projectName: projects.name, assetName: assets.name })
    .from(portfolioItems)
    .leftJoin(projects, eq(projects.id, portfolioItems.projectId))
    .leftJoin(assets, eq(assets.id, portfolioItems.assetId))
    .where(and(eq(portfolioItems.id, id), orgEq(portfolioItems.organizationId, ctx)));
  if (!row) throw notFound('portfolio_item');
  return row;
}

/**
 * Fase 10 UI/UX: marca o desmarca puntos de la comprobación de confidencialidad. Si deja de estar completa, lo que
 * dependía de ella vuelve atrás **en el mismo cambio**: publicable → interno, y publicado → en preparación (CT no
 * puede retirarlo de donde esté publicado; eso lo avisa la vista). `demoted` dice si pasó.
 */
export async function updatePortfolioConfidentiality(db: Database, ctx: OrgContext, id: string, input: unknown) {
  requireCan(ctx.role, 'write');
  const { checks } = updatePortfolioConfidentialitySchema.parse(input);
  const current = await loadItem(db, ctx, id);
  const before = (current.confidentialityChecks ?? {}) as Record<string, boolean>;
  const next: Record<string, boolean> = {};
  for (const k of PORTFOLIO_CONFIDENTIALITY_CHECKS) {
    const v = checks[k] ?? before[k];
    if (v === true) next[k] = true;
  }
  const complete = confidentialityProgress(next).complete;
  const wasComplete = confidentialityProgress(before).complete;
  const patch: Partial<typeof portfolioItems.$inferInsert> = {
    confidentialityChecks: next,
    confidentialityCheckedAt: complete ? (wasComplete ? current.confidentialityCheckedAt : new Date()) : null,
    updatedAt: new Date(),
  };
  let demoted = false;
  if (!complete && current.visibility === 'PUBLISHABLE') {
    patch.visibility = 'INTERNAL';
    demoted = true;
  }
  if (!complete && current.status === 'PUBLISHED') patch.status = 'IN_PREPARATION';

  return await db.transaction(async (tx) => {
    const [row] = await tx
      .update(portfolioItems)
      .set(patch)
      .where(and(eq(portfolioItems.id, id), orgEq(portfolioItems.organizationId, ctx)))
      .returning();
    if (patch.status) {
      await recordChangeEvent(tx, ctx, {
        entityType: 'portfolio_item',
        entityId: id,
        changeType: 'STATUS',
        previousState: { status: current.status },
        newState: { status: patch.status },
      });
    }
    await recordFieldChanges(tx, ctx, {
      entityType: 'portfolio_item',
      entityId: id,
      before: current,
      changed: { confidentialityChecks: next, ...(patch.visibility ? { visibility: patch.visibility } : {}) },
    });
    await recordAudit(tx, ctx, {
      action: 'UPDATE',
      entityType: 'portfolio_item',
      entityId: id,
      metadata: { confidentiality: { done: confidentialityProgress(next).done, complete }, demoted },
    });
    return { ...row!, demoted };
  });
}
