import { cellText, type FacetSelection, type FacetableRow } from './facets';

/**
 * Estado de una tabla y su traducción a/desde una **vista guardada** (plan UI/UX, fase 3; tabla `saved_views`, M52).
 * Lógica pura, con test: `DataTable` sólo la llama.
 *
 * Una vista se guarda por **nombre de columna** y no por posición: si mañana una lista gana una columna, las vistas
 * viejas siguen apuntando a las mismas. Lo que nombre una columna que ya no existe se ignora sin error.
 */
export type Density = 'comfortable' | 'compact';

export interface TableViewState {
  query?: string;
  facets?: Record<string, string>;
  sort?: { column: string; dir: 'asc' | 'desc' } | null;
  group?: string | null;
  hidden?: string[];
  order?: string[];
  density?: Density;
}

/** Estado en el formato que usa la tabla: por índice de columna. */
export interface TableState {
  query: string;
  facets: FacetSelection;
  sort: { index: number; dir: 'asc' | 'desc' } | null;
  group: number | null;
  hidden: string[];
  order: string[];
  density: Density;
}

/** Identificador estable de una columna: su cabecera, o su posición si no tiene (la de acciones). */
export function columnId(header: string, index: number): string {
  return header || `#${index}`;
}

/** Qué tabla es, para sus vistas y su disposición: la ruta y sus cabeceras. Dos tablas iguales en una página comparten. */
export function viewKeyFor(pathname: string, headers: string[]): string {
  return `${pathname}|${headers.map(columnId).join('|')}`.slice(0, 500);
}

export function toViewState(s: TableState, headers: string[]): TableViewState {
  const ids = headers.map(columnId);
  return {
    query: s.query || undefined,
    facets: Object.fromEntries(
      Object.entries(s.facets)
        .filter(([, v]) => v)
        .map(([i, v]) => [ids[Number(i)]!, v]),
    ),
    sort: s.sort ? { column: ids[s.sort.index]!, dir: s.sort.dir } : null,
    group: s.group === null ? null : ids[s.group]!,
    hidden: s.hidden,
    order: s.order,
    density: s.density,
  };
}

export function fromViewState(v: TableViewState, headers: string[], fallback: Density): TableState {
  const ids = headers.map(columnId);
  const at = (id: string | null | undefined) => (id ? ids.indexOf(id) : -1);
  const facets: FacetSelection = {};
  for (const [id, value] of Object.entries(v.facets ?? {})) {
    const i = at(id);
    if (i >= 0 && typeof value === 'string' && value) facets[i] = value;
  }
  const sortIndex = at(v.sort?.column);
  const groupIndex = at(v.group);
  const known = (list: unknown) =>
    Array.isArray(list) ? list.filter((x): x is string => ids.includes(x)) : [];
  return {
    query: typeof v.query === 'string' ? v.query : '',
    facets,
    sort:
      v.sort && sortIndex >= 0
        ? { index: sortIndex, dir: v.sort.dir === 'desc' ? 'desc' : 'asc' }
        : null,
    group: groupIndex >= 0 ? groupIndex : null,
    hidden: known(v.hidden),
    order: known(v.order),
    density: v.density === 'compact' || v.density === 'comfortable' ? v.density : fallback,
  };
}

/**
 * Índices de las columnas a pintar, en su orden: primero las de `order` (las que movió la persona), luego el resto en
 * el orden de la vista, y fuera las ocultas. Nunca devuelve una tabla vacía: si todo está oculto, se ve la primera.
 */
export function layoutColumns(headers: string[], order: string[], hidden: string[]): number[] {
  const ids = headers.map(columnId);
  const seen = new Set<number>();
  const out: number[] = [];
  for (const id of order) {
    const i = ids.indexOf(id);
    if (i >= 0 && !seen.has(i)) {
      seen.add(i);
      out.push(i);
    }
  }
  ids.forEach((_, i) => {
    if (!seen.has(i)) out.push(i);
  });
  const visible = out.filter((i) => !hidden.includes(ids[i]!));
  return visible.length > 0 ? visible : [out[0] ?? 0];
}

/** Mueve una columna una posición (`delta` −1 / +1) y devuelve el orden completo nuevo. */
export function moveColumn(
  headers: string[],
  order: string[],
  id: string,
  delta: -1 | 1,
): string[] {
  const ids = headers.map(columnId);
  const full = layoutColumns(headers, order, []).map((i) => ids[i]!);
  const from = full.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= full.length) return full;
  [full[from], full[to]] = [full[to]!, full[from]!];
  return full;
}

/**
 * Agrupa filas por el texto de una columna (el mismo que enseñan las facetas). Los grupos van en orden alfabético y
 * el de «sin valor» (`key` vacía) al final. Dentro de cada grupo se respeta el orden que traían las filas.
 */
export function groupRows<R extends FacetableRow>(
  rows: R[],
  index: number,
  formatDate: (d: Date) => string,
): { key: string; rows: R[] }[] {
  const groups = new Map<string, R[]>();
  for (const r of rows) {
    const key = cellText(r.values?.[index], formatDate);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) =>
      a === ''
        ? 1
        : b === ''
          ? -1
          : a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' }),
    )
    .map(([key, rows]) => ({ key, rows }));
}
