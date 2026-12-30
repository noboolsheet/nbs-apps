import type { ReactNode } from 'react';
import type { Tone } from './status-tone';
import { Badge } from './badge';
import { t } from '@/lib/i18n';

/**
 * Salud del proyecto (indicador DERIVADO por el sistema; NO editable). Se calcula de estado + fecha objetivo:
 * Bloqueado (estado BLOCKED/WAITING) · En riesgo (abierto y fecha objetivo vencida) · Saludable (resto).
 * El color viene de los mismos tonos/tokens que StatusBadge (no se duplica).
 */
const HEALTH: Record<'ON_TRACK' | 'AT_RISK' | 'BLOCKED', { label: string; tone: Tone }> = {
  ON_TRACK: { label: t('health.onTrack'), tone: 'green' },
  AT_RISK: { label: t('health.atRisk'), tone: 'orange' },
  BLOCKED: { label: t('enum.BLOCKED'), tone: 'red' },
};

/** Etiqueta legible de la salud. La usan las listas para ordenar/filtrar por ella (no por el código crudo). */
export function healthLabel(health: string): string {
  return (HEALTH[health as keyof typeof HEALTH] ?? HEALTH.ON_TRACK).label;
}

export function HealthBadge({ health }: { health: string }): ReactNode {
  const h = HEALTH[health as 'ON_TRACK' | 'AT_RISK' | 'BLOCKED'] ?? HEALTH.ON_TRACK;
  return (
    <Badge tone={h.tone} title={t('health.title')}>
      {h.label}
    </Badge>
  );
}
