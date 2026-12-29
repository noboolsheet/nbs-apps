import { AlertTriangle, CheckCircle2, Clock, type LucideIcon } from 'lucide-react';
import type { FiscalObligationRow } from '@ct/application';
import { RecordLink } from '@/components/ui/record-link';
import { fiscalName } from './tables';
import { fiscalByMonth, fiscalState, type FiscalState } from '@/lib/finance-views';
import { formatDate, formatMoney } from '@/lib/i18n/format';
import { t } from '@/lib/i18n';

const MONTH = new Intl.DateTimeFormat('es-ES', { month: 'long', timeZone: 'UTC' });

/** Estado con icono **y** texto: el color de estado nunca va solo. */
const STATE: Record<FiscalState, { icon: LucideIcon; cls: string; key: 'marifer.statePaid' | 'marifer.statePending' | 'marifer.stateOverdue' }> = {
  PAID: { icon: CheckCircle2, cls: 'text-success', key: 'marifer.statePaid' },
  PENDING: { icon: Clock, cls: 'text-fg-muted', key: 'marifer.statePending' },
  OVERDUE: { icon: AlertTriangle, cls: 'text-danger', key: 'marifer.stateOverdue' },
};

/**
 * **Calendario fiscal anual** (plan UI/UX, fase 8): los doce meses con sus vencimientos y el estado de cada uno
 * (pagado · pendiente · vencido). El importe distingue lo **estimado** (el de la plantilla o el que pusiste) de lo
 * **confirmado** (lo que de verdad se pagó: el movimiento enlazado al vencimiento).
 */
export function FiscalYear({
  rows,
  today,
  year,
  paidAmount,
}: {
  rows: FiscalObligationRow[];
  today: string;
  year: number;
  /** Importe del movimiento enlazado, por id de vencimiento. */
  paidAmount: Map<string, number>;
}) {
  const { months, other } = fiscalByMonth(rows, year);
  const current = today.slice(0, 4) === String(year) ? Number(today.slice(5, 7)) : 0;
  return (
    <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {months.map((items, i) => (
        <li
          key={i}
          aria-current={current === i + 1 ? 'date' : undefined}
          className={`flex min-h-28 flex-col gap-2 rounded-lg border bg-surface p-3 text-sm ${current === i + 1 ? 'border-primary' : 'border-line'}`}
        >
          <h3 className="text-block font-semibold capitalize">{MONTH.format(new Date(Date.UTC(year, i, 1)))}</h3>
          {items.length === 0 ? (
            <p className="text-xs text-fg-subtle">{t('marifer.monthFree')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {items.map((o) => (
                <Item key={o.id} o={o} today={today} paid={paidAmount.get(o.id)} />
              ))}
            </ul>
          )}
        </li>
      ))}
      {other.length > 0 && (
        <li className="flex flex-col gap-2 rounded-lg border border-dashed border-line bg-surface p-3 text-sm">
          <h3 className="text-block font-semibold">{t('marifer.dueOtherYear', { year: String(year + 1) })}</h3>
          <ul className="flex flex-col gap-2">
            {other.map((o) => (
              <Item key={o.id} o={o} today={today} paid={paidAmount.get(o.id)} />
            ))}
          </ul>
        </li>
      )}
    </ol>
  );
}

function Item({ o, today, paid }: { o: FiscalObligationRow; today: string; paid: number | undefined }) {
  const st = STATE[fiscalState(o, today)];
  const Icon = st.icon;
  return (
    <li className="flex flex-col gap-0.5">
      <RecordLink entity="fiscal_obligation" id={o.id} className="font-medium hover:underline">
        {fiscalName(o)}
      </RecordLink>
      <span className="flex flex-wrap items-center gap-x-2 text-xs">
        <span className="tabular-nums text-fg-muted">{formatDate(o.dueDate)}</span>
        <span className={`flex items-center gap-1 ${st.cls}`}>
          <Icon className="size-3.5" aria-hidden />
          {t(st.key)}
        </span>
      </span>
      {paid != null ? (
        <span className="text-xs tabular-nums">{t('marifer.amountConfirmed', { amount: formatMoney(paid, o.currencyCode) })}</span>
      ) : o.estimatedAmount != null ? (
        <span className="text-xs tabular-nums text-fg-muted">{t('marifer.amountEstimated', { amount: formatMoney(o.estimatedAmount, o.currencyCode) })}</span>
      ) : null}
    </li>
  );
}
