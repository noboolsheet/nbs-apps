import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { requestIntegrationSync } from '@ct/application';
import { withContext, parseId } from '@/lib/api';

export const dynamic = 'force-dynamic';

// Encola un job de sync para la integración. El worker lo ejecuta (apunta al Twenty self-hosted).
export function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withContext(async ({ org }) => {
    const { id } = await params;
    parseId(id);
    const job = await requestIntegrationSync(getDb(), org, id);
    return NextResponse.json({ data: { jobId: job.id, jobType: job.jobType } }, { status: 202 });
  });
}
