-- M49 — MariFer: facturas, calendario fiscal y movimientos con categoría (ADR-011). Sustituye a la sección Pagos.
--
-- `invoices`: referencia MANUAL a la factura del software externo. Su `status` sólo dice si vale o se anuló; cuánto
-- está cobrada se DERIVA de los cobros (`payments.invoice_id`), así nunca se queda vieja. Numeración única por año.
-- `fiscal_obligations`: vencimientos del forfettario (plantilla en el dominio) + los añadidos a mano (CUSTOM).
-- `payments`: gana `category` (decide la dirección), `invoice_id` (cobros parciales sin contar dos veces) y
-- `project_id`. Las filas que ya hubiera se clasifican por su dirección.
CREATE TABLE IF NOT EXISTS "invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"number" varchar NOT NULL,
	"issue_date" date NOT NULL,
	"fiscal_year" integer NOT NULL,
	"client_id" uuid NOT NULL,
	"project_id" uuid,
	"contract_id" uuid,
	"taxable_amount" numeric(14, 2) NOT NULL,
	"stamp_duty" numeric(14, 2) DEFAULT '0' NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"currency_code" char(3) DEFAULT 'EUR' NOT NULL,
	"due_date" date,
	"status" varchar DEFAULT 'ISSUED' NOT NULL,
	"external_url" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "invoices_org_year_number_unique" UNIQUE("organization_id","fiscal_year","number"),
	CONSTRAINT "invoices_status_check" CHECK ("invoices"."status" IN ('ISSUED', 'CANCELLED'))
);
--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "invoices_org_year_idx" ON "invoices" USING btree ("organization_id","fiscal_year");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "invoices_client_idx" ON "invoices" USING btree ("client_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "invoices_project_idx" ON "invoices" USING btree ("project_id");
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "category" varchar DEFAULT 'OTHER' NOT NULL;
--> statement-breakpoint
UPDATE "payments" SET "category" = CASE WHEN "direction" = 'IN' THEN 'INCOME' ELSE 'EXPENSE' END;
--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_category_check" CHECK ("payments"."category" IN ('INCOME', 'EXPENSE', 'TAX', 'INPS', 'STAMP_DUTY', 'OTHER'));
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "invoice_id" uuid;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "project_id" uuid;
--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payments_invoice_idx" ON "payments" USING btree ("invoice_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payments_project_idx" ON "payments" USING btree ("project_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "fiscal_obligations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"fiscal_year" integer NOT NULL,
	"kind" varchar NOT NULL,
	"label" varchar,
	"due_date" date NOT NULL,
	"estimated_amount" numeric(14, 2),
	"currency_code" char(3) DEFAULT 'EUR' NOT NULL,
	"status" varchar DEFAULT 'PENDING' NOT NULL,
	"payment_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "fiscal_obligations_kind_check" CHECK ("fiscal_obligations"."kind" IN ('TAX_BALANCE_FIRST_ADVANCE', 'INPS_BALANCE_FIRST_ADVANCE', 'TAX_SECOND_ADVANCE', 'INPS_SECOND_ADVANCE', 'STAMP_DUTY_Q1', 'STAMP_DUTY_Q2', 'STAMP_DUTY_Q3', 'STAMP_DUTY_Q4', 'TAX_RETURN', 'CUSTOM')),
	CONSTRAINT "fiscal_obligations_status_check" CHECK ("fiscal_obligations"."status" IN ('PENDING', 'PAID'))
);
--> statement-breakpoint
ALTER TABLE "fiscal_obligations" ADD CONSTRAINT "fiscal_obligations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "fiscal_obligations" ADD CONSTRAINT "fiscal_obligations_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "fiscal_obligations_org_year_kind_unique" ON "fiscal_obligations" USING btree ("organization_id","fiscal_year","kind") WHERE "fiscal_obligations"."kind" <> 'CUSTOM';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "fiscal_obligations_org_due_idx" ON "fiscal_obligations" USING btree ("organization_id","due_date");
