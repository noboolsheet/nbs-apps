import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { createContract, listContracts } from '@ct/application';
import { withContext, readJson, parseId } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** Lista de contratos. `?clientId=` la acota a un cliente (la usa el panel de una colaboración). */
export function GET(req: Request) {
  return withContext(async ({ org }) => {
    const clientId = new URL(req.url).searchParams.get('clientId') ?? undefined;
    if (clientId) parseId(clientId);
    const data = await listContracts(getDb(), org, { clientId });
    return NextResponse.json({ data });
  });
}

export function POST(req: Request) {
  return withContext(async ({ org }) => {
    const data = await createContract(getDb(), org, await readJson(req));
    return NextResponse.json({ data }, { status: 201 });
  });
}
