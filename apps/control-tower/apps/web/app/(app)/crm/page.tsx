import Link from 'next/link';
import { getDb } from '@ct/db';
import { getOrganization, listClients, listContacts, listOpportunities } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { RecordLink } from '@/components/ui/record-link';
import { EmptyState } from '@/components/ui/empty-state';
import { OPPORTUNITY_COLUMNS } from '@/lib/opportunity-columns';
import { isOpenOpp, moneyText, moneyValue, pipelineByColumn, upcomingCloses, type Money } from '@/lib/crm-summary';
import { enumLabel } from '@/lib/labels';
import { t, tPlural } from '@/lib/i18n';
import { formatDate, formatMoney } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

/** Días hacia delante que mira «Próximos cierres». */
const CLOSE_HORIZON = 30;
const CLOSED_STAGES = ['LOST', 'ONBOARDED'];

/**
 * **Resumen comercial** (`/crm`, plan UI/UX fase 6). Antes eran tres tarjetas con un número cada una. Ahora: lo que
 * hay en juego, el embudo por fase del tablero, lo que debería cerrarse pronto y a quién tienes en el CRM. Es sólo
 * lectura —el CRM es de Twenty (ADR-009)—: lo único que se cambia desde aquí, en la oportunidad, es su etapa.
 */
export default async function CrmOverviewPage() {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const db = getDb();
  const [clients, contacts, opportunities, org] = await Promise.all([
    listClients(db, ctx.org),
    listContacts(db, ctx.org),
    listOpportunities(db, ctx.org),
    getOrganization(db, ctx.org),
  ]);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: org.settings.timezone || 'UTC' }).format(new Date());
  const open = opportunities.filter(isOpenOpp);
  // Sin la columna de cerradas (perdidas y ya incorporadas): una oportunidad abierta nunca está ahí, así que siempre
  // salía a cero.
  const funnel = pipelineByColumn(
    open,
    OPPORTUNITY_COLUMNS.filter((c) => c.stages.some((s) => !CLOSED_STAGES.includes(s))),
  );
  const inPlay: Money = {};
  for (const f of funnel) for (const [cur, v] of Object.entries(f.total)) inPlay[cur] = (inPlay[cur] ?? 0) + v;
  const maxValue = Math.max(1, ...funnel.map((f) => moneyValue(f.total)));
  const maxCount = Math.max(1, ...funnel.map((f) => f.count));
  const closes = upcomingCloses(open, today, CLOSE_HORIZON);
  const clientById = new Map(clients.map((c) => [c.id, c.name]));
  const counterpart = (o: { clientId: string | null; companyName: string | null }) =>
    o.clientId ? (clientById.get(o.clientId) ?? '—') : (o.companyName ?? t('crm.noClient'));
  const activeClients = clients.filter((c) => c.status === 'ACTIVE').length;
  const money = (m: Money) => moneyText(m, formatMoney) ?? formatMoney(0, 'EUR');

  const indicators = [
    { label: t('crm.sumInPlay'), value: money(inPlay), sub: tPlural('crm.sumOpenCount', open.length), href: '/crm/opportunities' },
    {
      label: t('crm.sumClosing', { n: CLOSE_HORIZON }),
      value: String(closes.length),
      sub: closes.some((c) => c.late) ? t('crm.sumClosingLate', { n: closes.filter((c) => c.late).length }) : t('crm.sumClosingNone'),
      href: '#cierres',
      tone: closes.some((c) => c.late) ? 'danger' : undefined,
    },
    { label: t('home.metricClients'), value: String(activeClients), sub: t('crm.sumClientsTotal', { n: clients.length }), href: '/crm/clients' },
    { label: t('crm.contactsTitle'), value: String(contacts.length), sub: t('crm.sumContactsSub'), href: '/crm/contacts' },
  ];

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-title font-semibold tracking-tight">{t('crm.summaryTitle')}</h1>

      <nav aria-label={t('crm.summaryTitle')} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {indicators.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className={`flex flex-col gap-0.5 rounded-xl border bg-surface px-4 py-3 hover:bg-surface-muted/40 ${
              c.tone === 'danger' ? 'border-danger-border' : 'border-line'
            }`}
          >
            <span className="text-sm text-fg-muted">{c.label}</span>
            <span className="truncate text-metric font-semibold tabular-nums">{c.value}</span>
            <span className={`truncate text-xs ${c.tone === 'danger' ? 'text-danger' : 'text-fg-subtle'}`}>{c.sub}</span>
          </Link>
        ))}
      </nav>

      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-2">
        {/* EMBUDO: una barra por fase del tablero (las mismas columnas), larga según el importe o, si no hay importes,
            según el número. El número y el importe van escritos: la barra sola no dice cuánto. */}
        <section className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
            <h2 className="text-lg font-semibold">{t('crm.sumFunnel')}</h2>
            <Link className="text-sm text-link underline-offset-2 hover:underline" href="/crm/opportunities">
              {t('crm.sumOpenBoard')}
            </Link>
          </div>
          {open.length === 0 ? (
            <EmptyState title={t('crm.opportunitiesEmpty')} hint={t('crm.opportunitiesFromTwentyHint')} />
          ) : (
            <ul className="flex flex-col gap-3">
              {funnel.map((f) => {
                const byValue = maxValue > 1;
                const pct = byValue ? (moneyValue(f.total) / maxValue) * 100 : (f.count / maxCount) * 100;
                return (
                  <li key={f.key} className="flex flex-col gap-1 text-sm">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-medium">{f.key}</span>
                      <span className="tabular-nums text-fg-muted">
                        {tPlural('crm.sumOpenCount', f.count)}
                        {moneyText(f.total, formatMoney) ? ` · ${moneyText(f.total, formatMoney)}` : ''}
                      </span>
                    </span>
                    <span className="h-2 rounded-full bg-surface-muted" aria-hidden>
                      <span className="block h-2 rounded-full bg-primary" style={{ width: `${Math.max(pct, f.count ? 2 : 0)}%` }} />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section id="cierres" className="flex scroll-mt-6 flex-col gap-4">
          <div className="border-b border-line pb-2">
            <h2 className="text-lg font-semibold">{t('crm.sumClosingTitle', { n: CLOSE_HORIZON })}</h2>
          </div>
          {closes.length === 0 ? (
            <p className="text-sm text-fg-muted">{t('crm.sumClosingEmpty', { n: CLOSE_HORIZON })}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {closes.map((o) => (
                <li key={o.id} className={`flex items-center justify-between gap-3 rounded-lg border bg-surface px-3 py-2 text-sm ${o.late ? 'border-danger-border' : 'border-line'}`}>
                  <span className="min-w-0">
                    <RecordLink entity="opportunity" id={o.id} className="block truncate font-medium hover:underline">
                      {o.name}
                    </RecordLink>
                    <span className="block truncate text-xs text-fg-muted">
                      {counterpart(o)} · {enumLabel(o.stage)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className={`block text-xs tabular-nums ${o.late ? 'font-medium text-danger' : 'text-fg-muted'}`}>
                      {formatDate(o.expectedCloseDate)}
                    </span>
                    {o.estimatedValue && (
                      <span className="block text-xs tabular-nums">{formatMoney(Number(o.estimatedValue), o.currencyCode ?? 'EUR')}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
