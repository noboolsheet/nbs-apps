import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { createInvoice, listInvoices } from '@ct/application';
import { withContext, readJson, parseId } from '@/lib/api';

export const dynamic = 'force-dynamic';

/**
 * Facturas (MariFer, M49). `?clientId=` / `?projectId=` / `?year=` la acotan. El panel de un cobro la pide acotada al
 * cliente, y en la lista cada factura lleva su `number` + cliente como etiqueta.
 */
export function GET(req: Request) {
  return withContext(async ({ org }) => {
    const q = new URL(req.url).searchParams;
    const clientId = q.get('clientId') ?? undefined;
    const projectId = q.get('projectId') ?? undefined;
    if (clientId) parseId(clientId);
    if (projectId) parseId(projectId);
    const year = q.get('year') ? Number(q.get('year')) : undefined;
    const data = await listInvoices(getDb(), org, {
      clientId,
      projectId,
      year: Number.isInteger(year) ? year : undefined,
    });
    return NextResponse.json({ data });
  });
}

export function POST(req: Request) {
  return withContext(async ({ org }) => {
    const data = await createInvoice(getDb(), org, await readJson(req));
    return NextResponse.json({ data }, { status: 201 });
  });
}
