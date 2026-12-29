-- M55 (fase 10 del plan UI/UX): portada de cada elemento del portafolio (imagen redimensionada en el navegador, como la
-- foto de perfil: no hay almacenamiento de ficheros) y la comprobación de confidencialidad que pide «publicable».
ALTER TABLE "portfolio_items" ADD COLUMN "cover_image" text;--> statement-breakpoint
ALTER TABLE "portfolio_items" ADD COLUMN "confidentiality_checks" jsonb;--> statement-breakpoint
ALTER TABLE "portfolio_items" ADD COLUMN "confidentiality_checked_at" timestamp with time zone;
