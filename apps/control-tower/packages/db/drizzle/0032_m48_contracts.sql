-- M48 — Contratos (ADR-011). Se gestionan desde la ficha del cliente y pueden cubrir varias colaboraciones.
--
-- Siempre de un cliente: desde ADR-010 un particular (Person con INDIVIDUAL_CLIENT) ya es cliente, así que no hace
-- falta un segundo camino por contacto. CT-nativo: no viaja a Twenty ni a Notion; el documento firmado vive en Drive.
--
-- `projects.contract_id` con ON DELETE SET NULL: el contrato no es dueño del encargo. Si se purga un contrato, sus
-- colaboraciones siguen y sólo pierden el enlace; sin esto la FK bloquearía la purga del contrato para siempre.
CREATE TABLE IF NOT EXISTS "contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"title" varchar NOT NULL,
	"kind" varchar,
	"status" varchar NOT NULL,
	"signed_at" date,
	"start_date" date,
	"end_date" date,
	"amount" numeric(14, 2),
	"currency_code" char(3) DEFAULT 'EUR' NOT NULL,
	"hours" numeric(8, 2),
	"document_url" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "contracts_status_check" CHECK ("contracts"."status" IN ('DRAFT', 'SIGNED', 'ACTIVE', 'EXPIRED', 'TERMINATED'))
);
--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "contracts_org_idx" ON "contracts" USING btree ("organization_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "contracts_client_idx" ON "contracts" USING btree ("client_id");
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "contract_id" uuid;
--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_contract_id" ON "projects" USING btree ("contract_id");
