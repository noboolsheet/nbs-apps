-- M53 (fase 6 del plan UI/UX, owner 2026-12-29): el tipo de servicio pasa de texto libre a cuatro valores fijos.
-- Se traducen los valores que había; lo que no encaje queda vacío (no hay otros en la base de la owner).
UPDATE "services" SET "service_type" = CASE lower(trim("service_type"))
  WHEN 'consulting' THEN 'CONSULTING'
  WHEN 'consultoría' THEN 'CONSULTING'
  WHEN 'consulting & building' THEN 'DEVELOPMENT'
  WHEN 'building' THEN 'MARKETING'
  WHEN 'desarrollo' THEN 'DEVELOPMENT'
  WHEN 'automatizar procesos' THEN 'AUTOMATION'
  WHEN 'automatización' THEN 'AUTOMATION'
  WHEN 'marketing' THEN 'MARKETING'
  ELSE NULL
END
WHERE "service_type" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_service_type_check" CHECK ("services"."service_type" IN ('CONSULTING', 'DEVELOPMENT', 'AUTOMATION', 'MARKETING'));
