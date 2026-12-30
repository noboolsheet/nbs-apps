import { Suspense, type ReactNode } from 'react';
import { Sidebar } from './sidebar';
import { RecordPanel } from './ui/record-panel';
import { AutomationPanel } from './automation/automation-panel';
import { Breadcrumbs } from './ui/breadcrumbs';
import { ConfirmHost } from './ui/confirm-dialog';
import { ToastHost } from './ui/toast';
import { Shortcuts } from './shortcuts';
import { MobileNav } from './mobile-nav';
import type { QuickNoteRow } from './home/quick-notes';
import type { NavCounts } from '@/lib/nav';
import { FavoriteToggle, type FavoriteItem } from './favorites';

/**
 * AppShell (doc 7 §2): barra lateral **fija** + área de contenido. Ya no hay cabecera: la búsqueda es la lupa junto
 * al nombre de la app y el perfil es el avatar del pie de la barra (owner 2026-12-27).
 */
export function AppShell({
  user,
  quickNotes,
  navCounts,
  favorites,
  twentyUrl,
  children,
}: {
  user: { name: string; email: string; image?: string | null };
  quickNotes: { notes: QuickNoteRow[]; pending: number } | null;
  navCounts: NavCounts | null;
  favorites: FavoriteItem[];
  twentyUrl: string | null;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen">
      <Sidebar user={user} quickNotes={quickNotes} counts={navCounts} favorites={favorites} twentyUrl={twentyUrl} />
      {/* Por debajo de `lg` la barra lateral es superpuesta y deja el ancho entero; el `pb` deja sitio a la barra
          inferior (fase 11 del plan UI/UX). */}
      <main className="min-w-0 flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:pb-6">
        {/* Ruta de navegación (fase 1 del plan UI/UX), que sale del mapa de `lib/nav.ts`, y la estrella de favoritos
            (fase 2). Ninguna página declara ninguna de las dos. */}
        <div className="flex min-h-8 items-start justify-between gap-2">
          <Breadcrumbs />
          <div className="ml-auto">
            <FavoriteToggle favorites={favorites} />
          </div>
        </div>
        {children}
      </main>
      {/* Panel lateral global (crear/editar metadatos), controlado por ?rec=<entidad>:<id|new>. */}
      <Suspense fallback={null}>
        <RecordPanel />
      </Suspense>
      {/* Panel lateral de automatizaciones (solo lectura + acciones), controlado por ?auto=<key>. */}
      <Suspense fallback={null}>
        <AutomationPanel />
      </Suspense>
      {/* Confirmaciones y avisos: una sola instancia para toda la app (`confirmDialog()` y `toast()`). */}
      <ConfirmHost />
      <ToastHost />
      <Shortcuts />
      <MobileNav />
    </div>
  );
}
