import type { Database } from '@ct/db';
import {
  type NotionDataSource,
  type NotionPage,
  writeTitle,
  writeRichText,
  writeSelect,
  writeDate,
  writeUrl,
  writeNumber,
  writeRelation,
} from '@ct/integrations';
import { type OrgContext } from '../auth/index';
import { resolveInternalId, upsertIdentity, getExternalIdentityFor, dropIdentity } from './identity';
import { reconcileMissing } from './reconcile';
import { errMsg, type SyncSkip } from './sync-common';

/**
 * Motor genérico de sync tipado bidireccional CT ↔ una base de datos de Notion (Fase 3, modelo
 * propiedad-por-campo). Cada entidad aporta un `NotionEntitySpec` (mapeo de campos escalares + cómo importar).
 * Reglas (idénticas al piloto de Decisions):
 *  - **pull-import**: crea en CT las filas de Notion sin identidad CT (bootstrap); no pisa las que CT ya posee.
 *  - **push-all**: CT es dueño de los campos escalares → upsert de cada fila CT en Notion (por `notion_page_id`).
 *  - Relaciones y cuerpo de página quedan gobernados por Notion (no se tocan aquí).
 *  - **reconciliación** (M40): una página borrada en Notion archiva su fila en CT, y si vuelve, la restaura.
 *    Sólo para las specs bidireccionales (las push-only no tienen pull: allí CT es el único autor) y sólo para
 *    registros cuya ÚNICA identidad es Notion — ver `onlyIfSoleIdentity` en `reconcile.ts`. Un asset que vino
 *    de GitHub no desaparece de CT porque alguien borre su página espejo: de eso responde GitHub.
 */
const P = 'NOTION';

export type NotionFieldKind = 'text' | 'select' | 'date' | 'number' | 'url' | 'relation';

export interface NotionFieldMap<Row> {
  prop: string; // nombre exacto de la propiedad en Notion
  kind: NotionFieldKind;
  /** CT → valor a escribir. En `relation`, el **id interno** del registro relacionado (o null = sin relación). */
  value: (row: Row) => string | number | null | undefined;
  /**
   * Sólo en `relation`: tipo interno del registro relacionado (p. ej. `'service'`). Su página de Notion se resuelve
   * por `external_identities`, así que el relacionado tiene que espejarse a Notion él también.
   */
  relationTo?: string;
}

/** Tipo de propiedad de Notion que acepta cada `kind` (lo que devuelve `retrieveDatabase`). */
const NOTION_TYPE: Record<NotionFieldKind, string> = {
  text: 'rich_text',
  select: 'select',
  date: 'date',
  number: 'number',
  url: 'url',
  relation: 'relation',
};

/**
 * Propiedades del spec cuyo TIPO en Notion no es el que CT escribe (p. ej. `Service` creada como relación cuando el
 * spec la mandaba como texto, 2026-12-27). Se omiten en el push —igual que una que no existe— y se avisan UNA vez por
 * sync como «saltado», en vez de tumbar cada fila con un 400 de Notion.
 */
export function mismatchedProps(
  fields: readonly { prop: string; kind: NotionFieldKind }[],
  knownProps: Record<string, string>,
): { prop: string; expected: string; actual: string }[] {
  return fields
    .filter((f) => f.prop in knownProps && knownProps[f.prop] !== NOTION_TYPE[f.kind])
    .map((f) => ({ prop: f.prop, expected: NOTION_TYPE[f.kind], actual: knownProps[f.prop]! }));
}

export interface NotionEntitySpec<Row> {
  internalType: string; // p. ej. 'capability' (external_identities.internal_type)
  title: (row: Row) => string;
  fields: NotionFieldMap<Row>[];
  list: (db: Database, ctx: OrgContext) => Promise<Row[]>;
  /** Una fila por id (la misma forma que `list`), para el push en tiempo real: sin él se carga la lista entera. */
  get?: (db: Database, ctx: OrgContext, id: string) => Promise<Row | undefined>;
  rowId: (row: Row) => string;
  /** Cómo importar una fila de Notion a CT (pull). Si se omite, la entidad es **push-only** (CT es su único autor). */
  importFromNotion?: (db: Database, ctx: OrgContext, page: NotionPage, titleProp: string) => Promise<{ id: string }>;
}

export interface NotionEntitySummary {
  imported: number; // Notion → CT (nuevas)
  pushedCreated: number; // CT → Notion (fila nueva)
  pushedUpdated: number; // CT → Notion (fila actualizada)
  archived: number; // CT: archivadas porque su página ya no está en Notion (M40)
  restored: number; // CT: desarchivadas porque su página ha vuelto (M40)
  skipped: SyncSkip[];
}

/** ISO date (YYYY-MM-DD) desde un Date o cadena, o null. */
export function isoDate(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  const s = new Date(d).toISOString().slice(0, 10);
  return s;
}

function buildProp(kind: NotionFieldKind, v: string | number | null | undefined): Record<string, unknown> {
  switch (kind) {
    case 'text':
      return writeRichText(v == null ? null : String(v));
    case 'select':
      return writeSelect(v == null ? null : String(v));
    case 'date':
      return writeDate(v == null ? null : String(v));
    case 'url':
      return writeUrl(v == null ? null : String(v));
    case 'number':
      return writeNumber(typeof v === 'number' ? v : v == null ? null : Number(v));
    case 'relation':
      // El id ya resuelto a página de Notion lo pone `pushRow`; aquí sólo llega para la forma.
      return writeRelation(v == null ? [] : [String(v)]);
  }
}

export async function syncNotionEntity<Row>(
  db: Database,
  ctx: OrgContext,
  ds: NotionDataSource,
  databaseId: string,
  spec: NotionEntitySpec<Row>,
): Promise<NotionEntitySummary> {
  const summary: NotionEntitySummary = { imported: 0, pushedCreated: 0, pushedUpdated: 0, archived: 0, restored: 0, skipped: [] };
  const info = await ds.retrieveDatabase(databaseId);
  const titleProp = info.titlePropName;
  const T = spec.internalType;

  // 1) PULL (bootstrap): importa a CT las filas de Notion sin identidad CT. Sólo si la entidad lo soporta
  // (las push-only, como `resources`, se crean únicamente en CT).
  const importFromNotion = spec.importFromNotion;
  if (importFromNotion) {
    const pages = await ds.queryDatabase(databaseId);
    // Reconciliación ANTES del bucle: necesita las identidades tal y como las dejó el sync anterior. Un fallo
    // aquí no debe tumbar el sync de la entidad entera → se anota como "saltado".
    try {
      const recon = await reconcileMissing(db, ctx, {
        provider: P,
        externalType: T,
        entityType: T,
        seen: new Set(pages.map((p) => p.id)),
        onlyIfSoleIdentity: true,
      });
      summary.archived = recon.archived;
      summary.restored = recon.restored;
    } catch (e) {
      summary.skipped.push({ entity: `${T}(reconcile)`, externalId: databaseId, error: errMsg(e) });
    }
    for (const page of pages) {
      try {
        const existing = await resolveInternalId(db, ctx, P, T, page.id);
        if (existing) continue;
        const created = await importFromNotion(db, ctx, page, titleProp);
        await upsertIdentity(db, ctx, {
          provider: P,
          externalType: T,
          externalId: page.id,
          internalType: T,
          internalId: created.id,
          metadata: { url: page.url },
        });
        summary.imported++;
      } catch (e) {
        summary.skipped.push({ entity: `${T}(notion)`, externalId: page.id, error: errMsg(e) });
      }
    }
  }

  // 2) PUSH: CT dueño → upsert de cada fila CT en Notion. Antes, el aviso de las propiedades con otro tipo en Notion.
  for (const m of mismatchedProps(spec.fields, info.propertyTypes)) {
    summary.skipped.push({
      entity: `${T}(schema)`,
      externalId: m.prop,
      error: `La propiedad «${m.prop}» es de tipo ${m.actual} en Notion y CT la escribe como ${m.expected}: se omite.`,
    });
  }
  const rows = await spec.list(db, ctx);
  for (const row of rows) {
    try {
      const res = await pushRow(db, ctx, ds, databaseId, spec, row, titleProp, info.propertyTypes);
      if (res === 'created') summary.pushedCreated++;
      else summary.pushedUpdated++;
    } catch (e) {
      summary.skipped.push({ entity: `${T}(ct)`, externalId: spec.rowId(row), error: errMsg(e) });
    }
  }

  return summary;
}

/** Upsert de UNA fila CT en Notion (crea o actualiza su página, por `notion_page_id`). */
async function pushRow<Row>(
  db: Database,
  ctx: OrgContext,
  ds: NotionDataSource,
  databaseId: string,
  spec: NotionEntitySpec<Row>,
  row: Row,
  titleProp: string,
  knownProps: Record<string, string>,
): Promise<'created' | 'updated'> {
  const props: Record<string, unknown> = { [titleProp]: writeTitle(spec.title(row)) };
  // Sólo se escriben las propiedades que EXISTEN en la DB de Notion **con el tipo que CT escribe** (tolerante a
  // drift: una propiedad que falta o que en Notion es de otro tipo se omite en vez de romper el push con un 400).
  for (const f of spec.fields) {
    if (knownProps[f.prop] !== NOTION_TYPE[f.kind]) continue;
    if (f.kind === 'relation') {
      // Sin valor en CT, o con un relacionado que aún no tiene página en Notion: NO se toca la relación. Vaciarla
      // borraría la que la owner hubiera puesto a mano en Notion mientras CT no la tiene (era el caso de las
      // colaboraciones sin servicio, 2026-12-27). En cuanto CT tenga el servicio, se escribe.
      const internalId = f.value(row);
      if (internalId == null) continue;
      const rel = f.relationTo ? await getExternalIdentityFor(db, ctx, P, f.relationTo, String(internalId)) : null;
      if (rel && rel.missingSince === null) props[f.prop] = writeRelation([rel.externalId]);
      continue;
    }
    props[f.prop] = buildProp(f.kind, f.value(row));
  }
  const identity = await getExternalIdentityFor(db, ctx, P, spec.internalType, spec.rowId(row));
  if (identity && identity.missingSince === null) {
    await ds.updatePage(identity.externalId, props);
    return 'updated';
  }
  if (identity) {
    // La reconciliación marcó que esa página ya no está en Notion y aun así el registro sigue vivo en CT
    // (su origen es otro proveedor: un repo de GitHub, p. ej.). Actualizarla daría 404 en cada sync para
    // siempre; se tira el puntero muerto y se vuelve a crear el espejo, que es de lo que CT es dueño.
    await dropIdentity(db, ctx, P, spec.internalType, identity.externalId);
  }
  const page = await ds.createPage(databaseId, props);
  await upsertIdentity(db, ctx, {
    provider: P,
    externalType: spec.internalType,
    externalId: page.id,
    internalType: spec.internalType,
    internalId: spec.rowId(row),
    metadata: { url: page.url },
  });
  return 'created';
}

/** Push en tiempo real (Fase 5/E-1): empuja a Notion UNA entidad CT por su id (o no-op si no existe). */
export async function pushNotionEntityById<Row>(
  db: Database,
  ctx: OrgContext,
  ds: NotionDataSource,
  databaseId: string,
  spec: NotionEntitySpec<Row>,
  entityId: string,
): Promise<'created' | 'updated' | 'skip'> {
  const row = spec.get
    ? await spec.get(db, ctx, entityId)
    : (await spec.list(db, ctx)).find((r) => spec.rowId(r) === entityId);
  if (!row) return 'skip';
  const info = await ds.retrieveDatabase(databaseId);
  return pushRow(db, ctx, ds, databaseId, spec, row, info.titlePropName, info.propertyTypes);
}
