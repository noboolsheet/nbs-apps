import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { deleteFavorite } from '@ct/application';
import { withContext } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** Quitar un favorito (sólo los propios). */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withContext(async ({ org }) => {
    await deleteFavorite(getDb(), org, id);
    return NextResponse.json({ data: { ok: true } });
  });
}
