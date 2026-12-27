-- M50 — Empresa y contacto escritos en la oportunidad de Twenty (F-44, 2026-12-27).
--
-- Una oportunidad con un prospecto que aún no es empresa del CRM no tiene `companyId` en Twenty, pero sí los campos
-- de texto `companyName` y `contactName` (p. ej. «To Drink» / «Avocatissimo»). Sin ellos, la tarjeta decía «Sin
-- cliente». Son de Twenty (FIELD_OWNERSHIP): el pull los reescribe y CT no los edita. Identifican, no deciden (E-19).
ALTER TABLE "opportunities" ADD COLUMN IF NOT EXISTS "company_name" varchar;--> statement-breakpoint
ALTER TABLE "opportunities" ADD COLUMN IF NOT EXISTS "contact_name" varchar;
