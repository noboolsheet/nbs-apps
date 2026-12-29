import { getDb } from '@ct/db';
import { getOrganization } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { DescriptionList } from '@/components/ui/description-list';
import { InlineEditSection } from '@/components/ui/inline-edit';
import { ProfilePhoto } from '@/components/settings/profile-photo';
import { enumLabel } from '@/lib/labels';
import { t } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

/**
 * Ajustes › Perfil (fase 9 UI/UX: Ajustes en subpáginas; el resto cuelga de `settings/layout.tsx`). Sólo el NOMBRE
 * es editable: el email es la credencial de acceso y cambiarlo pide su propio flujo con verificación (E-9).
 */
export default async function SettingsProfilePage() {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const org = await getOrganization(getDb(), ctx.org);

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <h1 className="text-title font-semibold tracking-tight">{t('settings.profileTitle')}</h1>
      <ProfilePhoto user={{ name: ctx.user.name, image: ctx.user.image }} />
      <InlineEditSection
        endpoint="/api/v1/profile"
        fields={[
          { name: 'name', label: t('field.name'), type: 'text', value: ctx.user.name },
          {
            name: 'email',
            label: t('field.email'),
            type: 'text',
            value: ctx.user.email,
            readOnly: true,
            readOnlyHint: t('settings.emailReadOnly'),
          },
        ]}
      />
      <DescriptionList
        items={[
          { label: t('settings.roleInOrg'), value: enumLabel(ctx.org.role) },
          { label: t('settings.organization'), value: org.name },
        ]}
      />
    </div>
  );
}
