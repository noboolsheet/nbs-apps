import type { InvoiceRow, FiscalObligationRow, PaymentRow } from '@ct/application';
import { type Column } from '@/components/ui/entity-table';
import { RecordTable } from '@/components/ui/record-table';
import { RecordLink } from '@/components/ui/record-link';
import { StatusBadge } from '@/components/ui/status-badge';
import { PaymentStatusControl } from '@/components/payments/forms';
import { FiscalStatusControl } from './fiscal-controls';
import { enumLabel } from '@/lib/labels';
import { formatDate, formatMoney } from '@/lib/i18n/format';
import { t } from '@/lib/i18n';

/**
 * Tablas de MariFer (M49). Se usan en la sección y en las fichas (cliente, colaboración): por eso viven aquí y no
 * dentro de una página. `today` llega de fuera porque depende de la zona horaria de la organización.
 */

const dash = <span className="text-fg-subtle">—</span>;

/** Nombre visible de un vencimiento: el suyo si es a mano, si no el de su tipo. */
export function fiscalName(o: Pick<FiscalObligationRow, 'kind' | 'label'>): string {
  return o.kind === 'CUSTOM' ? (o.label ?? enumLabel('CUSTOM')) : enumLabel(o.kind);
}

export function InvoiceTable({
  rows,
  today,
  showClient = true,
  empty,
}: {
  rows: InvoiceRow[];
  today: string;
  showClient?: boolean;
  empty: { title: string; hint?: string };
}) {
  const columns: Column<InvoiceRow>[] = [
    {
      header: t('marifer.colNumber'),
      className: 'w-28',
      value: (r) => r.number,
      cell: (r) => (
        <RecordLink entity="invoice" id={r.id} className="font-medium underline-offset-2 hover:underline">
          {r.number}
        </RecordLink>
      ),
    },
    { header: t('marifer.colIssued'), className: 'w-28', value: (r) => r.issueDate, cell: (r) => formatDate(r.issueDate) },
    ...(showClient
      ? [{ header: t('entity.client'), value: (r: InvoiceRow) => r.clientName, facet: true, cell: (r: InvoiceRow) => r.clientName ?? dash }]
      : []),
    {
      header: t('entity.project'),
      value: (r) => r.projectName,
      cell: (r) =>
        r.projectId ? (
          <RecordLink entity="project" id={r.projectId} className="underline-offset-2 hover:underline">
            {r.projectName}
          </RecordLink>
        ) : (
          dash
        ),
    },
    {
      header: t('marifer.colTotal'),
      className: 'w-32 text-right tabular-nums',
      value: (r) => Number(r.total),
      cell: (r) => formatMoney(r.total, r.currencyCode),
    },
    {
      header: t('marifer.colOutstanding'),
      className: 'w-32 text-right tabular-nums',
      value: (r) => r.outstanding,
      // Lo pendiente con el vencimiento pasado, en rojo: es lo que hay que reclamar.
      cell: (r) =>
        r.outstanding > 0 ? (
          <span className={r.dueDate != null && r.dueDate < today ? 'text-danger' : ''}>
            {formatMoney(r.outstanding, r.currencyCode)}
          </span>
        ) : (
          dash
        ),
    },
    {
      header: t('field.status'),
      className: 'w-40',
      value: (r) => enumLabel(r.status === 'CANCELLED' ? 'CANCELLED' : r.paymentState),
      facet: true,
      cell: (r) => <StatusBadge status={r.status === 'CANCELLED' ? 'CANCELLED' : r.paymentState} />,
    },
  ];
  return (
    <RecordTable
      columns={columns}
      rows={rows}
      getKey={(r) => r.id}
      empty={empty}
      selectable
      archive={{ entityType: 'invoice' }}
      fixedLayout
    />
  );
}

export function MovementTable({ rows, today }: { rows: PaymentRow[]; today: string }) {
  const columns: Column<PaymentRow>[] = [
    {
      header: t('field.concept'),
      value: (p) => p.concept,
      cell: (p) => (
        <RecordLink entity="payment" id={p.id} className="font-medium underline-offset-2 hover:underline">
          {p.concept}
        </RecordLink>
      ),
    },
    {
      header: t('marifer.colCategory'),
      className: 'w-40',
      value: (p) => enumLabel(p.category),
      facet: true,
      // Convención contable: lo que entra en verde y lo que sale en rojo; la flecha lo dice también sin color.
      cell: (p) => (
        <span className={p.direction === 'IN' ? 'text-success' : 'text-danger'}>
          {p.direction === 'IN' ? '↓ ' : '↑ '}
          {enumLabel(p.category)}
        </span>
      ),
    },
    { header: t('payments.counterparty'), className: 'w-44', value: (p) => p.counterparty, cell: (p) => p.counterparty ?? dash },
    {
      header: t('field.amount'),
      className: 'w-32 text-right tabular-nums',
      value: (p) => Number(p.amount),
      cell: (p) => formatMoney(p.amount, p.currencyCode),
    },
    {
      header: t('field.paymentDueDate'),
      className: 'w-32',
      value: (p) => p.dueDate,
      cell: (p) => (
        <span className={p.status === 'PENDING' && p.dueDate != null && p.dueDate < today ? 'text-danger' : ''}>
          {formatDate(p.dueDate)}
        </span>
      ),
    },
    {
      header: t('field.status'),
      className: 'w-36',
      value: (p) => enumLabel(p.status),
      facet: true,
      cell: (p) => <PaymentStatusControl id={p.id} current={p.status} />,
    },
  ];
  return (
    <RecordTable
      columns={columns}
      rows={rows}
      getKey={(p) => p.id}
      empty={{ title: t('marifer.movementsEmpty'), hint: t('marifer.movementsEmptyHint') }}
      selectable
      archive={{ entityType: 'payment' }}
      fixedLayout
    />
  );
}

export function FiscalTable({
  rows,
  today,
  empty,
  paidAmount,
}: {
  rows: FiscalObligationRow[];
  today: string;
  empty: { title: string; hint?: string };
  /** Importe del movimiento enlazado (lo **confirmado**), por id de vencimiento. Sin él no se pinta la columna. */
  paidAmount?: Map<string, number>;
}) {
  const columns: Column<FiscalObligationRow>[] = [
    {
      header: t('marifer.colDue'),
      className: 'w-28',
      value: (o) => o.dueDate,
      cell: (o) => (
        <span className={o.status === 'PENDING' && o.dueDate < today ? 'font-medium text-danger' : ''}>
          {formatDate(o.dueDate)}
        </span>
      ),
    },
    {
      header: t('marifer.colObligation'),
      value: (o) => fiscalName(o),
      cell: (o) => (
        <RecordLink entity="fiscal_obligation" id={o.id} className="font-medium underline-offset-2 hover:underline">
          {fiscalName(o)}
        </RecordLink>
      ),
    },
    {
      header: t('marifer.colEstimatedShort'),
      className: 'w-32 text-right tabular-nums',
      value: (o) => (o.estimatedAmount == null ? null : Number(o.estimatedAmount)),
      cell: (o) => (o.estimatedAmount == null ? dash : formatMoney(o.estimatedAmount, o.currencyCode)),
    },
    // Fase 8 UI/UX: lo estimado y lo confirmado, cada uno en su columna.
    ...(paidAmount
      ? [
          {
            header: t('marifer.colConfirmed'),
            className: 'w-32 text-right tabular-nums',
            value: (o: FiscalObligationRow) => paidAmount.get(o.id) ?? null,
            cell: (o: FiscalObligationRow) => {
              const v = paidAmount.get(o.id);
              return v == null ? dash : formatMoney(v, o.currencyCode);
            },
          },
        ]
      : []),
    {
      header: t('field.status'),
      className: 'w-36',
      value: (o) => enumLabel(o.status),
      facet: true,
      cell: (o) => (
        <FiscalStatusControl
          id={o.id}
          current={o.status}
          concept={t('marifer.fiscalConcept', { name: fiscalName(o), year: String(o.fiscalYear) })}
        />
      ),
    },
  ];
  return (
    <RecordTable
      columns={columns}
      rows={rows}
      getKey={(o) => o.id}
      empty={empty}
      selectable
      archive={{ entityType: 'fiscal_obligation' }}
      fixedLayout
    />
  );
}
