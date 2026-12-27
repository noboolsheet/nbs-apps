import { describe, it, expect } from 'vitest';
import { FISCAL_OBLIGATION_KIND } from '../enums';
import {
  forfettarioCalendar,
  nextBusinessDay,
  invoicePaymentState,
  categoryDirection,
  fiscalKindCategory,
} from './forfettario';

describe('calendario fiscal del forfettario', () => {
  it('genera los nueve vencimientos de la plantilla, ordenados por fecha', () => {
    const cal = forfettarioCalendar(2027);
    expect(cal).toHaveLength(9);
    expect(cal.map((c) => c.dueDate)).toEqual([...cal.map((c) => c.dueDate)].sort());
    // Toda la plantilla usa kinds del enum, y todos los kinds menos CUSTOM salen en la plantilla.
    expect(new Set(cal.map((c) => c.kind))).toEqual(new Set(FISCAL_OBLIGATION_KIND.filter((k) => k !== 'CUSTOM')));
  });

  it('saldo y 1.er anticipo el 30/6, 2.º anticipo el 30/11 (2027: miércoles y martes)', () => {
    const byKind = Object.fromEntries(forfettarioCalendar(2027).map((c) => [c.kind, c.dueDate]));
    expect(byKind.TAX_BALANCE_FIRST_ADVANCE).toBe('2027-06-30');
    expect(byKind.TAX_SECOND_ADVANCE).toBe('2027-11-30');
    // 31/10/2027 es domingo y el lunes 1/11 es Ognissanti → martes 2/11.
    expect(byKind.TAX_RETURN).toBe('2027-11-02');
  });

  it('el bollo del 4.º trimestre cae en febrero del año siguiente', () => {
    const q4 = forfettarioCalendar(2027).find((c) => c.kind === 'STAMP_DUTY_Q4')!;
    expect(q4.dueDate.startsWith('2028-02')).toBe(true);
  });

  it('un vencimiento en fin de semana o festivo pasa al siguiente día hábil', () => {
    expect(nextBusinessDay('2027-10-30')).toBe('2027-11-02'); // sábado → (dom, Ognissanti) → martes
    expect(nextBusinessDay('2026-05-31')).toBe('2026-06-01'); // domingo → lunes
    expect(nextBusinessDay('2027-06-30')).toBe('2027-06-30'); // miércoles, sin cambios
    expect(nextBusinessDay('2025-06-02')).toBe('2025-06-03'); // Festa della Repubblica
  });

  it('la declaración no es un pago; los anticipos son TAX o INPS', () => {
    expect(fiscalKindCategory('TAX_RETURN')).toBeNull();
    expect(fiscalKindCategory('INPS_SECOND_ADVANCE')).toBe('INPS');
    expect(fiscalKindCategory('CUSTOM')).toBe('OTHER');
  });
});

describe('estado de cobro de una factura', () => {
  it('1.000 € con 400 € cobrados es parcial; con 1.000 €, cobrada', () => {
    expect(invoicePaymentState(1000, 0)).toBe('UNPAID');
    expect(invoicePaymentState(1000, 400)).toBe('PARTIALLY_PAID');
    expect(invoicePaymentState(1000, 1000)).toBe('PAID');
  });

  it('no se queda en «parcial» por un error de coma flotante', () => {
    expect(invoicePaymentState(0.3, 0.1 + 0.2)).toBe('PAID');
  });
});

describe('dirección según la categoría', () => {
  it('los ingresos entran, los impuestos y gastos salen, «otro» lo decide el usuario', () => {
    expect(categoryDirection('INCOME')).toBe('IN');
    expect(categoryDirection('TAX')).toBe('OUT');
    expect(categoryDirection('STAMP_DUTY')).toBe('OUT');
    expect(categoryDirection('OTHER')).toBeNull();
  });
});
