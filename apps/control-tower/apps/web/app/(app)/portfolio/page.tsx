import { getDb } from '@ct/db';
import { listPortfolioItems, LIST_LIMIT } from '@ct/application';
import { PORTFOLIO_STAGES, confidentialityProgress, portfolioStage, type PortfolioStage } from '@ct/domain';
import { getCurrentContext } from '@/lib/auth-context';
import { type Column } from '@/components/ui/entity-table';
import { RecordTable } from '@/components/ui/record-table';
import { StatusBadge } from '@/components/ui/status-badge';
import { ListPage } from '@/components/ui/list-page';
import { EmptyState } from '@/components/ui/empty-state';
import { ViewSwitch } from '@/components/ui/view-switch';
import { NewRecordButton } from '@/components/ui/new-record-button';
import { RecordLink } from '@/components/ui/record-link';
import { PortfolioCover } from '@/components/portfolio/cover';
import { PortfolioStageBadge } from '@/components/portfolio/stage-badge';
import Link from 'next/link';
import { enumLabel } from '@/lib/labels';
import { t, type MessageKey } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

type Item = Awaited<ReturnType<typeof listPortfolioItems>>[number];
type StageView = 'all' | PortfolioStage;

function href(stage: StageView, table: boolean): string {
  const p = new URLSearchParams();
  if (stage !== 'all') p.set('stage', stage);
  if (table) p.set('layout', 'table');
  const qs = p.toString();
  return qs ? `/portfolio?${qs}` : '/portfolio';
}

/**
 * Portafolio (fase 10 UI/UX): una galería con portada y cuatro vistas por etapa —Candidatos · En preparación ·
 * Publicables · Publicados— más Todos y los descartados. La etapa sale de `portfolioStage` (dominio): **publicable** es
 * que se puede enseñar, **publicado** que ya está fuera. La tabla de antes sigue en `?layout=table`.
 */
export default async function PortfolioPage({ searchParams }: { searchParams: Promise<{ stage?: string; layout?: string }> }) {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const sp = await searchParams;
  const stage: StageView = (PORTFOLIO_STAGES as readonly string[]).includes(sp.stage ?? '') ? (sp.stage as PortfolioStage) : 'all';
  const table = sp.layout === 'table';
  const all = await listPortfolioItems(getDb(), ctx.org, LIST_LIMIT);
  const withStage = all.map((r) => ({ ...r, stage: portfolioStage(r) }));
  const rows = stage === 'all' ? withStage : withStage.filter((r) => r.stage === stage);
  const count = (s: StageView) => (s === 'all' ? withStage.length : withStage.filter((r) => r.stage === s).length);
  // Los descartados sólo tienen pestaña si hay alguno: no son una etapa del recorrido.
  const stageViews: StageView[] = ['all', 'candidates', 'preparation', 'publishable', 'published', ...(count('other') > 0 || stage === 'other' ? (['other'] as const) : [])];

  const columns: Column<Item & { stage: PortfolioStage }>[] = [
    {
      header: t('knowledge.itemBadge'),
      value: (r) => r.name,
      cell: (r) => (
        <RecordLink entity="portfolio_item" id={r.id} className="font-medium underline-offset-2 hover:underline">
          {r.name}
        </RecordLink>
      ),
    },
    { header: t('field.kind'), value: (r) => enumLabel(r.type), facet: true, cell: (r) => enumLabel(r.type) },
    { header: t('portfolio.stageFilter'), value: (r) => t(`portfolio.stage.${r.stage}` as MessageKey), facet: true, cell: (r) => t(`portfolio.stage.${r.stage}` as MessageKey) },
    { header: t('field.status'), value: (r) => enumLabel(r.status), facet: true, cell: (r) => <StatusBadge status={r.status} /> },
    { header: t('field.visibility'), value: (r) => enumLabel(r.visibility), facet: true, cell: (r) => enumLabel(r.visibility) },
    { header: t('entity.project'), value: (r) => r.projectName, cell: (r) => r.projectName ?? '' },
  ];

  return (
    <ListPage title={t('nav.portfolio')} count={all.length} action={<NewRecordButton entity="portfolio_item" />}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ViewSwitch
          label={t('portfolio.stageFilter')}
          active={stage}
          views={stageViews.map((s) => ({ key: s, label: `${t(`portfolio.stage.${s}` as MessageKey)} (${count(s)})`, href: href(s, table) }))}
        />
        <ViewSwitch
          label={t('common.view')}
          active={table ? 'table' : 'gallery'}
          views={[
            { key: 'gallery', label: t('portfolio.layoutGallery'), href: href(stage, false) },
            { key: 'table', label: t('portfolio.layoutTable'), href: href(stage, true) },
          ]}
        />
      </div>
      <p className="text-sm text-fg-muted">{t(`portfolio.stageHint.${stage}` as MessageKey)}</p>

      {/* El orden a mano sólo en «Todos»: reordenar una vista filtrada chocaría con las posiciones de lo que no se ve. */}
      {table && stage === 'all' ? (
        <RecordTable
          columns={columns}
          rows={rows}
          getKey={(r) => r.id}
          truncatedAt={LIST_LIMIT}
          empty={{ title: t('portfolio.empty'), hint: t('common.createFirstHint') }}
          selectable
          archive={{ entityType: 'portfolio_item' }}
          reorder={{ entityType: 'portfolio_item' }}
        />
      ) : table ? (
        <RecordTable
          columns={columns}
          rows={rows}
          getKey={(r) => r.id}
          truncatedAt={LIST_LIMIT}
          empty={{ title: t('portfolio.stageEmpty') }}
          selectable
          archive={{ entityType: 'portfolio_item' }}
        />
      ) : rows.length === 0 ? (
        <EmptyState title={all.length === 0 ? t('portfolio.empty') : t('portfolio.stageEmpty')} hint={all.length === 0 ? t('common.createFirstHint') : undefined} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => {
            const conf = confidentialityProgress(r.confidentialityChecks);
            return (
              <li key={r.id}>
                <Link
                  href={`/portfolio/${r.id}`}
                  className="flex h-full flex-col overflow-hidden rounded-lg border border-line bg-surface hover:border-line-strong"
                >
                  <PortfolioCover image={r.coverImage} type={r.type} />
                  <div className="flex flex-1 flex-col gap-1 p-3">
                    <span className="flex items-start justify-between gap-2">
                      <span className="font-medium">{r.name}</span>
                      <PortfolioStageBadge stage={r.stage} />
                    </span>
                    <span className="text-xs text-fg-muted">
                      {enumLabel(r.type)}
                      {r.projectName ? ` · ${t('portfolio.fromProject', { name: r.projectName })}` : ''}
                    </span>
                    {r.description && <span className="line-clamp-2 text-sm text-fg-muted">{r.description}</span>}
                    {(r.stage === 'candidates' || r.stage === 'preparation') && (
                      <span className={`mt-auto pt-1 text-xs ${conf.complete ? 'text-success' : 'text-fg-subtle'}`}>
                        {t('portfolio.confidentialityShort', { done: conf.done, total: conf.total })}
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </ListPage>
  );
}
