import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { listSavedViews, saveView } from '@ct/application';
import { withContext, readJson } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** Vistas guardadas de la persona (M52). GET `?key=<viewKey>`: las de esa tabla. POST `{ viewKey, name, state }`. */
export function GET(req: Request) {
  const viewKey = new URL(req.url).searchParams.get('key') ?? '';
  return withContext(async ({ org }) => NextResponse.json({ data: await listSavedViews(getDb(), org, { viewKey }) }));
}

export function POST(req: Request) {
  return withContext(async ({ org }) => NextResponse.json({ data: await saveView(getDb(), org, await readJson(req)) }));
}
