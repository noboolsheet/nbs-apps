#!/usr/bin/env node
/**
 * Contraste WCAG de los tokens de tema (plan UI/UX fase 1). Lee `apps/web/app/globals.css`, saca los valores de
 * claro (`:root`), oscuro por sistema (`@media (prefers-color-scheme: dark)`) y oscuro forzado
 * (`:root[data-theme='dark']`), y comprueba:
 *
 *   1. que cada par texto/fondo que usa la interfaz llega a **4,5:1** (texto normal, WCAG 2.2 AA);
 *   2. que el oscuro por sistema y el oscuro forzado son **idénticos** (están escritos dos veces en el CSS, porque
 *      CSS no deja compartir un bloque entre una media query y un selector; así no se separan sin que nadie lo vea).
 *
 * Los colores con transparencia (`rgb(… / 0.4)`) se componen sobre el fondo de tarjeta (`--surface`), que es donde
 * se pintan los badges. Uso: `node scripts/check-contrast.mjs` (sale con código 1 si algo falla).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../apps/web/app/globals.css'), 'utf8');

function block(re) {
  const m = css.match(re);
  if (!m) throw new Error(`bloque no encontrado: ${re}`);
  const vars = {};
  for (const [, name, value] of m[1].matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) vars[name] = value.trim();
  return vars;
}

const light = block(/:root\s*\{([\s\S]*?)\n\}/);
const darkMedia = block(/prefers-color-scheme:\s*dark\)\s*\{\s*:root:not\(\[data-theme='light'\]\)\s*\{([\s\S]*?)\n\s*\}/);
const darkForced = block(/:root\[data-theme='dark'\]\s*\{([\s\S]*?)\n\}/);

function parse(c) {
  c = c.replace(/\/\*.*?\*\//g, '').trim();
  let m = c.match(/^#([0-9a-f]{6})$/i);
  if (m) {
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  m = c.match(/^rgb\((\d+)\s+(\d+)\s+(\d+)(?:\s*\/\s*([\d.]+))?\)$/);
  if (m) return [+m[1], +m[2], +m[3], m[4] ? +m[4] : 1];
  throw new Error(`color no reconocido: ${c}`);
}
const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];
function lum([r, g, b]) {
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Texto sobre fondo, tal como se pintan en la interfaz. */
const PAIRS = [
  ...['fg', 'fg-muted', 'fg-subtle'].flatMap((t) =>
    ['canvas', 'surface', 'surface-sidebar', 'surface-overlay', 'surface-muted'].map((b) => [t, b]),
  ),
  ['primary-fg', 'primary'],
  ['link', 'surface'],
  ['link', 'canvas'],
  ['danger', 'surface'],
  ['warning', 'surface'],
  ['success', 'surface'],
  ['accent', 'surface'],
  ['automation', 'surface'],
  ['success-soft-fg', 'success-soft'],
  ['warning-soft-fg', 'warning-soft'],
  ['danger-soft-fg', 'danger-soft'],
  ['neutral-soft-fg', 'neutral-soft'],
  ['info-soft-fg', 'info-soft'],
  ['accent-soft-fg', 'accent-soft'],
  ['automation-soft-fg', 'automation-soft'],
  // Tonos de estado (status-tone.ts)
  ['tone-slate-fg', 'tone-slate'],
  ['tone-sky-fg', 'tone-sky'],
  ['tone-cyan-fg', 'tone-cyan'],
  ['tone-blue-fg', 'tone-blue'],
  ['tone-indigo-fg', 'tone-indigo'],
  ['tone-violet-fg', 'tone-violet'],
  ['tone-fuchsia-fg', 'tone-fuchsia'],
  ['tone-orange-fg', 'tone-orange'],
  ['tone-amber-fg', 'tone-amber'],
  ['tone-lime-fg', 'tone-lime'],
  ['tone-green-fg', 'tone-green'],
  ['tone-teal-fg', 'tone-teal'],
  ['tone-red-fg', 'tone-red'],
  ['tone-stone-fg', 'tone-stone'],
];

let failed = 0;
for (const [name, vars] of [
  ['claro', light],
  ['oscuro', darkForced],
]) {
  const surface = parse(vars.surface);
  const resolve = (k) => {
    if (!vars[k]) throw new Error(`[${name}] falta el token --${k}`);
    const c = parse(vars[k]);
    return c[3] < 1 ? over(c, surface) : c;
  };
  for (const [fg, bg] of PAIRS) {
    const r = ratio(resolve(fg), resolve(bg));
    const ok = r >= 4.5;
    if (!ok) failed++;
    console.log(`${ok ? '✓' : '✗'} [${name}] --${fg} sobre --${bg}: ${r.toFixed(2)}:1`);
  }
}

const drift = Object.keys({ ...darkMedia, ...darkForced }).filter((k) => darkMedia[k] !== darkForced[k]);
if (drift.length) {
  failed++;
  console.log(`✗ el oscuro por sistema y el forzado no coinciden en: ${drift.map((k) => `--${k}`).join(', ')}`);
} else {
  console.log('✓ oscuro por sistema = oscuro forzado');
}

if (failed) {
  console.log(`\n${failed} comprobación(es) por debajo de AA.`);
  process.exit(1);
}
