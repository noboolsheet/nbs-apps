import { describe, it, expect } from 'vitest';
import { mismatchedProps } from './sync-notion-entity';

describe('propiedades de Notion con otro tipo', () => {
  it('avisa de «Service» relación cuando CT la escribe como texto (el 400 del 2026-12-27)', () => {
    const fields = [
      { prop: 'Client', kind: 'text' as const },
      { prop: 'Service', kind: 'text' as const },
    ];
    expect(mismatchedProps(fields, { Client: 'rich_text', Service: 'relation' })).toEqual([
      { prop: 'Service', expected: 'rich_text', actual: 'relation' },
    ]);
  });

  it('con el tipo correcto, o sin la propiedad en Notion, no hay nada que avisar', () => {
    const fields = [
      { prop: 'Service', kind: 'relation' as const },
      { prop: 'Target', kind: 'date' as const },
    ];
    expect(mismatchedProps(fields, { Service: 'relation' })).toEqual([]);
  });
});
