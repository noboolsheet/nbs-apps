import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { getDb } from '@ct/db';
import { listQuickNotes } from '@ct/application';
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
  const quickNotes = ctx.org ? await listQuickNotes(getDb(), ctx.org) : null;
  return (
    <AppShell user={ctx.user} quickNotes={quickNotes}>
      {children}
    </AppShell>
  );
}
