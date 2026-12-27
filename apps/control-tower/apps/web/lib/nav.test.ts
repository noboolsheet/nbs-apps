import { describe, it, expect } from 'vitest';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NAV_SECTIONS, PAGE_TITLES, breadcrumbs, sectionOf, staticTitle } from './nav';

/** Rutas de las páginas de `app/(app)`, sacadas del árbol de ficheros (`/crm/clients`, `/projects/[id]`…). */
function appRoutes(dir: string, base = ''): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (!statSync(p).isDirectory()) return name === 'page.tsx' ? [base || '/'] : [];
    return appRoutes(p, `${base}/${name}`);
  });
}

const ROUTES = appRoutes(join(__dirname, '..', 'app', '(app)'));
/** Redirige a otra página: nunca se llega a pintar, así que no necesita nombre. */
const REDIRECTS = new Set(['/payments']);

describe('mapa de navegación (F-44)', () => {
  it('toda página fija tiene nombre, para que «Más usados» no lo lea del DOM', () => {
    const fixed = ROUTES.filter((r) => !r.includes('[') && !REDIRECTS.has(r));
    expect(fixed.length).toBeGreaterThan(10);
    expect(fixed.filter((r) => staticTitle(r) === null)).toEqual([]);
  });

  it('no hay nombres para rutas que ya no existen', () => {
    const known = new Set(ROUTES);
    const stale = [...NAV_SECTIONS.map((s) => s.href), ...Object.keys(PAGE_TITLES)].filter((r) => !known.has(r));
    expect(stale).toEqual([]);
  });

  it('las fichas con id no tienen nombre fijo y sí sección', () => {
    expect(staticTitle('/projects/123')).toBeNull();
    expect(sectionOf('/projects/123')?.href).toBe('/projects');
    expect(sectionOf('/tasks/9')?.href).toBe('/projects');
    expect(sectionOf('/automation/integrations')?.href).toBe('/automation');
    expect(sectionOf('/knowledge/library')?.href).toBe('/knowledge');
  });

  it('Inicio no se come las demás rutas', () => {
    expect(sectionOf('/')).toBeNull();
    expect(sectionOf('/crm/opportunities')?.href).toBe('/crm');
  });

  it('la ruta de navegación son los antepasados de la página, no ella misma (fase 1)', () => {
    expect(breadcrumbs('/')).toEqual([]);
    expect(breadcrumbs('/crm')).toEqual([]);
    expect(breadcrumbs('/crm/clients').map((c) => c.href)).toEqual(['/crm']);
    expect(breadcrumbs('/crm/clients/abc').map((c) => c.href)).toEqual(['/crm', '/crm/clients']);
    expect(breadcrumbs('/crm/opportunities/tasks').map((c) => c.href)).toEqual(['/crm', '/crm/opportunities']);
    // Las fichas que cuelgan de una colaboración se presentan dentro de «Colaboraciones».
    expect(breadcrumbs('/tasks/abc')[0]?.href).toBe('/projects');
  });

  it('cada página con id tiene al menos un antepasado al que volver', () => {
    const detail = ROUTES.filter((r) => r.includes('['));
    expect(detail.filter((r) => breadcrumbs(r.replace(/\[[^\]]+\]/g, 'x')).length === 0)).toEqual([]);
  });
});
