'use client';

import { useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { breadcrumbs, type Crumb } from '@/lib/nav';
import { t } from '@/lib/i18n';

/**
 * Antepasado que sale de un **dato** y no del mapa de rutas: la colaboración de una tarea o de un entregable. La
 * página lo declara con `<ParentCrumb label href />` y se añade al final de la ruta mientras esa página esté
 * montada. Es lo único que una página puede decir sobre su ruta de navegación.
 */
let parent: Crumb | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
function setParent(c: Crumb | null) {
  parent = c;
  listeners.forEach((l) => l());
}

export function ParentCrumb({ label, href }: Crumb) {
  useEffect(() => {
    setParent({ label, href });
    return () => setParent(null);
  }, [label, href]);
  return null;
}

/**
 * Ruta de navegación encima del título de cada página (plan UI/UX, fase 1; la owner eligió no tener barra superior,
 * así que va en el encabezado de la página). Se monta **una vez** en el shell y sale del mapa de `lib/nav.ts`: una
 * página no tiene que declarar nada (salvo, si lo tiene, su `ParentCrumb`). En una sección del menú no se pinta.
 *
 * Delante va un botón «volver» a la página de arriba (owner 2026-12-30: con un solo nivel, el texto suelto no se
 * entendía como enlace), y el último tramo —el padre directo— va más marcado que el resto.
 */
export function Breadcrumbs() {
  const extra = useSyncExternalStore(subscribe, () => parent, () => null);
  const crumbs = [...breadcrumbs(usePathname()), ...(extra ? [extra] : [])];
  if (crumbs.length === 0) return null;
  const up = crumbs[crumbs.length - 1]!;
  return (
    <nav aria-label={t('nav.breadcrumb')} className="mb-3">
      <ol className="flex flex-wrap items-center gap-1.5 text-sm">
        <li>
          <Link
            href={up.href}
            aria-label={t('nav.backTo', { label: up.label })}
            title={t('nav.backTo', { label: up.label })}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-line-strong bg-surface text-fg-muted hover:bg-surface-muted hover:text-fg"
          >
            <ArrowLeft size={16} aria-hidden />
          </Link>
        </li>
        {crumbs.map((c, i) => (
          <li key={c.href} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight size={14} aria-hidden className="text-fg-subtle" />}
            <Link
              href={c.href}
              className={`rounded px-1 hover:text-fg hover:underline ${
                c === up ? 'font-medium text-fg' : 'text-fg-muted'
              }`}
            >
              {c.label}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
