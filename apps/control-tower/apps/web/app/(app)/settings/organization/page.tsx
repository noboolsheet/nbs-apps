import Link from 'next/link';
import { getDb } from '@ct/db';
import { getOrganization } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { DescriptionList } from '@/components/ui/description-list';
import { InlineEditSection } from '@/components/ui/inline-edit';
import { t } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

/** Ajustes › Organización (fase 9 UI/UX): nombre e identificador. Las integraciones viven en Sistema. */
export default async function SettingsOrganizationPage() {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const org = await getOrganization(getDb(), ctx.org);
  const canManage = ctx.org.role === 'OWNER';

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-title font-semibold tracking-tight">{t('settings.organization')}</h1>
        <p className="text-sm text-fg-muted">{t('settings.orgHint')}</p>
      </div>
      <InlineEditSection
        endpoint="/api/v1/organization"
        canEdit={canManage}
        fields={[{ name: 'name', label: t('field.name'), type: 'text', value: org.name }]}
      />
      <DescriptionList items={[{ label: t('settings.orgSlug'), value: <code>{org.slug}</code> }]} />
      {!canManage && <p className="text-xs text-fg-subtle">{t('settings.ownerOnlyHint')}</p>}
      <Link className="text-sm text-link underline-offset-2 hover:underline" href="/automation/integrations">
        {t('settings.goToIntegrationsLink')}
      </Link>
    </div>
  );
}
