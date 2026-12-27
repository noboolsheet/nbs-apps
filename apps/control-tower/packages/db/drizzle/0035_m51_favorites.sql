-- M51 (plan UI/UX 2027, fase 2) — **Favoritos** de la barra lateral.
--
-- Los «Recientes» se aprenden solos y viven en `localStorage`. Los favoritos no: son una decisión de la persona, y no
-- deben perderse al cambiar de navegador. Por eso van en la base.
--
-- Son **de cada usuario** (`user_id`), no de la organización. Se guarda la ruta interna y el nombre que tenía la
-- página al fijarla: el de una ficha es un dato (el nombre de un cliente) y la barra no puede ir a buscarlo.
-- `sort_order` es el orden que elige la persona.
--
-- No llevan `archived_at` ni auditoría: son una preferencia de navegación, como los recientes. Se van con su usuario
-- y con su organización (`ON DELETE CASCADE`).
CREATE TABLE IF NOT EXISTS "favorites" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "path" varchar(300) NOT NULL,
  "label" varchar(200) NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "favorites_path_internal" CHECK ("path" ~ '^/([^/].*)?$')
);
CREATE UNIQUE INDEX IF NOT EXISTS "favorites_user_path_uq" ON "favorites" ("organization_id", "user_id", "path");
CREATE INDEX IF NOT EXISTS "favorites_user_order_idx" ON "favorites" ("organization_id", "user_id", "sort_order");
