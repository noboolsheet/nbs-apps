'use client';

import { useState, type ReactNode } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * Tabs cliente (doc 7 §23). Recibe paneles ya renderizados (server-friendly como children).
 * `actions` se pinta al final de la MISMA barra de pestañas: para enlaces secundarios que deben quedar a la altura
 * de los filtros, no pegados al título (que es donde va el botón de crear).
 */
export function Tabs({
  tabs,
  actions,
  defaultIndex = 0,
  urlParam,
}: {
  /** `key`: nombre de la pestaña en la URL cuando se usa `urlParam`. */
  tabs: { label: string; content: ReactNode; key?: string }[];
  /**
   * Si se da (p. ej. `tab`), la pestaña abierta se escribe en la URL (`?tab=finanzas`) sin recargar: así se puede
   * enlazar y una recarga no te devuelve a la primera. La página lee el mismo parámetro para `defaultIndex`.
   */
  urlParam?: string;
  actions?: ReactNode;
  /** Pestaña abierta al entrar. Permite enlazar a una vista concreta (p. ej. el aviso de pagos retrasados del Home). */
  defaultIndex?: number;
}) {
  const [active, setActive] = useState(defaultIndex);
  const pathname = usePathname();
  const sp = useSearchParams();
  function select(i: number) {
    setActive(i);
    const key = tabs[i]?.key;
    if (!urlParam || !key) return;
    const q = new URLSearchParams(sp.toString());
    if (i === 0) q.delete(urlParam);
    else q.set(urlParam, key);
    const str = q.toString();
    // `history.replaceState` (Next lo integra con `useSearchParams`): cambiar de pestaña no es navegar, así que ni
    // vuelve a pedir la página al servidor ni llena el historial del navegador.
    window.history.replaceState(null, '', str ? `${pathname}?${str}` : pathname);
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-1 border-b border-line">
        {tabs.map((t, i) => (
          <button
            key={t.label}
            type="button"
            onClick={() => select(i)}
            aria-current={i === active ? 'page' : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              i === active
                ? 'border-fg font-medium'
                : 'border-transparent text-fg-muted hover:text-fg'
            }`}
          >
            {t.label}
          </button>
        ))}
        {actions && <div className="ml-auto flex items-center gap-3 pb-1">{actions}</div>}
      </div>
      <div>{tabs[active]?.content}</div>
    </div>
  );
}
