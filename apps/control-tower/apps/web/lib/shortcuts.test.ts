import { describe, it, expect } from 'vitest';
import { interpretKey, SEQUENCE_MS } from './shortcuts';

describe('atajos de teclado (plan UI/UX, fase 2)', () => {
  it('teclas sueltas', () => {
    expect(interpretKey('?', null, 0)).toEqual({ kind: 'help' });
    expect(interpretKey('/', null, 0)).toEqual({ kind: 'search' });
    expect(interpretKey('n', null, 0)).toEqual({ kind: 'create' });
    expect(interpretKey('N', null, 0)).toEqual({ kind: 'create' });
    expect(interpretKey('x', null, 0)).toBeNull();
  });

  it('G y luego otra tecla navega, si llega a tiempo', () => {
    expect(interpretKey('g', null, 0)).toEqual({ kind: 'pending' });
    expect(interpretKey('t', 1000, 1000 + SEQUENCE_MS)).toEqual({ kind: 'go', href: '/tasks' });
    expect(interpretKey('H', 0, 100)).toEqual({ kind: 'go', href: '/' });
    // Tarde: la T vuelve a ser una tecla suelta (que no hace nada).
    expect(interpretKey('t', 0, SEQUENCE_MS + 1)).toBeNull();
    // Tras la G, una tecla que no es destino no hace nada (y no abre «crear»).
    expect(interpretKey('n', 0, 10)).toBeNull();
  });
});
