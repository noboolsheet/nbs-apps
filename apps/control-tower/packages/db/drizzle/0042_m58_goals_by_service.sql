-- M58 (owner 2026-12-30): fuera las áreas estratégicas; los objetivos cuelgan de un SERVICIO.
-- La owner no tenía ningún área (0 filas) ni objetivo con área al borrarlas. Es la única migración no aditiva
-- desde el modelo base, y es a propósito.
ALTER TABLE "goals" ADD COLUMN "service_id" uuid REFERENCES "services"("id") ON DELETE SET NULL;--> statement-breakpoint
CREATE INDEX "goals_service_idx" ON "goals" ("service_id");--> statement-breakpoint
ALTER TABLE "goals" DROP COLUMN "strategic_area_id";--> statement-breakpoint
DELETE FROM "notes" WHERE "entity_type" = 'strategic_area';--> statement-breakpoint
DELETE FROM "external_identities" WHERE "internal_type" = 'strategic_area';--> statement-breakpoint
DELETE FROM "favorites" WHERE "path" LIKE '/business/strategic-areas%';--> statement-breakpoint
DROP TABLE "strategic_areas";
