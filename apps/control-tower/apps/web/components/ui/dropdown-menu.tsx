'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { t } from '@/lib/i18n';

/**
 * Menú «•••» de acciones poco habituales (F-44, plan UI/UX fase 0.7). Existe para **separar** lo destructivo de lo
 * de todos los días: «Desconectar» estaba al lado de «Sincronizar ahora» y con el mismo peso.
 *
 * Accesible sin librería: el botón lleva `aria-haspopup`/`aria-expanded`, el menú se cierra con Escape (devolviendo
 * el foco al botón) y al pulsar fuera, y al abrirse el foco va a la primera opción. Las flechas mueven el foco entre
 * opciones. Se alinea a la derecha del botón, que es donde vive en las filas.
 */
export type DropdownItem = {
  label: string;
  onSelect: () => void;
  /** Acción destructiva: se pinta en rojo. La confirmación la pone quien la llama. */
  danger?: boolean;
  disabled?: boolean;
};

export function DropdownMenu({ items, label, trigger }: { items: DropdownItem[]; label?: string; trigger?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')?.focus();
    function onPointer(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  function onMenuKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const opts = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? [])];
    const i = opts.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === 'ArrowDown' ? (i + 1) % opts.length : (i - 1 + opts.length) % opts.length;
    opts[next]?.focus();
  }

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={label ?? t('common.moreActions')}
        title={label ?? t('common.moreActions')}
        onClick={() => setOpen((v) => !v)}
        className="rounded px-2 py-1 text-sm leading-none text-fg-muted hover:bg-surface-muted"
      >
        {trigger ?? '•••'}
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          onKeyDown={onMenuKey}
          className="absolute right-0 z-20 mt-1 min-w-40 rounded-md border border-line bg-surface-overlay p-1 shadow-lg"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className={`block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-surface-muted disabled:opacity-50 ${
                item.danger ? 'text-danger' : 'text-fg'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
