import { and, desc, eq, sql } from 'drizzle-orm';
import type { Database } from '@ct/db';
import { externalIdentities } from '@ct/db/schema';
import { ownedFields, PROVIDER_LABEL } from '@ct/domain';
import { orgEq, type OrgContext } from '../auth/index';
import { fieldOwnedExternally } from '../errors';

/**
 * Resolución de identidad externa (doc 5 §25/§39): mapea (provider, external_type, external_id)
 * a un UUID interno. Clave de idempotencia del sync. UNIQUE(provider, external_type, external_id).
 */

export async function resolveInternalId(
  db: Database,
  ctx: OrgContext,
  provider: string,
  externalType: string,
  externalId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ internalId: externalIdentities.internalId })
    .from(externalIdentities)
    .where(
      and(
        orgEq(externalIdentities.organizationId, ctx),
        eq(externalIdentities.provider, provider),
        eq(externalIdentities.externalType, externalType),
        eq(externalIdentities.externalId, externalId),
      ),
    );
  return row?.internalId ?? null;
}

/**
 * Identidad por referencia EXTERNA, devolviendo también a qué tipo interno apunta. Hace falta cuando un mismo
 * registro externo puede representarse con dos entidades distintas de CT: una Person de Twenty es un **contacto** o
 * un **cliente** según sus roles de relación (owner 2026-09-27), y hay que saber dónde está hoy para moverla si el
 * rol cambia. `resolveInternalId` no sirve: da por sabido el tipo interno.
 */
export async function findIdentityByExternal(
  db: Database,
  ctx: OrgContext,
  provider: string,
  externalType: string,
  externalId: string,
): Promise<{ internalType: string; internalId: string } | null> {
  const [row] = await db
    .select({ internalType: externalIdentities.internalType, internalId: externalIdentities.internalId })
    .from(externalIdentities)
    .where(
      and(
        orgEq(externalIdentities.organizationId, ctx),
        eq(externalIdentities.provider, provider),
        eq(externalIdentities.externalType, externalType),
        eq(externalIdentities.externalId, externalId),
      ),
    );
  return row ?? null;
}

export interface ExternalIdentityRef {
  provider: string;
  externalType: string;
  externalId: string;
  internalId: string;
  metadata: unknown;
  lastSyncedAt: Date | null;
}

/** Identidades externas de todas las entidades de un tipo interno (para pintar la fuente en listas sin N+1). */
export async function listIdentitiesByInternalType(
  db: Database,
  ctx: OrgContext,
  internalType: string,
): Promise<ExternalIdentityRef[]> {
  return db
    .select({
      provider: externalIdentities.provider,
      externalType: externalIdentities.externalType,
      externalId: externalIdentities.externalId,
      internalId: externalIdentities.internalId,
      metadata: externalIdentities.metadata,
      lastSyncedAt: externalIdentities.lastSyncedAt,
    })
    .from(externalIdentities)
    .where(and(orgEq(externalIdentities.organizationId, ctx), eq(externalIdentities.internalType, internalType)));
}

/**
 * Identidad externa de una entidad interna concreta (para el detalle: "Open in CRM" y la insignia de procedencia).
 * Si tiene varias, **gana el ORIGEN sobre el espejo** (F-49): un reutilizable que viene de GitHub y además se espeja
 * en Notion es «de GitHub». Antes salía una cualquiera, y si era la de Notion el panel decía «Notion» y dejaba
 * editar lo que manda GitHub.
 */
export async function getIdentityForInternal(
  db: Database,
  ctx: OrgContext,
  internalType: string,
  internalId: string,
): Promise<ExternalIdentityRef | null> {
  const [row] = await db
    .select({
      provider: externalIdentities.provider,
      externalType: externalIdentities.externalType,
      externalId: externalIdentities.externalId,
      internalId: externalIdentities.internalId,
      metadata: externalIdentities.metadata,
      lastSyncedAt: externalIdentities.lastSyncedAt,
    })
    .from(externalIdentities)
    .where(
      and(
        orgEq(externalIdentities.organizationId, ctx),
        eq(externalIdentities.internalType, internalType),
        eq(externalIdentities.internalId, internalId),
      ),
    )
    // Notion es el espejo de CT; cualquier otro proveedor es el origen del registro.
    .orderBy(sql`${externalIdentities.provider} = 'NOTION'`, externalIdentities.provider)
    .limit(1);
  return row ?? null;
}

/**
 * Guard de inmutabilidad por procedencia: si el registro `(internalType, internalId)` fue importado de un proveedor
 * que POSEE alguno de los campos que se intentan editar (`FIELD_OWNERSHIP`), lanza `fieldOwnedExternally`. Para
 * registros nativos de CT (sin identidad externa) no hace nada. Se usa en los comandos `update*` como defensa en
 * profundidad (el sync no pasa por ellos, así que solo afecta a ediciones de usuario).
 */
/**
 * TODAS las identidades externas de un registro. `getIdentityForInternal` devuelve una arbitraria, que sirve para la
 * insignia de procedencia pero no para enlazar: un proyecto **nativo de CT** puede tener espejo en Notion, y ese
 * enlace («abrir su página de Notion») es justo lo que se quería en el panel.
 */
export async function listIdentitiesForRecord(
  db: Database,
  ctx: OrgContext,
  internalType: string,
  internalId: string,
): Promise<{ provider: string; metadata: unknown }[]> {
  return db
    .select({ provider: externalIdentities.provider, metadata: externalIdentities.metadata })
    .from(externalIdentities)
    .where(
      and(
        orgEq(externalIdentities.organizationId, ctx),
        eq(externalIdentities.internalType, internalType),
        eq(externalIdentities.internalId, internalId),
      ),
    );
}

export async function assertNotEditingOwnedFields(
  db: Database,
  ctx: OrgContext,
  internalType: string,
  internalId: string,
  incoming: Record<string, unknown>,
): Promise<void> {
  // TODAS las identidades (F-49): con dos (GitHub + espejo en Notion) se miraba una cualquiera, y si era la de Notion
  // los campos de GitHub se podían editar y el siguiente sync los pisaba.
  for (const identity of await listIdentitiesForRecord(db, ctx, internalType, internalId)) {
    const violated = ownedFields(internalType, identity.provider).find((f) => f in incoming && incoming[f] !== undefined);
    if (violated) throw fieldOwnedExternally(violated, PROVIDER_LABEL[identity.provider] ?? identity.provider);
  }
}

/** Identidad externa (external_id + metadata) de una entidad interna en un proveedor concreto (para push). */
export async function getExternalIdentityFor(
  db: Database,
  ctx: OrgContext,
  provider: string,
  internalType: string,
  internalId: string,
): Promise<{ externalId: string; metadata: unknown; missingSince: Date | null } | null> {
  const [row] = await db
    .select({
      externalId: externalIdentities.externalId,
      metadata: externalIdentities.metadata,
      missingSince: externalIdentities.missingSince,
    })
    .from(externalIdentities)
    .where(
      and(
        orgEq(externalIdentities.organizationId, ctx),
        eq(externalIdentities.provider, provider),
        eq(externalIdentities.internalType, internalType),
        eq(externalIdentities.internalId, internalId),
      ),
    );
  return row ?? null;
}

/**
 * Borra el puntero (provider, external_type, external_id). Se usa cuando el registro externo ya NO existe y hay
 * que dejar sitio para uno nuevo: una identidad obsoleta hace que el sync actualice un fantasma en silencio.
 */
export async function dropIdentity(
  db: Database,
  ctx: OrgContext,
  provider: string,
  externalType: string,
  externalId: string,
): Promise<void> {
  await db
    .delete(externalIdentities)
    .where(
      and(
        orgEq(externalIdentities.organizationId, ctx),
        eq(externalIdentities.provider, provider),
        eq(externalIdentities.externalType, externalType),
        eq(externalIdentities.externalId, externalId),
      ),
    );
}

export async function upsertIdentity(
  db: Database,
  ctx: OrgContext,
  input: {
    provider: string;
    externalType: string;
    externalId: string;
    internalType: string;
    internalId: string;
    metadata?: unknown;
  },
): Promise<void> {
  await db
    .insert(externalIdentities)
    .values({
      organizationId: ctx.organizationId,
      provider: input.provider,
      externalType: input.externalType,
      externalId: input.externalId,
      internalType: input.internalType,
      internalId: input.internalId,
      metadata: (input.metadata as object) ?? null,
      lastSyncedAt: new Date(),
      missingSince: null,
    })
    .onConflictDoUpdate({
      target: [externalIdentities.provider, externalIdentities.externalType, externalIdentities.externalId],
      set: {
        internalId: input.internalId,
        // También el TIPO: una Person que pasa de contacto a cliente re-apunta su identidad, y si el tipo se
        // quedara viejo la reconciliación buscaría la fila en la tabla equivocada, la daría por huérfana, borraría
        // el puntero y el sync siguiente crearía un duplicado (la trampa de M40, en otra tabla).
        internalType: input.internalType,
        lastSyncedAt: new Date(),
        updatedAt: new Date(),
        // Verlo en el pull es la definición de "no ha desaparecido" (M40): se limpia la marca de la
        // reconciliación. Si además estaba archivado por ella, `reconcileMissing` ya lo habrá restaurado.
        missingSince: null,
        // Refresca metadata (p. ej. la URL de "Open external"/"Open in CRM") sólo si el sync la aporta.
        ...(input.metadata !== undefined ? { metadata: (input.metadata as object) ?? null } : {}),
      },
    });
}

/**
 * Dirección web de Twenty para el navegador (p. ej. `http://localhost:3000`), o `null` si todavía no hay ninguna.
 *
 * La configura el worker (`TWENTY_CRM_URL`), que es quien tiene los secretos de integración; la web no los recibe y
 * no debe. Pero cada registro sincronizado guarda en `metadata.url` su enlace absoluto, construido con esa
 * dirección, así que de ahí sale su origen. La usa «＋ Crear» para ofrecer «Abrir en Twenty» en lo que no se crea en
 * CT (ADR-009).
 */
export async function twentyWebUrl(db: Database, ctx: OrgContext): Promise<string | null> {
  const [row] = await db
    .select({ url: sql<string | null>`${externalIdentities.metadata}->>'url'` })
    .from(externalIdentities)
    .where(
      and(
        orgEq(externalIdentities.organizationId, ctx),
        eq(externalIdentities.provider, 'TWENTY'),
        sql`${externalIdentities.metadata}->>'url' is not null`,
      ),
    )
    .orderBy(desc(externalIdentities.updatedAt))
    .limit(1);
  try {
    return row?.url ? new URL(row.url).origin : null;
  } catch {
    return null;
  }
}
