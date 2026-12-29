import { getCurrentContext } from '@/lib/auth-context';
import { PurgeCompletedRow, PurgeArchivedRow, PurgeReviewedRow } from '@/components/settings/actions';
import { t } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

/**
 * Ajustes › Zona de peligro (fase 9 UI/UX): los borrados definitivos, en su propia página. Cada uno enseña antes
 * cuánto va a borrar y pide confirmar (F-44). Sólo la propietaria.
 */
export default async function SettingsDangerPage() {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const canManage = ctx.org.role === 'OWNER';

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-title font-semibold tracking-tight">{t('settings.dangerZone')}</h1>
        <p className="text-sm text-fg-muted">{t('settings.dangerZoneHint')}</p>
      </div>
      {canManage ? (
        <section className="flex flex-col divide-y divide-line rounded-lg border border-danger-border bg-surface px-4">
          <PurgeCompletedRow />
          <PurgeArchivedRow />
          <PurgeReviewedRow />
        </section>
      ) : (
        <p className="text-xs text-fg-subtle">{t('settings.ownerOnlyHint')}</p>
      )}
    </div>
  );
}
