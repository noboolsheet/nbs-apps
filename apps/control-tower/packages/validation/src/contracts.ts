import { z } from 'zod';
import { dateInput, numberInput } from './coerce';
import { CONTRACT_STATUS } from '@ct/domain';

/**
 * Contratos (M48, ADR-011). Un contrato es siempre de un cliente; se crea desde su ficha. Aquí sólo la forma: la
 * pertenencia del cliente a la organización la comprueba el comando.
 */

const title = z.string().trim().min(1).max(200);
const text = z.string().trim().max(5000);
const money = numberInput(z.coerce.number().min(0).max(1_000_000_000));
const hours = numberInput(z.coerce.number().min(0).max(100_000));
const url = z.string().trim().url().max(2000);

export const createContractSchema = z.object({
  clientId: z.string().uuid(),
  title,
  kind: z.string().trim().max(100).optional(),
  status: z.enum(CONTRACT_STATUS).default('DRAFT'),
  signedAt: dateInput().optional(),
  startDate: dateInput().optional(),
  endDate: dateInput().optional(),
  amount: money.optional(),
  currencyCode: z.string().trim().length(3).toUpperCase().default('EUR'),
  hours: hours.optional(),
  documentUrl: url.optional(),
  notes: text.optional(),
});
export type CreateContractInput = z.infer<typeof createContractSchema>;

/** Edición de metadatos. El cliente no se cambia: un contrato firmado con otro es otro contrato. El estado va aparte. */
export const updateContractSchema = z.object({
  title: title.optional(),
  kind: z.string().trim().max(100).nullish(),
  signedAt: dateInput().nullish(),
  startDate: dateInput().nullish(),
  endDate: dateInput().nullish(),
  amount: money.nullish(),
  currencyCode: z.string().trim().length(3).toUpperCase().optional(),
  hours: hours.nullish(),
  documentUrl: url.nullish(),
  notes: text.nullish(),
});
export type UpdateContractInput = z.infer<typeof updateContractSchema>;

export const updateContractStatusSchema = z.object({ status: z.enum(CONTRACT_STATUS) });
