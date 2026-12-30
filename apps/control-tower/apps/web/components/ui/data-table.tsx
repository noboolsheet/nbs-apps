'use client';

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowUpDown,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Columns3,
  Group,
  ListFilter,
  Rows3,
  Rows4,
  X,
} from 'lucide-react';
import { deleteJson, getJson, postJson } from '@/lib/client';
import { btnDanger, btnLink, btnPrimary, buttonCls } from './button';
import { fieldCls } from './input';
import { confirmDialog } from './confirm-dialog';
import { toast } from './toast';
import { Popover } from './popover';
import { Tooltip } from './tooltip';
import { useReorder } from '@/lib/use-reorder';
import {
  facetChoices,
  facetIsUseful,
  matchesFacets,
  pruneSelection,
  type FacetSelection,
} from '@/lib/facets';
import {
  columnId,
  fromViewState,
  groupRows,
  layoutColumns,
  moveColumn,
  toViewState,
  viewKeyFor,
  type Density,
  type TableViewState,
} from '@/lib/table-view';
import { t, tPlural } from '@/lib/i18n';
import { formatDate } from '@/lib/i18n/format';

/**
 * Tabla de entidades con columnas alineadas (`<table>`) + selección múltiple opcional y acciones en lote.
 *
 * Es un CLIENT component (mantiene el estado de selección). Por eso NO recibe funciones `cell` (no serializables
 * a través del límite servidor→cliente): el server las prerenderiza y pasa las celdas ya como `ReactNode`
 * (`rows[].cells`).
 *
 * **No lo uses directamente desde una vista:** usa `<RecordTable>` (`record-table.tsx`), que hace ese mapeo
 * desde `Column<T>` y añade el estado vacío. Este componente es la pieza de bajo nivel.
 *
 * **Fase 3 del plan UI/UX (2026-12-29).** Una barra común para todas las listas: buscar · **Filtrar** (facetas) ·
 * **Ordenar** · **Agrupar** (por una faceta) · **Columnas** (ocultar y mover) · **Densidad** · **Vistas** guardadas
 * (`saved_views`, M52). Lo aplicado se ve debajo como etiquetas que se quitan con un clic. El encabezado queda fijo
 * al hacer scroll dentro de la tabla, la barra de selección dice **sobre qué** actúa, y cada fila tiene **menú
 * contextual** (clic derecho o la tecla de menú). Las columnas y la densidad se recuerdan en este navegador; lo demás
 * vive en las vistas. La lógica pura está en `lib/table-view.ts`.
 */
export interface DataTableColumn {
  header: string;
  className?: string;
  /** La columna es ordenable (su `Column.value` existe). Lo decide `RecordTable`, no la vista. */
  sortable?: boolean;
  /**
   * La columna ofrece **faceta**: un desplegable para quedarse con un valor exacto (Estado, Prioridad, Tipo…).
   * Sólo para conjuntos cerrados o de baja cardinalidad; lo declara la vista con `Column.facet`. También es lo que
   * se puede usar para **agrupar**.
   */
  facet?: boolean;
}
export interface DataTableRow {
  id: string;
  cells: ReactNode[];
  className?: string;
  /**
   * Valores planos por columna (F-28), en el mismo orden que `cells`. El servidor los manda junto al JSX ya
   * pintado porque el cliente no puede mirar dentro de un `ReactNode`. Se usan para ordenar y para filtrar.
   */
  values?: (string | number | Date | null | undefined)[];
}

const isEmptyCell = (v: unknown) => v === null || v === undefined || v === '';

/**
 * Compara dos valores de celda NO vacíos: números como números, textos con `localeCompare` (acentos y ñ en su sitio).
 * Los vacíos los aparta quien ordena, para que vayan al final suba o baje el orden.
 */
function compareValues(a: unknown, b: unknown): number {
  // Las fechas se comparan como instantes, no como su texto: "10/03" iría antes que "9/03" alfabéticamente.
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'es', { numeric: true, sensitivity: 'base' });
}

const DENSITY_KEY = 'ct.table.density';
/** Desde cuántas filas sale la barra de herramientas. Las cabeceras siguen ordenando en cualquier tabla. */
const TOOLBAR_MIN_ROWS = 6;
const layoutKey = (viewKey: string) => `ct.table.v1:${viewKey}`;

function readJsonStorage<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function writeStorage(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* sin espacio: la disposición es una comodidad */
  }
}

type SavedView = { id: string; name: string; state: TableViewState };

export function DataTable({
  columns,
  rows,
  selectable = false,
  archive,
  restore,
  remove,
  purge,
  fixedLayout = false,
  filterable = false,
  truncatedAt,
  reorder,
  defaultGroup,
}: {
  /** Cabecera de la columna por la que la tabla nace agrupada (Tareas › Por colaboración). Se puede quitar. */
  defaultGroup?: string;
  columns: DataTableColumn[];
  rows: DataTableRow[];
  /** Muestra la barra (buscar, vistas…). Lo activa `RecordTable` cuando alguna columna aporta `value`. */
  filterable?: boolean;
  /** Si la consulta tocó su tope, el número; se avisa al usuario en vez de mentirle con una lista recortada. */
  truncatedAt?: number;
  selectable?: boolean;
  /** Habilita "Archivar" en la barra de selección. `entityType` = clave de la allowlist del endpoint /archive. */
  archive?: { entityType: string };
  /** Habilita "Restaurar" (para la vista de archivados). Mutuamente excluyente con `archive`. */
  restore?: { entityType: string };
  /** Habilita "Borrar" (definitivo) en la barra de selección. Mutuamente excluyente con archive/restore. */
  remove?: { entityType: string };
  /**
   * Habilita **«Eliminar definitivamente»** para filas YA ARCHIVADAS (vista de Archivados). Se puede combinar con
   * `restore`: ahí conviven las dos salidas de un archivado —volver a la lista o desaparecer— y se pintan juntas,
   * la destructiva en rojo y de segunda.
   */
  purge?: { entityType: string };
  /** `table-fixed`: anchos de columna estables e idénticos entre varias tablas apiladas (usar anchos en `columns[].className`). */
  fixedLayout?: boolean;
  /**
   * E-12 — orden manual: añade un asa por fila para arrastrarla (y moverla con ↑/↓). `entityType` = clave de la
   * allowlist `REORDERABLE`. Sólo en listas cuyo orden lo decide la persona; ver `lib/use-reorder.ts`.
   */
  reorder?: { entityType: string };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const headers = useMemo(() => columns.map((c) => c.header), [columns]);
  const viewKey = useMemo(() => viewKeyFor(pathname ?? '', headers), [pathname, headers]);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Qué acción está en curso (antes era un booleano: con dos botones hay que saber CUÁL).
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ index: number; dir: 'asc' | 'desc' } | null>(null);
  const [facets, setFacets] = useState<FacetSelection>({});
  const [group, setGroup] = useState<number | null>(() => {
    const i = defaultGroup ? columns.findIndex((c) => c.header === defaultGroup) : -1;
    return i >= 0 ? i : null;
  });
  const [hidden, setHidden] = useState<string[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [density, setDensity] = useState<Density>('comfortable');
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    id: string;
    row: HTMLTableRowElement;
  } | null>(null);
  const headerRef = useRef<HTMLInputElement>(null);
  const manual = useReorder(
    reorder?.entityType,
    rows.map((r) => r.id),
  );

  // Disposición recordada en este navegador (columnas por tabla, densidad para todas). Se lee al montar para no
  // descuadrar el HTML del servidor.
  useEffect(() => {
    const saved = readJsonStorage<{ hidden?: string[]; order?: string[] }>(layoutKey(viewKey));
    const s = fromViewState(
      { hidden: saved?.hidden, order: saved?.order },
      headers,
      readJsonStorage<Density>(DENSITY_KEY) ?? 'comfortable',
    );
    setHidden(s.hidden);
    setOrder(s.order);
    setDensity(s.density);
  }, [viewKey, headers]);

  const saveLayout = useCallback(
    (next: { hidden: string[]; order: string[] }) => writeStorage(layoutKey(viewKey), next),
    [viewKey],
  );

  // Filtro + orden en CLIENTE, a propósito: no hay paginación, así que el servidor ya mandó todas las filas.
  // 1) texto libre. Se calcula aparte porque los CONTADORES de las facetas se cuentan sobre estas filas: así el
  // número de cada opción es el que vas a obtener al elegirla.
  const textRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      (r.values ?? []).some((v) => {
        if (v == null) return false;
        // Una fecha se filtra por su forma legible (día/mes/año), que es como el usuario la ve.
        const text = v instanceof Date ? formatDate(v) : String(v);
        return text.toLowerCase().includes(q);
      }),
    );
  }, [rows, query]);

  // Una faceta cuyo valor ya no existe (tras un refresco del servidor) dejaría la lista vacía sin motivo visible.
  useEffect(() => {
    setFacets((prev) => {
      const next = pruneSelection(rows, prev, formatDate);
      return Object.keys(next).length === Object.keys(prev).length ? prev : next;
    });
  }, [rows]);

  const facetColumns = useMemo(
    () =>
      columns
        .map((c, i) => ({ index: i, header: c.header, on: !!c.facet }))
        .filter((c) => c.on && facetIsUseful(rows, c.index, formatDate)),
    [columns, rows],
  );
  const sortColumns = columns
    .map((c, i) => ({ index: i, header: c.header, on: !!c.sortable }))
    .filter((c) => c.on);
  const activeFacets = Object.values(facets).filter(Boolean).length;

  // 2) facetas (Y entre ellas) y 3) orden.
  const visibleRows = useMemo(() => {
    let out = textRows.filter((r) => matchesFacets(r, facets, formatDate));
    if (sort) {
      // copia: `Array.sort` muta, y `rows` viene del render del servidor.
      out = [...out].sort((a, b) => {
        const av = a.values?.[sort.index];
        const bv = b.values?.[sort.index];
        // Los vacíos van al final en los dos sentidos: se resuelven antes de invertir el orden.
        const ae = isEmptyCell(av);
        const be = isEmptyCell(bv);
        if (ae || be) return ae === be ? 0 : ae ? 1 : -1;
        const cmp = compareValues(av, bv);
        return sort.dir === 'asc' ? cmp : -cmp;
      });
    }
    return out;
  }, [textRows, facets, sort]);

  // Arrastrar sólo tiene sentido si lo que se ve ES la lista completa y en su orden real. Con un orden por
  // columna, un filtro, una agrupación o la consulta recortada por el tope, la posición en pantalla no es la
  // posición real: se desactiva el asa y se dice por qué.
  const truncated = truncatedAt !== undefined && rows.length >= truncatedAt;
  const filtered = query.trim() !== '' || activeFacets > 0;
  const reorderBlocked = !!sort || filtered || group !== null || truncated;
  const orderedRows = useMemo(() => {
    if (!reorder || reorderBlocked) return visibleRows;
    const byId = new Map(visibleRows.map((r) => [r.id, r]));
    return manual.order.map((id) => byId.get(id)).filter((r): r is DataTableRow => !!r);
  }, [reorder, reorderBlocked, visibleRows, manual.order]);

  const shownCols = useMemo(() => layoutColumns(headers, order, hidden), [headers, order, hidden]);
  const groups = useMemo(
    () => (group === null ? null : groupRows(orderedRows, group, formatDate)),
    [group, orderedRows],
  );

  function toggleSort(index: number) {
    setSort((prev) =>
      prev?.index === index
        ? prev.dir === 'asc'
          ? { index, dir: 'desc' }
          : null
        : { index, dir: 'asc' },
    );
  }

  const keys = visibleRows.map((r) => r.id);
  const selectedIds = keys.filter((k) => selected.has(k)); // solo los que siguen en la vista
  const allSelected = keys.length > 0 && selectedIds.length === keys.length;
  const someSelected = selectedIds.length > 0 && !allSelected;

  useEffect(() => {
    if (headerRef.current) headerRef.current.indeterminate = someSelected;
  }, [someSelected]);

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(keys));
  }
  function toggleOne(k: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }

  /**
   * Acciones en lote de la barra de selección (y del menú contextual, con una sola fila). Son VARIAS a la vez
   * porque la vista de Archivados necesita dos (restaurar y eliminar definitivamente).
   */
  type Action = {
    key: string;
    entityType: string;
    endpoint: string;
    verb: string;
    busyVerb: string;
    /** Irreversible: pide `confirmDialog` antes. */
    confirmMsg?: (n: number) => string;
    /** Reversible: se hace sin preguntar y el aviso ofrece Deshacer (la acción contraria con los mismos ids). */
    undo?: { endpoint: string; done: string };
    danger?: boolean;
  };
  const actions = [
    archive && {
      key: 'archive',
      entityType: archive.entityType,
      endpoint: '/api/v1/archive',
      verb: t('common.archive'),
      busyVerb: t('common.archiving'),
      undo: { endpoint: '/api/v1/restore', done: 'table.archived' },
    },
    restore && {
      key: 'restore',
      entityType: restore.entityType,
      endpoint: '/api/v1/restore',
      verb: t('common.restore'),
      busyVerb: t('common.restoring'),
      undo: { endpoint: '/api/v1/archive', done: 'table.restoredToast' },
    },
    remove && {
      key: 'remove',
      entityType: remove.entityType,
      endpoint: '/api/v1/delete',
      verb: t('common.delete'),
      busyVerb: t('common.deleting'),
      confirmMsg: (n: number) => tPlural('table.confirmDelete', n),
      danger: true,
    },
    purge && {
      key: 'purge',
      entityType: purge.entityType,
      endpoint: '/api/v1/purge',
      verb: t('common.deleteForever'),
      busyVerb: t('common.deleting'),
      confirmMsg: (n: number) => tPlural('table.confirmPurge', n),
      danger: true,
    },
  ].filter(Boolean) as Action[];

  async function doAction(action: Action, ids: string[] = selectedIds) {
    if (ids.length === 0) return;
    if (
      action.confirmMsg &&
      !(await confirmDialog({
        title: action.confirmMsg(ids.length),
        confirmLabel: action.verb,
        danger: action.danger,
      }))
    )
      return;
    setBusy(action.key);
    setError(null);
    const res = await postJson<{ blocked?: number; skipped?: number }>(action.endpoint, {
      entityType: action.entityType,
      ids,
    });
    setBusy(null);
    if (res.error) {
      setError(res.error.message);
      return;
    }
    // Un borrado definitivo puede CONSERVAR filas: algo vivo las sigue referenciando (una tarea dentro de un
    // proyecto archivado). Decirlo es la diferencia entre "no funciona" y "falta archivar lo de dentro".
    const kept = res.data?.blocked ?? 0;
    setSelected((prev) => new Set([...prev].filter((k) => !ids.includes(k))));
    router.refresh();
    if (kept > 0) setError(tPlural('table.purgeBlocked', kept));
    const undo = action.undo;
    if (undo) {
      toast({
        message: tPlural(undo.done, ids.length),
        action: {
          label: t('common.undo'),
          onClick: async () => {
            const back = await postJson(undo.endpoint, { entityType: action.entityType, ids });
            if (back.error) toast({ message: back.error.message, tone: 'error' });
            router.refresh();
          },
        },
      });
    }
  }

  // ── Vistas guardadas (M52) ────────────────────────────────────────────────
  const currentState = (): TableViewState =>
    toViewState({ query, facets, sort, group, hidden, order, density }, headers);
  function applyState(v: TableViewState) {
    const s = fromViewState(v, headers, density);
    setQuery(s.query);
    setFacets(s.facets);
    setSort(s.sort);
    setGroup(s.group);
    setHidden(s.hidden);
    setOrder(s.order);
    setDensity(s.density);
    saveLayout({ hidden: s.hidden, order: s.order });
  }
  function clearAll() {
    setQuery('');
    setFacets({});
    setSort(null);
    setGroup(null);
  }

  // ── Menú contextual por fila ──────────────────────────────────────────────
  function openRowMenu(e: MouseEvent<HTMLTableRowElement>, id: string) {
    // Sin nada que ofrecer, se deja el menú del navegador.
    const row = e.currentTarget;
    if (!row.querySelector('a[href]') && !selectable && actions.length === 0) return;
    e.preventDefault();
    // Desde el teclado (tecla de menú) no hay coordenadas: se abre junto al elemento con el foco.
    let { clientX: x, clientY: y } = e;
    if (x === 0 && y === 0) {
      const r = (document.activeElement ?? row).getBoundingClientRect();
      x = r.left;
      y = r.bottom;
    }
    setMenu({ x, y, id, row });
  }

  const checkboxCls = 'h-4 w-4 cursor-pointer accent-primary';
  const cellPad = density === 'compact' ? 'px-3 py-1' : 'px-3 py-2';
  const totalCols = shownCols.length + (reorder ? 1 : 0) + (selectable ? 1 : 0);
  const hideable = columns.length >= 3;
  // Una lista corta se abarca de un vistazo: la barra sólo estorba (en Tareas salía repetida sobre bloques de una
  // fila). Se enseña desde TOOLBAR_MIN_ROWS filas, o si hay algo aplicado —si no, no habría forma de quitarlo—.
  const showToolbar =
    (filterable || facetColumns.length > 0) &&
    (rows.length >= TOOLBAR_MIN_ROWS ||
      filtered ||
      !!sort ||
      group !== null ||
      hidden.length > 0 ||
      order.length > 0);

  const chips: { key: string; label: string; onRemove: () => void }[] = [
    ...(query.trim()
      ? [
          {
            key: 'q',
            label: t('table.chipSearch', { q: query.trim() }),
            onRemove: () => setQuery(''),
          },
        ]
      : []),
    ...Object.entries(facets)
      .filter(([, v]) => v)
      .map(([i, v]) => ({
        key: `f${i}`,
        label: t('table.chipFacet', { field: headers[Number(i)] ?? '', value: v }),
        onRemove: () => setFacets(({ [Number(i)]: _drop, ...rest }) => rest),
      })),
    ...(sort
      ? [
          {
            key: 's',
            label: t('table.chipSort', {
              column: headers[sort.index] ?? '',
              dir: sort.dir === 'asc' ? '↑' : '↓',
            }),
            onRemove: () => setSort(null),
          },
        ]
      : []),
    ...(group !== null
      ? [
          {
            key: 'g',
            label: t('table.chipGroup', { column: headers[group] ?? '' }),
            onRemove: () => setGroup(null),
          },
        ]
      : []),
  ];

  function renderRow(row: DataTableRow) {
    const sel = selected.has(row.id);
    return (
      <tr
        key={row.id}
        {...(reorder && !reorderBlocked ? manual.rowProps(row.id) : {})}
        onContextMenu={(e) => openRowMenu(e, row.id)}
        className={`border-b border-line-subtle last:border-0 ${sel ? 'bg-row-selected' : 'hover:bg-surface-muted/40'} ${
          row.className ?? ''
        }`}
      >
        {reorder && (
          <td className={`w-8 px-2 ${density === 'compact' ? 'py-1' : 'py-2'} align-middle`}>
            <button
              type="button"
              disabled={reorderBlocked || manual.busy}
              {...(reorderBlocked ? {} : manual.handleProps(row.id))}
              title={
                truncated
                  ? t('table.reorderBlockedTruncated')
                  : reorderBlocked
                    ? t('table.reorderBlocked')
                    : t('table.reorderHandleHint')
              }
              aria-label={t('table.reorderHandleHint')}
              className={`${buttonCls('ghost', 'sm')} px-1 ${reorderBlocked ? 'opacity-40' : 'cursor-grab'}`}
            >
              <span aria-hidden>⠿</span>
            </button>
          </td>
        )}
        {selectable && (
          <td className={`w-9 ${cellPad} align-middle`}>
            <input
              type="checkbox"
              checked={sel}
              onChange={() => toggleOne(row.id)}
              aria-label={t('table.selectRow')}
              className={checkboxCls}
            />
          </td>
        )}
        {shownCols.map((i) => (
          <td
            key={columnId(headers[i] ?? '', i)}
            className={`${cellPad} align-middle ${columns[i]?.className ?? ''}`}
          >
            {row.cells[i]}
          </td>
        ))}
      </tr>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {selectable && selectedIds.length > 0 && (
        <div className="sticky top-0 z-20 flex flex-wrap items-center gap-3 rounded-lg border border-line-strong bg-surface-muted px-3 py-2 text-sm">
          <span>
            <span className="font-medium">{tPlural('table.selected', selectedIds.length)}</span>{' '}
            {/* El alcance: sobre qué actúa. Con un filtro puesto, las filas que no se ven no entran. */}
            <span className="text-fg-muted">
              {filtered
                ? t('table.scopeFiltered', { n: visibleRows.length, total: rows.length })
                : t('table.scopeAll', { n: rows.length })}
            </span>
          </span>
          {actions.map((a) => (
            <button
              key={a.key}
              type="button"
              onClick={() => void doAction(a)}
              disabled={busy !== null}
              className={a.danger ? btnDanger : btnPrimary}
            >
              {busy === a.key ? a.busyVerb : a.verb}
            </button>
          ))}
          <button type="button" onClick={() => setSelected(new Set())} className={btnLink}>
            {t('table.clearSelection')}
          </button>
          {error && <span className="text-xs text-danger">{error}</span>}
        </div>
      )}

      {showToolbar && (
        <div
          role="toolbar"
          aria-label={t('table.toolbar')}
          className="flex flex-wrap items-center gap-2"
        >
          {filterable && (
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('table.filterPlaceholder')}
              aria-label={t('table.filterPlaceholder')}
              className={`h-8 w-56 ${fieldCls}`}
            />
          )}
          {facetColumns.length > 0 && (
            <Popover label={t('table.filter')} icon={ListFilter} count={activeFacets}>
              {() => (
                <div className="flex flex-col gap-2">
                  {/* Una faceta por columna de conjunto cerrado, con las opciones que EXISTEN y su número de filas.
                      Una columna con un solo valor no se ofrece (no filtraría nada). */}
                  {facetColumns.map((fc) => {
                    const choices = facetChoices(textRows, fc.index, facets, formatDate);
                    const value = facets[fc.index] ?? '';
                    return (
                      <label key={fc.index} className="flex flex-col gap-1 text-xs text-fg-muted">
                        {fc.header}
                        <select
                          value={value}
                          onChange={(e) =>
                            setFacets((prev) => ({ ...prev, [fc.index]: e.target.value }))
                          }
                          className={`${fieldCls} ${value ? 'border-primary' : ''}`}
                        >
                          <option value="">{t('filter.allOfField', { field: fc.header })}</option>
                          {choices.map((c) => (
                            <option key={c.value} value={c.value}>
                              {t('filter.facetOption', { valor: c.value, n: c.count })}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                </div>
              )}
            </Popover>
          )}
          {sortColumns.length > 0 && (
            <Popover label={t('table.sort')} icon={ArrowUpDown} count={sort ? 1 : 0}>
              {() => (
                <div className="flex flex-col gap-2 text-sm">
                  <label className="flex flex-col gap-1 text-xs text-fg-muted">
                    {t('table.sortBy')}
                    <select
                      value={sort?.index ?? ''}
                      onChange={(e) =>
                        setSort(
                          e.target.value === ''
                            ? null
                            : { index: Number(e.target.value), dir: sort?.dir ?? 'asc' },
                        )
                      }
                      className={fieldCls}
                    >
                      <option value="">{t('table.sortNone')}</option>
                      {sortColumns.map((c) => (
                        <option key={c.index} value={c.index}>
                          {c.header}
                        </option>
                      ))}
                    </select>
                  </label>
                  {sort && (
                    <div
                      role="radiogroup"
                      aria-label={t('table.sort')}
                      className="grid grid-cols-2 gap-1"
                    >
                      {(['asc', 'desc'] as const).map((dir) => (
                        <button
                          key={dir}
                          type="button"
                          role="radio"
                          aria-checked={sort.dir === dir}
                          onClick={() => setSort({ index: sort.index, dir })}
                          className={`rounded-lg border px-2 py-1 text-xs ${
                            sort.dir === dir
                              ? 'border-primary bg-accent-soft text-accent-soft-fg'
                              : 'border-line text-fg-muted'
                          }`}
                        >
                          {dir === 'asc' ? `↑ ${t('table.sortAsc')}` : `↓ ${t('table.sortDesc')}`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Popover>
          )}
          {facetColumns.length > 0 && (
            <Popover label={t('table.group')} icon={Group} count={group !== null ? 1 : 0}>
              {(close) => (
                <div
                  role="radiogroup"
                  aria-label={t('table.group')}
                  className="flex flex-col gap-0.5 text-sm"
                >
                  {[
                    { index: null as number | null, header: t('table.groupNone') },
                    ...facetColumns,
                  ].map((c) => (
                    <button
                      key={c.index ?? 'none'}
                      type="button"
                      role="radio"
                      aria-checked={group === c.index}
                      onClick={() => {
                        setGroup(c.index);
                        close();
                      }}
                      className={`rounded-lg px-2 py-1.5 text-left hover:bg-surface-muted ${
                        group === c.index ? 'font-medium text-fg' : 'text-fg-muted'
                      }`}
                    >
                      {group === c.index ? '● ' : '○ '}
                      {c.header}
                    </button>
                  ))}
                </div>
              )}
            </Popover>
          )}
          {hideable && (
            <Popover label={t('table.columns')} icon={Columns3} count={hidden.length}>
              {() => {
                const all = layoutColumns(headers, order, []);
                return (
                  <div className="flex flex-col gap-0.5 text-sm">
                    {all.map((i, pos) => {
                      const id = columnId(headers[i] ?? '', i);
                      const name = headers[i] || t('table.columnActions');
                      const isHidden = hidden.includes(id);
                      const setH = (next: string[]) => {
                        setHidden(next);
                        saveLayout({ hidden: next, order });
                      };
                      const move = (delta: -1 | 1) => {
                        const next = moveColumn(headers, order, id, delta);
                        setOrder(next);
                        saveLayout({ hidden, order: next });
                      };
                      return (
                        <div key={id} className="flex items-center gap-1">
                          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-1 py-1 hover:bg-surface-muted">
                            <input
                              type="checkbox"
                              className={checkboxCls}
                              checked={!isHidden}
                              // La última visible no se puede ocultar: una tabla sin columnas no es una tabla.
                              disabled={!isHidden && shownCols.length === 1}
                              onChange={() =>
                                setH(isHidden ? hidden.filter((h) => h !== id) : [...hidden, id])
                              }
                            />
                            <span className="truncate">{name}</span>
                          </label>
                          <button
                            type="button"
                            disabled={pos === 0}
                            onClick={() => move(-1)}
                            aria-label={t('table.columnUp', { column: name })}
                            className={`${buttonCls('icon', 'sm')} disabled:opacity-30`}
                          >
                            <ChevronUp size={14} aria-hidden />
                          </button>
                          <button
                            type="button"
                            disabled={pos === all.length - 1}
                            onClick={() => move(1)}
                            aria-label={t('table.columnDown', { column: name })}
                            className={`${buttonCls('icon', 'sm')} disabled:opacity-30`}
                          >
                            <ChevronDown size={14} aria-hidden />
                          </button>
                        </div>
                      );
                    })}
                    {(hidden.length > 0 || order.length > 0) && (
                      <button
                        type="button"
                        className={`${btnLink} mt-1 self-start`}
                        onClick={() => {
                          setHidden([]);
                          setOrder([]);
                          saveLayout({ hidden: [], order: [] });
                        }}
                      >
                        {t('table.columnsReset')}
                      </button>
                    )}
                  </div>
                );
              }}
            </Popover>
          )}
          {filterable && (
            <SavedViews viewKey={viewKey} current={currentState} onApply={applyState} />
          )}
          <Tooltip
            label={`${t('table.density')}: ${t(density === 'compact' ? 'table.densityCompact' : 'table.densityComfortable')}`}
          >
            <button
              type="button"
              aria-label={t('table.density')}
              aria-pressed={density === 'compact'}
              onClick={() => {
                const next = density === 'compact' ? 'comfortable' : 'compact';
                setDensity(next);
                writeStorage(DENSITY_KEY, next);
              }}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line text-fg-muted hover:bg-surface-muted hover:text-fg"
            >
              {density === 'compact' ? (
                <Rows4 size={14} aria-hidden />
              ) : (
                <Rows3 size={14} aria-hidden />
              )}
            </button>
          </Tooltip>
          {filtered && (
            <span className="text-xs text-fg-muted">
              {tPlural('table.filterMatches', visibleRows.length)}
            </span>
          )}
        </div>
      )}

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((c) => (
            <span
              key={c.key}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-xs text-fg"
            >
              {c.label}
              <button
                type="button"
                onClick={c.onRemove}
                aria-label={t('table.chipRemove', { chip: c.label })}
                className="rounded-full p-0.5 text-fg-subtle hover:bg-surface-muted hover:text-fg"
              >
                <X size={12} aria-hidden />
              </button>
            </span>
          ))}
          {chips.length > 1 && (
            <button type="button" className={btnLink} onClick={clearAll}>
              {t('table.clearAll')}
            </button>
          )}
        </div>
      )}

      {manual.error && <p className="text-xs text-danger">{manual.error}</p>}

      {truncated && (
        <p className="rounded-lg border border-warning-border bg-warning-soft px-3 py-2 text-xs text-warning-soft-fg">
          {t('table.truncated', { n: truncatedAt })}
        </p>
      )}

      {/* El scroll vertical vive aquí dentro (con tope de alto) para que el encabezado quede fijo: con `overflow`
          en un antepasado, `sticky` sólo se pega a ese contenedor. Una lista corta no llega al tope y no cambia. */}
      <div className="max-h-[calc(100vh-11rem)] overflow-auto rounded-lg border border-line bg-surface">
        <table
          className={`w-full border-collapse text-sm ${fixedLayout ? 'table-fixed min-w-[880px]' : ''}`}
        >
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-fg-muted">
              {reorder && (
                <th className="sticky top-0 z-10 w-8 bg-surface px-2 py-2 shadow-[inset_0_-1px_0_var(--line)]">
                  <span className="sr-only">{t('table.reorder')}</span>
                </th>
              )}
              {selectable && (
                <th className="sticky top-0 z-10 w-9 bg-surface px-3 py-2 shadow-[inset_0_-1px_0_var(--line)]">
                  <input
                    ref={headerRef}
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    aria-label={t('table.selectAll')}
                    className={checkboxCls}
                  />
                </th>
              )}
              {shownCols.map((i) => {
                const c = columns[i]!;
                const key = columnId(c.header, i);
                const thCls = `sticky top-0 z-10 bg-surface px-3 py-2 font-medium shadow-[inset_0_-1px_0_var(--line)] ${
                  c.className ?? ''
                }`;
                const active = sort?.index === i;
                if (!c.sortable) {
                  return (
                    <th key={key} className={thCls}>
                      {c.header}
                    </th>
                  );
                }
                return (
                  <th
                    key={key}
                    // `aria-sort` es lo que hace que un lector de pantalla anuncie el orden actual.
                    aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                    className={`group ${thCls}`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(i)}
                      className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-fg"
                    >
                      {c.header}
                      <span
                        aria-hidden
                        className={
                          active ? 'text-fg' : 'text-fg-subtle opacity-0 group-hover:opacity-100'
                        }
                      >
                        {active ? (sort.dir === 'asc' ? '↑' : '↓') : '↕'}
                      </span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {groups
              ? groups.map((g) => (
                  <Fragment key={`g:${g.key}`}>
                    <tr>
                      <th
                        colSpan={totalCols}
                        scope="colgroup"
                        className="border-b border-line-subtle bg-surface-muted px-3 py-1.5 text-left text-xs font-medium text-fg"
                      >
                        {g.key || t('table.groupEmpty')}{' '}
                        <span className="text-fg-subtle">({g.rows.length})</span>
                      </th>
                    </tr>
                    {g.rows.map(renderRow)}
                  </Fragment>
                ))
              : orderedRows.map(renderRow)}
          </tbody>
        </table>
        {visibleRows.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-fg-muted">{t('table.noMatches')}</p>
        )}
      </div>

      {menu && (
        <RowMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            ...(() => {
              const link = menu.row.querySelector<HTMLAnchorElement>('a[href]');
              return link
                ? [
                    { label: t('table.open'), onSelect: () => link.click() },
                    {
                      label: t('table.openNewTab'),
                      onSelect: () => window.open(link.href, '_blank', 'noopener'),
                    },
                  ]
                : [];
            })(),
            ...(selectable
              ? [
                  {
                    label: selected.has(menu.id) ? t('table.unselect') : t('table.select'),
                    onSelect: () => toggleOne(menu.id),
                  },
                ]
              : []),
            ...actions.map((a) => ({
              label: a.verb,
              danger: a.danger,
              onSelect: () => void doAction(a, [menu.id]),
            })),
          ]}
        />
      )}
    </div>
  );
}

/** Menú contextual de una fila, en la posición del clic. Teclado: flechas, Enter, Escape. */
function RowMenu({
  x,
  y,
  items,
  onClose,
}: {
  x: number;
  y: number;
  items: { label: string; onSelect: () => void; danger?: boolean }[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);

  useEffect(() => {
    returnTo.current = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onScroll = () => onClose();
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [onClose]);

  const close = () => {
    onClose();
    returnTo.current?.focus?.();
  };

  // Que no se salga de la pantalla por la derecha o por abajo.
  const left = Math.min(x, (typeof window === 'undefined' ? x : window.innerWidth) - 232);
  const top = Math.min(
    y,
    (typeof window === 'undefined' ? y : window.innerHeight) - (items.length * 36 + 16),
  );

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={t('table.rowMenu')}
      style={{ left, top }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' || e.key === 'Tab') {
          e.preventDefault();
          close();
          return;
        }
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const opts = [
          ...(ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []),
        ];
        const i = opts.indexOf(document.activeElement as HTMLButtonElement);
        opts[
          e.key === 'ArrowDown' ? (i + 1) % opts.length : (i - 1 + opts.length) % opts.length
        ]?.focus();
      }}
      className="fixed z-50 w-56 overflow-hidden rounded-lg border border-line bg-surface-overlay py-1 shadow-lg"
    >
      {items.map((it) => (
        <button
          key={it.label}
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            it.onSelect();
          }}
          className={`block w-full px-3 py-2 text-left text-sm hover:bg-surface-muted ${it.danger ? 'text-danger' : 'text-fg'}`}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Menú «Vistas» (M52): las vistas guardadas de esta tabla, para aplicarlas o borrarlas, y guardar la actual con un
 * nombre. Se cargan al abrir el menú, no al pintar la tabla: una página con tres tablas no hace tres peticiones.
 * Borrar no pregunta: el aviso ofrece Deshacer, que la vuelve a guardar igual.
 */
function SavedViews({
  viewKey,
  current,
  onApply,
}: {
  viewKey: string;
  current: () => TableViewState;
  onApply: (v: TableViewState) => void;
}) {
  const [views, setViews] = useState<SavedView[] | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await getJson<SavedView[]>(
      `/api/v1/saved-views?key=${encodeURIComponent(viewKey)}`,
    );
    if (res.error) setErr(res.error.message);
    else setViews(res.data ?? []);
  }, [viewKey]);

  async function save(viewName: string, state: TableViewState) {
    setBusy(true);
    setErr(null);
    const res = await postJson('/api/v1/saved-views', { viewKey, name: viewName, state });
    setBusy(false);
    if (res.error) {
      setErr(res.error.message);
      return false;
    }
    await load();
    return true;
  }

  return (
    <Popover label={t('table.views')} icon={Bookmark}>
      {(close) => (
        <ViewsBody onOpen={load}>
          <div className="flex flex-col gap-2 text-sm">
            {views === null ? (
              <p className="text-xs text-fg-muted">{t('table.viewsLoading')}</p>
            ) : views.length === 0 ? (
              <p className="text-xs text-fg-muted">{t('table.viewsEmpty')}</p>
            ) : (
              <ul className="flex flex-col gap-0.5">
                {views.map((v) => (
                  <li key={v.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate rounded-lg px-2 py-1.5 text-left hover:bg-surface-muted"
                      onClick={() => {
                        onApply(v.state);
                        toast({ message: t('table.viewApplied', { name: v.name }) });
                        close();
                      }}
                    >
                      {v.name}
                    </button>
                    <button
                      type="button"
                      aria-label={t('table.viewDelete', { name: v.name })}
                      className={buttonCls('icon', 'sm')}
                      onClick={async () => {
                        const res = await deleteJson(`/api/v1/saved-views/${v.id}`);
                        if (res.error) {
                          setErr(res.error.message);
                          return;
                        }
                        await load();
                        toast({
                          message: t('table.viewDeleted', { name: v.name }),
                          action: {
                            label: t('common.undo'),
                            onClick: () => void save(v.name, v.state),
                          },
                        });
                      }}
                    >
                      <X size={14} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <form
              className="flex flex-col gap-1.5 border-t border-line-subtle pt-2"
              onSubmit={async (e) => {
                e.preventDefault();
                const n = name.trim();
                if (!n) return;
                if (await save(n, current())) {
                  toast({ message: t('table.viewSaved', { name: n }) });
                  setName('');
                }
              }}
            >
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('table.viewName')}
                aria-label={t('table.viewName')}
                maxLength={100}
                className={fieldCls}
              />
              <button
                type="submit"
                disabled={busy || !name.trim()}
                className={`${btnPrimary} self-start`}
              >
                {t('table.viewSave')}
              </button>
              <p className="text-xs text-fg-subtle">{t('table.viewHint')}</p>
              {err && <p className="text-xs text-danger">{err}</p>}
            </form>
          </div>
        </ViewsBody>
      )}
    </Popover>
  );
}

/** Lanza `onOpen` al montarse (el `Popover` monta su contenido al abrirse). */
function ViewsBody({ onOpen, children }: { onOpen: () => void; children: ReactNode }) {
  useEffect(() => {
    onOpen();
  }, [onOpen]);
  return <>{children}</>;
}
