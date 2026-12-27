import type { ReactNode } from 'react';
import { toneOf } from './status-tone';
import { Badge } from './badge';
import { enumLabel } from '@/lib/labels';

/** Badge de estado (solo lectura). Color por estado + icono + etiqueta (nunca sólo color, doc 6/7 §17). */
export function StatusBadge({ status }: { status: string }): ReactNode {
  return <Badge tone={toneOf(status)}>{enumLabel(status)}</Badge>;
}
