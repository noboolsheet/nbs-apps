import { describe, it, expect } from 'vitest';
import * as domain from '@ct/domain';
const { ARCHIVED_STATUS } = domain;

import { binaryStatus, toneOf, TONED_STATUSES } from './status-tone';

/** Enums de estado que se pintan como píldora (StatusBadge / StatusSelect). */
const STATUS_ENUMS = Object.entries(domain).filter(
  ([name, v]) => /_(STATUS|STAGE|PAYMENT_STATE)$/.test(name) && Array.isArray(v),
) as [string, readonly string[]][];

describe('tonos de estado (owner 2026-12-30)', () => {
  it('encuentra los enums de estado', () => {
    expect(STATUS_ENUMS.length).toBeGreaterThan(15);
  });

  it('todo estado tiene un tono declarado (no cae al de por defecto)', () => {
    const missing = STATUS_ENUMS.flatMap(([, values]) => values).filter((s) => !TONED_STATUSES.includes(s));
    expect([...new Set(missing)]).toEqual([]);
  });

  it('dentro de un mismo enum no se repite color (salvo ARCHIVED, que no se elige a mano)', () => {
    const clashes = STATUS_ENUMS.flatMap(([name, values]) => {
      const seen = new Map<string, string>();
      return values
        .filter((s) => s !== ARCHIVED_STATUS)
        .flatMap((s) => {
          const prev = seen.get(toneOf(s));
          seen.set(toneOf(s), s);
          return prev ? [`${name}: ${prev} y ${s}`] : [];
        });
    });
    expect(clashes).toEqual([]);
  });
});

describe('estados de dos valores → interruptor (owner 2026-12-30)', () => {
  it('cliente, cobro, vencimiento fiscal y factura son interruptores, con su lado encendido', () => {
    expect(binaryStatus(domain.CLIENT_STATUS)).toEqual({ on: 'ACTIVE', off: 'INACTIVE' });
    expect(binaryStatus(domain.PAYMENT_STATUS)).toEqual({ on: 'PAID', off: 'PENDING' });
    expect(binaryStatus(domain.FISCAL_OBLIGATION_STATUS)).toEqual({ on: 'PAID', off: 'PENDING' });
    expect(binaryStatus(domain.INVOICE_STATUS)).toEqual({ on: 'ISSUED', off: 'CANCELLED' });
  });
  it('lo que tiene más de dos valores, o sólo uno elegible, sigue siendo desplegable', () => {
    expect(binaryStatus(domain.TASK_STATUS)).toBeNull();
    expect(binaryStatus(domain.LIFECYCLE_STATUS)).toBeNull();
  });
});
