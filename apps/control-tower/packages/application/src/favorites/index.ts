import { and, asc, count, eq, inArray, max } from 'drizzle-orm';
import type { Database } from '@ct/db';
import { favorites } from '@ct/db/schema';
import { createFavoriteSchema, reorderFavoritesSchema } from '@ct/validation';
import { AppError } from '@ct/shared';
import { requireCan, orgEq, type OrgContext } from '../auth/index';
import { mapDbError, notFound } from '../errors';

/**
 * **Favoritos** de la barra lateral (M51, plan UI/UX fase 2). Cada persona fija las páginas que quiere a un clic y
 * las ordena a mano.
 *
 * - **Son de cada usuario**: todas las consultas se acotan por organización **y** por `userId`. Por eso no entran en
 *   `REORDERABLE`, que acota sólo por organización: con él, una persona podría reordenar los favoritos de otra.
 * - **Basta el permiso de lectura**: fijar una página no cambia ningún dato de negocio, y un VIEWER también navega.
 * - **Sin `recordAudit`, a propósito**: es una preferencia de navegación, como los recientes de `localStorage`.
 *   Auditarla llenaría «Actividad reciente» de clics en una estrella.
 */
export type FavoriteRow = typeof favorites.$inferSelect;

/** Tope de favoritos por persona: más que esto ya no es «a un clic», es otra lista. */
export const MAX_FAVORITES = 30;

function userOf(ctx: OrgContext): string {
  if (!/^[0-9a-f-]{36}$/i.test(ctx.userId)) {
    throw new AppError({ code: 'FAVORITES_USER_ONLY', kind: 'AUTHORIZATION', message: 'Sólo una persona puede tener favoritos.' });
  }
  return ctx.userId;
}

const mine = (ctx: OrgContext) => and(orgEq(favorites.organizationId, ctx), eq(favorites.userId, userOf(ctx)));

export function listFavorites(db: Database, ctx: OrgContext, limit = MAX_FAVORITES): Promise<FavoriteRow[]> {
  requireCan(ctx.role, 'read');
  return db
    .select()
    .from(favorites)
    .where(mine(ctx))
    .orderBy(asc(favorites.sortOrder), asc(favorites.createdAt))
    .limit(limit);
}

/** Fija una página. Si ya estaba, devuelve la que había (pulsar dos veces la estrella no duplica). Va al final. */
export async function createFavorite(db: Database, ctx: OrgContext, input: unknown): Promise<FavoriteRow> {
  requireCan(ctx.role, 'read');
  const { path, label } = createFavoriteSchema.parse(input);
  const userId = userOf(ctx);
  const [existing] = await db.select().from(favorites).where(and(mine(ctx), eq(favorites.path, path)));
  if (existing) return existing;
  const [agg] = await db
    .select({ last: max(favorites.sortOrder), total: count() })
    .from(favorites)
    .where(mine(ctx));
  if ((agg?.total ?? 0) >= MAX_FAVORITES) {
    throw new AppError({
      code: 'FAVORITES_LIMIT',
      kind: 'VALIDATION',
      message: `Como mucho ${MAX_FAVORITES} favoritos: quita alguno antes de fijar otro.`,
    });
  }
  try {
    const [row] = await db
      .insert(favorites)
      .values({ organizationId: ctx.organizationId, userId, path, label, sortOrder: (agg?.last ?? -1) + 1 })
      .returning();
    return row!;
  } catch (e) {
    throw mapDbError(e, { entity: 'favorite' });
  }
}

export async function deleteFavorite(db: Database, ctx: OrgContext, id: string): Promise<void> {
  requireCan(ctx.role, 'read');
  const [row] = await db
    .delete(favorites)
    .where(and(eq(favorites.id, id), mine(ctx)))
    .returning({ id: favorites.id });
  if (!row) throw notFound('favorite');
}

/** Nuevo orden: `ids` es la lista entera, en el orden nuevo. Tienen que ser todos de la persona. */
export async function reorderFavorites(db: Database, ctx: OrgContext, input: unknown): Promise<void> {
  requireCan(ctx.role, 'read');
  const { ids } = reorderFavoritesSchema.parse(input);
  const own = await db
    .select({ id: favorites.id })
    .from(favorites)
    .where(and(mine(ctx), inArray(favorites.id, ids)));
  if (own.length !== new Set(ids).size) throw notFound('favorite');
  await db.transaction(async (tx) => {
    for (const [i, id] of ids.entries()) {
      await tx.update(favorites).set({ sortOrder: i, updatedAt: new Date() }).where(eq(favorites.id, id));
    }
  });
}
