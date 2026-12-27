import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { reorderFavorites } from '@ct/application';
import { withContext, readJson } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** Nuevo orden de los favoritos: `{ ids }`, la lista entera en el orden nuevo. */
export function POST(req: Request) {
  return withContext(async ({ org }) => {
    await reorderFavorites(getDb(), org, await readJson(req));
    return NextResponse.json({ data: { ok: true } });
  });
}
