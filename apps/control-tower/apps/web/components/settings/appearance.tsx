'use client';

import { useEffect, useState } from 'react';
import { useTheme } from '@/lib/theme';
import { ThemeToggle } from '@/components/user-menu';
import { t } from '@/lib/i18n';
import type { Density } from '@/lib/table-view';

/** Misma clave que lee `DataTable` como densidad por defecto. */
const DENSITY_KEY = 'ct.table.density';

/**
 * Tema y densidad (fase 9 UI/UX). El tema es el mismo control que el menú de usuario; la densidad es la que usan las
 * tablas mientras no se cambie en su propia barra.
 */
export function AppearanceSettings() {
  const { theme, setTheme } = useTheme();
  const [density, setDensity] = useState<Density>('comfortable');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DENSITY_KEY);
      if (raw && JSON.parse(raw) === 'compact') setDensity('compact');
    } catch {
      /* localStorage no disponible */
    }
  }, []);

  function chooseDensity(d: Density) {
    setDensity(d);
    try {
      localStorage.setItem(DENSITY_KEY, JSON.stringify(d));
    } catch {
      /* localStorage no disponible */
    }
  }

  const options: { value: Density; label: string }[] = [
    { value: 'comfortable', label: t('table.densityComfortable') },
    { value: 'compact', label: t('table.densityCompact') },
  ];

  return (
    <div className="flex flex-col gap-6">
      <section className="flex max-w-xs flex-col gap-2">
        <h2 className="text-sm font-semibold">{t('settings.theme')}</h2>
        <ThemeToggle theme={theme} setTheme={setTheme} />
      </section>
      <section className="flex max-w-xs flex-col gap-2">
        <h2 className="text-sm font-semibold">{t('settings.density')}</h2>
        <div role="radiogroup" aria-label={t('settings.density')} className="grid grid-cols-2 gap-1 rounded-md border border-line p-0.5">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={density === o.value}
              onClick={() => chooseDensity(o.value)}
              className={`rounded px-2 py-1 text-xs font-medium transition-colors ${
                density === o.value ? 'bg-primary text-primary-fg' : 'text-fg-muted hover:bg-surface-muted'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-fg-subtle">{t('settings.densityHint')}</p>
      </section>
    </div>
  );
}
