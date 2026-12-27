'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, Star, X } from 'lucide-react';
import { deleteJson, postJson } from '@/lib/client';
import { t } from '@/lib/i18n';
import { staticTitle } from '@/lib/nav';
import { toast } from './ui/toast';

/**
 * **Favoritos** (M51, plan UI/UX fase 2): las páginas que la persona fija para tenerlas a un clic. A diferencia de
 * los Recientes, que se aprenden solos en este navegador, éstos son una decisión suya y viven en la base.
 *
 * El layout los carga y los pasa por el shell; tras fijar, quitar o mover se hace `router.refresh()` y llegan de
 * nuevo. Así la estrella y la lista no pueden decir cosas distintas.
 */
export type FavoriteItem = { id: string; path: string; label: string };

/** Nombre con el que se fija una página: el fijo del mapa de navegación o, en una ficha, su `<h1>`. */
function pageLabel(path: string): string {
  return staticTitle(path) ?? document.querySelector('main h1')?.textContent?.trim() ?? path;
}

export function FavoriteToggle({ favorites }: { favorites: FavoriteItem[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const current = favorites.find((f) => f.path === pathname);

  async function toggle() {
    setBusy(true);
    const res = current
      ? await deleteJson(`/api/v1/favorites/${current.id}`)
      : await postJson('/api/v1/favorites', { path: pathname, label: pageLabel(pathname) });
    setBusy(false);
    if (res.error) {
      toast({ message: res.error.message, tone: 'error' });
      return;
    }
    router.refresh();
  }

  const label = current ? t('favorites.remove') : t('favorites.add');
  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={busy}
      aria-pressed={Boolean(current)}
      aria-label={label}
      title={label}
      className="rounded-lg p-1.5 text-fg-muted hover:bg-surface-muted hover:text-fg disabled:opacity-50"
    >
      <Star size={16} aria-hidden className={current ? 'fill-warning text-warning' : ''} />
    </button>
  );
}

export function FavoriteLinks({ favorites }: { favorites: FavoriteItem[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (favorites.length === 0) return null;

  async function act(fn: () => Promise<{ error?: { message: string } | null }>) {
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (res.error) toast({ message: res.error.message, tone: 'error' });
    router.refresh();
  }

  function move(i: number, delta: number) {
    const ids = favorites.map((f) => f.id);
    const [moved] = ids.splice(i, 1);
    ids.splice(i + delta, 0, moved!);
    void act(() => postJson('/api/v1/favorites/order', { ids }));
  }

  const ctl =
    'rounded p-0.5 text-fg-subtle hover:bg-surface-muted hover:text-fg disabled:opacity-40';
  return (
    <section aria-labelledby="favorites-title" className="mt-2">
      <h2 id="favorites-title" className="px-2 pb-1 text-xs font-medium text-fg-subtle">
        {t('favorites.title')}
      </h2>
      <ul className="flex flex-col gap-0.5">
        {favorites.map((f, i) => (
          <li key={f.id} className="group flex items-center gap-1">
            <Link
              href={f.path}
              aria-current={pathname === f.path ? 'page' : undefined}
              title={f.label}
              className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-surface-muted hover:text-fg ${
                pathname === f.path ? 'font-medium text-fg' : 'text-fg-muted'
              }`}
            >
              <Star size={12} aria-hidden className="shrink-0 fill-warning text-warning" />
              <span className="truncate">{f.label}</span>
            </Link>
            {/* Mover y quitar: a la vista al pasar el ratón o al llegar con el teclado. */}
            <span className="flex opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
              <button
                type="button"
                className={ctl}
                disabled={busy || i === 0}
                onClick={() => move(i, -1)}
                aria-label={t('favorites.moveUp', { name: f.label })}
              >
                <ArrowUp size={12} aria-hidden />
              </button>
              <button
                type="button"
                className={ctl}
                disabled={busy || i === favorites.length - 1}
                onClick={() => move(i, 1)}
                aria-label={t('favorites.moveDown', { name: f.label })}
              >
                <ArrowDown size={12} aria-hidden />
              </button>
              <button
                type="button"
                className={ctl}
                disabled={busy}
                onClick={() => void act(() => deleteJson(`/api/v1/favorites/${f.id}`))}
                aria-label={t('favorites.removeNamed', { name: f.label })}
              >
                <X size={12} aria-hidden />
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
