import Link from 'next/link';
import { getDb } from '@ct/db';
import {
  financeSummary,
  listInvoices,
  listPayments,
  listFiscalObligations,
  getOrganization,
  LIST_LIMIT,
  type FinanceCurrencySummary,
} from '@ct/application';
import { TAX_RESERVE_PCT } from '@ct/domain';
import { getCurrentContext } from '@/lib/auth-context';
import { ListPage } from '@/components/ui/list-page';
import { Tabs } from '@/components/ui/tabs';
import { NewRecordButton } from '@/components/ui/new-record-button';
import { RecordLink } from '@/components/ui/record-link';
import { InlineEditSection } from '@/components/ui/inline-edit';
import { EmptyState } from '@/components/ui/empty-state';
import { InvoiceTable, MovementTable, FiscalTable, fiscalName } from '@/components/finance/tables';
import { GenerateFiscalCalendarButton } from '@/components/finance/fiscal-controls';
import { formatDate, formatMoney } from '@/lib/i18n/format';
import { t } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

/** Pestañas por su nombre en la URL (`?tab=`), para poder enlazar a una vista concreta desde Inicio o una ficha. */
const TABS = ['resumen', 'facturas', 'movimientos', 'calendario'] as const;

/**
 * **MariFer** (M49, ADR-011): la actividad de la owner como autónoma. Sustituye a Pagos.
 * Un año a la vista (`?year=`, por defecto el actual): facturado, el 30 % a apartar, cobrado, pendiente y el
 * calendario fiscal del forfettario.
 */
export default async function MariFerPage({ searchParams }: { searchParams: Promise<{ tab?: string; year?: string }> }) {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const sp = await searchParams;
  const db = getDb();
  const org = await getOrganization(db, ctx.org);
  // «Hoy» en la zona horaria de la organización, como en las tareas vencidas.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: org.settings.timezone || 'UTC' }).format(new Date());
  const currentYear = Number(today.slice(0, 4));
  const y = Number(sp.year);
  const year = Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : currentYear;

  const [summary, invoices, openInvoices, movements, fiscal, upcoming] = await Promise.all([
    financeSummary(db, ctx.org, year, today),
    listInvoices(db, ctx.org, { year }, LIST_LIMIT),
    listInvoices(db, ctx.org, {}, LIST_LIMIT),
    listPayments(db, ctx.org, undefined, LIST_LIMIT),
    listFiscalObligations(db, ctx.org, { year }, LIST_LIMIT),
    listFiscalObligations(db, ctx.org, { from: today, status: 'PENDING' }, 5),
  ]);
  const pending = openInvoices
    .filter((i) => i.status !== 'CANCELLED' && i.outstanding > 0.005)
    // Lo vencido primero; después, por fecha de vencimiento.
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  const canManage = ctx.org.role === 'OWNER';
  const tabIndex = Math.max(0, TABS.indexOf((sp.tab ?? 'resumen') as (typeof TABS)[number]));

  const yearNav = (
    <span className="flex items-center gap-3 text-sm">
      <Link className="text-link hover:underline" href={`/marifer?year=${year - 1}`}>
        {t('marifer.prevYear', { year: String(year - 1) })}
      </Link>
      <span className="font-medium tabular-nums">{year}</span>
      {year < currentYear + 1 && (
        <Link className="text-link hover:underline" href={`/marifer?year=${year + 1}`}>
          {t('marifer.nextYear', { year: String(year + 1) })}
        </Link>
      )}
    </span>
  );

  const summaryTab = (
    <div className="flex flex-col gap-6">
      {summary.byCurrency.length === 0 ? (
        <EmptyState title={t('marifer.empty', { year: String(year) })} hint={t('marifer.emptyHint')} />
      ) : (
        summary.byCurrency.map((c) => <CurrencySummary key={c.currencyCode} c={c} year={year} pct={summary.pct} />)
      )}

      <InlineEditSection
        endpoint="/api/v1/organization"
        canEdit={canManage}
        fields={[
          {
            name: 'taxReservePct',
            label: t('marifer.reservePct'),
            type: 'number',
            value: org.settings.taxReservePct ?? null,
            display:
              org.settings.taxReservePct != null
                ? `${org.settings.taxReservePct}%`
                : t('marifer.reservePctDefault', { pct: TAX_RESERVE_PCT }),
          },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium uppercase tracking-wide text-fg-muted">{t('marifer.upcomingFiscal')}</h2>
          {upcoming.length === 0 ? (
            <p className="text-sm text-fg-muted">{t('marifer.upcomingFiscalEmpty')}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line rounded-lg border bg-surface border-line text-sm">
              {upcoming.map((o) => (
                <li key={o.id} className="flex items-baseline gap-3 px-3 py-2">
                  <span className="w-24 shrink-0 tabular-nums text-fg-muted">{formatDate(o.dueDate)}</span>
                  <RecordLink entity="fiscal_obligation" id={o.id} className="flex-1 underline-offset-2 hover:underline">
                    {fiscalName(o)}
                  </RecordLink>
                  {o.estimatedAmount != null && (
                    <span className="tabular-nums">{formatMoney(o.estimatedAmount, o.currencyCode)}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium uppercase tracking-wide text-fg-muted">{t('marifer.openInvoices')}</h2>
          {pending.length === 0 ? (
            <p className="text-sm text-fg-muted">{t('marifer.openInvoicesEmpty')}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line rounded-lg border bg-surface border-line text-sm">
              {pending.slice(0, 8).map((i) => (
                <li key={i.id} className="flex items-baseline gap-3 px-3 py-2">
                  <RecordLink entity="invoice" id={i.id} className="w-20 shrink-0 font-medium underline-offset-2 hover:underline">
                    {i.number}
                  </RecordLink>
                  <span className="flex-1 truncate">{i.clientName}</span>
                  <span className={`tabular-nums ${i.dueDate != null && i.dueDate < today ? 'text-danger' : ''}`}>
                    {formatMoney(i.outstanding, i.currencyCode)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );

  return (
    <ListPage title={t('nav.payments')} subtitle={t('marifer.subtitle')} action={yearNav}>
      <Tabs
        defaultIndex={tabIndex}
        tabs={[
          { label: t('marifer.tabSummary'), content: summaryTab },
          {
            label: `${t('marifer.tabInvoices')} (${invoices.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex justify-end">
                  <NewRecordButton entity="invoice" />
                </div>
                <InvoiceTable
                  rows={invoices}
                  today={today}
                  empty={{ title: t('marifer.invoicesEmpty', { year: String(year) }), hint: t('marifer.invoicesEmptyHint') }}
                />
              </div>
            ),
          },
          {
            label: `${t('marifer.tabMovements')} (${movements.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex justify-end">
                  <NewRecordButton entity="payment" />
                </div>
                <MovementTable rows={movements} today={today} />
              </div>
            ),
          },
          {
            label: `${t('marifer.tabFiscal')} (${fiscal.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-fg-muted">{t('marifer.disclaimer')}</p>
                  <span className="flex items-center gap-3">
                    <GenerateFiscalCalendarButton year={year} />
                    <NewRecordButton entity="fiscal_obligation" />
                  </span>
                </div>
                <FiscalTable
                  rows={fiscal}
                  today={today}
                  empty={{ title: t('marifer.fiscalEmpty', { year: String(year) }), hint: t('marifer.fiscalEmptyHint') }}
                />
              </div>
            ),
          },
        ]}
      />
    </ListPage>
  );
}

/** Las cifras del año para una moneda. «Por apartar» va resaltado: es la que pide hacer algo. */
function CurrencySummary({ c, year, pct }: { c: FinanceCurrencySummary; year: number; pct: number }) {
  const tile = (label: string, value: string, opts?: { hint?: string; sub?: string; tone?: 'warning' | 'danger' }) => (
    <div
      className={`flex flex-col gap-1 rounded-lg border px-4 py-3 ${
        opts?.tone === 'warning' ? 'border-warning-border bg-warning-soft text-warning-soft-fg' : 'border-line bg-surface'
      }`}
      title={opts?.hint}
    >
      <span className="text-xs text-fg-muted">{label}</span>
      <span className="text-xl font-semibold tabular-nums">{value}</span>
      {opts?.sub && <span className={`text-xs ${opts.tone === 'danger' ? 'text-danger' : 'text-fg-subtle'}`}>{opts.sub}</span>}
    </div>
  );
  const m = (n: number) => formatMoney(n, c.currencyCode);
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tile(t('marifer.invoiced', { year: String(year) }), m(c.invoiced), {
        hint: t('marifer.invoicedHint'),
        sub: t('marifer.invoiceCount', { n: String(c.invoiceCount) }),
      })}
      {tile(t('marifer.reserve', { pct }), m(c.reserve), { hint: t('marifer.reserveHint', { pct }) })}
      {tile(t('marifer.toSetAside'), m(c.toSetAside), {
        hint: t('marifer.toSetAsideHint'),
        sub: `${t('marifer.taxesPaid')}: ${m(c.taxesPaid)}`,
        tone: 'warning',
      })}
      {tile(t('marifer.collected', { year: String(year) }), m(c.collected))}
      {tile(t('marifer.outstanding'), m(c.outstanding), {
        hint: t('marifer.outstandingHint'),
        sub: c.overdueCount > 0 ? t('marifer.overdue', { amount: m(c.overdue), n: String(c.overdueCount) }) : undefined,
        tone: c.overdueCount > 0 ? 'danger' : undefined,
      })}
    </div>
  );
}
