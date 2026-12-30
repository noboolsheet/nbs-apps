'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Folder, FolderOpen } from 'lucide-react';
import { folderAncestors, visibleFolders, type FolderNode } from '@/lib/knowledge-views';
import { t } from '@/lib/i18n';

/**
 * Carpetas de Documentos con las que tienen subcarpetas **desplegables** (owner 2026-12-30). Nacen recogidas salvo
 * el camino hasta la carpeta abierta. El estado es de la vista (no se guarda): al cambiar de carpeta se recalcula.
 */
export function FolderTree({
  folders,
  hrefs,
  active,
}: {
  folders: FolderNode[];
  /** Enlace de cada carpeta, por ruta (lo arma el servidor, que conoce el resto de la query). */
  hrefs: Record<string, string>;
  /** Carpeta abierta (`?folder=`), o `null`. */
  active: string | null;
}) {
  const [expanded, setExpanded] = useState(() => new Set(folderAncestors(active)));
  const { visible, parents } = visibleFolders(folders, expanded);
  const toggle = (path: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  return (
    <>
      {visible.map((f) => {
        const isActive = active === f.path;
        const isParent = parents.has(f.path);
        const isOpen = expanded.has(f.path);
        const Icon = isActive || (isParent && isOpen) ? FolderOpen : Folder;
        return (
          <div key={f.path} className="flex items-center" style={{ paddingLeft: `${f.depth * 0.75}rem` }}>
            {isParent ? (
              <button
                type="button"
                onClick={() => toggle(f.path)}
                aria-expanded={isOpen}
                aria-label={t(isOpen ? 'documents.collapseFolder' : 'documents.expandFolder', { name: f.name })}
                className="flex size-6 shrink-0 items-center justify-center rounded text-fg-subtle hover:bg-surface-muted hover:text-fg"
              >
                <ChevronRight
                  size={14}
                  aria-hidden
                  className={`transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-90' : ''}`}
                />
              </button>
            ) : (
              <span aria-hidden className="size-6 shrink-0" />
            )}
            <Link
              href={hrefs[f.path] ?? '#'}
              title={f.name}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-w-0 flex-1 items-center gap-1.5 rounded-md py-1 pl-1 pr-2 ${
                isActive ? 'bg-surface-muted font-medium text-fg' : 'text-fg-muted hover:bg-surface-muted'
              }`}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="shrink-0 text-xs tabular-nums text-fg-subtle">{f.count}</span>
            </Link>
          </div>
        );
      })}
    </>
  );
}
