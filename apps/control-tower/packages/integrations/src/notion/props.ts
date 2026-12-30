/**
 * Helpers genéricos para leer/escribir propiedades de Notion (title, rich_text, select, date).
 * Sin dominio de CT: solo traducen entre valores planos y el JSON verboso de la API de Notion.
 */
import type { NotionPage } from './client';

type Json = Record<string, unknown>;

// --- Escritura (valor plano → JSON de propiedad Notion) ---

/** Límites de la API de Notion: 2.000 caracteres por trozo de texto y 100 trozos por propiedad. */
const NOTION_TEXT_CHUNK = 2000;
const NOTION_MAX_CHUNKS = 100;

/**
 * Parte un texto en los trozos que acepta Notion (F-49 #4). Con un solo trozo, un texto de más de 2.000 caracteres
 * hacía que Notion rechazara la página entera (400) en cada sync, y con ella el resto de sus propiedades. Se corta por
 * puntos de código (`Array.from`) para no partir un emoji por la mitad; lo que pase de 100 trozos se pierde.
 */
export function textChunks(text: string): { text: { content: string } }[] {
  const chars = Array.from(text);
  const out: { text: { content: string } }[] = [];
  for (let i = 0; i < chars.length && out.length < NOTION_MAX_CHUNKS; i += NOTION_TEXT_CHUNK) {
    out.push({ text: { content: chars.slice(i, i + NOTION_TEXT_CHUNK).join('') } });
  }
  return out;
}

export function writeTitle(text: string): Json {
  return { title: textChunks(text) };
}
export function writeRichText(text: string | null | undefined): Json {
  return { rich_text: text ? textChunks(text) : [] };
}
export function writeSelect(name: string | null | undefined): Json {
  return { select: name ? { name } : null };
}
export function writeDate(iso: string | null | undefined): Json {
  return { date: iso ? { start: iso } : null };
}
export function writeUrl(url: string | null | undefined): Json {
  return { url: url ? url : null };
}
export function writeNumber(n: number | null | undefined): Json {
  return { number: typeof n === 'number' ? n : null };
}
/** Relación a otras páginas de Notion por su id (lista vacía = sin relación). */
export function writeRelation(pageIds: readonly string[]): Json {
  return { relation: pageIds.map((id) => ({ id })) };
}

// --- Lectura (JSON de propiedad Notion → valor plano) ---
function asObj(v: unknown): Json | undefined {
  return v && typeof v === 'object' ? (v as Json) : undefined;
}
function plain(arr: unknown): string | undefined {
  if (!Array.isArray(arr)) return undefined;
  const s = arr
    .map((x) => {
      const o = asObj(x);
      return o && typeof o.plain_text === 'string' ? o.plain_text : '';
    })
    .join('');
  return s.trim() !== '' ? s : undefined;
}

/** Lee el valor de la propiedad título (se detecta por `type: 'title'`, sea cual sea su nombre). */
export function readTitle(page: NotionPage): string | undefined {
  for (const v of Object.values(page.properties)) {
    const o = asObj(v);
    if (o && o.type === 'title') return plain(o.title);
  }
  return undefined;
}
export function readRichText(page: NotionPage, name: string): string | undefined {
  const o = asObj(page.properties[name]);
  return o ? plain(o.rich_text) : undefined;
}
export function readSelect(page: NotionPage, name: string): string | undefined {
  const sel = asObj(asObj(page.properties[name])?.select);
  return sel && typeof sel.name === 'string' ? sel.name : undefined;
}
export function readDate(page: NotionPage, name: string): string | undefined {
  const d = asObj(asObj(page.properties[name])?.date);
  return d && typeof d.start === 'string' ? d.start : undefined;
}
export function readUrl(page: NotionPage, name: string): string | undefined {
  const u = asObj(page.properties[name])?.url;
  return typeof u === 'string' && u.trim() !== '' ? u : undefined;
}
export function readNumber(page: NotionPage, name: string): number | undefined {
  const n = asObj(page.properties[name])?.number;
  return typeof n === 'number' ? n : undefined;
}
