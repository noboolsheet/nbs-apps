/**
 * Configuración de las integraciones que se edita en la interfaz (plan UI/UX, fase 9): Drive (`folderId`) y Notion
 * (`databases.<clave>`). Reglas puras: qué claves existen, qué forma tiene un id y cómo se saca de una URL pegada.
 * Antes la configuración era un JSON a mano sin ninguna comprobación: una clave mal escrita («decision» en vez de
 * «decisions») se guardaba y la base de datos de Notion simplemente dejaba de sincronizar, sin error.
 */

/** Bases de datos de Notion que CT sabe sincronizar. `notion-specs.ts` ata su tabla de runners a esta lista por tipo. */
export const NOTION_DATABASE_KEYS = [
  'decisions',
  'strategicAreas',
  'capabilities',
  'services',
  'goals',
  'projects',
  'knowledgeItems',
  'assets',
  'resources',
  'learning',
  'reviewItems',
] as const;
export type NotionDatabaseKey = (typeof NOTION_DATABASE_KEYS)[number];

const NOTION_ID = /^[0-9a-f]{32}$/i;
const DRIVE_ID = /^[A-Za-z0-9_-]{10,}$/;

/**
 * Id de Notion a partir de lo que se pegue: el id con o sin guiones, o la URL de la base de datos
 * (`https://www.notion.so/<espacio>/<Nombre>-<id>?v=…`). Devuelve el id de 32 caracteres sin guiones, o `null`.
 */
export function extractNotionId(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  const plain = s.replace(/-/g, '');
  if (NOTION_ID.test(plain)) return plain.toLowerCase();
  // URL: el id es el último bloque de 32 hex del camino (antes de `?`).
  const path = s.split('?')[0]!.replace(/-/g, '');
  const m = path.match(/([0-9a-f]{32})(?!.*[0-9a-f]{32})/i);
  return m ? m[1]!.toLowerCase() : null;
}

/** Id de carpeta de Drive a partir del id o de la URL (`…/drive/folders/<id>`, `…/open?id=<id>`), o `null`. */
export function extractDriveFolderId(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  const m = s.match(/\/folders\/([A-Za-z0-9_-]+)/) ?? s.match(/[?&]id=([A-Za-z0-9_-]+)/);
  const id = m ? m[1]! : s;
  return DRIVE_ID.test(id) ? id : null;
}

/**
 * Problemas de una configuración, en frases (vacío = válida). Sólo mira lo que CT entiende; otras claves de primer
 * nivel se conservan tal cual (p. ej. `fields` de Twenty), porque las usa el código aunque no las edite la pantalla.
 */
export function checkIntegrationConfiguration(provider: string, cfg: unknown): string[] {
  if (cfg == null) return [];
  if (typeof cfg !== 'object' || Array.isArray(cfg)) return ['La configuración tiene que ser un objeto JSON.'];
  const c = cfg as Record<string, unknown>;
  const problems: string[] = [];
  if (provider === 'GDRIVE' && c.folderId !== undefined) {
    if (typeof c.folderId !== 'string' || !DRIVE_ID.test(c.folderId)) problems.push('«folderId» no parece un id de carpeta de Drive.');
  }
  if (provider === 'NOTION' && c.databases !== undefined) {
    if (typeof c.databases !== 'object' || c.databases == null || Array.isArray(c.databases)) {
      problems.push('«databases» tiene que ser un objeto { clave: id }.');
    } else {
      for (const [k, v] of Object.entries(c.databases as Record<string, unknown>)) {
        if (!(NOTION_DATABASE_KEYS as readonly string[]).includes(k)) problems.push(`«${k}» no es una base de datos que CT sepa sincronizar.`);
        else if (typeof v !== 'string' || !NOTION_ID.test(v.replace(/-/g, ''))) problems.push(`El id de «${k}» no parece un id de Notion.`);
      }
    }
  }
  return problems;
}
