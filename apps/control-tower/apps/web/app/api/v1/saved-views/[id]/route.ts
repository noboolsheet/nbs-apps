import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { deleteSavedView } from '@ct/application';
import { withContext, parseId } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** Borrar una vista guardada (sólo las propias). */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withContext(async ({ org }) => {
    parseId(id, 'vista');
    await deleteSavedView(getDb(), org, id);
    return NextResponse.json({ data: { ok: true } });
  });
}
