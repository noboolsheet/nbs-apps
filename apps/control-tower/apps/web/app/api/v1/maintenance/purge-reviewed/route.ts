import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { getOrganization, purgeReviewedItems, countPurgeableReviewed } from '@ct/application';
import { withContext } from '@/lib/api';

export const dynamic = 'force-dynamic';

/**
 * Cuántos registros borraría ahora la purga, sin borrar nada (F-44). La confirmación de «Purgar ahora» en la Zona
 * de peligro de Ajustes lo enseña antes de dejar seguir.
 */
export function GET() {
  return withContext(async ({ org }) => {
    const organization = await getOrganization(getDb(), org);
    const retentionDays = organization.settings.reviewRetentionDays ?? 0;
    const count = await countPurgeableReviewed(getDb(), org, { retentionDays });
    return NextResponse.json({ data: { retentionDays, count } });
  });
}

/** Ejecuta AHORA la purga de la cola «Por revisar» (revisados/descartados) según la política de retención. */
export function POST() {
  return withContext(async ({ org }) => {
    const organization = await getOrganization(getDb(), org);
    const retentionDays = organization.settings.reviewRetentionDays ?? 0;
    const result = await purgeReviewedItems(getDb(), org, { retentionDays });
    return NextResponse.json({ data: { retentionDays, ...result } });
  });
}
