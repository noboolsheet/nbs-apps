'use client';

import type { CalendarItem, CalendarItemKind } from '@ct/application';
import { ExternalLink } from 'lucide-react';
import { Popover } from '@/components/ui/popover';
import { RecordLink } from '@/components/ui/record-link';
import { enumLabel } from '@/lib/labels';
import { t, type MessageKey } from '@/lib/i18n';
import { formatDate } from '@/lib/i18n/format';
import { KIND_CLS, KIND_FILL } from '@/lib/calendar-kinds';

/** El nombre que se enseña: los vencimientos de plantilla, por su tipo; las facturas, por su número. */
export function itemName(it: CalendarItem): string {
  if (it.kind === 'fiscal')
    return it.fiscalKind === 'CUSTOM' && it.title ? it.title : enumLabel(it.fiscalKind ?? 'CUSTOM');
  if (it.kind === 'invoice_due') return t('home.agendaInvoice', { number: it.title ?? '' });
  return it.title ?? t('common.untitled');
}

const ENTITY: Record<Exclude<CalendarItemKind, 'event'>, string> = {
  task: 'task',
  fiscal: 'fiscal_obligation',
  contract_end: 'contract',
  invoice_due: 'invoice',
};

/**
 * Una cosa del calendario, como botón que abre un **popover** (fase 5 del plan UI/UX): de dónde viene, qué es,
 * cuándo, su contexto y cómo abrirla —el panel lateral para lo de Control Tower, Google Calendar para un evento—.
 * `variant` decide el aspecto del botón: línea (mes, agenda) o bloque (cuadrícula horaria, ya posicionado fuera).
 */
export function CalendarItemButton({
  it,
  variant = 'line',
  showContext = false,
  className,
  style,
}: {
  it: CalendarItem;
  variant?: 'line' | 'block';
  showContext?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const name = itemName(it);
  const time = it.time ? (it.endTime ? `${it.time}–${it.endTime}` : it.time) : null;
  const trigger =
    variant === 'block' ? (
      <span className="flex h-full flex-col overflow-hidden text-left">
        <span className="truncate font-medium">{name}</span>
        {time && <span className="truncate tabular-nums text-fg-muted">{time}</span>}
      </span>
    ) : (
      <span className="block min-w-0 text-left">
        <span className="block truncate">
          {it.time && <span className="tabular-nums text-fg-muted">{it.time} </span>}
          {name}
        </span>
        {showContext && it.context && (
          <span className="block truncate text-fg-subtle">{it.context}</span>
        )}
      </span>
    );
  const done = it.done ? 'text-fg-subtle line-through' : '';
  // El tipo lo dice el color del borde; para un lector de pantalla, con texto al final del botón.
  const kindText = (
    <span className="sr-only">{` · ${t(`calendar.kind.${it.kind}` as MessageKey)}`}</span>
  );
  return (
    <Popover
      label={`${t(`calendar.kind.${it.kind}` as MessageKey)}: ${name}`}
      trigger={
        <>
          {trigger}
          {kindText}
        </>
      }
      className={className ?? 'relative min-w-0'}
      style={style}
      panelClassName="w-80"
      triggerClassName={
        variant === 'block'
          ? `h-full w-full rounded-md border-l-4 px-1.5 py-0.5 text-xs hover:brightness-95 ${KIND_CLS[it.kind]} ${KIND_FILL[it.kind]} ${done}`
          : `block w-full border-l-4 pl-1.5 text-xs hover:underline ${KIND_CLS[it.kind]} ${done}`
      }
    >
      {() => (
        <div className="flex flex-col gap-2 text-sm">
          <span className={`border-l-4 pl-1.5 text-xs text-fg-muted ${KIND_CLS[it.kind]}`}>
            {it.kind === 'event' ? t('calendar.originGoogle') : t('calendar.originCt')} ·{' '}
            {t(`calendar.kind.${it.kind}` as MessageKey)}
          </span>
          <span className={`font-medium ${done}`}>{name}</span>
          <span className="text-xs text-fg-muted">
            {formatDate(it.date)} · {time ?? t('home.allDay')}
          </span>
          {it.context && <span className="text-xs text-fg-muted">{it.context}</span>}
          {it.done && <span className="text-xs text-fg-subtle">{t('calendar.done')}</span>}
          {it.kind === 'event' ? (
            it.href && (
              <a
                className="inline-flex items-center gap-1 self-start text-xs font-medium text-link underline-offset-2 hover:underline"
                href={it.href}
                target="_blank"
                rel="noreferrer noopener"
              >
                {t('calendar.openInGoogle')} <ExternalLink size={12} aria-hidden />
              </a>
            )
          ) : (
            <RecordLink
              entity={ENTITY[it.kind]}
              id={it.id}
              className="self-start text-xs font-medium text-link underline-offset-2 hover:underline"
            >
              {t('calendar.openRecord')}
            </RecordLink>
          )}
        </div>
      )}
    </Popover>
  );
}
