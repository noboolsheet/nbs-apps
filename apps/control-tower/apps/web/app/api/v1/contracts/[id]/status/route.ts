import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { updateContractStatus } from '@ct/application';
import { updateContractStatusSchema } from '@ct/validation';
import { withContext, readJson, parseId } from '@/lib/api';

export const dynamic = 'force-dynamic';

export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withContext(async ({ org }) => {
    const { id } = await params;
    parseId(id);
    const { status } = updateContractStatusSchema.parse(await readJson(req));
    const data = await updateContractStatus(getDb(), org, id, status);
    return NextResponse.json({ data });
  });
}
