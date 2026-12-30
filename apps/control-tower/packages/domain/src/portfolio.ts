/**
 * Portafolio (plan UI/UX, fase 10). Dos cosas distintas que antes se confundían:
 * - **Publicable** = la visibilidad `PUBLISHABLE`: ya se puede enseñar fuera, porque pasó la comprobación de
 *   confidencialidad. Es un permiso.
 * - **Publicado** = el estado `PUBLISHED`: ya está fuera (en la web, en una propuesta…). Es un hecho.
 * Reglas: no se marca publicable sin la comprobación completa, y no se marca publicado sin ser publicable.
 */

/** La comprobación de confidencialidad: cada punto lo afirma la owner antes de enseñar el trabajo fuera. */
export const PORTFOLIO_CONFIDENTIALITY_CHECKS = [
  'clientConsent', // el cliente lo autoriza, o no se le nombra ni se le reconoce
  'noPersonalData', // no aparecen datos personales (de clientes, de sus clientes, de empleados)
  'noCommercialTerms', // ni importes, ni precios, ni condiciones del contrato
  'noSecrets', // ni credenciales, ni URLs internas, ni código o documentos privados
  'mediaCleared', // capturas e imágenes anonimizadas o autorizadas
] as const;
export type PortfolioConfidentialityCheck = (typeof PORTFOLIO_CONFIDENTIALITY_CHECKS)[number];
export type PortfolioConfidentiality = Partial<Record<PortfolioConfidentialityCheck, boolean>>;

/** Cuántos puntos están marcados (sólo cuenta los que existen: una clave vieja no suma). */
export function confidentialityProgress(checks: unknown): { done: number; total: number; complete: boolean } {
  const c = (checks && typeof checks === 'object' ? checks : {}) as Record<string, unknown>;
  const done = PORTFOLIO_CONFIDENTIALITY_CHECKS.filter((k) => c[k] === true).length;
  const total = PORTFOLIO_CONFIDENTIALITY_CHECKS.length;
  return { done, total, complete: done === total };
}

/** Las vistas del portafolio, en el orden del recorrido. `other` = descartados (no elegibles). */
export const PORTFOLIO_STAGES = ['candidates', 'preparation', 'publishable', 'published', 'other'] as const;
export type PortfolioStage = (typeof PORTFOLIO_STAGES)[number];

/**
 * En qué vista cae un elemento. «Publicable» manda sobre el estado de preparación: en cuanto se puede enseñar, lo que
 * importa es que falta publicarlo.
 */
export function portfolioStage(item: { status: string; visibility: string }): PortfolioStage {
  if (item.status === 'PUBLISHED') return 'published';
  if (item.visibility === 'PUBLISHABLE') return 'publishable';
  if (item.status === 'IN_PREPARATION') return 'preparation';
  if (item.status === 'CANDIDATE') return 'candidates';
  return 'other';
}

/**
 * Qué impide un cambio, como código (la capa de aplicación lo convierte en error; la vista lo explica). `null` = se
 * puede.
 */
export function portfolioBlocker(
  item: { status: string; visibility: string; confidentialityChecks: unknown },
  change: { status?: string; visibility?: string },
): 'CONFIDENTIALITY_PENDING' | 'NOT_PUBLISHABLE' | null {
  const visibility = change.visibility ?? item.visibility;
  const status = change.status ?? item.status;
  // La comprobación sólo se exige al ir HACIA publicar (F-49 #18): una pieza de antes de M55, ya publicable o
  // publicada y sin comprobación, no se podía ni despublicar ni descartar.
  const towardPublishing = change.visibility === 'PUBLISHABLE' || change.status === 'PUBLISHED';
  if (towardPublishing && visibility === 'PUBLISHABLE' && !confidentialityProgress(item.confidentialityChecks).complete) {
    return 'CONFIDENTIALITY_PENDING';
  }
  if (status === 'PUBLISHED' && visibility !== 'PUBLISHABLE') return 'NOT_PUBLISHABLE';
  return null;
}
