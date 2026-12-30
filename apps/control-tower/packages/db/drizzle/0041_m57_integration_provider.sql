-- M57 (F-50 #17): el proveedor de una integración era texto libre y sin índice único. Un proveedor mal escrito
-- encolaba un job que ningún handler atiende; dos altas a la vez dejaban dos filas del mismo proveedor.
ALTER TABLE "integrations" ADD CONSTRAINT "integrations_provider_check" CHECK ("integrations"."provider" IN ('TWENTY', 'NOTION', 'GITHUB', 'GDRIVE', 'GCALENDAR'));--> statement-breakpoint
CREATE UNIQUE INDEX "integrations_org_provider_uq" ON "integrations" USING btree ("organization_id","provider");
