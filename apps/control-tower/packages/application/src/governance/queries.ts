import { and, eq, asc, desc, count, isNull } from 'drizzle-orm';
import type { Database } from '@ct/db';
import { strategicAreas, goals, capabilities, services, serviceCapabilities, knowledgeItems } from '@ct/db/schema';
import { orgEq, type OrgContext } from '../auth/index';
import { rowCap } from '../list-limit';
import { notFound } from '../errors';

/** Consultas de lectura del módulo Governance. Todas filtran por organización. */

export function listStrategicAreas(db: Database, ctx: OrgContext, limit?: number) {
  return db
    .select()
    .from(strategicAreas)
    .where(and(orgEq(strategicAreas.organizationId, ctx), isNull(strategicAreas.archivedAt)))
    .orderBy(asc(strategicAreas.sortOrder), asc(strategicAreas.name))
    .limit(rowCap(limit));
}

export function listGoals(db: Database, ctx: OrgContext, limit?: number) {
  return db
    .select()
    .from(goals)
    .where(and(orgEq(goals.organizationId, ctx), isNull(goals.archivedAt)))
    .orderBy(desc(goals.createdAt))
    .limit(rowCap(limit));
}

/**
 * Objetivos de UN área estratégica, en su **orden manual** (E-12). La lista global (`listGoals`) sigue ordenada por
 * fecha a propósito: `sort_order` es una posición *dentro del área*, así que usarlo en una lista que mezcla áreas
 * las interleaviaría por índice y el orden global no querría decir nada.
 */
export function listGoalsByArea(db: Database, ctx: OrgContext, strategicAreaId: string) {
  return db
    .select()
    .from(goals)
    .where(
      and(
        orgEq(goals.organizationId, ctx),
        isNull(goals.archivedAt),
        eq(goals.strategicAreaId, strategicAreaId),
      ),
    )
    .orderBy(asc(goals.sortOrder), desc(goals.createdAt));
}

export function listCapabilities(db: Database, ctx: OrgContext, limit?: number) {
  return db
    .select()
    .from(capabilities)
    .where(and(orgEq(capabilities.organizationId, ctx), isNull(capabilities.archivedAt)))
    .orderBy(asc(capabilities.name))
    .limit(rowCap(limit));
}

export function listServices(db: Database, ctx: OrgContext, limit?: number) {
  return db
    .select()
    .from(services)
    .where(and(orgEq(services.organizationId, ctx), isNull(services.archivedAt)))
    .orderBy(asc(services.name))
    .limit(rowCap(limit));
}

export async function getStrategicArea(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(strategicAreas)
    .where(and(eq(strategicAreas.id, id), orgEq(strategicAreas.organizationId, ctx)));
  if (!row) throw notFound('strategic_area');
  return row;
}

export async function getGoal(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(goals)
    .where(and(eq(goals.id, id), orgEq(goals.organizationId, ctx)));
  if (!row) throw notFound('goal');
  return row;
}

export async function getCapability(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(capabilities)
    .where(and(eq(capabilities.id, id), orgEq(capabilities.organizationId, ctx)));
  if (!row) throw notFound('capability');
  return row;
}

/** Detalle de un service + sus capabilities vinculadas (N:M). */
export async function getServiceWithCapabilities(db: Database, ctx: OrgContext, id: string) {
  const [service] = await db
    .select()
    .from(services)
    .where(and(eq(services.id, id), orgEq(services.organizationId, ctx)));
  if (!service) throw notFound('service');

  const linked = await db
    .select({
      id: capabilities.id,
      name: capabilities.name,
      status: capabilities.status,
      maturity: capabilities.maturity,
    })
    .from(serviceCapabilities)
    .innerJoin(capabilities, eq(capabilities.id, serviceCapabilities.capabilityId))
    // Lo archivado sale de las listas (F-49 #13): sin esto, una capacidad archivada seguía en la ficha del servicio.
    .where(and(eq(serviceCapabilities.serviceId, id), isNull(capabilities.archivedAt)))
    .orderBy(asc(capabilities.name));

  return { service, capabilities: linked };
}

/** Contadores para la Business Overview (doc 7 pantalla 2). Sin lo archivado (F-49 #13). */
export async function getBusinessOverview(db: Database, ctx: OrgContext) {
  const [[areas], [goalsCount], [caps], [svcs], [procs]] = await Promise.all([
    db.select({ n: count() }).from(strategicAreas).where(and(orgEq(strategicAreas.organizationId, ctx), isNull(strategicAreas.archivedAt))),
    db.select({ n: count() }).from(goals).where(and(orgEq(goals.organizationId, ctx), isNull(goals.archivedAt))),
    db.select({ n: count() }).from(capabilities).where(and(orgEq(capabilities.organizationId, ctx), isNull(capabilities.archivedAt))),
    db.select({ n: count() }).from(services).where(and(orgEq(services.organizationId, ctx), isNull(services.archivedAt))),
    // Procesos (SOP): son ítems de conocimiento de tipo PROCESS, no una entidad propia (owner 2026-09-02).
    db
      .select({ n: count() })
      .from(knowledgeItems)
      .where(and(orgEq(knowledgeItems.organizationId, ctx), isNull(knowledgeItems.archivedAt), eq(knowledgeItems.knowledgeType, 'PROCESS'))),
  ]);
  return {
    strategicAreas: areas?.n ?? 0,
    goals: goalsCount?.n ?? 0,
    capabilities: caps?.n ?? 0,
    services: svcs?.n ?? 0,
    processes: procs?.n ?? 0,
  };
}
