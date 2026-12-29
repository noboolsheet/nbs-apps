import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'node_modules' || name.startsWith('.') ? [] : tsxFiles(p);
    return p.endsWith('.tsx') ? [p] : [];
  });
}

describe('ruta de navegación (plan UI/UX, fase 1; F-47)', () => {
  // La ruta la pinta el shell desde `lib/nav.ts`. Nueve páginas seguían escribiendo la suya a mano
  // (`<nav>Negocio / Procesos</nav>`) y salía dos veces. Un `<nav>` legítimo de una página (los indicadores de
  // Inicio, el resumen del CRM) dice qué es con `aria-label`; las rutas hechas a mano no lo llevaban.
  it('ninguna página pinta un <nav> sin aria-label', () => {
    const app = join(__dirname, '..', '..', 'app');
    const offenders = tsxFiles(app).filter((f) =>
      [...readFileSync(f, 'utf8').matchAll(/<nav\b[^>]*>/g)].some((m) => !/aria-label/.test(m[0])),
    );
    expect(offenders).toEqual([]);
  });
});
