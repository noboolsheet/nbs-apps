'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Briefcase,
  Building2,
  Clock,
  FileText,
  FolderKanban,
  GalleryVerticalEnd,
  GraduationCap,
  ListChecks,
  Package,
  Plus,
  Scale,
  Search,
  Server,
  Sparkles,
  Target,
  User,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { PROVIDER_LABEL } from '@ct/domain';
import { t, type MessageKey } from '@/lib/i18n';
import { enumLabel } from '@/lib/labels';
import { readFrequent, topFrequent } from '@/lib/frequent';
import { sectionOf, staticTitle } from '@/lib/nav';
import { highlight, matchActions, paletteActions, type PaletteAction } from '@/lib/palette';

interface Hit {
  type: string;
  id: string;
  title: string | null;
  href: string;
  meta?: {
    kind: string | null;
    status: string | null;
    version: string | null;
    provider: string | null;
  };
}
interface Group {
  type: string;
  label: string;
  items: Hit[];
}

/** Acciones de crear que se ofrecen con la paleta vacía, en este orden. */
const QUICK_CREATE = ['task', 'project', 'payment', 'invoice'];

/** Evento para abrir la paleta desde fuera (el atajo `/`). */
export const OPEN_SEARCH_EVENT = 'ct:open-search';

const TYPE_ICON: Record<string, LucideIcon> = {
  client: Building2,
  contact: User,
  opportunity: Target,
  project: FolderKanban,
  task: ListChecks,
  decision: Scale,
  knowledge: BookOpen,
  asset: Package,
  service: Briefcase,
  capability: Sparkles,
  portfolio: GalleryVerticalEnd,
  review_item: Bookmark,
  learning_item: GraduationCap,
  resource: Server,
  payment: Wallet,
  document: FileText,
};

/**
 * Línea de contexto bajo el título: subtipo · estado · versión · origen («Plantilla · Activo · v2 · GitHub»). Con ella
 * se distinguen dos registros que se llaman igual (F-44: dos reutilizables «alondra» sin nada más).
 */
function hitContext(it: Hit): string {
  const m = it.meta;
  if (!m) return '';
  return [
    m.kind ? enumLabel(m.kind) : null,
    m.status ? enumLabel(m.status) : null,
    m.version ? t('search.version', { v: m.version }) : null,
    m.provider ? (PROVIDER_LABEL[m.provider] ?? m.provider) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Nombre visible del grupo. El texto de interfaz vive en el diccionario, no en la capa de aplicación: `g.label`
 * queda sólo como red de seguridad por si algún día se añade un tipo al buscador y se olvida su clave aquí.
 */
function groupLabel(type: string, fallback: string): string {
  const key = `search.type.${type}` as MessageKey;
  const label = t(key);
  return label === key ? fallback : label;
}

/** Una opción de la lista: lo que se pinta y adónde lleva. */
type Option = {
  id: string;
  section: string;
  icon: LucideIcon;
  title: string;
  context?: string;
  /** Destino. `null` = acción de crear, que abre el panel sobre la página actual. */
  href: string | null;
  entity?: string;
};

function Marked({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlight(text, query).map((p, i) =>
        p.match ? (
          <mark key={i} className="rounded-sm bg-accent-soft px-0 text-accent-soft-fg">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/**
 * Paleta ⌘K (doc 7 §3; plan UI/UX, fase 2). Busca en todo y además **hace cosas**:
 * - **vacía**, enseña los recientes de este navegador y las acciones más a mano;
 * - **escribiendo**, añade a los resultados las acciones que encajan («Ir a Clientes», «Registrar factura»);
 * - cada resultado lleva el **icono de su tipo**, su **línea de contexto** y la **coincidencia resaltada**;
 * - se maneja entera con teclado: ↑↓ mueve, Enter abre, **⌘Enter abre en otra pestaña**, Esc cierra. Es un
 *   `combobox` con `aria-activedescendant`, así que el foco no sale nunca del campo;
 * - los resultados se pueden **filtrar por tipo y por origen** (Twenty, Notion, GitHub, Control Tower).
 */
export function GlobalSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  // Sólo pinta la respuesta de la ÚLTIMA búsqueda: «ac» puede llegar después que «acme» (o tras cerrar).
  const searchSeq = useRef(0);
  const actions = useMemo(() => paletteActions(), []);

  // ⌘K / Ctrl+K abre y cierra; el atajo `/` (lib/shortcuts) la abre con un evento.
  useEffect(() => {
    function onKey(e: globalThis.KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) {
      restoreFocusRef.current = (document.activeElement as HTMLElement | null) ?? null;
      const id = setTimeout(() => inputRef.current?.focus(), 0);
      return () => clearTimeout(id);
    }
    searchSeq.current++; // una respuesta que llegue tras cerrar ya no rellena la lista
    setQ('');
    setGroups([]);
    setTypeFilter(null);
    setSourceFilter(null);
    restoreFocusRef.current?.focus?.(); // restaura el foco al cerrar
    return undefined;
  }, [open]);

  const runSearch = useCallback(async (query: string) => {
    const seq = ++searchSeq.current;
    if (query.trim().length === 0) {
      setGroups([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/search?q=${encodeURIComponent(query)}`);
      const json = (await res.json().catch(() => ({}))) as { data?: { groups: Group[] } };
      if (seq === searchSeq.current) setGroups(json.data?.groups ?? []);
    } finally {
      if (seq === searchSeq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => void runSearch(q), 200);
    return () => clearTimeout(id);
  }, [q, runSearch]);

  // Tipos y orígenes presentes en los resultados: los filtros sólo ofrecen lo que hay.
  const types = groups.map((g) => g.type);
  const sources = [
    ...new Set(groups.flatMap((g) => g.items.map((i) => i.meta?.provider ?? 'NATIVE'))),
  ];

  const options: Option[] = useMemo(() => {
    const actionOption = (a: PaletteAction): Option => ({
      id: a.id,
      section: t('palette.actions'),
      icon: a.kind === 'create' ? Plus : ArrowRight,
      title: a.label,
      href: a.kind === 'go' ? a.href : null,
      entity: a.kind === 'create' ? a.entity : undefined,
    });
    if (!q.trim()) {
      const recent: Option[] = topFrequent(readFrequent(), Date.now(), 5).map((e) => {
        const section = sectionOf(e.path);
        return {
          id: `recent:${e.path}`,
          section: t('palette.recent'),
          icon: Clock,
          title: staticTitle(e.path) ?? e.label,
          context: section ? t(section.key) : undefined,
          href: e.path,
        };
      });
      // Lo que más se crea en el día a día, no el orden del menú (que empezaba por «Nueva área estratégica»).
      const quick = QUICK_CREATE.flatMap((e) => actions.filter((a) => a.id === `create:${e}`)).map(
        actionOption,
      );
      return [...recent, ...quick];
    }
    const hits: Option[] = groups
      .filter((g) => !typeFilter || g.type === typeFilter)
      .flatMap((g) =>
        g.items
          .filter((it) => !sourceFilter || (it.meta?.provider ?? 'NATIVE') === sourceFilter)
          .map((it) => ({
            id: `${it.type}:${it.id}`,
            section: groupLabel(g.type, g.label),
            icon: TYPE_ICON[g.type] ?? Search,
            title: it.title ?? t('common.untitled'),
            context: hitContext(it),
            href: it.href,
          })),
      );
    const acts = typeFilter || sourceFilter ? [] : matchActions(actions, q).map(actionOption);
    return [...hits, ...acts];
  }, [q, groups, typeFilter, sourceFilter, actions]);

  useEffect(() => setActive(0), [q, typeFilter, sourceFilter, groups]);

  function choose(o: Option, newTab = false) {
    if (o.href && newTab) {
      window.open(o.href, '_blank', 'noopener');
      return;
    }
    setOpen(false);
    if (o.href) {
      router.push(o.href);
    } else if (o.entity) {
      // Crear: el mismo panel que «＋ Crear», sobre la página en la que estás.
      const params = new URLSearchParams(search.toString());
      params.set('rec', `${o.entity}:new`);
      params.delete('in');
      params.delete('set');
      router.push(`${pathname}?${params.toString()}`, { scroll: false });
    }
  }

  // Trampa de foco: el Tab no sale del diálogo (campo y botones de filtro). Escape cierra desde cualquier sitio.
  const panelRef = useRef<HTMLDivElement>(null);
  function trapTab(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key !== 'Tab' || !panelRef.current) return;
    const f = [...panelRef.current.querySelectorAll<HTMLElement>('input, button:not([disabled])')];
    if (f.length === 0) return;
    const first = f[0]!;
    const last = f[f.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (options.length === 0) return;
      const d = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + d + options.length) % options.length);
    } else if (e.key === 'Enter') {
      const o = options[active];
      if (!o) return;
      e.preventDefault();
      choose(o, e.metaKey || e.ctrlKey);
    }
  }

  // Que la opción activa se vea al moverse con las flechas.
  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, listId]);

  const chip = (on: boolean) =>
    `rounded-full border px-2 py-0.5 text-xs ${on ? 'border-primary bg-accent-soft text-accent-soft-fg' : 'border-line text-fg-muted hover:bg-surface-muted'}`;

  return (
    <>
      {/* Lupa junto al nombre de la app (owner 2026-12-27). El atajo se anuncia en el tooltip. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('search.trigger')}
        title={`${t('search.trigger')} (${t('search.shortcut')})`}
        className="rounded-lg p-1.5 text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
      >
        <Search size={16} aria-hidden />
      </button>

      {/* Al `body` con un portal: la barra lateral lleva un `translate` (menú móvil, fase 11) y un `fixed` dentro de
          ella se coloca respecto a la barra, no a la ventana: la búsqueda salía en el lateral (owner 2026-12-30). */}
      {open &&
        createPortal(
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-24"
          onClick={() => setOpen(false)}
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('search.dialogLabel')}
            onKeyDown={trapTab}
            className="flex w-full max-w-xl flex-col overflow-hidden rounded-xl border border-line bg-surface-overlay shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* El foco del campo se ve en la línea de abajo, que pasa a índigo: el anillo global quedaba recortado
                por el borde redondeado del diálogo. */}
            <div className="flex items-center gap-2 border-b-2 border-line px-4 focus-within:border-primary">
              <Search size={16} aria-hidden className="shrink-0 text-fg-subtle" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={onKeyDown}
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={options[active] ? `${listId}-${active}` : undefined}
                placeholder={t('search.placeholder')}
                // Barra del diálogo: a propósito NO usa `fieldCls`. Su foco visible es la línea índigo del contenedor.
                className="w-full bg-transparent py-3 text-sm focus-visible:outline-none"
              />
            </div>

            {q.trim() && (types.length > 1 || sources.length > 1) && (
              <div className="flex flex-col gap-1.5 border-b border-line px-4 py-2">
                {types.length > 1 && (
                  <div
                    role="group"
                    aria-label={t('palette.filterType')}
                    className="flex flex-wrap gap-1"
                  >
                    <button
                      type="button"
                      className={chip(!typeFilter)}
                      aria-pressed={!typeFilter}
                      onClick={() => setTypeFilter(null)}
                    >
                      {t('palette.filterAll')}
                    </button>
                    {groups.map((g) => (
                      <button
                        key={g.type}
                        type="button"
                        className={chip(typeFilter === g.type)}
                        aria-pressed={typeFilter === g.type}
                        onClick={() => setTypeFilter(typeFilter === g.type ? null : g.type)}
                      >
                        {groupLabel(g.type, g.label)}
                      </button>
                    ))}
                  </div>
                )}
                {sources.length > 1 && (
                  <div
                    role="group"
                    aria-label={t('palette.filterSource')}
                    className="flex flex-wrap gap-1"
                  >
                    <button
                      type="button"
                      className={chip(!sourceFilter)}
                      aria-pressed={!sourceFilter}
                      onClick={() => setSourceFilter(null)}
                    >
                      {t('palette.filterAll')}
                    </button>
                    {sources.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={chip(sourceFilter === s)}
                        aria-pressed={sourceFilter === s}
                        onClick={() => setSourceFilter(sourceFilter === s ? null : s)}
                      >
                        {s === 'NATIVE' ? t('palette.sourceNative') : (PROVIDER_LABEL[s] ?? s)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div
              id={listId}
              role="listbox"
              aria-label={t('search.dialogLabel')}
              className="max-h-96 overflow-y-auto p-2"
            >
              {loading && (
                <p className="px-2 py-3 text-sm text-fg-muted">{t('search.searching')}</p>
              )}
              {!loading && q.trim() && options.length === 0 && (
                <p className="px-2 py-3 text-sm text-fg-muted">{t('search.noResults', { q })}</p>
              )}
              {options.map((o, i) => (
                <div key={o.id}>
                  {o.section !== options[i - 1]?.section && (
                    <div
                      role="presentation"
                      className="px-2 pb-1 pt-2 text-xs font-medium text-fg-subtle first:pt-0"
                    >
                      {o.section}
                    </div>
                  )}
                  <div
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => choose(o, e.metaKey || e.ctrlKey)}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm ${
                      i === active ? 'bg-surface-muted' : ''
                    }`}
                  >
                    <o.icon size={16} aria-hidden className="shrink-0 text-fg-subtle" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">
                        <Marked text={o.title} query={q} />
                      </span>
                      {o.context && (
                        <span className="block truncate text-xs text-fg-subtle">{o.context}</span>
                      )}
                    </span>
                    {i === active && (
                      <ArrowRight size={14} aria-hidden className="shrink-0 text-fg-subtle" />
                    )}
                  </div>
                </div>
              ))}
            </div>
            <p className="border-t border-line px-4 py-2 text-xs text-fg-subtle">
              {t('palette.hint')}
            </p>
          </div>
        </div>,
          document.body,
        )}
    </>
  );
}
