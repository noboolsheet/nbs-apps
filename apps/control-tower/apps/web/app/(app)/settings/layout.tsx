import type { ReactNode } from 'react';
import { SettingsTabs } from '@/components/settings/settings-tabs';
import { NAV_SECTIONS, navLabel } from '@/lib/nav';
import { t } from '@/lib/i18n';

/**
 * Ajustes en subpáginas (fase 9 UI/UX). Las pestañas salen de los `children` de la sección en `lib/nav.ts`, la misma
 * lista que pinta la barra lateral: una subpágina nueva aparece en los dos sitios sin tocar nada más.
 */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  const section = NAV_SECTIONS.find((s) => s.href === '/settings');
  const tabs = [
    { href: '/settings', label: t('settings.profileTitle') },
    ...(section?.children ?? []).map((href) => ({ href, label: navLabel(href) ?? href })),
  ];
  return (
    <div className="flex flex-col gap-6">
      <SettingsTabs tabs={tabs} />
      {children}
    </div>
  );
}
