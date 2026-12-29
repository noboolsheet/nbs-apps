import { CircleAlert, CircleCheck, CircleMinus, TriangleAlert } from 'lucide-react';
import type { HealthTone } from '@/lib/system-health';

/** Icono + color de un estado (fase 9 UI/UX). El texto va siempre al lado: el color nunca dice nada solo. */
export const TONE_TEXT: Record<HealthTone, string> = {
  ok: 'text-success',
  warning: 'text-warning',
  error: 'text-danger',
  idle: 'text-fg-subtle',
};

export const TONE_BORDER: Record<HealthTone, string> = {
  ok: 'border-l-success',
  warning: 'border-l-warning',
  error: 'border-l-danger',
  idle: 'border-l-line',
};

export function ToneIcon({ tone, className = 'size-4' }: { tone: HealthTone; className?: string }) {
  const Icon = tone === 'error' ? CircleAlert : tone === 'warning' ? TriangleAlert : tone === 'ok' ? CircleCheck : CircleMinus;
  return <Icon aria-hidden className={`${className} shrink-0 ${TONE_TEXT[tone]}`} />;
}
