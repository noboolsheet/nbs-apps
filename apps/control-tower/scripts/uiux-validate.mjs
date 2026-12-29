#!/usr/bin/env node
/**
 * Validación de la interfaz (fase 11 del plan UI/UX): auditoría WCAG 2.2 AA con axe-core en cada sección, en
 * escritorio claro y oscuro y en móvil, más comprobaciones que axe no hace (foco al abrir y cerrar diálogos,
 * que nada se salga de ancho en móvil). El tamaño de los objetivos (2.5.8) lo mide axe (`target-size`), con la
 * excepción de espaciado que pide la norma.
 *
 *   node scripts/uiux-validate.mjs '<cookie>=<valor>' <carpeta-salida> [a11y|objectives|all]
 *
 * Necesita la web levantada (BASE, por defecto http://127.0.0.1:4290) y una sesión válida (la cookie de Better Auth).
 * NUNCA contra la organización real con datos que no quieras tocar: la parte de objetivos crea una tarea.
 * Deja `a11y.json` / `objectives.json` en la carpeta de salida y un resumen por consola.
 */
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const [cookie, outDir = '.', mode = 'all'] = process.argv.slice(2);
const BASE = process.env.BASE ?? 'http://127.0.0.1:4290';
if (!cookie) {
  console.error('Falta la cookie de sesión.');
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });

const PAGES = [
  // El panel lateral, la paleta y los demás diálogos se revisan aparte (`dialogFocus`).
  '/',
  '/calendar',
  '/calendar?view=agenda',
  '/tasks',
  '/projects',
  '/business',
  '/crm',
  '/crm/clients',
  '/crm/opportunities',
  '/knowledge',
  '/knowledge/library',
  '/knowledge/documents',
  '/knowledge/learning',
  '/marifer',
  '/portfolio',
  '/automation',
  '/automation/integrations',
  '/automation/list',
  '/automation/health',
  '/settings',
  '/settings/appearance',
  '/settings/archived',
];
const NAV_MAIN = 'nav[aria-label="Navegación principal"]';
const MOBILE_PAGES = ['/', '/calendar?view=agenda', '/tasks', '/projects', '/marifer'];

async function context(browser, { scheme = 'light', mobile = false } = {}) {
  const ctx = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1512, height: 821 },
    colorScheme: scheme,
    reducedMotion: 'reduce',
    hasTouch: mobile,
    isMobile: mobile,
  });
  const [name, ...rest] = cookie.split('=');
  await ctx.addCookies([{ name, value: rest.join('='), url: BASE }]);
  return ctx;
}

async function axe(page) {
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    const r = await axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      resultTypes: ['violations'],
    });
    return r.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes
        .slice(0, 5)
        .map((n) => ({
          target: n.target.join(' '),
          summary: n.failureSummary?.split('\n').slice(1, 2).join(' '),
        })),
      count: v.nodes.length,
    }));
  });
}

/** El foco entra al abrir un diálogo y vuelve a quien lo abrió al cerrarlo. */
async function dialogFocus(page, open, label, path = '/') {
  try {
    return await dialogFocusInner(page, open, label, path);
  } catch (e) {
    return { dialog: label, error: String(e.message).split('\n')[0] };
  }
}

async function dialogFocusInner(page, open, label, path) {
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  const opener = await open(page);
  await page.waitForSelector('[aria-modal="true"]', { timeout: 8000 });
  await page.waitForTimeout(150);
  const inside = await page.evaluate(
    () => !!document.activeElement?.closest('[aria-modal="true"]'),
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  const closed = (await page.locator('[aria-modal="true"]').count()) === 0;
  const back = opener
    ? await opener.evaluate(
        (el) => el === document.activeElement || el.contains(document.activeElement),
      )
    : null;
  return { dialog: label, focusInside: inside, closedWithEscape: closed, focusReturned: back };
}

async function runA11y(browser) {
  const result = { pages: [], mobile: [], dialogs: [] };
  for (const scheme of ['light', 'dark']) {
    const ctx = await context(browser, { scheme });
    const page = await ctx.newPage();
    for (const path of PAGES) {
      await page.goto(BASE + path, { waitUntil: 'networkidle' });
      result.pages.push({ path, scheme, violations: await axe(page) });
    }
    if (scheme === 'light') {
      const byLabel = (p, label) =>
        p.locator(`nav[aria-label="Navegación principal"] button[aria-label="${label}"]`).first();
      result.dialogs.push(
        await dialogFocus(
          page,
          async (p) => {
            const b = byLabel(p, 'Buscar…');
            await b.click();
            return b;
          },
          'búsqueda ⌘K',
        ),
        await dialogFocus(
          page,
          async (p) => {
            await p.locator('main').click({ position: { x: 5, y: 5 } });
            await p.keyboard.press('?');
            return null;
          },
          'atajos (?)',
        ),
        await dialogFocus(
          page,
          async (p) => {
            const b = p.getByRole('link', { name: /nueva tarea/i }).first(); // «＋ Nueva tarea» es un enlace (?rec=task:new)
            await b.click();
            return b;
          },
          'panel lateral (nueva tarea)',
          '/tasks',
        ),
      );
      await page.goto(`${BASE}/?rec=task:new`, { waitUntil: 'networkidle' });
      result.pages.push({ path: '/?rec=task:new (panel)', scheme, violations: await axe(page) });
    }
    await ctx.close();
  }
  const ctx = await context(browser, { mobile: true });
  const page = await ctx.newPage();
  for (const path of MOBILE_PAGES) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    result.mobile.push({ path, violations: await axe(page), horizontalOverflowPx: overflow });
    await page.screenshot({
      path: `${outDir}/mobile${path.replace(/[/?=&]+/g, '_') || '_home'}.png`,
    });
  }
  // Menú superpuesto (por debajo de 1024 px): se abre desde la barra inferior, el foco entra, Esc lo cierra y el
  // foco vuelve al botón. Cerrado, la barra lateral es `inert`: el Tab no puede caer dentro sin verse.
  try {
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    const inertClosed = await page.locator(NAV_MAIN).evaluate((el) => el.inert === true);
    const menu = page.locator('nav[aria-label="Accesos rápidos"] button', { hasText: 'Menú' });
    await menu.click();
    await page.waitForTimeout(300);
    const inside = await page.evaluate((sel) => !!document.activeElement?.closest(sel), NAV_MAIN);
    await page.screenshot({ path: `${outDir}/mobile_menu.png` });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    const back = await menu.evaluate((el) => el === document.activeElement);
    const inertAgain = await page.locator(NAV_MAIN).evaluate((el) => el.inert === true);
    result.dialogs.push({
      dialog: 'menú superpuesto (móvil)',
      focusInside: inside,
      closedWithEscape: inertAgain,
      focusReturned: back,
      inertWhenClosed: inertClosed,
    });
    await page.locator('nav[aria-label="Accesos rápidos"] button', { hasText: 'Capturar' }).click();
    await page.waitForTimeout(300);
    const capture = await page.evaluate(
      () => document.activeElement?.hasAttribute('data-quick-note-input') ?? false,
    );
    result.dialogs.push({
      dialog: 'capturar (móvil)',
      focusInside: capture,
      closedWithEscape: null,
      focusReturned: null,
    });
  } catch (e) {
    result.dialogs.push({
      dialog: 'menú superpuesto (móvil)',
      error: String(e.message).split('\n')[0],
    });
  }
  await ctx.close();
  // Tablet (820 × 1180, vertical): sin barra lateral fija, como el móvil, y con más ancho para el contenido.
  const tab = await browser.newContext({
    viewport: { width: 820, height: 1180 },
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const [cn, ...cv] = cookie.split('=');
  await tab.addCookies([{ name: cn, value: cv.join('='), url: BASE }]);
  const tp = await tab.newPage();
  for (const path of ['/', '/projects', '/marifer']) {
    await tp.goto(BASE + path, { waitUntil: 'networkidle' });
    const overflow = await tp.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    result.mobile.push({
      path: `${path} (tablet)`,
      violations: await axe(tp),
      horizontalOverflowPx: overflow,
    });
    await tp.screenshot({
      path: `${outDir}/tablet${path.replace(/[/?=&]+/g, '_') || '_home'}.png`,
    });
  }
  await tab.close();
  return result;
}

// `CHROMIUM` por si el navegador instalado no es el que espera esta versión de Playwright.
const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
const out = {};
if (mode === 'a11y' || mode === 'all') out.a11y = await runA11y(browser);
if (mode === 'objectives' || mode === 'all')
  out.objectives = await (
    await import('./uiux-objectives.mjs')
  ).measure(browser, { BASE, context });
await browser.close();
writeFileSync(`${outDir}/uiux-validate.json`, JSON.stringify(out, null, 2));

if (out.a11y) {
  const all = [...out.a11y.pages, ...out.a11y.mobile.map((m) => ({ ...m, scheme: 'mobile' }))];
  const bad = all.filter((p) => p.violations.length > 0);
  console.log(`axe: ${all.length} vistas, ${bad.length} con incidencias`);
  for (const p of bad)
    for (const v of p.violations)
      console.log(
        `  ${p.scheme} ${p.path} · ${v.id} (${v.impact}, ${v.count}) · ${v.nodes[0]?.target}`,
      );
  for (const m of out.a11y.mobile) {
    if (m.horizontalOverflowPx > 0)
      console.log(`  móvil ${m.path} · se sale ${m.horizontalOverflowPx}px de ancho`);
  }
  for (const d of out.a11y.dialogs)
    console.log(
      d.error
        ? `  diálogo ${d.dialog}: ERROR ${d.error}`
        : `  diálogo ${d.dialog}: foco dentro=${d.focusInside} · Esc cierra=${d.closedWithEscape} · foco vuelve=${d.focusReturned}${d.inertWhenClosed != null ? ` · inerte cerrado=${d.inertWhenClosed}` : ''}`,
    );
}
if (out.objectives)
  for (const o of out.objectives)
    console.log(`  objetivo «${o.name}»: ${o.measured} (meta ${o.target}) ${o.ok ? '✅' : '❌'}`);
