import { describe, it, expect } from 'vitest';
import { TAX_RESERVE_PCT, taxReserve, taxReserveSummary } from './tax-reserve';

describe('reserva de impuestos', () => {
  it('aparta el 30% por defecto', () => {
    expect(TAX_RESERVE_PCT).toBe(30);
    expect(taxReserve(1000)).toBe(300);
  });

  it('acepta otro porcentaje (viene de Ajustes)', () => {
    expect(taxReserve(1000, 21)).toBe(210);
  });

  it('sin importe o sin porcentaje no hay nada que apartar (ni números raros)', () => {
    expect(taxReserve(0)).toBe(0);
    expect(taxReserve(-50)).toBe(0);
    expect(taxReserve(Number.NaN)).toBe(0);
    expect(taxReserve(1000, 0)).toBe(0);
  });
});

describe('resumen del año (ADR-011: 30 % sobre lo facturado)', () => {
  it('3.000 € facturados y un F24 de 200 € → 900 € de reserva, 700 € por apartar', () => {
    expect(taxReserveSummary(3000, 200)).toEqual({ invoiced: 3000, reserve: 900, taxesPaid: 200, toSetAside: 700 });
  });

  it('lo pagado de más no da saldo a favor', () => {
    expect(taxReserveSummary(1000, 500).toSetAside).toBe(0);
  });

  it('sin facturas no hay reserva', () => {
    expect(taxReserveSummary(0, 0)).toEqual({ invoiced: 0, reserve: 0, taxesPaid: 0, toSetAside: 0 });
  });
});
