import { getDb } from '@ct/db';
import { getOrganization } from '@ct/application';
import { TAX_RESERVE_PCT } from '@ct/domain';
import { getCurrentContext } from '@/lib/auth-context';
import { InlineEditSection } from '@/components/ui/inline-edit';
import { CURRENCIES } from '@/lib/currencies';
import { TIMEZONES } from '@/lib/settings-options';
import { t } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

/**
 * Ajustes › Preferencias (fase 9 UI/UX): cómo calcula y enseña CT las fechas y el dinero. Son de la organización
 * (`organizations.settings`), así que sólo la propietaria las cambia. El % de reserva es el mismo campo que se edita
 * en el Resumen de MariFer (`settings.taxReservePct`).
 */
export default async function SettingsPreferencesPage() {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const org = await getOrganization(getDb(), ctx.org);
  const canManage = ctx.org.role === 'OWNER';

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-title font-semibold tracking-tight">{t('settings.preferencesTitle')}</h1>
        <p className="text-sm text-fg-muted">{t('settings.preferencesHint')}</p>
      </div>
      <InlineEditSection
        endpoint="/api/v1/organization"
        canEdit={canManage}
        fields={[
          { name: 'timezone', label: t('settings.timezone'), type: 'select', options: TIMEZONES, value: org.settings.timezone ?? null },
          { name: 'defaultCurrency', label: t('settings.defaultCurrency'), type: 'select', options: CURRENCIES, value: org.settings.defaultCurrency ?? null },
          {
            name: 'taxReservePct',
            label: t('marifer.reservePct'),
            type: 'number',
            value: org.settings.taxReservePct ?? null,
            display:
              org.settings.taxReservePct != null
                ? `${org.settings.taxReservePct}%`
                : t('marifer.reservePctDefault', { pct: TAX_RESERVE_PCT }),
          },
        ]}
      />
      {!canManage && <p className="text-xs text-fg-subtle">{t('settings.ownerOnlyHint')}</p>}
    </div>
  );
}
