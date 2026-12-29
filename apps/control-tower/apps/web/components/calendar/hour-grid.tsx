'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { CalendarItem } from '@ct/application';
import { layoutTimed } from '@/lib/calendar-layout';
import { formatDate } from '@/lib/i18n/format';
import { t } from '@/lib/i18n';
import { CalendarItemButton } from './item';

/** Alto de una hora, en px. 24 h × 48 px: el día entero cabe con scroll y se abre a las 7:00. */
const HOUR_PX = 48;
const OPEN_AT_HOUR = 7;

/** Minutos desde medianoche, ahora, en la zona de la organización. */
function nowMinutes(tz: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(
    new Date(),
  );
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return n('hour') * 60 + n('minute');
}

/**
 * Cuadrícula horaria del Calendario (vistas Semana y Día, fase 5 del plan UI/UX): franja de **día completo** arriba
 * (lo de Control Tower, que no tiene hora, y los eventos de todo el día), horas a la izquierda, eventos colocados
 * por su hora con los **solapes** en columnas, y la **línea de la hora actual** en hoy (se mueve cada minuto).
 */
export function HourGrid({
  days,
  dayLabels,
  items,
  today,
  timezone,
  dayHrefs,
}: {
  days: string[];
  dayLabels: string[];
  items: CalendarItem[];
  today: string;
  timezone: string;
  /** Enlace del título de cada día (a su vista Día), por día: una función no puede cruzar al cliente. */
  dayHrefs: Record<string, string>;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    // Un poco antes de la hora: si no, la etiqueta «07:00» (centrada en su línea) queda medio tapada.
    if (el) el.scrollTop = OPEN_AT_HOUR * HOUR_PX - 12;
    setNow(nowMinutes(timezone));
    const id = setInterval(() => setNow(nowMinutes(timezone)), 60_000);
    return () => clearInterval(id);
  }, [timezone]);

  const byDay = new Map<string, CalendarItem[]>();
  for (const it of items) byDay.set(it.date, [...(byDay.get(it.date) ?? []), it]);
  const cols = `3.5rem repeat(${days.length}, minmax(0, 1fr))`;

  return (
    // Sin `overflow-hidden`: recortaría el popover de lo que está en la franja de día completo.
    <div className="rounded-lg border border-line bg-surface">
      {/* Cabecera de días + franja de día completo: fuera de la zona con scroll, siempre a la vista. */}
      <div className="grid border-b border-line" style={{ gridTemplateColumns: cols }}>
        <span />
        {days.map((d, i) => (
          <Link
            key={d}
            href={dayHrefs[d] ?? '#'}
            className={`border-l border-line px-2 py-1.5 text-xs hover:bg-surface-muted ${d === today ? 'font-semibold text-primary' : 'text-fg-muted'}`}
          >
            <span className="uppercase">{dayLabels[i]}</span> <span className="tabular-nums">{formatDate(d).slice(0, 5)}</span>
          </Link>
        ))}
        <span className="self-center px-1 text-right text-[11px] leading-tight text-fg-subtle">{t('calendar.allDayBand')}</span>
        {days.map((d) => {
          const allDay = (byDay.get(d) ?? []).filter((it) => !it.time);
          return (
            <div key={d} className="flex min-h-8 min-w-0 flex-col gap-0.5 border-l border-t border-line p-1">
              {allDay.map((it) => (
                <CalendarItemButton key={`${it.kind}-${it.id}`} it={it} />
              ))}
            </div>
          );
        })}
      </div>

      <div ref={scrollRef} className="max-h-[calc(100vh-17rem)] min-h-80 overflow-y-auto">
        <div className="relative grid" style={{ gridTemplateColumns: cols, height: 24 * HOUR_PX }}>
          <div className="relative">
            {Array.from({ length: 24 }, (_, h) => (
              <span
                key={h}
                className="absolute right-1.5 -translate-y-1/2 text-[11px] tabular-nums text-fg-subtle"
                style={{ top: h * HOUR_PX }}
              >
                {h === 0 ? '' : `${String(h).padStart(2, '0')}:00`}
              </span>
            ))}
          </div>
          {days.map((d) => {
            const placed = layoutTimed((byDay.get(d) ?? []).filter((it) => it.time));
            return (
              <div key={d} className={`relative border-l border-line ${d === today ? 'bg-accent-soft/20' : ''}`}>
                {Array.from({ length: 24 }, (_, h) => (
                  <span key={h} aria-hidden className="absolute inset-x-0 border-t border-line-subtle" style={{ top: h * HOUR_PX }} />
                ))}
                {placed.map((p) => (
                  <CalendarItemButton
                    key={`${p.item.kind}-${p.item.id}`}
                    it={p.item}
                    variant="block"
                    className="absolute px-0.5"
                    style={{
                      top: (p.start / 60) * HOUR_PX,
                      height: ((p.end - p.start) / 60) * HOUR_PX,
                      left: `${(p.col / p.cols) * 100}%`,
                      width: `${100 / p.cols}%`,
                    }}
                  />
                ))}
                {d === today && now != null && (
                  <span
                    aria-label={t('calendar.now')}
                    className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-danger"
                    style={{ top: (now / 60) * HOUR_PX }}
                  >
                    <span className="absolute -left-1 -top-[5px] size-2 rounded-full bg-danger" />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
