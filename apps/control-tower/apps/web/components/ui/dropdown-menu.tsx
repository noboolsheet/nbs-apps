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
  /** Título del grupo: se pinta encima del primer elemento de cada grupo («＋ Crear» agrupa por sección). */
  group?: string;
};

export function DropdownMenu({
  items,
  label,
  trigger,
  align = 'right',
  openOn,
  triggerClassName = 'rounded px-2 py-1 text-sm leading-none text-fg-muted hover:bg-surface-muted',
}: {
  items: DropdownItem[];
  label?: string;
  trigger?: ReactNode;
  /** Lado del botón al que se alinea el menú: `right` en las filas, `left` en la barra lateral. */
  align?: 'left' | 'right';
  triggerClassName?: string;
  /** Nombre de un evento de `window` que abre el menú (el atajo `N` abre «＋ Crear»). */
  openOn?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!openOn) return;
    const onOpen = () => setOpen(true);
    window.addEventListener(openOn, onOpen);
    return () => window.removeEventListener(openOn, onOpen);
  }, [openOn]);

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
    const opts = [
      ...(menuRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not([disabled])',
      ) ?? []),
    ];
    const i = opts.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      e.key === 'ArrowDown' ? (i + 1) % opts.length : (i - 1 + opts.length) % opts.length;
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
        className={triggerClassName}
      >
        {trigger ?? '•••'}
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          onKeyDown={onMenuKey}
          className={`absolute z-50 mt-1 max-h-[70vh] min-w-40 overflow-y-auto rounded-lg border border-line bg-surface-overlay p-1 shadow-lg ${
            align === 'right' ? 'right-0' : 'left-0 min-w-64'
          }`}
        >
          {items.map((item, i) => (
            <div key={`${item.group ?? ''}:${item.label}`}>
              {item.group && item.group !== items[i - 1]?.group && (
                <p
                  role="presentation"
                  className={`px-2 pb-0.5 text-xs font-medium text-fg-subtle ${i > 0 ? 'mt-1.5 border-t border-line pt-1.5' : 'pt-0.5'}`}
                >
                  {item.group}
                </p>
              )}
              <button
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
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
