import { AppError } from '@ct/shared';
import { z } from '@ct/validation';

/**
 * Traduce errores de PostgreSQL (postgres.js expone `.code` SQLSTATE) a AppError.
 *
 * Desde drizzle-orm 0.44 el error de postgres.js llega **envuelto** en un `DrizzleQueryError` («Failed query: …»)
 * con el original en `.cause`: hay que mirar los dos. Sin esto, un duplicado o una FK rota salían como «Error de
 * base de datos» genérico (500) en vez de su 409/400 con mensaje (lo destapó el test de numeración de facturas, M49).
 */
export function mapDbError(error: unknown, context?: { entity?: string }): Error {
  // Un error de validación de un comando anidado (p. ej. archivar una nota rápida que crea otra cosa) sigue siendo
  // un 400 con su detalle (F-50): antes caía abajo y salía como 500 «Error de base de datos».
  if (error instanceof z.ZodError) return error;
  const e = error as { code?: unknown; cause?: { code?: unknown } } | null;
  const raw = typeof e?.code === 'string' ? e.code : typeof e?.cause?.code === 'string' ? e.cause.code : undefined;
  const code = raw;
  if (code === '23505') {
    return new AppError({
      code: 'DUPLICATE',
      kind: 'CONFLICT',
      message: `Ya existe un registro con esos valores únicos${context?.entity ? ` (${context.entity})` : ''}`,
      cause: error,
    });
  }
  if (code === '23503') {
    return new AppError({
      code: 'FK_VIOLATION',
      kind: 'VALIDATION',
      message: 'Referencia inválida a una entidad relacionada',
      cause: error,
    });
  }
  if (code === '23514') {
    return new AppError({
      code: 'CHECK_VIOLATION',
      kind: 'VALIDATION',
      message: 'Valor fuera del conjunto permitido',
      cause: error,
    });
  }
  // Clase 22 (dato inválido: fecha imposible, `\u0000` en un texto, número desbordado): lo mandó quien llama, así
  // que es un 400, no un «Error interno».
  if (code?.startsWith('22')) {
    return new AppError({ code: 'INVALID_VALUE', kind: 'VALIDATION', message: 'Valor no válido', cause: error });
  }
  if (error instanceof AppError) return error;
  return new AppError({
    code: 'DB_ERROR',
    kind: 'INTERNAL',
    message: 'Error de base de datos',
    cause: error,
  });
}

/** Fase 9 UI/UX: la configuración de una integración no se entiende (clave desconocida, id con mala forma…). */
export function invalidIntegrationConfiguration(problems: string[]): AppError {
  return new AppError({ code: 'INVALID_INTEGRATION_CONFIGURATION', kind: 'VALIDATION', message: problems.join(' ') });
}

/** Fase 10 UI/UX: no se marca publicable sin la comprobación de confidencialidad completa. */
export function portfolioConfidentialityPending(): AppError {
  return new AppError({
    code: 'PORTFOLIO_CONFIDENTIALITY_PENDING',
    kind: 'CONFLICT',
    message: 'Para marcarlo como publicable, completa antes la comprobación de confidencialidad en su ficha.',
  });
}

/** Fase 10 UI/UX: no se marca publicado lo que no es publicable. */
export function portfolioNotPublishable(): AppError {
  return new AppError({
    code: 'PORTFOLIO_NOT_PUBLISHABLE',
    kind: 'CONFLICT',
    message: 'Sólo se puede marcar como publicado lo que ya es publicable.',
  });
}

export function notFound(entity: string): AppError {
  return new AppError({ code: 'NOT_FOUND', kind: 'NOT_FOUND', message: `${entity} no encontrado` });
}

/** El proyecto está cerrado: sus tareas y su estado quedan congelados (para cambios, crear un proyecto nuevo). */
export function projectClosed(): AppError {
  return new AppError({
    code: 'PROJECT_CLOSED',
    kind: 'CONFLICT',
    message: 'El proyecto está cerrado y no admite cambios. Crea un proyecto nuevo si necesitas modificar algo.',
  });
}

/** La oportunidad está archivada: no admite cambios ni añadir tareas. Vuelve sola si sigue abierta en Twenty (ADR-009). */
export function opportunityArchived(): AppError {
  return new AppError({
    code: 'OPPORTUNITY_ARCHIVED',
    kind: 'CONFLICT',
    message: 'La oportunidad está archivada y no admite cambios. Vuelve sola si sigue abierta en Twenty.',
  });
}

/** Oportunidad cerrada (columna "Cerradas"): sus tareas quedan congeladas (no se modifican). */
export function opportunityClosed(): AppError {
  return new AppError({
    code: 'OPPORTUNITY_CLOSED',
    kind: 'CONFLICT',
    message: 'La oportunidad está cerrada; sus tareas quedan congeladas y no admiten cambios.',
  });
}

/**
 * Las oportunidades **no se crean en Control Tower** (owner 2026-09-02): nacen en Twenty y CT sólo mueve su estado.
 * Lo lanza `createOpportunity` cuando el actor es un USUARIO; el sync (actor SYSTEM) sí puede crearlas.
 */
export function opportunityExternalOnly(): AppError {
  return new AppError({
    code: 'OPPORTUNITY_EXTERNAL_ONLY',
    kind: 'CONFLICT',
    message: 'Las oportunidades se crean en Twenty; Control Tower sólo mueve su etapa.',
  });
}

/**
 * Archivado gobernado por el origen (owner 2026-09-27): clientes, contactos y oportunidades **aparecen o
 * desaparecen según lo que viva en Twenty** (ADR-009/ADR-010), así que no se archivan ni se restauran a mano.
 * Los archiva la reconciliación del sync cuando dejan de venir en el pull, y el ciclo de vida de la oportunidad
 * retira del Kanban lo que se cerró hace una semana.
 */
export function archivedByOrigin(): AppError {
  return new AppError({
    code: 'ARCHIVE_OWNED_EXTERNALLY',
    kind: 'CONFLICT',
    // Sin nombrar la entidad a propósito (F-40): el nombre en español vivía en `ARCHIVABLE.label`, que era texto de
    // interfaz dentro de la capa de aplicación. Quien lo lee acaba de pulsar sobre esos registros: ya sabe cuáles son.
    message: 'Este registro se archiva en el origen: aparece o desaparece según lo que exista en el CRM.',
  });
}

/** Campo gestionado por un sistema externo: no editable en CT para un registro importado de ese proveedor. */
export function fieldOwnedExternally(field: string, providerLabel: string): AppError {
  return new AppError({
    code: 'FIELD_OWNED_EXTERNALLY',
    kind: 'CONFLICT',
    message: `El campo «${field}» lo gestiona ${providerLabel} y no puede editarse aquí (se edita en el origen).`,
  });
}

/** A-1 (ADR-005): un proyecto de tipo CLIENT debe tener cliente. */
export function projectClientRequired(): AppError {
  return new AppError({
    code: 'PROJECT_CLIENT_REQUIRED',
    kind: 'VALIDATION',
    message: 'Un proyecto de tipo «Cliente» necesita un cliente asignado.',
  });
}

/** M48 (ADR-011): una colaboración sólo puede colgar de un contrato de SU cliente. */
export function contractClientMismatch(): AppError {
  return new AppError({
    code: 'CONTRACT_CLIENT_MISMATCH',
    kind: 'VALIDATION',
    message: 'El contrato es de otro cliente: elige un contrato del cliente de esta colaboración.',
  });
}

/** M49 (MariFer): los cobros enlazados a una factura no pueden sumar más que su total. */
export function invoiceOverpaid(): AppError {
  return new AppError({
    code: 'INVOICE_OVERPAID',
    kind: 'VALIDATION',
    message: 'Con este importe, lo cobrado superaría el total de la factura.',
  });
}

/** M49: un cobro sólo se enlaza a una factura válida (no anulada) y de su mismo cliente. */
export function invoiceNotCollectable(): AppError {
  return new AppError({
    code: 'INVOICE_NOT_COLLECTABLE',
    kind: 'VALIDATION',
    message: 'Esa factura está anulada o es de otro cliente: no se le puede enlazar este cobro.',
  });
}

/** M49: una factura con cobros no cambia de cliente ni se anula: habría que soltar antes los cobros. */
export function invoiceHasPayments(): AppError {
  return new AppError({
    code: 'INVOICE_HAS_PAYMENTS',
    kind: 'VALIDATION',
    message: 'La factura ya tiene cobros: desenlázalos antes de cambiarle el cliente o la moneda, o de anularla.',
  });
}

/** Un cobro sólo salda una factura de su misma moneda: si no, «Cobrado» sumaría euros con dólares. */
export function invoiceCurrencyMismatch(): AppError {
  return new AppError({
    code: 'INVOICE_CURRENCY_MISMATCH',
    kind: 'VALIDATION',
    message: 'El cobro y la factura tienen que ir en la misma moneda.',
  });
}

/** M49: una factura siempre es de un cliente (directo, o heredado de su colaboración o contrato). */
export function invoiceClientRequired(): AppError {
  return new AppError({
    code: 'INVOICE_CLIENT_REQUIRED',
    kind: 'VALIDATION',
    message: 'Elige el cliente de la factura (o una colaboración que ya tenga cliente).',
  });
}

/** M49: para marcar pagado un vencimiento hace falta saber cuánto se pagó. */
export function fiscalAmountRequired(): AppError {
  return new AppError({
    code: 'FISCAL_AMOUNT_REQUIRED',
    kind: 'VALIDATION',
    message: 'Escribe el importe pagado (o el estimado) antes de marcar el vencimiento como pagado.',
  });
}

/** A-2 (ADR-006): la decisión antigua ya fue reemplazada por otra distinta. */
export function decisionAlreadySuperseded(): AppError {
  return new AppError({
    code: 'DECISION_ALREADY_SUPERSEDED',
    kind: 'CONFLICT',
    message: 'Esa decisión ya fue reemplazada por otra.',
  });
}

/**
 * Un recurso de «Por revisar» ya marcado como REVISADO no admite cambios (regla `isReviewItemFrozen`).
 * Se puede seguir procesando a la biblioteca: eso no modifica el recurso, sólo lo enlaza.
 */
export function reviewItemFrozen(): AppError {
  return new AppError({
    code: 'REVIEW_ITEM_REVIEWED',
    kind: 'CONFLICT',
    message:
      'Este recurso ya está marcado como revisado y no admite cambios. Si aún no lo has pasado a la biblioteca, usa «Procesar».',
  });
}

/** Reemplazar formaría un ciclo (A reemplaza a B que reemplaza a A): no quedaría ninguna decisión vigente. */
export function decisionSupersedeCycle(): AppError {
  return new AppError({
    code: 'DECISION_SUPERSEDE_CYCLE',
    kind: 'VALIDATION',
    message: 'Esa decisión ya reemplaza, directa o indirectamente, a esta: se formaría un ciclo.',
  });
}

/** Sólo hay dos niveles: tarea y subtarea. Una subtarea no tiene subtareas. */
export function taskNestingTooDeep(): AppError {
  return new AppError({
    code: 'TASK_NESTING_TOO_DEEP',
    kind: 'VALIDATION',
    message: 'Una subtarea no puede tener subtareas propias.',
  });
}
