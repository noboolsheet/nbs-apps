-- M54 (fase 7 del plan UI/UX): el explorador de Documentos necesita saber en qué carpeta de Drive está cada
-- fichero y cuándo se modificó. Sólo metadatos; los rellena el siguiente sync de Drive.
ALTER TABLE "documents" ADD COLUMN "folder_path" text;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "modified_at" timestamp with time zone;
