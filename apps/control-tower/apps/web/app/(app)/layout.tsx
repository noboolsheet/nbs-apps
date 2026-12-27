import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { getDb } from '@ct/db';
import { getNavCounts, listFavorites, listQuickNotes, twentyWebUrl } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { AppShell } from '@/components/app-shell';

export const dynamic = 'force-dynamic';

/**
 * Layout autenticado: verifica sesión real (defensa en profundidad tras el middleware) y monta el shell. Carga
 * también el **bloc de notas rápidas**, que vive en la barra lateral desde 2026-12-27 (antes estaba en Inicio): así
 * está a mano en cualquier página, y `router.refresh()` tras anotar re-renderiza este layout con la lista nueva.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await getCurrentContext();
  if (!ctx) redirect('/login');
  // Notas y contadores de la barra lateral (fase 2 del plan UI/UX: tareas vencidas y capturas por procesar).
  // Y los favoritos de la persona (M51): los usan la barra lateral y la estrella de cada página.
  // La dirección de Twenty, para el «Abrir Twenty» de «＋ Crear».
  const [quickNotes, navCounts, favorites, twentyUrl] = ctx.org
    ? await Promise.all([
        listQuickNotes(getDb(), ctx.org),
        getNavCounts(getDb(), ctx.org),
        listFavorites(getDb(), ctx.org),
        twentyWebUrl(getDb(), ctx.org),
      ])
    : [null, null, [], null];
  return (
    <AppShell
      user={ctx.user}
      quickNotes={quickNotes}
      navCounts={navCounts}
      twentyUrl={twentyUrl}
      favorites={favorites.map((f) => ({ id: f.id, path: f.path, label: f.label }))}
    >
      {children}
    </AppShell>
  );
}
