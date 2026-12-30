/**
 * Tono/color por estado, compartido por StatusBadge (solo lectura) y StatusSelect (editable).
 * Nunca depende sólo del color (doc 6/7 §17): siempre acompaña icono + etiqueta.
 *
 * **Jerarquía (owner 2026-12-30): el color dice en qué fase del ciclo de vida está algo**, y dentro de un mismo enum
 * no se repite, para reconocer cada estado de un vistazo. De frío a cálido según avanza:
 *
 *   gris pizarra  aún no empieza (idea, borrador, planificado, por hacer)
 *   celeste       listo o en cola (preparado, candidato, firmado, por revisar)
 *   cian · azul · índigo   en curso (cuanto más índigo, más avanzado)
 *   violeta       en revisión / evaluando
 *   fucsia        enviado, a la espera del otro (propuesta enviada)
 *   naranja       pide atención (sin procesar, sin cobrar, con advertencias, obsoleto)
 *   ámbar         en pausa o esperando
 *   lima          a punto de cerrarse (contratando)
 *   verde         vivo: activo, disponible, aprobado, publicado, ganado
 *   verde azulado terminado con éxito (hecho, entregado, cobrado, completado)
 *   rojo          bloqueado, error, perdido
 *   piedra        se acabó sin más (retirado, cancelado, descartado, archivado, vencido)
 *
 * Un código tiene el mismo color en todas las entidades (`ACTIVE` es verde siempre). Al añadir un estado nuevo,
 * elige el tono por su fase y comprueba que no repite color dentro de su enum (lo vigila `status-tone.test.ts`).
 */
export type Tone =
  | 'slate'
  | 'sky'
  | 'cyan'
  | 'blue'
  | 'indigo'
  | 'violet'
  | 'fuchsia'
  | 'orange'
  | 'amber'
  | 'lime'
  | 'green'
  | 'teal'
  | 'red'
  | 'stone';

const TONE: Record<string, Tone> = {
  // aún no empieza
  IDEA: 'slate',
  DRAFT: 'slate',
  PLANNED: 'slate',
  TODO: 'slate',
  LEAD: 'slate',
  // listo / en cola
  READY: 'sky',
  CANDIDATE: 'sky',
  SIGNED: 'sky', // contrato firmado, todavía sin empezar
  TO_REVIEW: 'sky',
  INBOX: 'sky',
  CONFIGURED: 'sky',
  OPEN: 'sky',
  QUALIFIED: 'sky',
  ISSUED: 'sky', // factura emitida: lo cobrado se ve aparte
  // en curso
  RESEARCHING: 'cyan',
  IN_PROGRESS: 'blue',
  DEVELOPING: 'blue',
  DESIGNING: 'blue',
  PROCESSING: 'blue',
  REVIEWING: 'blue',
  IN_PREPARATION: 'blue',
  MEETING: 'blue',
  EVALUATING: 'indigo',
  CORE: 'indigo', // automatización del núcleo (siempre activa)
  // en revisión
  REVIEW: 'violet',
  PREPARING_PROP: 'violet',
  // enviado
  PROPOSAL_SENT: 'fuchsia',
  // pide atención
  NEW: 'orange', // captura sin procesar (knowledge_inbox)
  UNPAID: 'orange',
  COMPLETED_WITH_WARNINGS: 'orange',
  DEPRECATED: 'orange',
  NEGOTIATION: 'orange',
  TERMINATED: 'orange', // contrato rescindido antes de tiempo
  // en pausa / esperando
  PAUSED: 'amber',
  WAITING: 'amber',
  ON_HOLD: 'amber',
  PENDING: 'amber', // a la espera (pagos, vencimientos, procesos, bandeja de salida)
  PARTIALLY_PAID: 'amber',
  // a punto de cerrarse
  CONTRACTING: 'lime',
  // vivo
  ACTIVE: 'green',
  AVAILABLE: 'green',
  APPROVED: 'green',
  PUBLISHED: 'green',
  WON: 'green',
  // terminado con éxito
  DONE: 'teal',
  DELIVERED: 'teal',
  COMPLETED: 'teal',
  PAID: 'teal',
  PROCESSED: 'teal',
  REVIEWED: 'teal',
  ONBOARDED: 'teal',
  // bloqueado / error / perdido
  BLOCKED: 'red',
  ERROR: 'red',
  FAILED: 'red',
  LOST: 'red',
  // se acabó sin más
  RETIRED: 'stone',
  CANCELLED: 'stone',
  DISCARDED: 'stone',
  ARCHIVED: 'stone',
  SUPERSEDED: 'stone',
  CLOSED: 'stone',
  EXPIRED: 'stone',
  INACTIVE: 'stone',
  DISABLED: 'stone',
  NOT_ELIGIBLE: 'stone',
};

// Clases por tono, vía tokens de tema (`--tone-*` en globals.css): cambiar el color se hace allí, no aquí.
const CLASSES: Record<Tone, string> = {
  slate: 'bg-tone-slate text-tone-slate-fg',
  sky: 'bg-tone-sky text-tone-sky-fg',
  cyan: 'bg-tone-cyan text-tone-cyan-fg',
  blue: 'bg-tone-blue text-tone-blue-fg',
  indigo: 'bg-tone-indigo text-tone-indigo-fg',
  violet: 'bg-tone-violet text-tone-violet-fg',
  fuchsia: 'bg-tone-fuchsia text-tone-fuchsia-fg',
  orange: 'bg-tone-orange text-tone-orange-fg',
  amber: 'bg-tone-amber text-tone-amber-fg',
  lime: 'bg-tone-lime text-tone-lime-fg',
  green: 'bg-tone-green text-tone-green-fg',
  teal: 'bg-tone-teal text-tone-teal-fg',
  red: 'bg-tone-red text-tone-red-fg',
  stone: 'bg-tone-stone text-tone-stone-fg',
};

/** Todos los códigos con tono propio (para el test que vigila que no se repite color dentro de un enum). */
export const TONED_STATUSES = Object.keys(TONE);

/** Clase base de la píldora (layout, sin color). */
export const badgeBase = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium';

/** Clases de color de un tono (compartido por estado y salud). */
export function toneClasses(tone: Tone): string {
  return CLASSES[tone];
}

/** Tono de un estado (desconocido → neutro). */
export function toneOf(status: string): Tone {
  return TONE[status] ?? 'slate';
}

/** El lado «encendido» de un estado de dos valores (owner 2026-12-30): activo, pagado, emitida. */
const SWITCH_ON = ['ACTIVE', 'PAID', 'ISSUED'];

/**
 * Si un estado sólo puede tomar dos valores (sin contar `ARCHIVED`, que no se elige a mano) y uno de ellos es un
 * «encendido», se muestra como interruptor en vez de desplegable: `{ on, off }`. Si no, `null`.
 */
export function binaryStatus(options: readonly string[]): { on: string; off: string } | null {
  const opts = options.filter((o) => o !== 'ARCHIVED');
  if (opts.length !== 2) return null;
  const on = opts.find((o) => SWITCH_ON.includes(o));
  return on ? { on, off: opts.find((o) => o !== on)! } : null;
}
