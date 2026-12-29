'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarDays, Home, ListTodo, Menu, PenLine, Search } from 'lucide-react';
import { t } from '@/lib/i18n';
import { OPEN_SEARCH_EVENT } from './global-search';

/** Abre la barra lateral superpuesta (por debajo de `lg`). `capture: true` la abre en el bloc de notas. */
export const OPEN_NAV_EVENT = 'ct:open-nav';
export type OpenNavDetail = { capture?: boolean };

export function openNav(detail: OpenNavDetail = {}) {
  window.dispatchEvent(new CustomEvent<OpenNavDetail>(OPEN_NAV_EVENT, { detail }));
}

/**
 * Barra inferior de móvil y tablet (fase 11 del plan UI/UX, §18 del análisis): las cinco cosas que se usan fuera
 * del escritorio —Inicio, Agenda, Tareas, Capturar y Buscar— y «Menú», que abre la barra lateral superpuesta.
 * No hay barra superior tampoco aquí (owner 2026-12-27): el menú se abre desde abajo, donde llega el pulgar.
 * Desde `lg` (1024 px) no se pinta: la barra lateral está siempre a la vista.
 */
export function MobileNav() {
  const pathname = usePathname();
  const item =
    'flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px]';
  const tone = (on: boolean) => (on ? 'font-medium text-accent-soft-fg' : 'text-fg-muted');
  const links = [
    { href: '/', label: t('nav.home'), icon: Home, on: pathname === '/' },
    {
      href: '/calendar?view=agenda',
      label: t('mobile.agenda'),
      icon: CalendarDays,
      on: pathname === '/calendar',
    },
    { href: '/tasks', label: t('nav.tasks'), icon: ListTodo, on: pathname.startsWith('/tasks') },
  ];
  return (
    <nav
      aria-label={t('mobile.nav')}
      className="fixed inset-x-0 bottom-0 z-30 flex gap-1 border-t border-line bg-surface-sidebar px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-1 lg:hidden"
    >
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={l.on ? 'page' : undefined}
          className={`${item} ${tone(l.on)}`}
        >
          <l.icon size={20} strokeWidth={1.75} aria-hidden />
          {l.label}
        </Link>
      ))}
      <button
        type="button"
        className={`${item} ${tone(false)}`}
        onClick={() => openNav({ capture: true })}
      >
        <PenLine size={20} strokeWidth={1.75} aria-hidden />
        {t('mobile.capture')}
      </button>
      <button
        type="button"
        className={`${item} ${tone(false)}`}
        onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))}
      >
        <Search size={20} strokeWidth={1.75} aria-hidden />
        {t('mobile.search')}
      </button>
      <button type="button" className={`${item} ${tone(false)}`} onClick={() => openNav()}>
        <Menu size={20} strokeWidth={1.75} aria-hidden />
        {t('mobile.menu')}
      </button>
    </nav>
  );
}
