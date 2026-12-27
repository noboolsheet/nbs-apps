import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { updateFiscalObligationStatus } from '@ct/application';
import { updateFiscalObligationStatusSchema } from '@ct/validation';
import { withContext, readJson, parseId } from '@/lib/api';

export const dynamic = 'force-dynamic';

export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withContext(async ({ org }) => {
    const { id } = await params;
    parseId(id);
    const body = updateFiscalObligationStatusSchema.parse(await readJson(req));
    const data = await updateFiscalObligationStatus(getDb(), org, id, body);
    return NextResponse.json({ data });
  });
}
