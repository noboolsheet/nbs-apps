import { AppearanceSettings } from '@/components/settings/appearance';
import { t } from '@/lib/i18n';

/** Ajustes › Apariencia (fase 9 UI/UX): tema y densidad. Son de la persona y del navegador (localStorage). */
export default function SettingsAppearancePage() {
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-title font-semibold tracking-tight">{t('settings.appearanceTitle')}</h1>
        <p className="text-sm text-fg-muted">{t('settings.appearanceHint')}</p>
      </div>
      <AppearanceSettings />
    </div>
  );
}
