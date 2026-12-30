import { describe, it, expect } from 'vitest';
import { byMonth, decisionChains, docKind, folderAncestors, folderTree, inFolder, learningTopics, NO_FOLDER, ROOT_FOLDER, visibleFolders } from './knowledge-views';

describe('folderTree / inFolder', () => {
  const paths = ['', 'Clientes/Alondra', 'Clientes/Alondra', 'Clientes/Zeta/2026', 'Admin', null];
  it('cuenta subcarpetas, incluye las intermedias y ordena en profundidad', () => {
    const tree = folderTree(paths);
    expect(tree.root).toBe(5);
    expect(tree.unfiled).toBe(1);
    expect(tree.folders.map((f) => `${'  '.repeat(f.depth)}${f.name}:${f.count}`)).toEqual([
      'Admin:1',
      'Clientes:3',
      '  Alondra:2',
      '  Zeta:1',
      '    2026:1',
    ]);
  });
  it('una carpeta incluye sus hijas, pero no a las que sólo empiezan igual', () => {
    expect(inFolder('Clientes/Alondra', 'Clientes')).toBe(true);
    expect(inFolder('ClientesViejos', 'Clientes')).toBe(false);
    expect(inFolder('', ROOT_FOLDER)).toBe(true);
    expect(inFolder(null, ROOT_FOLDER)).toBe(false);
    expect(inFolder(null, NO_FOLDER)).toBe(true);
    expect(inFolder(null, null)).toBe(true);
  });
});

describe('docKind', () => {
  it('reconoce las familias por MIME', () => {
    expect(docKind('application/pdf')).toBe('pdf');
    expect(docKind('application/vnd.openxmlformats-officedocument.wordprocessingml.document')).toBe('text');
    expect(docKind('application/vnd.google-apps.spreadsheet')).toBe('sheet');
    expect(docKind('application/vnd.google-apps.presentation')).toBe('slides');
    expect(docKind('image/png')).toBe('image');
    expect(docKind(null)).toBe('other');
  });
});

describe('learningTopics', () => {
  it('deriva el % del estado y deja «sin tema» al final', () => {
    const topics = learningTopics([
      { sector: 'IA', status: 'COMPLETED' },
      { sector: 'IA', status: 'IN_PROGRESS' },
      { sector: 'SEO', status: 'PLANNED' },
      { sector: null, status: 'COMPLETED' },
    ]);
    expect(topics).toEqual([
      { sector: 'SEO', total: 1, completed: 0, pct: 0 },
      { sector: 'IA', total: 2, completed: 1, pct: 50 },
      { sector: null, total: 1, completed: 1, pct: 100 },
    ]);
  });
});

describe('decisionChains / byMonth', () => {
  const d = (id: string, sup: string | null, date: string) => ({ id, supersedesDecisionId: sup, decidedAt: null, createdAt: date });
  it('arma la cadena de la antigua a la vigente y la comparte entre sus eslabones', () => {
    const rows = [d('c', 'b', '2026-03-01'), d('a', null, '2026-01-01'), d('b', 'a', '2026-02-01'), d('x', null, '2026-02-15'), d('y', 'gone', '2026-02-20')];
    const chains = decisionChains(rows);
    expect(chains.get('a')!.map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(chains.get('c')).toBe(chains.get('a'));
    expect(chains.has('x')).toBe(false);
    expect(chains.has('y')).toBe(false);
  });
  it('no se cuelga con un ciclo', () => {
    const chains = decisionChains([d('a', 'b', '2026-01-01'), d('b', 'a', '2026-01-02')]);
    expect(chains.get('a')!.length).toBe(2);
  });
  it('agrupa por mes, lo reciente primero', () => {
    const groups = byMonth([d('a', null, '2026-01-05'), d('b', null, '2026-02-01'), d('c', null, '2026-01-20')]);
    expect(groups.map((g) => [g.month, g.items.map((i) => i.id)])).toEqual([
      ['2026-02', ['b']],
      ['2026-01', ['c', 'a']],
    ]);
  });
});

describe('árbol de carpetas desplegable (owner 2026-12-30)', () => {
  const { folders } = folderTree(['Clientes/Alondra/Fotos', 'Clientes/Tempsa', 'Plantillas']);
  it('sin nada desplegado sólo se ven las de primer nivel, y las que tienen hijas llevan flecha', () => {
    const { visible, parents } = visibleFolders(folders, new Set());
    expect(visible.map((f) => f.path)).toEqual(['Clientes', 'Plantillas']);
    expect([...parents].sort()).toEqual(['Clientes', 'Clientes/Alondra']);
  });
  it('una carpeta se ve sólo si todas sus antecesoras están desplegadas', () => {
    expect(visibleFolders(folders, new Set(['Clientes'])).visible.map((f) => f.path)).toEqual([
      'Clientes',
      'Clientes/Alondra',
      'Clientes/Tempsa',
      'Plantillas',
    ]);
    expect(visibleFolders(folders, new Set(['Clientes/Alondra'])).visible.map((f) => f.path)).toEqual(['Clientes', 'Plantillas']);
  });
  it('al entrar en una carpeta nacen desplegadas ella y sus antecesoras', () => {
    expect(folderAncestors('Clientes/Alondra/Fotos')).toEqual(['Clientes', 'Clientes/Alondra', 'Clientes/Alondra/Fotos']);
    expect(folderAncestors(null)).toEqual([]);
  });
});
