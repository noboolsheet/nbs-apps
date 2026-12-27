import { useId, type ReactElement, type ReactNode } from 'react';
import { cloneElement } from 'react';

/**
 * Tooltip sin JavaScript de posición (plan UI/UX, fase 1): aparece al pasar el ratón **y al llegar con el teclado**
 * (`group-focus-within`), cosa que el atributo `title` no hace. Envuelve un único control y le enlaza el texto con
 * `aria-describedby`. Lo usará la barra lateral contraída (fase 2), donde los iconos van sin nombre visible.
 *
 * `side`: `right` para la barra lateral, `bottom` (por defecto) para el resto.
 */
export function Tooltip({
  label,
  side = 'bottom',
  children,
}: {
  label: ReactNode;
  side?: 'bottom' | 'right';
  children: ReactElement<{ 'aria-describedby'?: string }>;
}) {
  const id = useId();
  const pos = side === 'right' ? 'left-full top-1/2 ml-2 -translate-y-1/2' : 'left-1/2 top-full mt-1.5 -translate-x-1/2';
  return (
    <span className="group relative inline-flex">
      {cloneElement(children, { 'aria-describedby': id })}
      <span
        role="tooltip"
        id={id}
        className={`pointer-events-none absolute z-50 whitespace-nowrap rounded-lg border border-line bg-surface-overlay px-2 py-1 text-xs text-fg opacity-0 shadow-md transition-opacity delay-300 group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none ${pos}`}
      >
        {label}
      </span>
    </span>
  );
}
