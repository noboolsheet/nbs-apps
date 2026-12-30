import type { ReactNode } from 'react';
import {
  BadgeCheck,
  Circle,
  CircleArrowRight,
  CircleAlert,
  CircleArrowUp,
  CircleCheck,
  CircleDot,
  CircleDotDashed,
  CircleEllipsis,
  CircleMinus,
  CirclePause,
  CircleX,
  type LucideIcon,
} from 'lucide-react';
import { badgeBase, toneClasses, type Tone } from './status-tone';

/** Icono por tono: el estado **nunca** se distingue sólo por el color (WCAG 1.4.1). */
export const TONE_ICON: Record<Tone, LucideIcon> = {
  slate: Circle,
  sky: CircleDotDashed,
  cyan: CircleDot,
  blue: CircleDot,
  indigo: CircleDot,
  violet: CircleEllipsis,
  fuchsia: CircleArrowRight,
  orange: CircleAlert,
  amber: CirclePause,
  lime: CircleArrowUp,
  green: CircleCheck,
  teal: BadgeCheck,
  red: CircleX,
  stone: CircleMinus,
}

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
    <span className={`${badgeBase} ${toneClasses(tone)}`} title={title}>
      <Icon size={12} strokeWidth={2.25} aria-hidden className="shrink-0" />
      {children}
    </span>
  );
}
