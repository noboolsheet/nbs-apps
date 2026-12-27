'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { t } from '@/lib/i18n';
import { NAV_SECTIONS } from '@/lib/nav';
import { FrequentLinks } from './frequent-links';
import { GlobalSearch } from './global-search';
import { UserMenu } from './user-menu';
import { QuickNotes, type QuickNoteRow } from './home/quick-notes';

/**
 * Navegación principal: Inicio · Negocio · CRM · Proyectos · Conocimiento · **Portafolio** · Sistema (ruta `/automation`) ·
 * Ajustes. La IA original (doc 6) congelaba 7 ítems y dejaba Portfolio dentro de Conocimiento; **el owner
 * decidió (2026-09-01, B-5) sacarlo a primer nivel** porque es un catálogo con vida propia, no material de
 * consulta. Es la única desviación de la nav congelada y está registrada en FINDINGS (B-5). Las secciones viven en
 * `lib/nav.ts`, que comparte con «Más usados».
 */
/**
 * La barra es **fija** (`sticky` + alto de pantalla, owner 2026-12-27): no se va con el scroll de la página. Si su
 * contenido no cabe —notas largas, muchos «más usados»— hace scroll **la parte de arriba** sola; el avatar va fuera
 * de esa zona, abajo del todo, porque un contenedor con scroll recorta lo que sobresale y su menú (más ancho que la
 * barra) salía cortado.
 */
export function Sidebar({
  user,
  quickNotes,
}: {
  user: { name: string; email: string; image?: string | null };
  quickNotes: QuickNoteRow[] | null;
}) {
  const pathname = usePathname();
  return (
    <nav className="sticky top-0 flex h-screen w-56 shrink-0 flex-col border-r border-line bg-surface-sidebar">
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3">
        <div className="flex items-center gap-2 py-2 pl-2 text-sm font-semibold tracking-tight">
          <img src="/control-tower-icono.png" alt="" width={22} height={22} className="rounded" />
          <span className="min-w-0 flex-1 truncate">{t('login.controlTower')}</span>
          <GlobalSearch />
        </div>
        {NAV_SECTIONS.map((item) => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm ${
                active ? 'bg-accent-soft font-medium text-accent-soft-fg' : 'text-fg-muted hover:bg-surface-muted hover:text-fg'
              }`}
            >
              <item.icon size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
              {t(item.key)}
            </Link>
          );
        })}
        {/* Fin de las secciones principales. Debajo, el bloc de notas (a mano desde cualquier página) y los más usados. */}
        <hr className="my-2 border-line" />
        {quickNotes && <QuickNotes notes={quickNotes} />}
        {/* Aprendido del uso: accesos directos a las páginas profundas que más visitas. */}
        <FrequentLinks />
      </div>
      <div className="p-3 pt-2">
        <UserMenu user={user} />
      </div>
    </nav>
  );
}
