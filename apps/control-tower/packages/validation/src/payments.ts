import { z } from 'zod';
import { dateInput, numberInput } from './coerce';
import { PAYMENT_DIRECTION, PAYMENT_STATUS, PAYMENT_CATEGORY } from '@ct/domain';

/**
 * Esquemas de la sección **Pagos**. Un pago es dinero pendiente de entrar (IN, te lo deben) o de salir (OUT, lo debes).
 * La coherencia entre `direction` y a quién apunta el pago la aplica el comando: aquí sólo se valida la forma.
 */

const concept = z.string().trim().min(1).max(200);
/** Importe con 2 decimales. Se admite negativo NO: la dirección ya dice el sentido del dinero. */
const amount = numberInput(z.coerce.number().min(0).max(1_000_000_000));

export const createPaymentSchema = z.object({
  concept,
  direction: z.enum(PAYMENT_DIRECTION).default('IN'),
  status: z.enum(PAYMENT_STATUS).default('PENDING'),
  amount,
  currencyCode: z.string().trim().length(3).toUpperCase().default('EUR'),
  clientId: z.string().uuid().optional(),
  contactId: z.string().uuid().optional(),
  payeeLabel: z.string().trim().max(200).optional(),
  dueDate: dateInput().optional(),
  notes: z.string().trim().max(5000).optional(),
  // M49 (MariFer). Sin categoría, el comando la deduce de la dirección (IN → ingreso, OUT → gasto).
  category: z.enum(PAYMENT_CATEGORY).optional(),
  invoiceId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  /** Día en que se pagó, si no es hoy (se apunta a posteriori). Sólo cuenta con `status = PAID`. */
  paidAt: dateInput().optional(),
});
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;

/** Edición de metadatos (el estado va por su propio endpoint, como en el resto de entidades). */
export const updatePaymentSchema = z.object({
  concept: concept.optional(),
  direction: z.enum(PAYMENT_DIRECTION).optional(),
  amount: amount.optional(),
  currencyCode: z.string().trim().length(3).toUpperCase().optional(),
  clientId: z.string().uuid().nullish(),
  contactId: z.string().uuid().nullish(),
  payeeLabel: z.string().trim().max(200).nullish(),
  dueDate: dateInput().nullish(),
  notes: z.string().trim().max(5000).nullish(),
  category: z.enum(PAYMENT_CATEGORY).optional(),
  invoiceId: z.string().uuid().nullish(),
  projectId: z.string().uuid().nullish(),
  /** Corrige el día del pago. Sólo se aplica a un movimiento ya pagado; no se puede vaciar (eso es volver a PENDING). */
  paidAt: dateInput().optional(),
});
export type UpdatePaymentInput = z.infer<typeof updatePaymentSchema>;

export const updatePaymentStatusSchema = z.object({ status: z.enum(PAYMENT_STATUS), paidAt: dateInput().optional() });
