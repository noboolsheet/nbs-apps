/**
 * Índice de un documento Markdown (owner 2026-12-30, Ajustes › Guía): los encabezados de nivel 2 y 3 con un `id`
 * estable para enlazarlos (`#principio-clave`). Lo usan el índice de la guía y el renderer (`components/markdown.tsx`),
 * que pone el mismo `id` en cada encabezado: por eso los dos leen la misma función.
 */

/** Texto del encabezado sin el formato en línea (`código`, **negrita**, [enlace](url)). */
export function plainHeading(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[`*]/g, '')
    .trim();
}

/** `id` de un encabezado: minúsculas, sin acentos ni signos, con guiones. */
export function headingSlug(text: string): string {
  return plainHeading(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface OutlineItem {
  level: 2 | 3;
  text: string;
  id: string;
}

/**
 * Encabezados `##` y `###` en orden, con `id` único (el segundo «Ejemplo» es `ejemplo-2`). Se saltan los que
 * están dentro de un bloque de código. `ids` devuelve el `id` de TODOS los encabezados por línea, para el renderer.
 */
export function markdownOutline(source: string): { items: OutlineItem[]; ids: Map<number, string> } {
  const items: OutlineItem[] = [];
  const ids = new Map<number, string>();
  const seen = new Map<string, number>();
  let inCode = false;
  source
    .replace(/\r\n/g, '\n')
    .split('\n')
    .forEach((line, n) => {
      if (/^```/.test(line)) inCode = !inCode;
      if (inCode) return;
      const h = /^(#{1,6})\s+(.*)$/.exec(line);
      if (!h) return;
      const base = headingSlug(h[2] ?? '') || 'seccion';
      const times = (seen.get(base) ?? 0) + 1;
      seen.set(base, times);
      const id = times === 1 ? base : `${base}-${times}`;
      ids.set(n, id);
      const level = (h[1] ?? '').length;
      if (level === 2 || level === 3) items.push({ level, text: plainHeading(h[2] ?? ''), id });
    });
  return { items, ids };
}
