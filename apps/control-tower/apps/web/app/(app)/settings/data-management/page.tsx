import Link from 'next/link';
import { getDb } from '@ct/db';
import { getOrganization } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { InlineEditSection } from '@/components/ui/inline-edit';
import { RETENTION_DAYS, retentionDisplay } from '@/lib/settings-options';
import { t } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

/**
 * Ajustes › Gestión de datos (fase 9 UI/UX): las políticas de retención y el acceso a Archivados. Los borrados a mano
 * no están aquí sino en la Zona de peligro: una política se elige con calma; un borrado, aparte y confirmado (F-44).
 */
export default async function SettingsDataPage() {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const org = await getOrganization(getDb(), ctx.org);
  const canManage = ctx.org.role === 'OWNER';
  const s = org.settings;

  const retention = (name: 'completedTaskRetentionDays' | 'archivedRetentionDays' | 'reviewRetentionDays', label: string) => ({
    name,
    label,
    type: 'select' as const,
    options: RETENTION_DAYS,
    emptyLabel: t('settings.keepForever'),
    value: s[name] ?? null,
    display: retentionDisplay(s[name]),
  });

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-title font-semibold tracking-tight">{t('settings.dataTitle')}</h1>
        <p className="text-sm text-fg-muted">{t('settings.dataHint')}</p>
      </div>
      <InlineEditSection
        endpoint="/api/v1/organization"
        canEdit={canManage}
        fields={[
          retention('completedTaskRetentionDays', t('settings.retentionCompletedTasks')),
          retention('archivedRetentionDays', t('settings.retentionArchived')),
          retention('reviewRetentionDays', t('settings.retentionReviewItems')),
        ]}
      />
      {!canManage && <p className="text-xs text-fg-subtle">{t('settings.ownerOnlyHint')}</p>}
      <Link className="text-sm text-link underline-offset-2 hover:underline" href="/settings/archived">
        {t('settings.viewArchivedLink')}
      </Link>
    </div>
  );
}
