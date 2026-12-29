import { describe, it, expect } from 'vitest';
import {
  columnId,
  fromViewState,
  groupRows,
  layoutColumns,
  moveColumn,
  toViewState,
  viewKeyFor,
} from './table-view';

const H = ['Nombre', 'Estado', 'Prioridad', ''];
const fmt = (d: Date) => d.toISOString().slice(0, 10);

describe('estado de tabla y vistas guardadas (fase 3, M52)', () => {
  it('una columna sin cabecera se identifica por su posición', () => {
    expect(columnId('', 3)).toBe('#3');
    expect(viewKeyFor('/crm/clients', H)).toBe('/crm/clients|Nombre|Estado|Prioridad|#3');
  });

  it('una vista viaja por nombre de columna y vuelve a los mismos índices', () => {
    const state = {
      query: 'web',
      facets: { 1: 'Activo' },
      sort: { index: 2, dir: 'desc' as const },
      group: 1,
      hidden: ['Prioridad'],
      order: ['Estado'],
      density: 'compact' as const,
    };
    const saved = toViewState(state, H);
    expect(saved.facets).toEqual({ Estado: 'Activo' });
    expect(saved.sort).toEqual({ column: 'Prioridad', dir: 'desc' });
    expect(fromViewState(saved, H, 'comfortable')).toEqual(state);
  });

  it('si la tabla gana una columna, la vista vieja sigue apuntando a las mismas', () => {
    const saved = toViewState(
      {
        query: '',
        facets: { 1: 'Activo' },
        sort: null,
        group: 1,
        hidden: [],
        order: [],
        density: 'comfortable',
      },
      H,
    );
    const back = fromViewState(saved, ['Cliente', ...H], 'comfortable');
    expect(back.facets).toEqual({ 2: 'Activo' });
    expect(back.group).toBe(2);
    // Lo que nombra una columna que ya no está se ignora.
    expect(
      fromViewState({ sort: { column: 'Borrada', dir: 'asc' }, hidden: ['Borrada'] }, H, 'compact'),
    ).toMatchObject({
      sort: null,
      hidden: [],
      density: 'compact',
    });
  });

  it('columnas: primero las movidas, luego el resto, sin las ocultas y nunca ninguna', () => {
    expect(layoutColumns(H, ['Prioridad'], [])).toEqual([2, 0, 1, 3]);
    expect(layoutColumns(H, [], ['Estado'])).toEqual([0, 2, 3]);
    expect(layoutColumns(H, [], H.map(columnId))).toEqual([0]);
    expect(moveColumn(H, [], 'Estado', -1)).toEqual(['Estado', 'Nombre', 'Prioridad', '#3']);
    expect(moveColumn(H, [], 'Nombre', -1)).toEqual(['Nombre', 'Estado', 'Prioridad', '#3']);
  });

  it('agrupa por el texto de la columna, en orden y con «sin valor» al final', () => {
    const rows = [
      { id: 'a', values: ['x', 'Pausado'] },
      { id: 'b', values: ['y', null] },
      { id: 'c', values: ['z', 'Activo'] },
      { id: 'd', values: ['w', 'Activo'] },
    ];
    expect(groupRows(rows, 1, fmt).map((g) => [g.key, g.rows.map((r) => r.id)])).toEqual([
      ['Activo', ['c', 'd']],
      ['Pausado', ['a']],
      ['', ['b']],
    ]);
  });
});
