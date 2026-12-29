-- M52 (plan UI/UX 2027, fase 3) — **Vistas guardadas** de las tablas.
--
-- Una vista es el estado de una tabla con nombre: texto buscado, facetas, orden, agrupación, columnas ocultas y su
-- orden, y densidad. `view_key` identifica la tabla (ruta + cabeceras, lo calcula la vista) y `state` es el JSON
-- tal cual: la tabla lo interpreta por **nombre de columna**, no por posición, para que añadir una columna no
-- descoloque las vistas viejas.
--
-- Son **de cada usuario**, como los favoritos (M51): todas las consultas se acotan por organización y usuario. Sin
-- auditoría ni `archived_at`: es una preferencia de interfaz. Se van con su usuario y su organización.
CREATE TABLE IF NOT EXISTS "saved_views" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "view_key" varchar(500) NOT NULL,
  "name" varchar(100) NOT NULL,
  "state" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "saved_views_user_key_name_uq" ON "saved_views" ("organization_id", "user_id", "view_key", "name");
