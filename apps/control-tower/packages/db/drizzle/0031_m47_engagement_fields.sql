-- M47 — Campos de la COLABORACIÓN (el encargo) sobre `projects` (ADR-011).
--
-- La owner quiere ver en la ficha de cada encargo sus objetivos, en qué punto está, cuál es la próxima acción, y
-- cuántas horas y cuánto dinero se acordaron. El encargo ES el proyecto (no hay tabla nueva): la lista de
-- Colaboraciones es la de proyectos con otra etiqueta. El «tipo» del encargo es el servicio (`service_id`, ya existía).
--
-- Todo aditivo y NULLable: un encargo puede empezar sin saber horas ni importe. Son campos de CT: NO viajan a Notion
-- (allí sólo va el nombre del servicio y el del cliente, como texto). `contract_id` llega en M48 con la tabla.
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "objectives" text;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "status_summary" text;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "status_summary_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "next_action" text;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "next_action_date" date;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "contracted_hours" numeric(8, 2);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "agreed_amount" numeric(14, 2);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "currency_code" char(3) DEFAULT 'EUR' NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_org_next_action_idx" ON "projects" USING btree ("organization_id","next_action_date");
