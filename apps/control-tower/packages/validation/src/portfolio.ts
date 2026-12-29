import { z } from 'zod';
import { PORTFOLIO_CONFIDENTIALITY_CHECKS, PORTFOLIO_ITEM_STATUS, PORTFOLIO_ITEM_VISIBILITY } from '@ct/domain';

/** Esquemas Zod del módulo Portfolio (ADR-001). Catálogo simple, no CMS. */

// Tipos de portfolio item (dominio §5.32); conjunto convencional validado en app.
export const PORTFOLIO_ITEM_TYPE = [
  'Project',
  'CaseStudy',
  'Demo',
  'Template',
  'Product',
  'Experiment',
] as const;

export const createPortfolioItemSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).optional(),
  type: z.enum(PORTFOLIO_ITEM_TYPE).default('Project'),
  status: z.enum(PORTFOLIO_ITEM_STATUS).default('CANDIDATE'),
  visibility: z.enum(PORTFOLIO_ITEM_VISIBILITY).default('INTERNAL'),
  projectId: z.string().uuid().optional(),
  assetId: z.string().uuid().optional(),
  externalUrl: z.string().trim().url().max(1000).optional(),
});
export type CreatePortfolioItemInput = z.infer<typeof createPortfolioItemSchema>;

export const updatePortfolioItemStatusSchema = z.object({ status: z.enum(PORTFOLIO_ITEM_STATUS) });
export const updatePortfolioItemVisibilitySchema = z.object({
  visibility: z.enum(PORTFOLIO_ITEM_VISIBILITY),
});

/** Edición de metadatos del item (estado y visibilidad van por sus endpoints propios). */
export const updatePortfolioItemSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(5000).nullish(),
  type: z.enum(PORTFOLIO_ITEM_TYPE).optional(),
  projectId: z.string().uuid().nullish(),
  assetId: z.string().uuid().nullish(),
  externalUrl: z.string().trim().url().max(1000).nullish(),
  /** Fase 10: portada. Sólo imágenes en data URL (la CSP no deja cargar imágenes de fuera) y con tope de tamaño. */
  coverImage: z
    .string()
    .max(600_000)
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/)
    .nullish(),
});
export type UpdatePortfolioItemInput = z.infer<typeof updatePortfolioItemSchema>;

/** Fase 10: la comprobación de confidencialidad, un booleano por punto. Lo que no venga, se queda como estaba. */
export const updatePortfolioConfidentialitySchema = z.object({
  checks: z.object(Object.fromEntries(PORTFOLIO_CONFIDENTIALITY_CHECKS.map((k) => [k, z.boolean().optional()])) as Record<
    (typeof PORTFOLIO_CONFIDENTIALITY_CHECKS)[number],
    z.ZodOptional<z.ZodBoolean>
  >),
});
