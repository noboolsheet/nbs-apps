import { describe, it, expect } from 'vitest';
import { fold, highlight, matchActions, paletteActions } from './palette';

describe('paleta ⌘K (plan UI/UX, fase 2)', () => {
  it('ofrece ir a cada página del menú y crear lo de «＋ Crear»', () => {
    const ids = paletteActions().map((a) => a.id);
    expect(ids).toContain('go:/crm/clients');
    expect(ids).toContain('go:/tasks');
    expect(ids).toContain('create:task');
    expect(ids).not.toContain('create:contract');
  });

  it('filtra por todas las palabras, sin tildes y en cualquier orden', () => {
    const acts = paletteActions();
    expect(matchActions(acts, 'clientes crm').map((a) => a.id)).toContain('go:/crm/clients');
    expect(matchActions(acts, 'factura').map((a) => a.id)).toContain('create:invoice');
    expect(matchActions(acts, 'colaboracion').length).toBeGreaterThan(0);
    expect(matchActions(acts, '')).toEqual([]);
  });

  it('resalta la coincidencia y devuelve el texto original, con sus tildes', () => {
    expect(highlight('Publicación web', 'publicacion')).toEqual([
      { text: 'Publicación', match: true },
      { text: ' web', match: false },
    ]);
    expect(highlight('Web y redes', 'red')).toEqual([
      { text: 'Web y ', match: false },
      { text: 'red', match: true },
      { text: 'es', match: false },
    ]);
    expect(highlight('Algo', '')).toEqual([{ text: 'Algo', match: false }]);
    expect(fold('ÁÉÍ')).toBe('aei');
  });
});
