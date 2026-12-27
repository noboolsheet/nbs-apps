import type { FiscalObligationKind, PaymentCategory, InvoicePaymentState } from '../enums';

/**
 * **Calendario fiscal del régimen forfettario** (MariFer, ADR-011). Plantilla de los vencimientos habituales de una
 * partita IVA forfettaria: saldo y anticipos del impuesto sustitutivo y de la INPS (gestione separata), bollo de las
 * facturas electrónicas por trimestre y la declaración.
 *
 * ⚠ Es una **plantilla de recordatorios**, no asesoría: las fechas son las habituales y pasan al siguiente día hábil si caen en
 * fin de semana o en un festivo nacional fijo, pero prórrogas o cambios normativos los confirma la commercialista. Cada vencimiento
 * generado se puede editar, y se pueden añadir otros a mano (`CUSTOM`). Los importes no se calculan: se escriben
 * cuando llega el aviso de la commercialista.
 */
export interface FiscalTemplateItem {
  kind: Exclude<FiscalObligationKind, 'CUSTOM'>;
  /** `YYYY-MM-DD`, ya movida al siguiente día hábil si hacía falta. */
  dueDate: string;
  /** Categoría del movimiento que se crea al marcarlo pagado. `null` = no es un pago (la declaración). */
  category: PaymentCategory | null;
}

/** Mes (1-12) y día de cada vencimiento, y en qué año cae respecto al año fiscal. */
const TEMPLATE: { kind: FiscalTemplateItem['kind']; month: number; day: number; yearOffset: 0 | 1; category: PaymentCategory | null }[] = [
  { kind: 'STAMP_DUTY_Q1', month: 5, day: 31, yearOffset: 0, category: 'STAMP_DUTY' },
  { kind: 'TAX_BALANCE_FIRST_ADVANCE', month: 6, day: 30, yearOffset: 0, category: 'TAX' },
  { kind: 'INPS_BALANCE_FIRST_ADVANCE', month: 6, day: 30, yearOffset: 0, category: 'INPS' },
  { kind: 'STAMP_DUTY_Q2', month: 9, day: 30, yearOffset: 0, category: 'STAMP_DUTY' },
  { kind: 'TAX_RETURN', month: 10, day: 31, yearOffset: 0, category: null },
  { kind: 'TAX_SECOND_ADVANCE', month: 11, day: 30, yearOffset: 0, category: 'TAX' },
  { kind: 'INPS_SECOND_ADVANCE', month: 11, day: 30, yearOffset: 0, category: 'INPS' },
  { kind: 'STAMP_DUTY_Q3', month: 11, day: 30, yearOffset: 0, category: 'STAMP_DUTY' },
  // El bollo del 4.º trimestre se paga a finales de febrero del año siguiente.
  { kind: 'STAMP_DUTY_Q4', month: 2, day: 28, yearOffset: 1, category: 'STAMP_DUTY' },
];

/**
 * Festivos nacionales italianos de **fecha fija** (`MM-DD`). Pascua y Pasquetta no están porque se mueven y nunca caen
 * cerca de los vencimientos de la plantilla (finales de febrero, mayo, junio, septiembre, octubre y noviembre).
 */
const IT_FIXED_HOLIDAYS = new Set(['01-01', '01-06', '04-25', '05-01', '06-02', '08-15', '11-01', '12-08', '12-25', '12-26']);

/**
 * Primer día hábil desde esa fecha (incluida): si cae en sábado, domingo o festivo nacional fijo, pasa al siguiente.
 * Es la regla habitual de los plazos fiscales en Italia (un 31/10 en domingo pasa al lunes 1/11, que es Ognissanti,
 * así que acaba el martes 2/11).
 */
export function nextBusinessDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  for (;;) {
    const dow = d.getUTCDay(); // 0 domingo · 6 sábado
    const mmdd = d.toISOString().slice(5, 10);
    if (dow !== 0 && dow !== 6 && !IT_FIXED_HOLIDAYS.has(mmdd)) return d.toISOString().slice(0, 10);
    d.setUTCDate(d.getUTCDate() + 1);
  }
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Los vencimientos de la plantilla para un año fiscal, ordenados por fecha. */
export function forfettarioCalendar(fiscalYear: number): FiscalTemplateItem[] {
  return TEMPLATE.map((t) => ({
    kind: t.kind,
    dueDate: nextBusinessDay(`${fiscalYear + t.yearOffset}-${pad(t.month)}-${pad(t.day)}`),
    category: t.category,
  })).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** Categoría del movimiento que corresponde a un vencimiento (`CUSTOM` → `OTHER`). */
export function fiscalKindCategory(kind: FiscalObligationKind): PaymentCategory | null {
  if (kind === 'CUSTOM') return 'OTHER';
  return TEMPLATE.find((t) => t.kind === kind)?.category ?? null;
}

/**
 * Estado de cobro de una factura a partir de lo cobrado. Se deriva siempre (no se guarda): un cobro que se borra o se
 * corrige no puede dejar una factura marcada «cobrada» para siempre.
 */
export function invoicePaymentState(total: number, paid: number): InvoicePaymentState {
  if (!(paid > 0)) return 'UNPAID';
  // Céntimo de tolerancia: 0.1 + 0.2 no es 0.3 en coma flotante, y una factura cobrada entera no debe quedar «parcial».
  if (paid + 0.005 >= total) return 'PAID';
  return 'PARTIALLY_PAID';
}

/** Dirección que impone una categoría (`null` = la elige el usuario: sólo `OTHER`). */
export function categoryDirection(category: PaymentCategory): 'IN' | 'OUT' | null {
  if (category === 'INCOME') return 'IN';
  if (category === 'OTHER') return null;
  return 'OUT';
}
