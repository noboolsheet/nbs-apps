import { NextResponse } from 'next/server';
import { getDb } from '@ct/db';
import { getOrganization, purgeArchivedRecords, countPurgeableArchived } from '@ct/application';
import { withContext } from '@/lib/api';

export const dynamic = 'force-dynamic';

/**
 * Cuántos registros borraría ahora la purga, sin borrar nada (F-44). La confirmación de «Purgar ahora» en la Zona
 * de peligro de Ajustes lo enseña antes de dejar seguir.
 */
export function GET() {
  return withContext(async ({ org }) => {
    const organization = await getOrganization(getDb(), org);
    const retentionDays = organization.settings.archivedRetentionDays ?? 0;
    const count = await countPurgeableArchived(getDb(), org, { retentionDays });
    return NextResponse.json({ data: { retentionDays, count } });
  });
}

/** Ejecuta AHORA la purga de archivados según la política de retención de la organización. */
export function POST() {
  return withContext(async ({ org }) => {
    const organization = await getOrganization(getDb(), org);
    const retentionDays = organization.settings.archivedRetentionDays ?? 0;
    const result = await purgeArchivedRecords(getDb(), org, { retentionDays });
    return NextResponse.json({ data: { retentionDays, ...result } });
  });
}
