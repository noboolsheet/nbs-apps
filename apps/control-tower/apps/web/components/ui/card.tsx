import type { HTMLAttributes } from 'react';

/** Contenedor de tarjeta (borde/superficie por token). `cardCls` para cablearlo en `<Link>`/`<li>` que no son div. */
/** Radio de 12 px (plan UI/UX, fase 1): las tarjetas, más redondeadas que los controles (8 px). */
export const cardCls = 'rounded-xl border border-line bg-surface';

export function Card({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`${cardCls} ${className}`} {...props} />;
}
