import { sql } from 'drizzle-orm';
import { pgTable, uuid, varchar, text, numeric, char, date, integer, unique, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { pk, createdAt, updatedAt, archivedAt, inValues } from './_shared';
import { organizations } from './organizations';
import { clients, contracts, payments } from './crm';
import { projects } from './operations';
import { INVOICE_STATUS, FISCAL_OBLIGATION_KIND, FISCAL_OBLIGATION_STATUS } from './enums';

/**
 * **Facturas** (MariFer, M49, ADR-011). Referencia MANUAL a la factura emitida en el software de facturación externo:
 * CT no emite ni guarda el documento fiscal, sólo lo necesario para controlar lo facturado y lo cobrado.
 *
 * `status` sólo dice si la factura vale (`ISSUED`) o se anuló (`CANCELLED`). Cuánto está cobrada **se deriva** de los
 * cobros enlazados (`payments.invoice_id`), así nunca miente. `fiscal_year` es el año de `issue_date` (lo fija el
 * comando) y la numeración es única por año, como en Italia.
 *
 * El día que exista la app de facturación propia se enlazará vía `external_identities` (provider INVOICING), sin
 * cambiar esta tabla.
 */
export const invoices = pgTable(
  'invoices',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id),
    number: varchar('number').notNull(),
    issueDate: date('issue_date').notNull(),
    fiscalYear: integer('fiscal_year').notNull(),
    clientId: uuid('client_id')
      .notNull()
      .references(() => clients.id),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
    contractId: uuid('contract_id').references(() => contracts.id, { onDelete: 'set null' }),
    /** Base imponible (lo que cuenta para la reserva del 30 %). */
    taxableAmount: numeric('taxable_amount', { precision: 14, scale: 2 }).notNull(),
    /** Bollo de 2 € que se repercute al cliente en facturas de más de 77,47 €. */
    stampDuty: numeric('stamp_duty', { precision: 14, scale: 2 }).notNull().default('0'),
    /** `taxable_amount + stamp_duty`: lo que el cliente tiene que pagar. Lo calcula el comando. */
    total: numeric('total', { precision: 14, scale: 2 }).notNull(),
    currencyCode: char('currency_code', { length: 3 }).notNull().default('EUR'),
    dueDate: date('due_date'),
    status: varchar('status').notNull().default('ISSUED'),
    /** Enlace a la factura en el software externo (o al PDF en Drive). */
    externalUrl: text('external_url'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    archivedAt: archivedAt(),
  },
  (t) => [
    unique('invoices_org_year_number_unique').on(t.organizationId, t.fiscalYear, t.number),
    index('invoices_org_year_idx').on(t.organizationId, t.fiscalYear),
    index('invoices_client_idx').on(t.clientId),
    index('invoices_project_idx').on(t.projectId),
    inValues('invoices_status_check', t.status, INVOICE_STATUS),
  ],
);

/**
 * **Calendario fiscal** (MariFer, M49). Un vencimiento por fila. Los de la plantilla del forfettario
 * (`forfettarioCalendar`) son únicos por año y tipo; los `CUSTOM` (añadidos a mano) pueden repetirse.
 *
 * Al marcarlo pagado, el comando crea el **movimiento** correspondiente (`payment_id`, categoría TAX/INPS/STAMP_DUTY),
 * que es lo que descuenta de la reserva: así un pago no se cuenta dos veces aunque también se vea en Movimientos.
 */
export const fiscalObligations = pgTable(
  'fiscal_obligations',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id),
    fiscalYear: integer('fiscal_year').notNull(),
    kind: varchar('kind').notNull(),
    /** Sólo en `CUSTOM`: el nombre que le da la owner. Los de plantilla se nombran en la vista por su `kind`. */
    label: varchar('label'),
    dueDate: date('due_date').notNull(),
    estimatedAmount: numeric('estimated_amount', { precision: 14, scale: 2 }),
    currencyCode: char('currency_code', { length: 3 }).notNull().default('EUR'),
    status: varchar('status').notNull().default('PENDING'),
    paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'set null' }),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    archivedAt: archivedAt(),
  },
  (t) => [
    uniqueIndex('fiscal_obligations_org_year_kind_unique')
      .on(t.organizationId, t.fiscalYear, t.kind)
      .where(sql`${t.kind} <> 'CUSTOM'`),
    index('fiscal_obligations_org_due_idx').on(t.organizationId, t.dueDate),
    inValues('fiscal_obligations_kind_check', t.kind, FISCAL_OBLIGATION_KIND),
    inValues('fiscal_obligations_status_check', t.status, FISCAL_OBLIGATION_STATUS),
  ],
);
