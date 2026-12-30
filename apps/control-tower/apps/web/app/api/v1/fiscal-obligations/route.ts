import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { createFiscalObligation, listFiscalObligations } from '@ct/application';
import { withContext, readJson, parseYear } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** Calendario fiscal (MariFer, M49). `?year=` lo acota a un año fiscal. */
export function GET(req: Request) {
  return withContext(async ({ org }) => {
    const data = await listFiscalObligations(getDb(), org, { year: parseYear(new URL(req.url).searchParams.get('year')) });
    return NextResponse.json({ data });
  });
}

/** Un vencimiento añadido a mano. Los de la plantilla se crean con `POST /generate`. */
export function POST(req: Request) {
  return withContext(async ({ org }) => {
    const data = await createFiscalObligation(getDb(), org, await readJson(req));
    return NextResponse.json({ data }, { status: 201 });
  });
}
