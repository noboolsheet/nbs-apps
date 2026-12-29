import { jsonb, pgTable, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { createdAt, pk, updatedAt } from './_shared';
import { organizations, users } from './organizations';

/**
 * M52 (plan UI/UX, fase 3) — **Vistas guardadas** de las tablas: búsqueda, facetas, orden, agrupación y columnas
 * con un nombre. De cada **usuario**, como `favorites`. `viewKey` identifica la tabla; `state` lo interpreta la
 * tabla (`apps/web/lib/table-view.ts`), por nombre de columna.
 */
export const savedViews = pgTable(
  'saved_views',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    viewKey: varchar('view_key', { length: 500 }).notNull(),
    name: varchar('name', { length: 100 }).notNull(),
    state: jsonb('state').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('saved_views_user_key_name_uq').on(t.organizationId, t.userId, t.viewKey, t.name)],
);
