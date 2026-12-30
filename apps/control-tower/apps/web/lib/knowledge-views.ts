/**
 * Lógica pura de las vistas de Conocimiento (plan UI/UX, fase 7): el árbol de carpetas del explorador de
 * Documentos, la ruta de aprendizaje y la línea temporal de decisiones. Sin IO, con test.
 */

// ── Documentos ──────────────────────────────────────────────────────────────

/** Valor de `?folder=` para la raíz de Drive (su `folder_path` es `''`, que en la URL no se distingue de «nada»). */
export const ROOT_FOLDER = '/';
/** Valor de `?folder=` para los documentos sin carpeta conocida (sin sincronizar desde M54, o creados a mano). */
export const NO_FOLDER = '~';

export interface FolderNode {
  /** Ruta completa («Clientes/Alondra»); la raíz es `ROOT_FOLDER`. */
  path: string;
  name: string;
  depth: number;
  /** Documentos dentro, **contando subcarpetas**: es lo que se ve al entrar. */
  count: number;
}

/**
 * Árbol de carpetas a partir de las rutas de los documentos. Incluye las carpetas intermedias aunque no tengan
 * ficheros propios (si no, «Clientes» no aparecería cuando sólo hay ficheros en «Clientes/Alondra»). Orden
 * alfabético en profundidad: cada carpeta va seguida de sus hijas.
 */
export function folderTree(paths: (string | null)[]): { root: number; folders: FolderNode[]; unfiled: number } {
  const counts = new Map<string, number>();
  let unfiled = 0;
  for (const p of paths) {
    if (p == null) {
      unfiled++;
      continue;
    }
    if (p === '') continue;
    const parts = p.split('/');
    for (let i = 1; i <= parts.length; i++) {
      const key = parts.slice(0, i).join('/');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  const folders = [...counts.entries()]
    .sort(([a], [b]) => a.split('/').join('\u0000').localeCompare(b.split('/').join('\u0000'), 'es'))
    .map(([path, count]) => {
      const parts = path.split('/');
      return { path, name: parts[parts.length - 1]!, depth: parts.length - 1, count };
    });
  // `root` = todo lo que tiene carpeta conocida (lo que se ve al entrar en la raíz, subcarpetas incluidas).
  return { root: paths.length - unfiled, folders, unfiled };
}

/** Carpeta madre de una ruta (`a/b/c` → `a/b`); de primer nivel, `null`. */
export function parentFolder(path: string): string | null {
  const i = path.lastIndexOf('/');
  return i < 0 ? null : path.slice(0, i);
}

/**
 * Carpetas del árbol que se ven con las `expanded` desplegadas (owner 2026-12-30): las de primer nivel siempre, y
 * las demás sólo si todas sus antecesoras están desplegadas. `parents` = las que tienen subcarpetas (llevan flecha).
 */
export function visibleFolders(
  folders: FolderNode[],
  expanded: ReadonlySet<string>,
): { visible: FolderNode[]; parents: Set<string> } {
  const parents = new Set(folders.map((f) => parentFolder(f.path)).filter((p): p is string => p != null));
  const shown = (path: string): boolean => {
    const up = parentFolder(path);
    return up == null || (expanded.has(up) && shown(up));
  };
  return { visible: folders.filter((f) => shown(f.path)), parents };
}

/** Las antecesoras de una carpeta (y ella misma): lo que nace desplegado al entrar en ella. */
export function folderAncestors(path: string | null): string[] {
  if (!path) return [];
  const parts = path.split('/');
  return parts.map((_, i) => parts.slice(0, i + 1).join('/'));
}

/** ¿El documento está en la carpeta elegida (o en una de sus subcarpetas)? `null` = todas. */
export function inFolder(docPath: string | null, folder: string | null): boolean {
  if (folder == null) return true;
  if (folder === NO_FOLDER) return docPath == null;
  if (docPath == null) return false;
  if (folder === ROOT_FOLDER) return true;
  return docPath === folder || docPath.startsWith(`${folder}/`);
}

export type DocKind = 'pdf' | 'text' | 'sheet' | 'slides' | 'image' | 'other';

/** Familia de un fichero por su tipo MIME: decide el icono y la etiqueta de la vista previa. */
export function docKind(mime: string | null | undefined): DocKind {
  const m = (mime ?? '').toLowerCase();
  if (m === 'application/pdf') return 'pdf';
  if (m.startsWith('image/')) return 'image';
  if (m.includes('spreadsheet') || m.includes('excel') || m === 'text/csv') return 'sheet';
  if (m.includes('presentation') || m.includes('powerpoint')) return 'slides';
  if (m.includes('document') || m.includes('word') || m.startsWith('text/') || m.includes('epub')) return 'text';
  return 'other';
}

// ── Aprendizaje ─────────────────────────────────────────────────────────────

/** Columnas de la ruta, en el orden en que se recorre (lo pausado, aparte, al final). */
export const LEARNING_COLUMNS = ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'PAUSED'] as const;

export interface LearningTopic {
  /** `null` = sin tema. */
  sector: string | null;
  total: number;
  completed: number;
  /** Completados / total, en %. **Derivado del estado** (owner 2026-12-29): no hay progreso por ítem. */
  pct: number;
}

/** Avance por tema: lo completado sobre el total. Temas con más pendiente primero; «sin tema», al final. */
export function learningTopics(items: { sector: string | null; status: string }[]): LearningTopic[] {
  const by = new Map<string | null, { total: number; completed: number }>();
  for (const i of items) {
    const k = i.sector?.trim() || null;
    const cur = by.get(k) ?? { total: 0, completed: 0 };
    cur.total++;
    if (i.status === 'COMPLETED') cur.completed++;
    by.set(k, cur);
  }
  return [...by.entries()]
    .map(([sector, v]) => ({ sector, ...v, pct: Math.round((v.completed / v.total) * 100) }))
    .sort((a, b) => (a.sector == null ? 1 : b.sector == null ? -1 : a.pct - b.pct || a.sector.localeCompare(b.sector, 'es')));
}

// ── Decisiones ──────────────────────────────────────────────────────────────

export interface DecisionLike {
  id: string;
  supersedesDecisionId: string | null;
  decidedAt: Date | string | null;
  createdAt: Date | string;
}

/** Fecha que manda en la línea temporal: cuándo se decidió y, si no consta, cuándo se anotó. */
export function decisionDate(d: DecisionLike): string {
  return new Date(d.decidedAt ?? d.createdAt).toISOString();
}

/**
 * Cadena de reemplazo de cada decisión (ADR-006), **de la más antigua a la vigente**. Sólo se devuelven las de dos o
 * más eslabones. Una referencia a una decisión que no está en la lista (archivada) corta la cadena ahí, y un ciclo
 * —no debería existir— no cuelga el cálculo.
 */
export function decisionChains<T extends DecisionLike>(rows: T[]): Map<string, T[]> {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const newer = new Map<string, T>();
  for (const r of rows) if (r.supersedesDecisionId && byId.has(r.supersedesDecisionId)) newer.set(r.supersedesDecisionId, r);
  const out = new Map<string, T[]>();
  for (const r of rows) {
    if (out.has(r.id)) continue;
    // Hasta el principio…
    let first = r;
    const seen = new Set([r.id]);
    while (first.supersedesDecisionId && byId.has(first.supersedesDecisionId) && !seen.has(first.supersedesDecisionId)) {
      first = byId.get(first.supersedesDecisionId)!;
      seen.add(first.id);
    }
    // …y hacia delante.
    const chain = [first];
    const walked = new Set([first.id]);
    let cur = newer.get(first.id);
    while (cur && !walked.has(cur.id)) {
      chain.push(cur);
      walked.add(cur.id);
      cur = newer.get(cur.id);
    }
    if (chain.length > 1) for (const c of chain) out.set(c.id, chain);
  }
  return out;
}

/** Agrupa por mes (`YYYY-MM`), lo más reciente primero, y dentro del mes también. */
export function byMonth<T extends DecisionLike>(rows: T[]): { month: string; items: T[] }[] {
  const sorted = [...rows].sort((a, b) => decisionDate(b).localeCompare(decisionDate(a)));
  const groups: { month: string; items: T[] }[] = [];
  for (const r of sorted) {
    const month = decisionDate(r).slice(0, 7);
    const last = groups[groups.length - 1];
    if (last?.month === month) last.items.push(r);
    else groups.push({ month, items: [r] });
  }
  return groups;
}
