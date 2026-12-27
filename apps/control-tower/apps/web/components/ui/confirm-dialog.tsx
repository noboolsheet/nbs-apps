'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { TriangleAlert } from 'lucide-react';
import { Button } from './button';
import { t } from '@/lib/i18n';

/**
 * Diálogo de confirmación propio (plan UI/UX, fase 1). Sustituye al `confirm()` del navegador, que no se puede
 * estilar, no dice qué botón es el peligroso y en algunos navegadores ofrece «no volver a preguntar».
 *
 * Se usa igual que `confirm()`, pero con `await`: `if (!(await confirmDialog({ title, body, danger: true }))) return;`.
 * El diálogo vive una sola vez en el shell (`<ConfirmHost />`); este módulo guarda la petición en curso.
 *
 * **Accesibilidad:** `role="alertdialog"` con `aria-modal`, título y cuerpo enlazados, Escape cancela, el Tab no sale
 * del diálogo y el foco vuelve al control que lo abrió. En una acción peligrosa el foco inicial va a **Cancelar**:
 * un Enter por inercia no borra nada.
 */
export type ConfirmOptions = {
  title: string;
  body?: string;
  /** Texto del botón que confirma. Por defecto, «Confirmar». Mejor el verbo concreto: «Borrar», «Desconectar». */
  confirmLabel?: string;
  /** Acción destructiva o irreversible: botón rojo y foco inicial en Cancelar. */
  danger?: boolean;
};

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

let pending: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  // Si ya había uno abierto, se da por cancelado: nunca quedan dos promesas colgadas.
  pending?.resolve(false);
  return new Promise((resolve) => {
    pending = { ...options, resolve };
    emit();
  });
}

function close(ok: boolean) {
  const p = pending;
  pending = null;
  emit();
  p?.resolve(ok);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function ConfirmHost() {
  const req = useSyncExternalStore(subscribe, () => pending, () => null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const [opener, setOpener] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!req) return;
    setOpener(document.activeElement as HTMLElement | null);
    (req.danger ? cancelRef : okRef).current?.focus();
  }, [req]);

  useEffect(() => {
    if (req || !opener) return;
    opener.focus?.();
    setOpener(null);
  }, [req, opener]);

  if (!req) return null;

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close(false);
    } else if (e.key === 'Tab') {
      // Trampa de foco con los dos únicos controles del diálogo.
      const a = cancelRef.current;
      const b = okRef.current;
      if (!a || !b) return;
      const next = document.activeElement === a ? b : a;
      e.preventDefault();
      next.focus();
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onMouseDown={() => close(false)}>
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={req.body ? 'confirm-body' : undefined}
        onKeyDown={onKeyDown}
        onMouseDown={(e) => e.stopPropagation()}
        className="flex w-full max-w-md flex-col gap-3 rounded-xl border border-line bg-surface-overlay p-5 shadow-xl"
      >
        <h2 id="confirm-title" className="flex items-center gap-2 text-block font-semibold">
          {req.danger && <TriangleAlert size={18} aria-hidden className="shrink-0 text-danger" />}
          {req.title}
        </h2>
        {req.body && (
          <p id="confirm-body" className="text-sm text-fg-muted">
            {req.body}
          </p>
        )}
        <div className="mt-2 flex justify-end gap-2">
          <Button ref={cancelRef} variant="secondary" onClick={() => close(false)}>
            {t('common.cancel')}
          </Button>
          <Button ref={okRef} variant={req.danger ? 'danger' : 'primary'} onClick={() => close(true)}>
            {req.confirmLabel ?? t('common.confirm')}
          </Button>
        </div>
      </div>
    </div>
  );
}
