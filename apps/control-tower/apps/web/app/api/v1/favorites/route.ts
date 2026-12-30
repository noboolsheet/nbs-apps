import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { createFavorite, listFavorites } from '@ct/application';
import { withContext, readJson } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** Favoritos de la persona (M51). GET: los suyos, en su orden. POST: `{ path, label }` (fijar la página). */
export function GET() {
  return withContext(async ({ org }) => NextResponse.json({ data: await listFavorites(getDb(), org) }));
}

export function POST(req: Request) {
  return withContext(async ({ org }) =>
    NextResponse.json({ data: await createFavorite(getDb(), org, await readJson(req)) }, { status: 201 }),
  );
}
