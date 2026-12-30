import { NextResponse } from 'next/server';
import { getDb, type Database } from '@ct/db';
import { createAsset, linkProjectAsset, listProjectAssets } from '@ct/application';
import { withContext, readJson, parseId } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** Activos reutilizables enlazados a este proyecto (A-3 / ADR-007). */
export function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withContext(async ({ org }) => {
    const { id } = await params;
    parseId(id);
    const data = await listProjectAssets(getDb(), org, id);
    return NextResponse.json({ data });
  });
}

/**
 * Dos usos en un solo endpoint:
 *  - `{ assetId }` → **enlaza** un activo ya existente del catálogo (idempotente).
 *  - cuerpo de activo (`{ name, assetType, … }`) → lo **crea y lo enlaza** (creación contextual desde el panel).
 */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withContext(async ({ org }) => {
    const { id } = await params;
    parseId(id);
    const body = (await readJson(req)) as Record<string, unknown>;
    // En UNA transacción (F-50 #12): si el enlace fallaba (colaboración de otra organización, o ya borrada) el
    // reutilizable quedaba creado y suelto en el catálogo. Y un `assetId` mal escrito es un 400, no un 500.
    const assetId = await getDb().transaction(async (raw) => {
      const tx = raw as unknown as Database;
      const aid =
        typeof body.assetId === 'string' && body.assetId
          ? parseId(body.assetId, 'reutilizable')
          : (await createAsset(tx, org, body)).id;
      await linkProjectAsset(tx, org, id, aid);
      return aid;
    });
    return NextResponse.json({ data: { id: assetId } }, { status: 201 });
  });
}
