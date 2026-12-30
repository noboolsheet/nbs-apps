import { and, or, isNull, sql, desc, type SQL } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { Database } from '@ct/db';
import {
  clients,
  contacts,
  opportunities,
  projects,
  tasks,
  decisions,
  knowledgeItems,
  assets,
  services,
  capabilities,
  portfolioItems,
  reviewItems,
  learningItems,
  resources,
  payments,
  documents,
} from '@ct/db/schema';
import { orgEq, type OrgContext } from '../auth/index';

/**
 * Global Search (M10, doc 5 §41): PostgreSQL FTS con columnas `search_vector` (GIN) +
 * `websearch_to_tsquery` y ranking `ts_rank`, con fallback ILIKE para subcadena/prefijo.
 * Sin vector/embeddings/RAG (ERRATA-011). Todo filtrado por organización, y **sin lo archivado**.
 *
 * ⚑ **Al añadir una entidad con `searchVector` al esquema, añádela también a `TARGETS`.** No hay nada que lo
 * fuerce —el índice se crea solo y la búsqueda simplemente no la encuentra—, y así es como cuatro entidades
 * estuvieron fuera sin que nadie lo notara. El test de integración `search.test.ts` compara ambas listas.
 */

export interface SearchHit {
  type: string;
  id: string;
  /** `null` si el registro no tiene título: el relleno visible («(sin título)») lo pone la interfaz. */
  title: string | null;
  href: string;
  /**
   * Contexto para distinguir homónimos (F-44: salían dos reutilizables «alondra» idénticos). Viajan **códigos**
   * (tipo, estado, proveedor de origen) y la versión tal cual; la interfaz los traduce y compone la línea.
   */
  meta: { kind: string | null; status: string | null; version: string | null; provider: string | null };
}
export interface SearchGroup {
  type: string;
  label: string;
  items: SearchHit[];
}

interface SearchTarget {
  type: string;
  /**
   * Nombre de respaldo. El texto que se ve lo pone la UI desde su diccionario (`search.type.<type>`); esto
   * sólo cubre el caso de que se añada un tipo aquí y se olvide su clave allí.
   */
  label: string;
  table: PgTable;
  orgCol: AnyPgColumn;
  idCol: AnyPgColumn;
  /** Sin `search_vector` (documentos: sólo se guarda el nombre), se busca sólo por subcadena del título. */
  vectorCol?: AnyPgColumn;
  /** Columna de archivado: lo archivado se oculta de sus listas, así que tampoco debe salir aquí. */
  archivedCol: AnyPgColumn;
  title: SQL;
  /**
   * A dónde lleva el resultado: **al registro**, no a su lista. Si se busca algo es para entrar en él.
   *
   * Hasta el 2026-09-27 diez de los quince tipos ignoraban el `id` y devolvían la ruta de la LISTA: buscabas un
   * contacto, pulsabas, y aterrizabas en «Contactos» a buscarlo otra vez a mano. Si la entidad tiene página propia
   * se usa esa; si no la tiene (Por revisar, Pagos), se abre su **panel** sobre su lista con `?rec=<entidad>:<id>`,
   * que es el mecanismo del drawer global.
   */
  href: (id: string) => string;
  /** Subtipo (código) que distingue registros de la misma entidad: tipo de reutilizable, de conocimiento… */
  kind?: AnyPgColumn;
  /** Estado o etapa (código). */
  status?: AnyPgColumn;
  version?: AnyPgColumn;
  /** `internal_type` en `external_identities`, para saber de qué proveedor vino (Twenty, Notion, GitHub…). */
  internalType?: string;
}

const PER_TYPE_LIMIT = 5;

const TARGETS: SearchTarget[] = [
  { type: 'client', label: 'Clients', table: clients, orgCol: clients.organizationId, idCol: clients.id, vectorCol: clients.searchVector, archivedCol: clients.archivedAt, title: sql`${clients.name}`, href: (id) => `/crm/clients/${id}`, status: clients.status, internalType: 'client' },
  {
    type: 'contact',
    label: 'Contacts',
    table: contacts,
    orgCol: contacts.organizationId,
    idCol: contacts.id,
    vectorCol: contacts.searchVector,
    archivedCol: contacts.archivedAt,
    title: sql`trim(coalesce(${contacts.firstName}, '') || ' ' || coalesce(${contacts.lastName}, ''))`,
    // Sin página propia desde el 2026-12-30: abre su panel sobre Clientes.
    href: (id) => `/crm/clients?rec=contact:${id}`,
    internalType: 'contact',
  },
  { type: 'opportunity', label: 'Opportunities', table: opportunities, orgCol: opportunities.organizationId, idCol: opportunities.id, vectorCol: opportunities.searchVector, archivedCol: opportunities.archivedAt, title: sql`${opportunities.name}`, href: (id) => `/crm/opportunities/${id}`, status: opportunities.stage, internalType: 'opportunity' },
  { type: 'project', label: 'Projects', table: projects, orgCol: projects.organizationId, idCol: projects.id, vectorCol: projects.searchVector, archivedCol: projects.archivedAt, title: sql`${projects.name}`, href: (id) => `/projects/${id}`, status: projects.status, internalType: 'project' },
  { type: 'task', label: 'Tasks', table: tasks, orgCol: tasks.organizationId, idCol: tasks.id, vectorCol: tasks.searchVector, archivedCol: tasks.archivedAt, title: sql`${tasks.title}`, href: (id) => `/tasks/${id}`, status: tasks.status, internalType: 'task' },
  { type: 'decision', label: 'Decisions', table: decisions, orgCol: decisions.organizationId, idCol: decisions.id, vectorCol: decisions.searchVector, archivedCol: decisions.archivedAt, title: sql`${decisions.title}`, href: (id) => `/knowledge/decisions/${id}`, status: decisions.status, internalType: 'decision' },
  { type: 'knowledge', label: 'Knowledge', table: knowledgeItems, orgCol: knowledgeItems.organizationId, idCol: knowledgeItems.id, vectorCol: knowledgeItems.searchVector, archivedCol: knowledgeItems.archivedAt, title: sql`${knowledgeItems.title}`, href: (id) => `/knowledge/library/${id}`, kind: knowledgeItems.knowledgeType, status: knowledgeItems.status, internalType: 'knowledge_item' },
  { type: 'asset', label: 'Assets', table: assets, orgCol: assets.organizationId, idCol: assets.id, vectorCol: assets.searchVector, archivedCol: assets.archivedAt, title: sql`${assets.name}`, href: (id) => `/knowledge/assets/${id}`, kind: assets.assetType, status: assets.status, version: assets.version, internalType: 'asset' },
  { type: 'service', label: 'Services', table: services, orgCol: services.organizationId, idCol: services.id, vectorCol: services.searchVector, archivedCol: services.archivedAt, title: sql`${services.name}`, href: (id) => `/business/services/${id}`, status: services.status, internalType: 'service' },
  { type: 'capability', label: 'Capabilities', table: capabilities, orgCol: capabilities.organizationId, idCol: capabilities.id, vectorCol: capabilities.searchVector, archivedCol: capabilities.archivedAt, title: sql`${capabilities.name}`, href: (id) => `/business/capabilities/${id}`, status: capabilities.status, internalType: 'capability' },
  { type: 'portfolio', label: 'Portfolio', table: portfolioItems, orgCol: portfolioItems.organizationId, idCol: portfolioItems.id, vectorCol: portfolioItems.searchVector, archivedCol: portfolioItems.archivedAt, title: sql`${portfolioItems.name}`, href: (id) => `/portfolio/${id}`, kind: portfolioItems.type, status: portfolioItems.status },
  // Estas cuatro FALTABAN (2026-09-01): tenían su `search_vector` y su índice GIN desde el principio —el coste
  // ya estaba pagado en cada escritura— pero nadie las añadió aquí, así que la búsqueda «universal» ignoraba en
  // silencio 4 de las 15 entidades indexadas. Lo reportó el owner al no encontrar un recurso de «Por revisar».
  { type: 'review_item', label: 'Por revisar', table: reviewItems, orgCol: reviewItems.organizationId, idCol: reviewItems.id, vectorCol: reviewItems.searchVector, archivedCol: reviewItems.archivedAt, title: sql`${reviewItems.title}`, href: (id) => `/knowledge/review?rec=review_item:${id}`, status: reviewItems.status },
  { type: 'learning_item', label: 'Aprendizaje', table: learningItems, orgCol: learningItems.organizationId, idCol: learningItems.id, vectorCol: learningItems.searchVector, archivedCol: learningItems.archivedAt, title: sql`${learningItems.title}`, href: (id) => `/knowledge/learning/${id}`, kind: learningItems.kind, status: learningItems.status, internalType: 'learning_item' },
  { type: 'resource', label: 'Recursos', table: resources, orgCol: resources.organizationId, idCol: resources.id, vectorCol: resources.searchVector, archivedCol: resources.archivedAt, title: sql`${resources.name}`, href: (id) => `/resources/${id}`, kind: resources.type, status: resources.status, internalType: 'resource' },
  // Documentos (fase 11 del plan UI/UX, objetivo «encontrar un documento conocido en <10 s»): no tienen
  // `search_vector` —de un documento sólo se guarda el nombre y la carpeta, nunca el contenido— así que se buscan
  // por subcadena. Llevan al explorador con el documento abierto en la vista previa.
  { type: 'document', label: 'Documentos', table: documents, orgCol: documents.organizationId, idCol: documents.id, archivedCol: documents.archivedAt, title: sql`${documents.name}`, href: (id) => `/knowledge/documents?doc=${id}`, internalType: 'document' },
  { type: 'payment', label: 'MariFer', table: payments, orgCol: payments.organizationId, idCol: payments.id, vectorCol: payments.searchVector, archivedCol: payments.archivedAt, title: sql`${payments.concept}`, href: (id) => `/marifer?tab=movimientos&rec=payment:${id}`, kind: payments.category, status: payments.status },
];

/** Tipos que cubre la búsqueda. Expuesto para que un test pueda atarlo al esquema (ver `search.test.ts`). */
export const SEARCH_TYPES: readonly string[] = TARGETS.map((t) => t.type);
/** Los que se buscan sólo por nombre, sin índice de texto. El test que ata `TARGETS` al esquema los descuenta. */
export const SEARCH_NAME_ONLY_TYPES: readonly string[] = TARGETS.filter((t) => !t.vectorCol).map((t) => t.type);

/**
 * Destino de un resultado, expuesto para poder **atarlo con un test**: cada tipo tiene que llevar al registro
 * concreto (contener su id). Diez de los quince devolvían la ruta de la lista y nadie lo veía, porque un enlace a
 * «/crm/contacts» no parece roto: simplemente no te lleva donde querías.
 */
export function searchHref(type: string, id: string): string | null {
  return TARGETS.find((t) => t.type === type)?.href(id) ?? null;
}

export async function globalSearch(
  db: Database,
  ctx: OrgContext,
  rawQuery: string,
): Promise<{ groups: SearchGroup[]; total: number }> {
  const q = rawQuery.trim();
  if (q.length === 0) return { groups: [], total: 0 };
  const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;

  const perTarget = await Promise.all(
    TARGETS.map(async (cfg) => {
      const rank = cfg.vectorCol
        ? sql<number>`ts_rank(${cfg.vectorCol}, websearch_to_tsquery('simple', ${q}))`
        : // Una expresión, no el literal `0`: en un ORDER BY, `0` a secas sería «la columna 0» y falla.
          sql<number>`(0)::real`;
      const rows = await db
        .select({
          id: cfg.idCol,
          title: cfg.title,
          rank,
          kind: cfg.kind ? sql<string | null>`${cfg.kind}` : sql<null>`null`,
          status: cfg.status ? sql<string | null>`${cfg.status}` : sql<null>`null`,
          version: cfg.version ? sql<string | null>`${cfg.version}` : sql<null>`null`,
          provider: cfg.internalType
            ? sql<string | null>`(select ei.provider from external_identities ei where ei.internal_id = ${cfg.idCol} and ei.internal_type = ${cfg.internalType} limit 1)`
            : sql<null>`null`,
        })
        .from(cfg.table)
        .where(
          and(
            orgEq(cfg.orgCol, ctx),
            // Archivado = oculto de su lista; si saliera aquí, el resultado llevaría a una vista donde no está.
            isNull(cfg.archivedCol),
            cfg.vectorCol
              ? or(
                  sql`${cfg.vectorCol} @@ websearch_to_tsquery('simple', ${q})`,
                  sql`${cfg.title} ilike ${like}`,
                )
              : sql`${cfg.title} ilike ${like}`,
          ),
        )
        .orderBy(desc(rank))
        .limit(PER_TYPE_LIMIT);

      const items: SearchHit[] = rows
        .filter((r) => (r.id as string | null) != null)
        .map((r) => ({
          type: cfg.type,
          id: r.id as string,
          // Sin relleno en español aquí (F-40): un registro sin título viaja como `null` y el texto lo pone la vista.
          title: (r.title as string) || null,
          href: cfg.href(r.id as string),
          meta: {
            kind: (r.kind as string | null) || null,
            status: (r.status as string | null) || null,
            version: (r.version as string | null) || null,
            provider: (r.provider as string | null) || null,
          },
        }));
      return { type: cfg.type, label: cfg.label, items };
    }),
  );

  const groups = perTarget.filter((g) => g.items.length > 0);
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  return { groups, total };
}
