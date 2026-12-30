'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { patchJson } from '@/lib/client';

/**
 * Desplegable dentro de una celda de tabla que guarda al elegir (owner 2026-12-30, Biblioteca): para listas que no
 * abren panel, donde el valor se cambia sin salir de la fila. `options` son pares valor/etiqueta; si el valor actual
 * ya no está entre ellas se añade igualmente, para que el `<select>` no salga vacío.
 */
export function CellSelect({
  endpoint,
  field,
  value,
  options,
  label,
  emptyLabel = '—',
}: {
  endpoint: string;
  field: string;
  value: string | null;
  options: { value: string; label: string }[];
  /** Nombre accesible del control (la cabecera de la columna). */
  label: string;
  /** Opción «sin valor». `null` = el campo es obligatorio y no se ofrece vaciarlo. */
  emptyLabel?: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = value ?? '';
  const choices =
    current && !options.some((o) => o.value === current) ? [{ value: current, label: current }, ...options] : options;

  async function change(next: string) {
    if (next === current) return;
    setBusy(true);
    setError(null);
    const res = await patchJson(endpoint, { [field]: next === '' ? null : next });
    setBusy(false);
    if (res.error) setError(res.error.message);
    else router.refresh();
  }

  return (
    <span className="inline-flex flex-col gap-0.5">
      <select
        aria-label={label}
        value={current}
        disabled={busy}
        onChange={(e) => void change(e.target.value)}
        className="max-w-48 cursor-pointer rounded-md border border-transparent bg-transparent px-1.5 py-1 text-sm hover:border-line-strong hover:bg-field disabled:opacity-50"
      >
        {emptyLabel !== null && <option value="">{emptyLabel}</option>}
        {choices.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error && <span className="text-xs text-danger">{error}</span>}
    </span>
  );
}
