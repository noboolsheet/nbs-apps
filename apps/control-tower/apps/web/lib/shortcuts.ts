import type { MessageKey } from './i18n';

/**
 * Atajos de teclado (plan UI/UX, fase 2). Lógica pura: qué hace una tecla según la anterior. El componente
 * `Shortcuts` escucha el teclado y ejecuta lo que esto devuelva.
 *
 * - `?` ayuda · `/` buscar · `N` crear (abre «＋ Crear»)
 * - `G` y luego `H` Inicio · `C` Calendario · `P` Colaboraciones · `T` Tareas (la segunda tecla, en menos de 1,5 s)
 *
 * **No hacen nada** mientras se escribe en un campo, ni con ⌘/Ctrl/Alt pulsados: así no pisan al navegador ni a lo
 * que estás escribiendo. ⌘K sigue siendo cosa de la paleta.
 */
export type ShortcutCommand =
  | { kind: 'help' }
  | { kind: 'search' }
  | { kind: 'create' }
  | { kind: 'go'; href: string }
  | { kind: 'pending' } // se pulsó G: se espera la segunda tecla
  | null;

export const GO_TARGETS: Record<string, { href: string; key: MessageKey }> = {
  h: { href: '/', key: 'nav.home' },
  c: { href: '/calendar', key: 'nav.calendar' },
  p: { href: '/projects', key: 'nav.projects' },
  t: { href: '/tasks', key: 'nav.tasks' },
};

export const SEQUENCE_MS = 1500;

/** `prefixAt`: cuándo se pulsó la G anterior, o `null`. */
export function interpretKey(key: string, prefixAt: number | null, now: number): ShortcutCommand {
  const k = key.toLowerCase();
  if (prefixAt !== null && now - prefixAt <= SEQUENCE_MS) {
    const target = GO_TARGETS[k];
    return target ? { kind: 'go', href: target.href } : null;
  }
  if (key === '?') return { kind: 'help' };
  if (key === '/') return { kind: 'search' };
  if (k === 'n') return { kind: 'create' };
  if (k === 'g') return { kind: 'pending' };
  return null;
}

/** ¿El foco está en algo donde se escribe? Entonces las teclas son texto, no atajos. */
export function isTypingTarget(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes(
      type,
    );
  }
  return (el as HTMLElement).isContentEditable === true;
}
