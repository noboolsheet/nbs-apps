import { and, eq, like, or } from 'drizzle-orm';
import type { DbOrTx } from '@ct/db';
import { clients, projects, services } from '@ct/db/schema';
import { slugify } from '@ct/domain';
import { orgEq, type OrgContext } from './auth/index';

type SlugTable = typeof projects | typeof clients | typeof services;

/**
 * Slug libre en la organización a partir de un nombre (F-49 #14): `web-corporativa`, y si ya existe,
 * `web-corporativa-2`, `-3`… Antes el segundo «Web corporativa» (para otro cliente) fallaba como duplicado, y el slug
 * es interno: nadie lo escribe ni lo ve. Un slug escrito a mano NO pasa por aquí: si choca, es un error de quien lo
 * eligió. Cuenta también lo archivado, porque la restricción UNIQUE(org, slug) lo incluye.
 */
export async function uniqueSlug(db: DbOrTx, ctx: OrgContext, table: SlugTable, name: string, fallback: string): Promise<string> {
  const base = (slugify(name) || fallback).slice(0, 72); // deja sitio al sufijo dentro de los 80
  const rows = await db
    .select({ slug: table.slug })
    .from(table)
    .where(and(orgEq(table.organizationId, ctx), or(eq(table.slug, base), like(table.slug, `${base}-%`))));
  const taken = new Set(rows.map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}
