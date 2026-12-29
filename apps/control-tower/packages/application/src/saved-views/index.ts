import { and, asc, count, eq, sql } from 'drizzle-orm';
import type { Database } from '@ct/db';
import { savedViews } from '@ct/db/schema';
import { listSavedViewsSchema, saveViewSchema } from '@ct/validation';
import { AppError } from '@ct/shared';
import { requireCan, orgEq, type OrgContext } from '../auth/index';
import { mapDbError, notFound } from '../errors';

/**
 * **Vistas guardadas** de las tablas (M52, plan UI/UX fase 3). Mismas reglas que los favoritos (M51), por la misma
 * razón: son de cada persona (organización **y** `userId` en todas las consultas), basta el permiso de lectura y no se
 * auditan, porque son una preferencia de interfaz y no un dato del negocio.
 *
 * Guardar con un nombre que ya existe en esa tabla **sustituye** la vista: es como se actualiza una.
 */
export type SavedViewRow = typeof savedViews.$inferSelect;

/** Tope por tabla: más que esto ya no se encuentra la que buscas en el menú. */
export const MAX_VIEWS_PER_TABLE = 30;

function userOf(ctx: OrgContext): string {
  if (!/^[0-9a-f-]{36}$/i.test(ctx.userId)) {
    throw new AppError({ code: 'VIEWS_USER_ONLY', kind: 'AUTHORIZATION', message: 'Sólo una persona puede guardar vistas.' });
  }
  return ctx.userId;
}

const mine = (ctx: OrgContext) => and(orgEq(savedViews.organizationId, ctx), eq(savedViews.userId, userOf(ctx)));

export function listSavedViews(db: Database, ctx: OrgContext, input: unknown): Promise<SavedViewRow[]> {
  requireCan(ctx.role, 'read');
  const { viewKey } = listSavedViewsSchema.parse(input);
  return db
    .select()
    .from(savedViews)
    .where(and(mine(ctx), eq(savedViews.viewKey, viewKey)))
    .orderBy(asc(savedViews.name))
    .limit(MAX_VIEWS_PER_TABLE);
}

export async function saveView(db: Database, ctx: OrgContext, input: unknown): Promise<SavedViewRow> {
  requireCan(ctx.role, 'read');
  const { viewKey, name, state } = saveViewSchema.parse(input);
  const userId = userOf(ctx);
  const [agg] = await db
    .select({ total: count() })
    .from(savedViews)
    .where(and(mine(ctx), eq(savedViews.viewKey, viewKey), sql`${savedViews.name} <> ${name}`));
  if ((agg?.total ?? 0) >= MAX_VIEWS_PER_TABLE) {
    throw new AppError({
      code: 'VIEWS_LIMIT',
      kind: 'VALIDATION',
      message: `Como mucho ${MAX_VIEWS_PER_TABLE} vistas por tabla: borra alguna antes de guardar otra.`,
    });
  }
  try {
    const [row] = await db
      .insert(savedViews)
      .values({ organizationId: ctx.organizationId, userId, viewKey, name, state })
      .onConflictDoUpdate({
        target: [savedViews.organizationId, savedViews.userId, savedViews.viewKey, savedViews.name],
        set: { state, updatedAt: new Date() },
      })
      .returning();
    return row!;
  } catch (e) {
    throw mapDbError(e, { entity: 'saved_view' });
  }
}

export async function deleteSavedView(db: Database, ctx: OrgContext, id: string): Promise<void> {
  requireCan(ctx.role, 'read');
  const [row] = await db
    .delete(savedViews)
    .where(and(eq(savedViews.id, id), mine(ctx)))
    .returning({ id: savedViews.id });
  if (!row) throw notFound('saved_view');
}
