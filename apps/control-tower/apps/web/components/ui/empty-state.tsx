import type { ReactNode } from 'react';
import { CloudAlert, Inbox, SearchX, type LucideIcon } from 'lucide-react';

/**
 * Estado vacío (doc 7 §14; plan UI/UX, fase 1). Tres casos que no son lo mismo y no deben parecerlo:
 * - `empty`: todavía no hay nada (y suele haber una acción para crear lo primero);
 * - `noResults`: hay datos, pero el filtro o la búsqueda no deja ninguno;
 * - `error`: no se pudo cargar (una integración caída, por ejemplo), con borde de peligro.
 */
export type EmptyVariant = 'empty' | 'noResults' | 'error';

const ICON: Record<EmptyVariant, LucideIcon> = { empty: Inbox, noResults: SearchX, error: CloudAlert };

export function EmptyState({
  title,
  hint,
  action,
  variant = 'empty',
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  variant?: EmptyVariant;
}) {
  const Icon = ICON[variant];
  return (
    <div
      role={variant === 'error' ? 'alert' : undefined}
      className={`flex flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-center ${
        variant === 'error' ? 'border-danger-border' : 'border-line-strong'
      }`}
    >
      <Icon size={24} strokeWidth={1.5} aria-hidden className={variant === 'error' ? 'text-danger' : 'text-fg-subtle'} />
      <p className="text-sm font-medium">{title}</p>
      {hint && <p className="text-sm text-fg-muted">{hint}</p>}
      {action}
    </div>
  );
}
