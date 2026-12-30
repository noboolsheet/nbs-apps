import type { Database } from '@ct/db';
import type { OrgContext } from '../auth/index';
import { createAsset } from '../knowledge/commands';
import { linkProjectAsset } from './commands';

/**
 * Reutilizable desde una colaboración (A-3 / ADR-007): con `{ assetId }` enlaza uno del catálogo; con un cuerpo de
 * reutilizable lo crea y lo enlaza. En UNA transacción (F-50 #12): si el enlace fallaba (colaboración de otra
 * organización o ya borrada) el reutilizable quedaba creado y suelto en el catálogo. Aparte de `commands.ts` porque
 * necesita `createAsset` de Conocimiento.
 */
export async function addProjectAsset(db: Database, ctx: OrgContext, projectId: string, body: Record<string, unknown>) {
  return db.transaction(async (raw) => {
    const tx = raw as unknown as Database;
    const assetId =
      typeof body.assetId === 'string' && body.assetId ? body.assetId : (await createAsset(tx, ctx, body)).id;
    await linkProjectAsset(tx, ctx, projectId, assetId);
    return assetId;
  });
}
