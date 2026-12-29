import type { CalendarItemKind } from '@ct/application';

// Fuera de `components/calendar/item.tsx` a propósito: un módulo `'use client'` sólo exporta componentes al
// servidor, y la página del Calendario (servidor) necesita la lista y los colores para la leyenda.

/** Color de cada tipo. Va siempre con su etiqueta en la leyenda y en el popover: el color no es la única pista. */
export const KIND_CLS: Record<CalendarItemKind, string> = {
  event: 'border-l-link',
  task: 'border-l-fg-muted',
  fiscal: 'border-l-danger',
  contract_end: 'border-l-warning',
  invoice_due: 'border-l-success',
};
/** Relleno suave de los eventos en la cuadrícula horaria. */
export const KIND_FILL: Record<CalendarItemKind, string> = {
  event: 'bg-info-soft',
  task: 'bg-surface-muted',
  fiscal: 'bg-danger-soft',
  contract_end: 'bg-warning-soft',
  invoice_due: 'bg-success-soft',
};
export const KINDS: CalendarItemKind[] = ['event', 'task', 'fiscal', 'contract_end', 'invoice_due'];

