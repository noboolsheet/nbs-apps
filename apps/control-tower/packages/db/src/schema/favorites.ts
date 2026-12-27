import { index, integer, pgTable, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { createdAt, pk, updatedAt } from './_shared';
import { organizations, users } from './organizations';

/**
 * M51 (plan UI/UX, fase 2) — **Favoritos** de la barra lateral: las páginas que una persona fija para tenerlas a un
 * clic. Son de cada **usuario** y van en la base (no en `localStorage`, como los recientes) porque son una decisión
 * suya y no deben perderse al cambiar de navegador. `label` es el nombre que tenía la página al fijarla.
 */
export const favorites = pgTable(
  'favorites',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    path: varchar('path', { length: 300 }).notNull(),
    label: varchar('label', { length: 200 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('favorites_user_path_uq').on(t.organizationId, t.userId, t.path),
    index('favorites_user_order_idx').on(t.organizationId, t.userId, t.sortOrder),
  ],
);
