'use client';

import { useEffect, useRef, useState } from 'react';
import { LogOut, Settings } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { signOut } from '@/lib/auth-client';
import { useTheme, type Theme } from '@/lib/theme';
import { Avatar } from '@/components/ui/avatar';
import { t } from '@/lib/i18n';

/**
 * Menú de usuario (estilo cuenta de Google): un avatar al pie de la barra lateral que despliega, **hacia arriba**, un
 * menú con la identidad, el selector de tema (claro/oscuro/sistema), Ajustes y cerrar sesión. Desde 2026-12-27 el
 * botón era sólo el círculo; desde 2026-12-29, con la barra expandida, lleva el nombre al lado (`showName`).
 */
export function UserMenu({
  user,
  showName = false,
}: {
  user: { name: string; email: string; image?: string | null };
  /** Con la barra expandida, el nombre va al lado de la foto (owner 2026-12-29). Contraída, sólo el círculo. */
  showName?: boolean;
}) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Cerrar al hacer clic fuera o con Escape.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function handleSignOut() {
    setOpen(false);
    await signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <div ref={ref} className={`relative ${showName ? 'min-w-0 flex-1' : ''}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={showName ? undefined : user.name}
        title={user.name}
        className={`transition-colors hover:bg-surface-muted ${
          showName ? 'flex w-full min-w-0 items-center gap-2 rounded-lg p-1 text-left' : 'rounded-full p-0.5'
        }`}
      >
        <Avatar name={user.name} image={user.image} size="md" />
        {showName && <span className="min-w-0 truncate text-sm font-medium text-fg">{user.name}</span>}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-0 z-50 mb-2 w-64 overflow-hidden rounded-lg border border-line bg-surface-overlay shadow-lg"
        >
          {/* Cabecera: identidad */}
          <div className="flex items-center gap-3 border-b border-line-subtle px-3 py-3">
            <Avatar name={user.name} image={user.image} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-fg">{user.name}</p>
              <p className="truncate text-xs text-fg-muted">{user.email}</p>
            </div>
          </div>

          {/* Tema */}
          <div className="border-b border-line-subtle px-3 py-3">
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-fg-subtle">{t('userMenu.theme')}</p>
            <ThemeToggle theme={theme} setTheme={setTheme} />
          </div>

          {/* Acciones */}
          <div className="py-1">
            <Link
              href="/settings"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-sm text-fg hover:bg-surface-muted"
            >
              <Settings size={16} aria-hidden className="text-fg-muted" />
              {t('nav.settings')}
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={handleSignOut}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-danger hover:bg-surface-muted"
            >
              <LogOut size={16} aria-hidden />
              {t('userMenu.signOut')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const THEME_OPTIONS: { value: Theme; label: string }[] = [
  { value: 'light', label: t('userMenu.themeLight') },
  { value: 'dark', label: t('userMenu.themeDark') },
  { value: 'system', label: t('enum.SYSTEM') },
];

export function ThemeToggle({ theme, setTheme }: { theme: Theme; setTheme: (t: Theme) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-md border border-line p-0.5">
      {THEME_OPTIONS.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => setTheme(opt.value)}
          className={`rounded px-2 py-1 text-xs font-medium transition-colors ${
            theme === opt.value ? 'bg-primary text-primary-fg' : 'text-fg-muted hover:bg-surface-muted'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
