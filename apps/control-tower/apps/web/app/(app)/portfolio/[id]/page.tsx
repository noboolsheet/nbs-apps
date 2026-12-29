import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@ct/db';
import { getPortfolioItem } from '@ct/application';
import { confidentialityProgress, portfolioStage } from '@ct/domain';
import { isAppError } from '@ct/shared';
import { getCurrentContext } from '@/lib/auth-context';
import { ExternalSourceLink } from '@/components/ui/external-source-link';
import { DescriptionList } from '@/components/ui/description-list';
import { RecordLink } from '@/components/ui/record-link';
import { PortfolioNextAction, PortfolioStatusControl, PortfolioVisibilityControl } from '@/components/portfolio/forms';
import { PortfolioStageBadge } from '@/components/portfolio/stage-badge';
import { CoverEditor } from '@/components/portfolio/cover-editor';
import { ConfidentialityChecklist } from '@/components/portfolio/confidentiality';
import { enumLabel } from '@/lib/labels';
import { t, type MessageKey } from '@/lib/i18n';
import { formatDate } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

const BLOCK_TITLE = 'text-block font-semibold';

/**
 * Ficha de un elemento del portafolio (fase 10 UI/UX): portada, en qué etapa está y qué toca después, la comprobación
 * de confidencialidad (lo que pide «publicable») y de dónde sale. Los nombres de colaboración y reutilizable salen
 * enlazados; antes se veían sus ids.
 */
export default async function PortfolioDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;

  let item: Awaited<ReturnType<typeof getPortfolioItem>>;
  try {
    item = await getPortfolioItem(getDb(), ctx.org, id);
  } catch (e) {
    if (isAppError(e) && e.kind === 'NOT_FOUND') notFound();
    throw e;
  }
  const stage = portfolioStage(item);
  const conf = confidentialityProgress(item.confidentialityChecks);

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-title font-semibold tracking-tight">{item.name}</h1>
          <PortfolioStageBadge stage={stage} />
        </div>
        <p className="text-sm text-fg-muted">
          {enumLabel(item.type)}
          {/* Publicable y publicado ya los dice la insignia; las demás etapas, aquí. */}
          {stage !== 'publishable' && stage !== 'published' ? ` · ${t(`portfolio.stage.${stage}` as MessageKey)}` : ''}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-4">
          <CoverEditor id={item.id} image={item.coverImage} type={item.type} />
          {item.description && <p className="whitespace-pre-line text-sm">{item.description}</p>}
          <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
            <h2 className={BLOCK_TITLE}>{t('portfolio.nextStep')}</h2>
            <p className="text-sm text-fg-muted">{t(`portfolio.next.${stage}` as MessageKey)}</p>
            <PortfolioNextAction id={item.id} stage={stage} status={item.status} confidentialityComplete={conf.complete} />
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
            <h2 className={BLOCK_TITLE}>{t('portfolio.confidentialityTitle')}</h2>
            <ConfidentialityChecklist
              id={item.id}
              checks={item.confidentialityChecks}
              checkedAt={item.confidentialityCheckedAt ? formatDate(item.confidentialityCheckedAt) : null}
            />
          </section>
          <section className="flex flex-col gap-2">
            <h2 className={BLOCK_TITLE}>{t('portfolio.links')}</h2>
            <DescriptionList
              items={[
                { label: t('field.status'), value: <PortfolioStatusControl id={item.id} current={item.status} /> },
                { label: t('portfolio.visibilityLabel'), value: <PortfolioVisibilityControl id={item.id} current={item.visibility} /> },
                { label: t('portfolio.externalRefLabel'), value: <ExternalSourceLink url={item.externalUrl} /> },
                {
                  label: t('entity.project'),
                  value: item.projectId ? (
                    <Link href={`/projects/${item.projectId}`} className="text-link underline-offset-2 hover:underline">
                      {item.projectName}
                    </Link>
                  ) : (
                    '—'
                  ),
                },
                {
                  label: t('entity.asset'),
                  value: item.assetId ? (
                    <RecordLink entity="asset" id={item.assetId} className="text-link underline-offset-2 hover:underline">
                      {item.assetName}
                    </RecordLink>
                  ) : (
                    '—'
                  ),
                },
              ]}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
