import { NAV_SECTIONS, navLabel } from './nav';
import { createLabel, globalCreateGroups } from './record-registry';
import { t } from './i18n';

/**
 * Lógica pura de la paleta ⌘K (plan UI/UX, fase 2): las **acciones** que ofrece además de buscar, cómo se filtran
 * por lo escrito y cómo se trocea un texto para resaltar la coincidencia. Sin React, para poder probarla.
 */
export type PaletteAction =
  | { kind: 'go'; id: string; label: string; href: string }
  | { kind: 'create'; id: string; label: string; entity: string };

/** Quita tildes y pasa a minúsculas: «publicacion» encuentra «Publicación». */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** Ir a cada sección y a cada subpágina del menú, y crear lo que sale en «＋ Crear». */
export function paletteActions(): PaletteAction[] {
  const go: PaletteAction[] = NAV_SECTIONS.flatMap((s) => [
    {
      kind: 'go' as const,
      id: `go:${s.href}`,
      label: t('palette.goTo', { page: t(s.key) }),
      href: s.href,
    },
    ...(s.children ?? []).map((href) => ({
      kind: 'go' as const,
      id: `go:${href}`,
      label: t('palette.goTo', { page: `${t(s.key)} › ${navLabel(href)}` }),
      href,
    })),
  ]);
  const create: PaletteAction[] = globalCreateGroups().flatMap((g) =>
    g.entities.map((entity) => ({
      kind: 'create' as const,
      id: `create:${entity}`,
      label: createLabel(entity),
      entity,
    })),
  );
  return [...create, ...go];
}

/** Acciones cuyo texto contiene **todas** las palabras escritas (en cualquier orden, sin tildes). */
export function matchActions(actions: PaletteAction[], query: string, max = 6): PaletteAction[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return actions.filter((a) => words.every((w) => fold(a.label).includes(w))).slice(0, max);
}

/**
 * Trocea `text` en tramos marcados donde aparece alguna palabra de `query`, sin distinguir tildes ni mayúsculas.
 * Devuelve el texto **original** (con sus tildes), sólo partido.
 */
export function highlight(text: string, query: string): { text: string; match: boolean }[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0 || !text) return [{ text, match: false }];
  // `fold` conserva la longitud carácter a carácter en el español habitual (á→a): así los índices valen para el original.
  const folded = fold(text);
  if (folded.length !== text.length) return [{ text, match: false }];
  const marks = new Array<boolean>(text.length).fill(false);
  for (const w of words) {
    let i = folded.indexOf(w);
    while (i !== -1) {
      for (let k = i; k < i + w.length; k++) marks[k] = true;
      i = folded.indexOf(w, i + w.length);
    }
  }
  const out: { text: string; match: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = out[out.length - 1];
    if (last && last.match === marks[i]) last.text += text[i];
    else out.push({ text: text[i]!, match: marks[i]! });
  }
  return out;
}
