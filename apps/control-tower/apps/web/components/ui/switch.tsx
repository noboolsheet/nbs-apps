'use client';

/**
 * Interruptor deslizante (owner 2026-12-30) para los estados de dos valores —cliente activo/inactivo, cobro
 * pendiente/pagado, factura emitida/anulada—. Es un `<button role="switch">`: se activa con clic, Espacio o Enter, y
 * el texto de al lado dice el estado actual, así que no depende sólo de la posición ni del color.
 */
export function Switch({
  checked,
  onChange,
  label,
  ariaLabel,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Texto visible junto al interruptor: el estado actual. */
  label: string;
  ariaLabel: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={(e) => {
        // Dentro de una fila clicable de tabla no debe abrir también el panel.
        e.stopPropagation();
        onChange(!checked);
      }}
      className="inline-flex items-center gap-2 rounded-full text-xs font-medium text-fg disabled:cursor-default disabled:opacity-50"
    >
      <span
        aria-hidden
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-primary' : 'bg-fg-subtle'
        }`}
      >
        <span
          className={`inline-block size-4 rounded-full bg-primary-fg shadow transition-transform ${
            checked ? 'translate-x-[18px]' : 'translate-x-0.5'
          }`}
        />
      </span>
      {label}
    </button>
  );
}
