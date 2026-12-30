import { and, eq, asc, desc, ilike, isNull, isNotNull, count, type SQL } from 'drizzle-orm';
import type { Database } from '@ct/db';
import { knowledgeInbox, knowledgeItems, learningItems, decisions, documents, assets, reviewItems } from '@ct/db/schema';
import { SECTOR_SUGGESTIONS } from '@ct/domain';
import { orgEq, scopedWhere, type OrgContext } from '../auth/index';
import { notFound } from '../errors';
import { rowCap } from '../list-limit';

/** Consultas del módulo Knowledge. Todas filtran por organización. */

export function listInbox(db: Database, ctx: OrgContext, limit?: number) {
  return db
    .select()
    .from(knowledgeInbox)
    .where(orgEq(knowledgeInbox.organizationId, ctx))
    .orderBy(desc(knowledgeInbox.capturedAt))
    .limit(rowCap(limit));
}

/**
 * Capturas sin procesar (`NEW`) para las notas rápidas de la barra lateral (owner 2026-12-30): las `limit` más
 * recientes y cuántas hay en total. Se carga en cada página, así que no trae la Bandeja entera.
 */
export async function listPendingInbox(db: Database, ctx: OrgContext, limit: number) {
  const where = and(orgEq(knowledgeInbox.organizationId, ctx), eq(knowledgeInbox.status, 'NEW'));
  const [rows, [total]] = await Promise.all([
    db
      .select({ id: knowledgeInbox.id, title: knowledgeInbox.title, rawContent: knowledgeInbox.rawContent })
      .from(knowledgeInbox)
      .where(where)
      .orderBy(desc(knowledgeInbox.capturedAt))
      .limit(limit),
    db.select({ n: count() }).from(knowledgeInbox).where(where),
  ]);
  return { rows, total: total?.n ?? 0 };
}

/**
 * Sectores sugeridos para los desplegables: la base fija (`SECTOR_SUGGESTIONS`) UNIDA a los sectores ya usados
 * por la org (biblioteca, aprendizajes, capturas y cola de «Por revisar»). Así, al escribir uno nuevo (p. ej. "Seguridad
 * Informática"), la próxima vez aparece entre las sugerencias. Etiqueta libre → deduplicado y ordenado (es).
 */
export async function listSectors(db: Database, ctx: OrgContext): Promise<string[]> {
  const [ki, li, inbox, review] = await Promise.all([
    db
      .selectDistinct({ sector: knowledgeItems.sector })
      .from(knowledgeItems)
      // Sin archivados: un sector que sólo usaba algo archivado seguía apareciendo en los desplegables.
      .where(and(orgEq(knowledgeItems.organizationId, ctx), isNotNull(knowledgeItems.sector), isNull(knowledgeItems.archivedAt))),
    db
      .selectDistinct({ sector: learningItems.sector })
      .from(learningItems)
      .where(and(orgEq(learningItems.organizationId, ctx), isNotNull(learningItems.sector), isNull(learningItems.archivedAt))),
    db
      .selectDistinct({ sector: knowledgeInbox.sector })
      .from(knowledgeInbox)
      .where(and(orgEq(knowledgeInbox.organizationId, ctx), isNotNull(knowledgeInbox.sector))),
    db
      .selectDistinct({ sector: reviewItems.sector })
      .from(reviewItems)
      .where(and(orgEq(reviewItems.organizationId, ctx), isNotNull(reviewItems.sector), isNull(reviewItems.archivedAt))),
  ]);
  const used = [...ki, ...li, ...inbox, ...review]
    .map((r) => r.sector)
    .filter((s): s is string => !!s && s.trim().length > 0);
  return Array.from(new Set([...SECTOR_SUGGESTIONS, ...used])).sort((a, b) => a.localeCompare(b, 'es'));
}

export async function getInboxItem(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(knowledgeInbox)
    .where(and(eq(knowledgeInbox.id, id), orgEq(knowledgeInbox.organizationId, ctx)));
  if (!row) throw notFound('knowledge_inbox');
  return row;
}

/**
 * Biblioteca de conocimiento. `filter.knowledgeType` acota a un tipo del enum — lo usa la vista **Negocio ›
 * Procesos (SOP)**, que es la Biblioteca filtrada a `PROCESS` (owner 2026-09-02: los SOP no son una entidad
 * aparte, son ítems de conocimiento de tipo proceso).
 */
export function listKnowledgeItems(
  db: Database,
  ctx: OrgContext,
  filter?: { knowledgeType?: string },
  limit?: number,
) {
  const extra = [orgEq(knowledgeItems.organizationId, ctx), isNull(knowledgeItems.archivedAt)];
  if (filter?.knowledgeType) extra.push(eq(knowledgeItems.knowledgeType, filter.knowledgeType));
  return db
    .select()
    .from(knowledgeItems)
    .where(and(...extra))
    .orderBy(desc(knowledgeItems.updatedAt))
    .limit(rowCap(limit));
}

export function listDecisions(db: Database, ctx: OrgContext, filter?: { projectId?: string }, limit?: number) {
  const extra = [orgEq(decisions.organizationId, ctx), isNull(decisions.archivedAt)];
  if (filter?.projectId) extra.push(eq(decisions.projectId, filter.projectId));
  return db
    .select()
    .from(decisions)
    .where(and(...extra))
    .orderBy(desc(decisions.createdAt))
    .limit(rowCap(limit));
}

export async function getDecision(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(decisions)
    .where(and(eq(decisions.id, id), orgEq(decisions.organizationId, ctx)));
  if (!row) throw notFound('decision');
  return row;
}

/**
 * A-2 (ADR-006) — cadena de reemplazo de una decisión: a cuál reemplaza ("supersedes") y cuál la reemplazó a ella
 * ("superseded by", el inverso, que se resuelve por query en vez de duplicar columna).
 */
export async function getDecisionLinks(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select({ supersedesDecisionId: decisions.supersedesDecisionId })
    .from(decisions)
    .where(and(eq(decisions.id, id), orgEq(decisions.organizationId, ctx)));
  if (!row) throw notFound('decision');
  const [supersedes, supersededBy] = await Promise.all([
    row.supersedesDecisionId
      ? db
          .select({ id: decisions.id, title: decisions.title, status: decisions.status })
          .from(decisions)
          .where(and(eq(decisions.id, row.supersedesDecisionId), orgEq(decisions.organizationId, ctx)))
      : Promise.resolve([]),
    db
      .select({ id: decisions.id, title: decisions.title, status: decisions.status })
      .from(decisions)
      .where(and(eq(decisions.supersedesDecisionId, id), orgEq(decisions.organizationId, ctx))),
  ]);
  return { supersedes: supersedes[0] ?? null, supersededBy: supersededBy[0] ?? null };
}

export function listAssets(db: Database, ctx: OrgContext, limit?: number) {
  return db
    .select()
    .from(assets)
    .where(and(orgEq(assets.organizationId, ctx), isNull(assets.archivedAt)))
    .orderBy(asc(assets.name))
    .limit(rowCap(limit));
}

export async function getKnowledgeItem(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(knowledgeItems)
    .where(and(eq(knowledgeItems.id, id), orgEq(knowledgeItems.organizationId, ctx)));
  if (!row) throw notFound('knowledge_item');
  return row;
}

export async function getAsset(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(assets)
    .where(and(eq(assets.id, id), orgEq(assets.organizationId, ctx)));
  if (!row) throw notFound('asset');
  return row;
}

/** Documentos, opcionalmente filtrados por proyecto o cliente (para las tabs Documents). */
export async function getDocument(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(documents)
    .where(and(eq(documents.id, id), orgEq(documents.organizationId, ctx)));
  if (!row) throw notFound('document');
  return row;
}

export function listDocuments(
  db: Database,
  ctx: OrgContext,
  filter?: { projectId?: string; clientId?: string; /** Subcadena del nombre (buscador de Conocimiento). */ q?: string },
  limit?: number,
) {
  const extra: (SQL | undefined)[] = [];
  if (filter?.projectId) extra.push(eq(documents.projectId, filter.projectId));
  // Los documentos no tienen `search_vector` (sólo hay nombre): basta un ILIKE, con los comodines escapados.
  if (filter?.q?.trim()) extra.push(ilike(documents.name, `%${filter.q.trim().replace(/[%_\\]/g, (m) => `\\${m}`)}%`));
  if (filter?.clientId) extra.push(eq(documents.clientId, filter.clientId));
  extra.push(isNull(documents.archivedAt));
  return db
    .select()
    .from(documents)
    .where(scopedWhere(documents.organizationId, ctx, ...extra))
    .orderBy(desc(documents.createdAt))
    .limit(rowCap(limit));
}
