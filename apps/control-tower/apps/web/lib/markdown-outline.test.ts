import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { headingSlug, markdownOutline } from './markdown-outline';

describe('índice de la guía (owner 2026-12-30)', () => {
  it('el id no lleva acentos, signos ni formato', () => {
    expect(headingSlug('Principio clave: cada dato tiene un solo dueño')).toBe('principio-clave-cada-dato-tiene-un-solo-dueno');
    expect(headingSlug('### 1. Permisos por rol (quién puede hacer qué)')).toBe('1-permisos-por-rol-quien-puede-hacer-que');
    expect(headingSlug('La **Bandeja** y `knowledge_inbox`')).toBe('la-bandeja-y-knowledge-inbox');
  });

  it('sólo ## y ###, en orden, con id único y fuera de los bloques de código', () => {
    const md = ['# Título', '## Uno', '### Ejemplo', '```', '## No', '```', '## Dos', '### Ejemplo'].join('\n');
    const { items, ids } = markdownOutline(md);
    expect(items).toEqual([
      { level: 2, text: 'Uno', id: 'uno' },
      { level: 3, text: 'Ejemplo', id: 'ejemplo' },
      { level: 2, text: 'Dos', id: 'dos' },
      { level: 3, text: 'Ejemplo', id: 'ejemplo-2' },
    ]);
    expect(ids.get(0)).toBe('titulo');
    expect(ids.has(4)).toBe(false);
  });

  it('la guía real tiene índice y ningún id repetido', () => {
    const guide = readFileSync(join(__dirname, '..', 'content', 'user-guide.md'), 'utf8');
    const { items } = markdownOutline(guide);
    expect(items.length).toBeGreaterThan(8);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });
});
