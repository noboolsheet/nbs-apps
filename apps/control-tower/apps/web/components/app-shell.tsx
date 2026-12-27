import { Suspense, type ReactNode } from 'react';
import { Sidebar } from './sidebar';
import { RecordPanel } from './ui/record-panel';
import { AutomationPanel } from './automation/automation-panel';
import type { QuickNoteRow } from './home/quick-notes';

/**
 * AppShell (doc 7 §2): barra lateral **fija** + área de contenido. Ya no hay cabecera: la búsqueda es la lupa junto
 * al nombre de la app y el perfil es el avatar del pie de la barra (owner 2026-12-27).
 */
export function AppShell({
  user,
  quickNotes,
  children,
}: {
  user: { name: string; email: string; image?: string | null };
  quickNotes: QuickNoteRow[] | null;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen">
      <Sidebar user={user} quickNotes={quickNotes} />
      <main className="min-w-0 flex-1 p-6">{children}</main>
      {/* Panel lateral global (crear/editar metadatos), controlado por ?rec=<entidad>:<id|new>. */}
      <Suspense fallback={null}>
        <RecordPanel />
      </Suspense>
      {/* Panel lateral de automatizaciones (solo lectura + acciones), controlado por ?auto=<key>. */}
      <Suspense fallback={null}>
        <AutomationPanel />
      </Suspense>
    </div>
  );
}
