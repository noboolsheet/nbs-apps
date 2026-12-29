import type { FinanceMonth } from '@ct/application';
import { niceMax } from '@/lib/finance-views';
import { formatMoney, formatMoneyRound } from '@/lib/i18n/format';
import { t } from '@/lib/i18n';

const HEIGHT = 160;
const MONTH = new Intl.DateTimeFormat('es-ES', { month: 'short', timeZone: 'UTC' });
const monthName = (m: number) => MONTH.format(new Date(Date.UTC(2000, m - 1, 1))).replace('.', '');

/**
 * Facturado y cobrado **mes a mes** (plan UI/UX, fase 8). Barras agrupadas: dos series con los slots 1–2 de la paleta
 * validada (`--series-1/2`, ver `DESIGN_TOKENS.md`), siempre en ese orden; un solo eje. Cada mes es un objetivo de
 * hover/foco con su tooltip, y debajo va la **tabla** con las mismas cifras: en claro, el naranja no llega a 3:1 sobre
 * la tarjeta, y el validador exige entonces una vista de tabla.
 */
export function MonthlyChart({ months, currency, year }: { months: FinanceMonth[]; currency: string; year: number }) {
  const max = niceMax(months.flatMap((m) => [m.invoiced, m.collected]));
  const h = (v: number) => (v <= 0 ? 0 : Math.max(2, Math.round((v / max) * HEIGHT)));
  const money = (v: number) => formatMoney(v, currency);
  const series = [
    { key: 'invoiced' as const, label: t('marifer.chartInvoiced'), cls: 'bg-series-1' },
    { key: 'collected' as const, label: t('marifer.chartCollected'), cls: 'bg-series-2' },
  ];

  return (
    <figure className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-3">
        <span className="text-block font-semibold">{t('marifer.chartTitle', { year: String(year) })}</span>
        <span className="flex items-center gap-4 text-xs text-fg-muted">
          {series.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5">
              <span aria-hidden className={`size-2.5 rounded-sm ${s.cls}`} />
              {s.label}
            </span>
          ))}
        </span>
      </figcaption>

      {/* Sin `aria-hidden` en el conjunto: dentro hay meses que reciben el foco, y lo enfocable no puede estar oculto
          (WCAG 4.1.2; lo encontró axe en la fase 11). Se ocultan el eje y las etiquetas, que repiten lo que dice cada
          mes; cada mes se anuncia con sus cifras. */}
      <div className="flex gap-2">
        {/* Eje: tres marcas recesivas (0, mitad, tope). */}
        <div aria-hidden className="relative w-16 shrink-0 text-right text-[11px] tabular-nums text-fg-subtle" style={{ height: HEIGHT }}>
          {[max, max / 2, 0].map((v, i) => (
            <span key={i} className="absolute right-0 -translate-y-1/2" style={{ top: `${(i / 2) * 100}%` }}>
              {formatMoneyRound(v, currency)}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-line" />
          <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-line" style={{ top: HEIGHT / 2 }} />
          <div className="grid grid-cols-12" style={{ height: HEIGHT }}>
            {months.map((m) => (
              <div
                key={m.month}
                tabIndex={0}
                role="img"
                aria-label={`${monthName(m.month)}: ${series.map((s) => `${s.label} ${money(m[s.key])}`).join(', ')}`}
                className="group relative flex items-end justify-center gap-[2px] rounded-sm border-b border-fg-subtle outline-offset-2 hover:bg-surface-muted/60 focus-visible:bg-surface-muted/60"
              >
                {series.map((s) => (
                  <span key={s.key} className={`w-2.5 rounded-t-[4px] ${s.cls}`} style={{ height: h(m[s.key]) }} />
                ))}
                <span
                  aria-hidden
                  className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden w-max -translate-x-1/2 flex-col gap-0.5 rounded-md border border-line bg-surface-overlay px-2.5 py-1.5 text-xs shadow-md group-hover:flex group-focus-visible:flex"
                >
                  <span className="font-medium capitalize text-fg">{monthName(m.month)}</span>
                  {series.map((s) => (
                    <span key={s.key} className="flex items-center gap-1.5 text-fg-muted">
                      <span className={`size-2 rounded-sm ${s.cls}`} />
                      {s.label}: <span className="tabular-nums text-fg">{money(m[s.key])}</span>
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </div>
          <div aria-hidden className="grid grid-cols-12 pt-1 text-center text-[11px] capitalize text-fg-subtle">
            {months.map((m) => (
              <span key={m.month}>{monthName(m.month)}</span>
            ))}
          </div>
        </div>
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-xs text-link">{t('marifer.chartTable')}</summary>
        <table className="mt-2 w-full text-xs">
          <thead className="text-fg-muted">
            <tr>
              <th className="py-1 text-left font-medium">{t('marifer.chartMonth')}</th>
              {series.map((s) => (
                <th key={s.key} className="py-1 text-right font-medium">{s.label}</th>
              ))}
              <th className="py-1 text-right font-medium">{t('marifer.expenses')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {months.map((m) => (
              <tr key={m.month}>
                <td className="py-1 capitalize">{monthName(m.month)}</td>
                <td className="py-1 text-right">{money(m.invoiced)}</td>
                <td className="py-1 text-right">{money(m.collected)}</td>
                <td className="py-1 text-right">{money(m.expenses)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
