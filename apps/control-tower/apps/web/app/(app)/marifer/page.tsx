import Link from 'next/link';
import { getDb } from '@ct/db';
import {
  financeSummary,
  financeMonthly,
  listInvoices,
  listPayments,
  listFiscalObligations,
  getOrganization,
  LIST_LIMIT,
  type FinanceCurrencySummary,
} from '@ct/application';
import { TAX_RESERVE_PCT, taxReserveSummary } from '@ct/domain';
import { getCurrentContext } from '@/lib/auth-context';
import { ListPage } from '@/components/ui/list-page';
import { Tabs } from '@/components/ui/tabs';
import { NewRecordButton } from '@/components/ui/new-record-button';
import { ViewSwitch } from '@/components/ui/view-switch';
import { MonthlyChart } from '@/components/finance/monthly-chart';
import { FiscalYear } from '@/components/finance/fiscal-year';
import { NewMovementMenu } from '@/components/finance/new-movement-menu';
import { availableEstimate } from '@/lib/finance-views';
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
export default async function MariFerPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; year?: string; pending?: string; fiscal?: string }>;
}) {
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

  const [summary, monthly, invoices, openInvoices, movements, fiscal, upcoming] = await Promise.all([
    financeSummary(db, ctx.org, year, today),
    financeMonthly(db, ctx.org, year),
    listInvoices(db, ctx.org, { year }, LIST_LIMIT),
    listInvoices(db, ctx.org, { outstanding: true }, LIST_LIMIT),
    listPayments(db, ctx.org, undefined, LIST_LIMIT),
    listFiscalObligations(db, ctx.org, { year }, LIST_LIMIT),
    listFiscalObligations(db, ctx.org, { from: today, status: 'PENDING' }, 5),
  ]);
  const pending = openInvoices
    .filter((i) => i.status !== 'CANCELLED' && i.outstanding > 0.005)
    // Lo vencido primero; después, por fecha de vencimiento.
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  const canManage = ctx.org.role === 'OWNER';
  // Lo **confirmado** de cada vencimiento: el importe del movimiento pagado que tiene enlazado. Se piden ESOS
  // movimientos por id (F-49 #17): sacarlos de la lista topada los perdía en cuanto había más movimientos que el tope.
  const linked = await listPayments(db, ctx.org, { ids: fiscal.flatMap((o) => (o.paymentId ? [o.paymentId] : [])) });
  const paidById = new Map(linked.filter((m) => m.status === 'PAID').map((m) => [m.id, Number(m.amount)]));
  const paidAmount = new Map<string, number>();
  for (const o of fiscal) if (o.paymentId && paidById.has(o.paymentId)) paidAmount.set(o.id, paidById.get(o.paymentId)!);
  const expensesBy = new Map(monthly.map((c) => [c.currencyCode, c.months.reduce((n, m) => n + m.expenses, 0)]));
  // Una moneda con sólo gastos también se enseña (F-49 #20): el resumen sale de facturas y cobros, y sin esto esos
  // gastos no aparecían en ninguna cifra.
  const byCurrency = [
    ...summary.byCurrency,
    ...[...expensesBy]
      .filter(([code, n]) => n > 0 && !summary.byCurrency.some((c) => c.currencyCode === code))
      .map(([currencyCode]) => ({
        currencyCode,
        ...taxReserveSummary(0, 0, summary.pct),
        invoicedTotal: 0,
        invoiceCount: 0,
        collected: 0,
        outstanding: 0,
        outstandingCount: 0,
        overdue: 0,
        overdueCount: 0,
      })),
  ];
  const showPending = sp.pending === '1';
  const pendingHref = '/marifer?tab=facturas&pending=1';
  const tabIndex = Math.max(0, TABS.indexOf((sp.tab ?? 'resumen') as (typeof TABS)[number]));

  // Cambiar de año no te saca de la pestaña en la que estás (F-49 #20).
  const yearHref = (y: number) => `/marifer?year=${y}${tabIndex > 0 ? `&tab=${TABS[tabIndex]}` : ''}`;
  const yearNav = (
    <span className="flex items-center gap-3 text-sm">
      <Link className="text-link hover:underline" href={yearHref(year - 1)}>
        {t('marifer.prevYear', { year: String(year - 1) })}
      </Link>
      <span className="font-medium tabular-nums">{year}</span>
      {year < currentYear + 1 && (
        <Link className="text-link hover:underline" href={yearHref(year + 1)}>
          {t('marifer.nextYear', { year: String(year + 1) })}
        </Link>
      )}
    </span>
  );

  const summaryTab = (
    <div className="flex flex-col gap-6">
      {byCurrency.length === 0 ? (
        <EmptyState title={t('marifer.empty', { year: String(year) })} hint={t('marifer.emptyHint')} />
      ) : (
        byCurrency.map((c) => (
          <CurrencySummary key={c.currencyCode} c={c} year={year} pct={summary.pct} expenses={expensesBy.get(c.currencyCode) ?? 0} pendingHref={pendingHref} />
        ))
      )}
      {monthly
        .filter((c) => c.months.some((m) => m.invoiced > 0 || m.collected > 0))
        .map((c) => (
          <MonthlyChart key={c.currencyCode} months={c.months} currency={c.currencyCode} year={year} />
        ))}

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
          <h2 className="text-block font-semibold">{t('marifer.upcomingFiscal')}</h2>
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
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-block font-semibold">{t('marifer.openInvoices')}</h2>
            {pending.length > 0 && (
              <Link className="text-sm text-link hover:underline" href={pendingHref}>{t('marifer.seeAllPending', { n: String(pending.length) })}</Link>
            )}
          </div>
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
      {/* `key`: un enlace de la propia página (la cifra «Pendiente») cambia `?tab=`; sin re-montar, la pestaña se
          quedaría en la que estaba. `urlParam`: al cambiar de pestaña a mano, la URL lo refleja. */}
      <Tabs
        key={tabIndex}
        urlParam="tab"
        defaultIndex={tabIndex}
        tabs={[
          { key: 'resumen', label: t('marifer.tabSummary'), content: summaryTab },
          {
            key: 'facturas',
            label: `${t('marifer.tabInvoices')} (${invoices.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  {/* Fase 8: «Pendientes de cobro» son las de TODOS los años (lo que te deben hoy); se llega en un clic
                      desde Inicio y desde la cifra de pendiente. */}
                  <ViewSwitch
                    label={t('common.view')}
                    active={showPending ? 'pending' : 'year'}
                    views={[
                      { key: 'year', label: t('marifer.invoicesOfYear', { year: String(year) }), href: `/marifer?tab=facturas&year=${year}` },
                      { key: 'pending', label: t('marifer.invoicesPending', { n: String(pending.length) }), href: pendingHref },
                    ]}
                  />
                  <NewRecordButton entity="invoice" />
                </div>
                <InvoiceTable
                  rows={showPending ? pending : invoices}
                  today={today}
                  empty={
                    showPending
                      ? { title: t('marifer.openInvoicesEmpty') }
                      : { title: t('marifer.invoicesEmpty', { year: String(year) }), hint: t('marifer.invoicesEmptyHint') }
                  }
                />
              </div>
            ),
          },
          {
            key: 'movimientos',
            label: `${t('marifer.tabMovements')} (${movements.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex justify-end">
                  <NewMovementMenu />
                </div>
                <MovementTable rows={movements} today={today} />
              </div>
            ),
          },
          {
            key: 'calendario',
            label: `${t('marifer.tabFiscal')} (${fiscal.length})`,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-fg-muted">{t('marifer.disclaimer')}</p>
                  <span className="flex items-center gap-3">
                    <ViewSwitch
                      label={t('common.view')}
                      active={sp.fiscal === 'table' ? 'table' : 'year'}
                      views={[
                        { key: 'year', label: t('marifer.fiscalViewYear'), href: `/marifer?tab=calendario&year=${year}` },
                        { key: 'table', label: t('marifer.fiscalViewTable'), href: `/marifer?tab=calendario&year=${year}&fiscal=table` },
                      ]}
                    />
                    <GenerateFiscalCalendarButton year={year} />
                    <NewRecordButton entity="fiscal_obligation" />
                  </span>
                </div>
                {sp.fiscal !== 'table' && fiscal.length > 0 ? (
                  <FiscalYear rows={fiscal} today={today} year={year} paidAmount={paidAmount} />
                ) : (
                  <FiscalTable
                    rows={fiscal}
                    today={today}
                    paidAmount={paidAmount}
                    empty={{ title: t('marifer.fiscalEmpty', { year: String(year) }), hint: t('marifer.fiscalEmptyHint') }}
                  />
                )}
              </div>
            ),
          },
        ]}
      />
    </ListPage>
  );
}

/**
 * Las seis cifras del año para una moneda (plan UI/UX, fase 8): **Facturado · Cobrado · Pendiente · Gastos · Reserva
 * · Disponible**. Lo que es una **estimación** (la reserva, que es un % redondo, y lo disponible, que la descuenta)
 * lleva la marca «Estimado»; el resto son cifras confirmadas por facturas y movimientos. «Por apartar» va resaltado:
 * es la que pide hacer algo. «Pendiente» lleva a las facturas pendientes de cobro.
 */
function CurrencySummary({
  c,
  year,
  pct,
  expenses,
  pendingHref,
}: {
  c: FinanceCurrencySummary;
  year: number;
  pct: number;
  expenses: number;
  pendingHref: string;
}) {
  const m = (n: number) => formatMoney(n, c.currencyCode);
  const available = availableEstimate({ collected: c.collected, expenses, taxesPaid: c.taxesPaid, toSetAside: c.toSetAside });
  const tiles: {
    label: string;
    value: string;
    hint?: string;
    sub?: string;
    tone?: 'warning' | 'danger';
    estimated?: boolean;
    href?: string;
  }[] = [
    { label: t('marifer.invoiced', { year: String(year) }), value: m(c.invoiced), hint: t('marifer.invoicedHint'), sub: t('marifer.invoiceCount', { n: String(c.invoiceCount) }) },
    { label: t('marifer.collected', { year: String(year) }), value: m(c.collected) },
    {
      label: t('marifer.outstanding'),
      value: m(c.outstanding),
      hint: t('marifer.outstandingHint'),
      sub: c.overdueCount > 0 ? t('marifer.overdue', { amount: m(c.overdue), n: String(c.overdueCount) }) : t('marifer.seeInvoices'),
      tone: c.overdueCount > 0 ? 'danger' : undefined,
      href: pendingHref,
    },
    { label: t('marifer.expenses'), value: m(expenses), hint: t('marifer.expensesHint') },
    {
      label: t('marifer.toSetAside'),
      value: m(c.toSetAside),
      hint: `${t('marifer.toSetAsideHint')} ${t('marifer.reserveHint', { pct })}`,
      sub: t('marifer.reserveSub', { pct, reserve: m(c.reserve), paid: m(c.taxesPaid) }),
      tone: 'warning',
      estimated: true,
    },
    { label: t('marifer.available'), value: m(available), hint: t('marifer.availableHint'), estimated: true, tone: available < 0 ? 'danger' : undefined },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {tiles.map((tile) => {
        const body = (
          <>
            <span className="flex items-center justify-between gap-2 text-xs text-fg-muted">
              {tile.label}
              {tile.estimated && <span className="rounded border border-line px-1 text-[10px] uppercase tracking-wide text-fg-subtle">{t('marifer.estimated')}</span>}
            </span>
            <span className={`text-xl font-semibold tabular-nums ${tile.tone === 'danger' && !tile.sub ? 'text-danger' : ''}`}>{tile.value}</span>
            {tile.sub && <span className={`text-xs ${tile.tone === 'danger' ? 'text-danger' : 'text-fg-subtle'}`}>{tile.sub}</span>}
          </>
        );
        const cls = `flex flex-col gap-1 rounded-lg border px-4 py-3 ${
          tile.tone === 'warning' ? 'border-warning-border bg-warning-soft text-warning-soft-fg' : 'border-line bg-surface'
        }`;
        return tile.href ? (
          <Link key={tile.label} href={tile.href} title={tile.hint} className={`${cls} hover:bg-surface-muted`}>
            {body}
          </Link>
        ) : (
          <div key={tile.label} title={tile.hint} className={cls}>
            {body}
          </div>
        );
      })}
    </div>
  );
}
