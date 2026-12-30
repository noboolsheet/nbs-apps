'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { NAV_COUNTS, NAV_GROUPS, navLabel, type NavCounts, type NavSection } from '@/lib/nav';
import { VisitTracker } from './frequent-links';
import { GlobalSearch } from './global-search';
import { CreateMenu } from './create-menu';
import { UserMenu } from './user-menu';
import { QuickNotes, type QuickNoteRow } from './home/quick-notes';
import { Tooltip } from './ui/tooltip';
import { FavoriteLinks, type FavoriteItem } from './favorites';
import { OPEN_NAV_EVENT, type OpenNavDetail } from './mobile-nav';

/**
 * Navegación principal. Las secciones, sus grupos y sus subpáginas viven en `lib/nav.ts`, que comparte con
 * «Recientes» y con la ruta de navegación. Portafolio está a primer nivel por decisión de la owner (B-5, 2026-09-01).
 *
 * La barra es **fija** (`sticky` + alto de pantalla, owner 2026-12-27): no se va con el scroll de la página. Si su
 * contenido no cabe —notas largas, muchos recientes— hace scroll **la parte de arriba** sola; el avatar va fuera
 * de esa zona, abajo del todo, porque un contenedor con scroll recorta lo que sobresale y su menú (más ancho que la
 * barra) salía cortado.
 *
 * **Fase 2 del plan UI/UX:**
 * - **Grupos** (Mi espacio · Actividad · Recursos · Administración · Configuración) y **subpáginas** que se
 *   despliegan con la flecha. La sección en la que estás se abre sola, así que cualquier subpágina queda a dos clics.
 * - **Contraída a iconos** (64 px), con tooltip. Lo contraído y lo desplegado se recuerda en `localStorage`: es una
 *   preferencia de este navegador, como los recientes.
 * - **Contadores** sólo donde piden una acción y salen baratos (`NAV_COUNTS`): tareas vencidas y capturas por
 *   procesar. Si la sección está plegada, su número sube a la sección.
 *
 * **Fase 11 (responsive):** por debajo de `lg` (1024 px) la barra no ocupa sitio: es un **menú superpuesto** que se
 * abre desde la barra inferior (`MobileNav`) y se cierra con Escape, el fondo, la ✕ o al navegar. Cerrada, es
 * `inert`, así que ni el Tab ni un lector de pantalla entran en ella. Ahí nunca va contraída: la contracción es una
 * preferencia del escritorio.
 */
const DESKTOP_QUERY = '(min-width: 1024px)';
const PREFS_KEY = 'ct.sidebar.v1';
/** `open`: secciones abiertas a mano · `closed`: secciones activas que la owner recogió (2026-12-30). */
type Prefs = { collapsed: boolean; open: string[]; closed: string[] };

function readPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    const p = raw ? (JSON.parse(raw) as Partial<Prefs>) : {};
    return {
      collapsed: p.collapsed === true,
      open: Array.isArray(p.open) ? p.open : [],
      closed: Array.isArray(p.closed) ? p.closed : [],
    };
  } catch {
    return { collapsed: false, open: [], closed: [] };
  }
}

function writePrefs(p: Prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* sin espacio o deshabilitado: es una comodidad */
  }
}

function isActive(href: string, pathname: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

function CountBadge({ n, label }: { n: number; label: string }) {
  if (n <= 0) return null;
  return (
    <span
      title={label}
      aria-label={label}
      className="ml-auto rounded-full bg-danger-soft px-1.5 text-xs font-medium tabular-nums text-danger-soft-fg"
    >
      {n}
    </span>
  );
}

type RowProps = {
  section: NavSection;
  pathname: string;
  collapsed: boolean;
  prefs: Prefs;
  update: (p: Prefs) => void;
  counts: NavCounts | null;
};

function SectionRow({ section, pathname, collapsed, prefs, update, counts }: RowProps) {
  const countOf = (href: string): number => {
    const key = NAV_COUNTS[href];
    return key && counts ? counts[key] : 0;
  };
  const countLabel = (href: string, n: number) => {
    const key = NAV_COUNTS[href];
    return key ? t(`nav.count.${key}` as const, { n }) : '';
  };

  const active = isActive(section.href, pathname);
  const hasChildren = !collapsed && (section.children?.length ?? 0) > 0;
  // La sección activa se abre sola, salvo que la owner la haya recogido; las demás, si las dejó abiertas. Antes la
  // activa no tenía flecha y no había forma de recogerla (owner 2026-12-30).
  const open =
    hasChildren && (active ? !prefs.closed.includes(section.href) : prefs.open.includes(section.href));
  const childCounts = (section.children ?? []).map(countOf).reduce((a, b) => a + b, 0);
  const shown = countOf(section.href) + (open ? 0 : childCounts);
  const label = t(section.key);
  const shownLabel = NAV_COUNTS[section.href]
    ? countLabel(section.href, shown)
    : countLabel(section.children?.find((c) => countOf(c) > 0) ?? '', shown);

  const link = (
    <Link
      href={section.href}
      aria-current={pathname === section.href ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      // `min-h-8`: objetivo táctil de 32 px (WCAG 2.2, 2.5.8 pide 24; fase 11 del plan UI/UX).
      className={`flex min-h-8 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm ${
        collapsed ? 'justify-center' : ''
      } ${active ? 'bg-accent-soft font-medium text-accent-soft-fg' : 'text-fg-muted hover:bg-surface-muted hover:text-fg'}`}
    >
      <section.icon size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
      {!collapsed && <span className="truncate">{label}</span>}
      {!collapsed && <CountBadge n={shown} label={shownLabel} />}
      {collapsed && shown > 0 && (
        <span aria-hidden className="absolute right-1.5 top-1 h-2 w-2 rounded-full bg-danger" />
      )}
    </Link>
  );

  return (
    <li>
      <div className="relative flex items-center">
        {collapsed ? (
          <Tooltip label={shown > 0 ? `${label} · ${shownLabel}` : label} side="right">
            {link}
          </Tooltip>
        ) : (
          link
        )}
        {hasChildren && (
          <button
            type="button"
            aria-expanded={open}
            aria-label={t('nav.toggleChildren', { section: label })}
            onClick={() => {
              const without = (list: string[]) => list.filter((h) => h !== section.href);
              update(
                active
                  ? { ...prefs, closed: open ? [...without(prefs.closed), section.href] : without(prefs.closed) }
                  : { ...prefs, open: open ? without(prefs.open) : [...without(prefs.open), section.href] },
              );
            }}
            className="ml-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-fg-subtle hover:bg-surface-muted hover:text-fg"
          >
            <ChevronRight
              size={14}
              aria-hidden
              className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`}
            />
          </button>
        )}
      </div>
      {open && (
        <ul className="ml-[1.1rem] mt-0.5 flex flex-col gap-0.5 border-l border-line pl-2">
          {section.children!.map((href) => {
            const here = isActive(href, pathname);
            const n = countOf(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={pathname === href ? 'page' : undefined}
                  className={`flex min-h-7 items-center gap-2 rounded-lg px-2 py-1 text-sm ${
                    here
                      ? 'font-medium text-accent-soft-fg'
                      : 'text-fg-muted hover:bg-surface-muted hover:text-fg'
                  }`}
                >
                  <span className="truncate">{navLabel(href)}</span>
                  <CountBadge n={n} label={countLabel(href, n)} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

export function Sidebar({
  user,
  quickNotes,
  counts,
  favorites,
  twentyUrl,
}: {
  user: { name: string; email: string; image?: string | null };
  quickNotes: { notes: QuickNoteRow[]; pending: number } | null;
  counts: NavCounts | null;
  favorites: FavoriteItem[];
  twentyUrl: string | null;
}) {
  const pathname = usePathname();
  const [prefs, setPrefs] = useState<Prefs>({ collapsed: false, open: [], closed: [] });
  useEffect(() => setPrefs(readPrefs()), []);
  const update = (p: Prefs) => {
    setPrefs(p);
    writePrefs(p);
  };
  // En el servidor se supone escritorio; en móvil la barra está fuera de la pantalla y el cambio no se ve.
  const [desktop, setDesktop] = useState(true);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_QUERY);
    const sync = () => {
      setDesktop(mq.matches);
      if (mq.matches) setOverlayOpen(false);
    };
    sync();
    mq.addEventListener('change', sync);
    const onOpen = (e: Event) => {
      restoreRef.current = document.activeElement as HTMLElement | null;
      setOverlayOpen(true);
      const capture = (e as CustomEvent<OpenNavDetail>).detail?.capture;
      // Tras pintarse: «Capturar» va directo al bloc de notas; «Menú», al primer enlace.
      window.setTimeout(() => {
        const target = capture
          ? navRef.current?.querySelector<HTMLElement>('[data-quick-note-input]')
          : navRef.current?.querySelector<HTMLElement>('[data-close-nav]');
        target?.focus();
      }, 50);
    };
    window.addEventListener(OPEN_NAV_EVENT, onOpen);
    return () => {
      mq.removeEventListener('change', sync);
      window.removeEventListener(OPEN_NAV_EVENT, onOpen);
    };
  }, []);
  const closeOverlay = () => {
    setOverlayOpen(false);
    restoreRef.current?.focus?.();
  };
  // Al navegar se cierra: el enlace ya ha hecho su trabajo.
  useEffect(() => setOverlayOpen(false), [pathname]);
  useEffect(() => {
    if (!overlayOpen) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeOverlay();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [overlayOpen]);
  const collapsed = desktop && prefs.collapsed;
  const hidden = !desktop && !overlayOpen;

  return (
    <>
      {overlayOpen && !desktop && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={closeOverlay}
        />
      )}
      <nav
        ref={navRef}
        aria-label={t('nav.main')}
        inert={hidden}
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-72 max-w-[85vw] shrink-0 flex-col border-r border-line bg-surface-sidebar shadow-xl transition-transform motion-reduce:transition-none lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:max-w-none lg:translate-x-0 lg:shadow-none lg:transition-[width] ${
          hidden ? '-translate-x-full' : 'translate-x-0'
        } ${collapsed ? 'lg:w-16' : 'lg:w-60'}`}
      >
        {/* Cabecera FUERA de la zona con scroll: un contenedor con `overflow` recorta lo que sobresale, y el menú
        de «＋ Crear» es más ancho que la barra. */}
        <div
          className={`flex items-center gap-2 px-3 pb-1 pt-5 ${collapsed ? 'flex-col' : 'pl-5'}`}
        >
          <img src="/control-tower-icono.png" alt="" width={22} height={22} className="rounded" />
          {!collapsed && (
            <span className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight">
              {t('login.controlTower')}
            </span>
          )}
          <GlobalSearch />
          <CreateMenu twentyUrl={twentyUrl} />
          {!desktop && (
            <button
              type="button"
              data-close-nav
              onClick={closeOverlay}
              aria-label={t('mobile.closeMenu')}
              className="flex size-9 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-muted hover:text-fg"
            >
              <X size={18} aria-hidden />
            </button>
          )}
        </div>
        <div
          className={`flex min-h-0 flex-1 flex-col gap-1 p-3 ${
            // Contraída sólo hay iconos y cabe sin scroll; sin `overflow` el tooltip puede salir por la derecha.
            collapsed ? '' : 'overflow-y-auto overflow-x-hidden'
          }`}
        >
          {NAV_GROUPS.map((g, i) => (
            <div key={g.key} className={i > 0 ? 'mt-3' : ''}>
              {collapsed ? (
                i > 0 && <hr className="mb-3 border-line" />
              ) : (
                <p className="px-2 pb-1 text-xs font-medium text-fg-subtle">{t(g.key)}</p>
              )}
              <ul className="flex flex-col gap-0.5">
                {g.sections.map((s) => (
                  <SectionRow
                    key={s.href}
                    section={s}
                    pathname={pathname}
                    collapsed={collapsed}
                    prefs={prefs}
                    update={update}
                    counts={counts}
                  />
                ))}
              </ul>
            </div>
          ))}
          {!collapsed && (
            <>
              <FavoriteLinks favorites={favorites} />
              {/* Debajo de los favoritos, el bloc de notas (a mano desde cualquier página). */}
              <hr className="my-2 border-line" />
              {quickNotes && <QuickNotes notes={quickNotes.notes} pending={quickNotes.pending} />}
            </>
          )}
        </div>
        <div
          className={`flex items-center gap-2 p-3 pt-2 ${collapsed ? 'flex-col' : 'justify-between'}`}
        >
          <VisitTracker />
          <UserMenu user={user} showName={!collapsed} />
          {desktop && (
            <Tooltip label={collapsed ? t('nav.expand') : t('nav.collapse')} side="right">
              <button
                type="button"
                onClick={() => update({ ...prefs, collapsed: !collapsed })}
                aria-label={collapsed ? t('nav.expand') : t('nav.collapse')}
                aria-pressed={collapsed}
                className="rounded-lg p-1.5 text-fg-muted hover:bg-surface-muted hover:text-fg"
              >
                {collapsed ? (
                  <PanelLeftOpen size={16} aria-hidden />
                ) : (
                  <PanelLeftClose size={16} aria-hidden />
                )}
              </button>
            </Tooltip>
          )}
        </div>
      </nav>
    </>
  );
}
