'use client';

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/**
 * Botón que abre un panel flotante con controles (plan UI/UX, fase 3: Filtrar · Ordenar · Agrupar · Columnas ·
 * Vistas de las tablas). No es un menú —`DropdownMenu` es para acciones—: dentro hay campos, casillas y botones.
 *
 * Se cierra con Escape (devolviendo el foco al botón) y al pulsar fuera. `count` pinta un número en el botón cuando
 * hay algo aplicado («Filtrar 2»), para que se vea sin abrirlo.
 */
export function Popover({
  label,
  icon: Icon,
  count,
  align = 'left',
  trigger,
  triggerClassName,
  className,
  style,
  panelClassName,
  children,
}: {
  style?: CSSProperties;
  /** Ancho/posición del panel, si no vale el de las tablas (`w-72`). */
  panelClassName?: string;
  /** Contenido propio del botón (un evento del calendario). Si se da, su texto es el nombre accesible del botón —un
   * `aria-label` distinto de lo que se ve incumple WCAG 2.5.3— y `label` nombra sólo el diálogo. */
  trigger?: ReactNode;
  triggerClassName?: string;
  /** Clases del contenedor (p. ej. `absolute` para colocarlo en una cuadrícula). */
  className?: string;
  label: string;
  icon?: LucideIcon;
  count?: number;
  align?: 'left' | 'right';
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointer(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    // Escape desde el documento, no sólo desde el panel: si el foco se pierde (un botón que se desactiva al
    // pulsarlo, como «Guardar vista»), el panel tiene que seguir cerrándose.
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  return (
    <div ref={rootRef} className={className ?? 'relative'} style={style}>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        className={
          trigger
            ? (triggerClassName ?? '')
            : `inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-sm transition-colors ${
                count
                  ? 'border-primary bg-accent-soft text-accent-soft-fg'
                  : 'border-line text-fg-muted hover:bg-surface-muted hover:text-fg'
              }`
        }
      >
        {trigger ?? (
          <>
            {Icon && <Icon size={14} aria-hidden />}
            {label}
            {!!count && <span className="text-xs font-semibold">{count}</span>}
          </>
        )}
      </button>
      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={label}
          className={`absolute top-full z-30 mt-1 ${panelClassName ?? 'w-72'} rounded-lg border border-line bg-surface-overlay p-3 shadow-lg ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}
