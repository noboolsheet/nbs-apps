import { z } from 'zod';
import { dateInput, numberInput } from './coerce';
import { INVOICE_STATUS, FISCAL_OBLIGATION_STATUS } from '@ct/domain';

/** MariFer (M49, ADR-011): facturas (referencias manuales) y vencimientos del calendario fiscal. */

const money = numberInput(z.coerce.number().min(0).max(1_000_000_000));
const currency = z.string().trim().length(3).toUpperCase();
const text = z.string().trim().max(5000);
const url = z.string().trim().url().max(2000);

export const createInvoiceSchema = z.object({
  number: z.string().trim().min(1).max(50),
  issueDate: dateInput(),
  // Opcional sólo si llega una colaboración o un contrato con cliente: el comando lo hereda de ahí.
  clientId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  contractId: z.string().uuid().optional(),
  taxableAmount: money,
  stampDuty: money.optional(),
  currencyCode: currency.default('EUR'),
  dueDate: dateInput().optional(),
  externalUrl: url.optional(),
  notes: text.optional(),
});
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;

/** Edición. El cliente sí se puede corregir mientras no haya cobros (lo comprueba el comando). */
export const updateInvoiceSchema = z.object({
  number: z.string().trim().min(1).max(50).optional(),
  issueDate: dateInput().optional(),
  clientId: z.string().uuid().optional(),
  projectId: z.string().uuid().nullish(),
  contractId: z.string().uuid().nullish(),
  taxableAmount: money.optional(),
  stampDuty: money.optional(),
  currencyCode: currency.optional(),
  dueDate: dateInput().nullish(),
  externalUrl: url.nullish(),
  notes: text.nullish(),
});
export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>;

export const updateInvoiceStatusSchema = z.object({ status: z.enum(INVOICE_STATUS) });

/** Un vencimiento a mano (`CUSTOM`). Los de la plantilla se crean con `generateFiscalCalendar`. */
export const createFiscalObligationSchema = z.object({
  label: z.string().trim().min(1).max(200),
  dueDate: dateInput(),
  estimatedAmount: money.optional(),
  currencyCode: currency.default('EUR'),
  notes: text.optional(),
});

export const updateFiscalObligationSchema = z.object({
  label: z.string().trim().min(1).max(200).optional(),
  dueDate: dateInput().optional(),
  estimatedAmount: money.nullish(),
  currencyCode: currency.optional(),
  notes: text.nullish(),
});

/**
 * Pagado ↔ pendiente. Al marcarlo pagado se puede mandar el importe real y el concepto (ya traducido por la vista)
 * del movimiento que se crea.
 */
export const updateFiscalObligationStatusSchema = z.object({
  status: z.enum(FISCAL_OBLIGATION_STATUS),
  amount: numberInput(z.coerce.number().positive().max(1_000_000_000)).optional(),
  concept: z.string().trim().max(500).optional(),
  /** Día del pago, si no es hoy. */
  paidAt: dateInput().optional(),
});

export const generateFiscalCalendarSchema = z.object({ year: numberInput(z.coerce.number().int().min(2000).max(2100)) });
