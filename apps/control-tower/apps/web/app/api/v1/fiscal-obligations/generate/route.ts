import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { generateFiscalCalendar } from '@ct/application';
import { generateFiscalCalendarSchema } from '@ct/validation';
import { withContext, readJson } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** Crea los vencimientos de la plantilla del forfettario para `{ year }`. Idempotente. */
export function POST(req: Request) {
  return withContext(async ({ org }) => {
    const { year } = generateFiscalCalendarSchema.parse(await readJson(req));
    const data = await generateFiscalCalendar(getDb(), org, year);
    return NextResponse.json({ data });
  });
}
