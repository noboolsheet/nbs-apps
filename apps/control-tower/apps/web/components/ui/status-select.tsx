'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { patchJson } from '@/lib/client';
import { toneOf, toneClasses, badgeBase } from './status-tone';
import { TONE_ICON } from './badge';
import { enumLabel } from '@/lib/labels';
import { t } from '@/lib/i18n';

/**
 * Estado EDITABLE inline (estilo Notion): una píldora con el color del estado + una flecha ▾ que indica que hay
 * más opciones. Al elegir una, hace PATCH al `endpoint` (campo `field`, por defecto "status") y refresca la vista.
 * Se usa igual en las listas y en el detalle. Reutiliza los colores del StatusBadge (status-tone).
 *
 * Implementación: la etiqueta coloreada es nuestra; encima va un `<select>` nativo INVISIBLE que ocupa toda la
 * píldora (accesible + sin problemas de recorte en tablas). Se puede clicar la píldora entera para desplegar.
 */
export function StatusSelect({
  endpoint,
  field = 'status',
  current,
  options,
  extra,
}: {
  endpoint: string;
  field?: string;
  current: string;
  options: readonly string[];
  /** Datos que viajan junto al estado (p. ej. el concepto ya traducido del movimiento que crea un vencimiento). */
  extra?: Record<string, unknown>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tone = toneOf(current);
  const cls = toneClasses(tone);
  const Icon = TONE_ICON[tone];
  // Si el estado ACTUAL ya no se ofrece —`ARCHIVED` dejó de elegirse a mano el 2026-09-27— hay que añadirlo a la
  // lista igualmente: un `<select>` con un `value` que no está entre sus opciones se pinta vacío, y esas filas
  // (las que quedaron con ese valor antes del cambio) se quedarían sin forma de salir de ahí.
  const choices = options.includes(current) ? options : [current, ...options];

  async function change(value: string) {
    if (value === current) return;
    setBusy(true);
    setError(null);
    const res = await patchJson(endpoint, { ...extra, [field]: value });
    setBusy(false);
    if (res.error) setError(res.error.message);
    else router.refresh();
  }

  return (
    <span className="inline-flex items-center gap-1">
      <span className={`relative ${badgeBase} ${cls} ${busy ? 'opacity-50' : ''}`} title={t('common.changeStatus')}>
        <span aria-hidden className="inline-flex items-center gap-1">
          <Icon size={12} strokeWidth={2.25} className="shrink-0" />
          {enumLabel(current)}
          <span className="text-[0.6rem] opacity-70">▾</span>
        </span>
        <select
          value={current}
          disabled={busy}
          onChange={(e) => change(e.target.value)}
          aria-label={t('common.changeStatus')}
          className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-default"
        >
          {choices.map((s) => (
            <option key={s} value={s}>{enumLabel(s)}</option>
          ))}
        </select>
      </span>
      {error && <span className="text-xs text-danger">{error}</span>}
    </span>
  );
}
