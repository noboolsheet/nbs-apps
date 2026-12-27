import type { ContractRow } from '@ct/application';
import { StatusBadge } from '@/components/ui/status-badge';
import { RecordLink } from '@/components/ui/record-link';
import { ExternalSourceLink } from '@/components/ui/external-source-link';
import { EmptyState } from '@/components/ui/empty-state';
import { formatDate, formatMoney } from '@/lib/i18n/format';
import { t } from '@/lib/i18n';

/**
 * Contratos de un cliente (M48, ADR-011), en tarjetas: lo que importa de un contrato es su plazo, lo acordado y qué
 * colaboraciones cubre. El título y las colaboraciones abren su panel.
 */
export function ContractList({ rows }: { rows: ContractRow[] }) {
  if (rows.length === 0) return <EmptyState title={t('crm.contractsEmpty')} hint={t('crm.contractsEmptyHint')} />;
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((c) => (
        <li key={c.id} className="flex flex-col gap-2 rounded-lg border bg-surface border-line px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <RecordLink entity="contract" id={c.id} className="font-medium underline-offset-2 hover:underline">
              {c.title}
            </RecordLink>
            <StatusBadge status={c.status} />
            {c.kind ? <span className="text-xs text-fg-muted">{c.kind}</span> : null}
            {c.documentUrl ? (
              <span className="ml-auto">
                <ExternalSourceLink url={c.documentUrl} label={t('crm.contractDocument')} />
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-fg-muted">
            {c.startDate || c.endDate ? (
              <span>
                {t('crm.contractPeriod', {
                  inicio: c.startDate ? formatDate(c.startDate) : '—',
                  fin: c.endDate ? formatDate(c.endDate) : '—',
                })}
              </span>
            ) : null}
            {c.amount != null ? <span className="tabular-nums">{formatMoney(c.amount, c.currencyCode)}</span> : null}
            {c.hours != null ? <span className="tabular-nums">{t('crm.hoursShort', { n: Number(c.hours) })}</span> : null}
          </div>
          <div className="text-xs">
            <span className="text-fg-muted">{t('crm.contractCovers')}: </span>
            {c.projects.length === 0 ? (
              <span className="text-fg-subtle">{t('crm.contractNoProjects')}</span>
            ) : (
              c.projects.map((p, i) => (
                <span key={p.id}>
                  {i > 0 ? ' · ' : null}
                  <RecordLink entity="project" id={p.id} className="underline-offset-2 hover:underline">
                    {p.name}
                  </RecordLink>
                </span>
              ))
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
