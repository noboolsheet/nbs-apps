import type { ReactNode } from 'react';
import {
  Circle,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleDot,
  type LucideIcon,
} from 'lucide-react';
import { badgeBase, toneClasses, type Tone } from './status-tone';

/** Icono por tono: el estado **nunca** se distingue sólo por el color (WCAG 1.4.1). */
const TONE_ICON: Record<Tone, LucideIcon> = {
  green: CircleCheck,
  amber: CircleDashed,
  red: CircleAlert,
  blue: CircleDot,
  neutral: Circle,
};

/**
 * Píldora con icono y texto (plan UI/UX, fase 1). Es la forma común de `StatusBadge` y `HealthBadge`; para algo
 * nuevo que no sea un estado, úsala directamente con el tono y, si quieres, otro icono.
 */
export function Badge({
  tone,
  icon,
  title,
  children,
}: {
  tone: Tone;
  icon?: LucideIcon;
  title?: string;
  children: ReactNode;
}) {
  const Icon = icon ?? TONE_ICON[tone];
  return (
    <span className={`${badgeBase} ${toneClasses(tone).cls}`} title={title}>
      <Icon size={12} strokeWidth={2.25} aria-hidden className="shrink-0" />
      {children}
    </span>
  );
}
