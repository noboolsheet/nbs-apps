import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Todos los `.tsx` de la web (vistas y componentes). */
function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'node_modules' || name.startsWith('.') ? [] : tsxFiles(p);
    return p.endsWith('.tsx') ? [p] : [];
  });
}

describe('confirmaciones (plan UI/UX, fase 1)', () => {
  it('nadie usa el confirm() del navegador: se pregunta con confirmDialog', () => {
    const web = join(__dirname, '..', '..');
    const offenders = [...tsxFiles(join(web, 'app')), ...tsxFiles(join(web, 'components'))].filter((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .some((l) => !/^\s*(\/\/|\*)/.test(l) && /(^|[^.\w])(window\.)?confirm\(/.test(l)),
    );
    expect(offenders).toEqual([]);
  });
});
