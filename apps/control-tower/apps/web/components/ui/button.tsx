import type { ComponentProps } from 'react';
import { LoaderCircle } from 'lucide-react';

/**
 * Botón primitivo + cadenas de clase compartidas. Fuente única de la forma/estilo de los botones: cambia aquí y se
 * propaga. Colores por tokens de tema (bg-primary/text-primary-fg, border-line-strong, bg-danger…) → misma clase en
 * claro y oscuro, sin `dark:`. Se exportan tanto el componente `<Button>` como las cadenas `btnPrimary`/`btnSecondary`/
 * `btnGhost`/`btnDanger` para cablearlas en `<button>` existentes con mínimo cambio.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'surface' | 'ghost' | 'danger' | 'link' | 'linkDanger' | 'icon';
export type ButtonSize = 'sm' | 'md';

const BASE =
  'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

const SIZES: Record<ButtonSize, string> = {
  sm: 'px-2.5 py-1 text-xs',
  md: 'px-3 py-1.5 text-sm',
};

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-fg hover:opacity-90',
  secondary: 'border border-line-strong text-fg hover:bg-surface-muted',
  // Botón SÓLIDO sobre una superficie del mismo color (p. ej. dentro de una Card): el fondo propio + la sombra son
  // los que lo hacen legible como botón; con sólo el borde se leía como un enlace enmarcado.
  surface: 'border border-line-strong bg-surface text-fg shadow-sm hover:bg-surface-muted',
  ghost: 'text-fg-muted hover:bg-surface-muted',
  danger: 'bg-danger text-white hover:opacity-90',
  // Botón que se LEE como enlace (subrayado al pasar, sin caja): acciones secundarias dentro de una fila o un
  // bloque —«Editar», «Desenlazar», «Limpiar»—. Existía copiado a mano en 18 sitios porque no había variante.
  // Sin `px/py` de caja: se le quita el tamaño con `buttonCls('link', …)`, que sólo aporta la tipografía.
  link: 'underline-offset-2 hover:underline text-fg-muted',
  linkDanger: 'underline-offset-2 hover:underline text-danger',
  // Botón de sólo icono (cerrar, «•••», lupa): cuadrado y sin caja hasta el hover. Lleva SIEMPRE `aria-label`.
  icon: 'text-fg-muted hover:bg-surface-muted hover:text-fg',
};

/** El botón de icono es cuadrado: el relleno es el mismo en los dos ejes. */
const ICON_SIZES: Record<ButtonSize, string> = { sm: 'p-1', md: 'p-1.5' };

/** Cadena de clase de un botón (tamaño md), para cablearla en un `<button>` existente. */
export function buttonCls(variant: ButtonVariant = 'primary', size: ButtonSize = 'md'): string {
  return `${BASE} ${variant === 'icon' ? ICON_SIZES[size] : SIZES[size]} ${VARIANTS[variant]}`;
}
export const btnPrimary = buttonCls('primary');
export const btnSecondary = buttonCls('secondary');
export const btnGhost = buttonCls('ghost');
export const btnDanger = buttonCls('danger');
/** Botón-enlace (sin caja): mismo peso visual que un `<a>`, pero es una acción. `sm` = xs, como el texto que acompaña. */
export const btnLink = `${BASE} text-xs ${VARIANTS.link}`;
export const btnLinkDanger = `${BASE} text-xs ${VARIANTS.linkDanger}`;

/**
 * `loading`: deshabilita el botón, pone un spinner delante del texto y lo anuncia con `aria-busy`. Así una acción
 * lenta no se pulsa dos veces y se ve que está en marcha.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  loading = false,
  disabled,
  children,
  ...props
}: ComponentProps<'button'> & { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean }) {
  return (
    <button
      type={type}
      className={`${buttonCls(variant, size)} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <LoaderCircle size={14} aria-hidden className="animate-spin" />}
      {children}
    </button>
  );
}
