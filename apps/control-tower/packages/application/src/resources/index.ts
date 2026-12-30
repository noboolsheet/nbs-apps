import { and, eq, desc, isNull } from 'drizzle-orm';
import { deleteRecordTraces } from '../maintenance/archive';
import type { Database } from '@ct/db';
import { resources, projects, clients } from '@ct/db/schema';
import { createResourceSchema, updateResourceSchema } from '@ct/validation';
import { requireCan, orgEq, type OrgContext } from '../auth/index';
import { recordAudit, recordFieldChanges } from '../audit/index';
import { AppError } from '@ct/shared';
import { mapDbError, notFound } from '../errors';

/**
 * Activos por cliente/proyecto (Fase 8 / E-5). SÓLO referencias, NUNCA secretos. Relación: un activo cuelga de
 * un proyecto (y su cliente se **denormaliza** del proyecto) o directamente de un cliente. Así el rollup por
 * cliente (`client_id = X`) incluye los de sus proyectos, y por proyecto (`project_id = Y`) es directo.
 */

async function resolveClientFromProject(db: Database, ctx: OrgContext, projectId: string): Promise<string | null> {
  const [proj] = await db
    .select({ clientId: projects.clientId })
    .from(projects)
    .where(and(eq(projects.id, projectId), orgEq(projects.organizationId, ctx)));
  if (!proj) throw notFound('project');
  return proj.clientId;
}

async function assertClientInOrg(db: Database, ctx: OrgContext, clientId: string) {
  const [cl] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.id, clientId), orgEq(clients.organizationId, ctx)));
  if (!cl) throw notFound('client');
}

export async function createResource(db: Database, ctx: OrgContext, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = createResourceSchema.parse(input);
  let clientId = data.clientId ?? null;
  const fromProject = data.projectId ? await resolveClientFromProject(db, ctx, data.projectId) : null;
  clientId = fromProject ?? clientId; // denormaliza
  // El que no viene de la colaboración lo eligió quien llama: hay que comprobar que es de su organización.
  if (clientId && clientId !== fromProject) await assertClientInOrg(db, ctx, clientId);
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(resources)
        .values({
          organizationId: ctx.organizationId,
          clientId,
          projectId: data.projectId,
          name: data.name,
          type: data.type,
          status: data.status,
          hosting: data.hosting,
          url: data.url,
          provider: data.provider,
          // `environment` retirado de la API el 2026-09-27 (owner): la columna sigue existiendo con sus datos.
          credentialLocation: data.credentialLocation,
          notes: data.notes,
        })
        .returning();
      await recordAudit(tx, ctx, { action: 'CREATE', entityType: 'resource', entityId: row!.id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'resource' });
  }
}

export async function getResource(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(resources)
    .where(and(eq(resources.id, id), orgEq(resources.organizationId, ctx)));
  if (!row) throw notFound('resource');
  return row;
}

export async function updateResource(db: Database, ctx: OrgContext, id: string, input: unknown) {
  requireCan(ctx.role, 'write');
  const data = updateResourceSchema.parse(input);
  const [current] = await db
    .select()
    .from(resources)
    .where(and(eq(resources.id, id), orgEq(resources.organizationId, ctx)));
  if (!current) throw notFound('resource');

  const patch: Record<string, unknown> = { ...data, updatedAt: new Date() };
  // El sitio final del recurso (F-50): si queda colgando de un proyecto, su cliente sale SIEMPRE del proyecto (si el
  // proyecto no tiene cliente, conserva el que tenía); si no, el que diga la edición o el que ya tenía.
  const projectId = 'projectId' in data ? (data.projectId ?? null) : current.projectId;
  if (projectId) {
    const fromProject = await resolveClientFromProject(db, ctx, projectId);
    patch.clientId = fromProject ?? ('clientId' in data ? (data.clientId ?? null) : current.clientId);
    if ('clientId' in data && data.clientId && fromProject && data.clientId !== fromProject) {
      throw new AppError({
        code: 'RESOURCE_CLIENT_MISMATCH',
        kind: 'VALIDATION',
        message: 'El recurso cuelga de una colaboración: su cliente es el de la colaboración.',
      });
    }
  } else if ('clientId' in data) {
    patch.clientId = data.clientId ?? null;
  } else {
    // Quitar el proyecto no quita el cliente (F-49 #16).
    patch.clientId = current.clientId;
  }
  if (patch.clientId && patch.clientId !== current.clientId) await assertClientInOrg(db, ctx, patch.clientId as string);
  // Como en el alta: sin cliente ni proyecto no sale en ninguna ficha.
  if (!projectId && !patch.clientId) {
    throw new AppError({
      code: 'RESOURCE_NEEDS_OWNER',
      kind: 'VALIDATION',
      message: 'El recurso debe pertenecer a un cliente o a un proyecto.',
    });
  }
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .update(resources)
        .set(patch)
        .where(and(eq(resources.id, id), orgEq(resources.organizationId, ctx)))
        .returning();
      // F-4: diff campo a campo (incluye el clientId re-denormalizado si cambió el proyecto).
      await recordFieldChanges(tx, ctx, { entityType: 'resource', entityId: id, before: current, changed: patch });
      await recordAudit(tx, ctx, { action: 'UPDATE', entityType: 'resource', entityId: id });
      return row!;
    });
  } catch (e) {
    throw mapDbError(e, { entity: 'resource' });
  }
}

export async function deleteResource(db: Database, ctx: OrgContext, id: string) {
  requireCan(ctx.role, 'delete');
  // Con sus rastros (F-49): notas, identidad de Notion y envíos pendientes. Sin esto la nota quedaba huérfana, sin
  // pantalla desde la que verla, y la identidad apuntando a una fila muerta.
  await db.transaction(async (tx) => {
    const [row] = await tx
      .delete(resources)
      .where(and(eq(resources.id, id), orgEq(resources.organizationId, ctx)))
      .returning();
    if (!row) throw notFound('resource');
    await deleteRecordTraces(tx, ctx, 'resource', id);
    await recordAudit(tx, ctx, { action: 'DELETE', entityType: 'resource', entityId: id });
  });
}

export function listResourcesByClient(db: Database, ctx: OrgContext, clientId: string) {
  return db
    .select()
    .from(resources)
    .where(and(orgEq(resources.organizationId, ctx), isNull(resources.archivedAt), eq(resources.clientId, clientId)))
    .orderBy(desc(resources.createdAt));
}

export function listResourcesByProject(db: Database, ctx: OrgContext, projectId: string) {
  return db
    .select()
    .from(resources)
    .where(and(orgEq(resources.organizationId, ctx), isNull(resources.archivedAt), eq(resources.projectId, projectId)))
    .orderBy(desc(resources.createdAt));
}

/** Todos los activos con nombre de cliente/proyecto (para el espejo a Notion; campos escalares). */
export function listResources(db: Database, ctx: OrgContext) {
  return db
    .select({
      id: resources.id,
      name: resources.name,
      type: resources.type,
      status: resources.status,
      hosting: resources.hosting,
      url: resources.url,
      provider: resources.provider,
      environment: resources.environment,
      credentialLocation: resources.credentialLocation,
      notes: resources.notes,
      clientName: clients.name,
      projectName: projects.name,
    })
    .from(resources)
    .leftJoin(clients, eq(clients.id, resources.clientId))
    .leftJoin(projects, eq(projects.id, resources.projectId))
    .where(and(orgEq(resources.organizationId, ctx), isNull(resources.archivedAt)))
    .orderBy(desc(resources.createdAt));
}
