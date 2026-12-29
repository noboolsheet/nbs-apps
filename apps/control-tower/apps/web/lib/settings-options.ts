import { t } from './i18n';

/**
 * Opciones de Ajustes que comparten varias subpáginas (fase 9 UI/UX). Zonas horarias: lista curada; el valor IANA es
 * también la etiqueta. F-44: la owner vive en Italia; Madrid y Roma comparten huso, pero el valor dice dónde se trabaja.
 */
export const TIMEZONES = [
  'UTC',
  'Europe/Rome',
  'Europe/Madrid',
  'Europe/London',
  'Europe/Berlin',
  'America/Argentina/Buenos_Aires',
  'America/Mexico_City',
  'America/Bogota',
  'America/Santiago',
  'America/New_York',
  'America/Los_Angeles',
] as const;

/**
 * Plazos de retención. La opción «sin valor» del select es «Conservar siempre» y va primera (la pone
 * `InlineEditSection` con `emptyLabel`), así que aquí sólo van los plazos. Las etiquetas salen del diccionario: antes
 * estaban escritas a mano en la página.
 */
export const RETENTION_DAYS = [30, 90, 180, 365].map((n) => ({
  value: String(n),
  label: t('settings.retentionDeleteAfter', { n }),
}));

export function retentionDisplay(days: number | null | undefined): string {
  return days ? t('settings.retentionDeleteAfter', { n: days }) : t('settings.keepForever');
}
