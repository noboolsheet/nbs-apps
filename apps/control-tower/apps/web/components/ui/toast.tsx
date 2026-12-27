'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { t } from '@/lib/i18n';

/**
 * Avisos efímeros abajo a la derecha (plan UI/UX, fase 1): confirman lo que acaba de pasar y, si se puede deshacer,
 * lo ofrecen (`action`). La regla del plan: **lo reversible no pregunta antes, ofrece Deshacer después**; lo
 * irreversible pregunta con `confirmDialog`.
 *
 * `toast({ message, action: { label: t('common.undo'), onClick } })`. Vive una vez en el shell (`<ToastHost />`),
 * se anuncia con `aria-live` y se cierra solo a los 6 s, o a los 10 si lleva acción, para dar tiempo a pulsarla.
 */
export type ToastOptions = {
  message: string;
  tone?: 'success' | 'error';
  action?: { label: string; onClick: () => void };
};
type Item = ToastOptions & { id: number };

let items: Item[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(options: ToastOptions): void {
  // Como mucho tres a la vista: el más viejo se va.
  items = [...items, { ...options, id: ++seq }].slice(-3);
  emit();
}

function dismiss(id: number) {
  items = items.filter((i) => i.id !== id);
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function ToastItem({ item }: { item: Item }) {
  useEffect(() => {
    const ms = item.action ? 10_000 : 6_000;
    const id = setTimeout(() => dismiss(item.id), ms);
    return () => clearTimeout(id);
  }, [item]);
  const Icon = item.tone === 'error' ? CircleAlert : CircleCheck;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-overlay px-4 py-3 text-sm shadow-lg">
      <Icon size={16} aria-hidden className={`shrink-0 ${item.tone === 'error' ? 'text-danger' : 'text-success'}`} />
      <span className="min-w-0 flex-1">{item.message}</span>
      {item.action && (
        <button
          type="button"
          className="shrink-0 rounded-lg px-2 py-1 font-medium text-link hover:bg-surface-muted"
          onClick={() => {
            dismiss(item.id);
            item.action!.onClick();
          }}
        >
          {item.action.label}
        </button>
      )}
      <button
        type="button"
        aria-label={t('common.close')}
        className="shrink-0 rounded-lg p-1 text-fg-muted hover:bg-surface-muted hover:text-fg"
        onClick={() => dismiss(item.id)}
      >
        <X size={14} aria-hidden />
      </button>
    </div>
  );
}

export function ToastHost() {
  const list = useSyncExternalStore(subscribe, () => items, () => items);
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-full max-w-sm flex-col gap-2">
      {list.map((i) => (
        <div key={i.id} className="pointer-events-auto">
          <ToastItem item={i} />
        </div>
      ))}
    </div>
  );
}
