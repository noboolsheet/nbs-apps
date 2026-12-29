import { getDb } from '@ct/db';
import { listAssets, listIdentitiesByInternalType, LIST_LIMIT } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { type Column } from '@/components/ui/entity-table';
import { RecordTable } from '@/components/ui/record-table';
import { ListPage } from '@/components/ui/list-page';
import { SourceBadge } from '@/components/ui/source-badge';
import { AssetStatusControl } from '@/components/knowledge/forms';
import { NewRecordButton } from '@/components/ui/new-record-button';
import { RecordLink } from '@/components/ui/record-link';
import { StatusBadge } from '@/components/ui/status-badge';
import { ViewSwitch } from '@/components/ui/view-switch';
import { EmptyState } from '@/components/ui/empty-state';
import { FolderGit2, Package } from 'lucide-react';
import { enumLabel } from '@/lib/labels';
import { t } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

type Asset = Awaited<ReturnType<typeof listAssets>>[number];

/**
 * Reutilizables (plan UI/UX, fase 7): por defecto en **galería** —una tarjeta por plantilla o repo, con su
 * descripción, versión, estado y de dónde viene—, porque es un catálogo que se hojea; la tabla sigue en `?view=table`.
 */
export default async function AssetsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const view = (await searchParams).view === 'table' ? 'table' : 'gallery';
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const db = getDb();
  // La procedencia se resuelve de verdad: esta lista pintaba `NATIVE` para TODOS, así que un repo importado de
  // GitHub se presentaba como nativo de CT. Con esto el badge dice la verdad y la faceta de origen sirve de algo.
  const [rows, identities] = await Promise.all([
    listAssets(db, ctx.org, LIST_LIMIT),
    listIdentitiesByInternalType(db, ctx.org, 'asset'),
  ]);
  const providerByAsset = new Map(identities.map((i) => [i.internalId, i.provider]));

  const columns: Column<Asset>[] = [
    {
      header: t('entity.asset'),
      value: (r) => r.name,
      cell: (r) => (
        <RecordLink entity="asset" id={r.id} className="font-medium underline-offset-2 hover:underline">
          {r.name}
        </RecordLink>
      ),
    },
    { header: t('field.kind'), value: (r) => enumLabel(r.assetType), facet: true, cell: (r) => enumLabel(r.assetType) },
    { header: t('field.version'), cell: (r) => r.version ?? '—' },
    {
      header: t('field.sourceType'),
      value: (r) => providerByAsset.get(r.id) ?? 'NATIVE',
      facet: true,
      cell: (r) => (
        <SourceBadge
          source={providerByAsset.get(r.id) ?? 'NATIVE'}
          url={r.externalUrl ?? r.repositoryUrl}
          linkLabel={r.externalUrl ? t('common.open') : r.repositoryUrl ? t('field.repositoryUrl') : undefined}
        />
      ),
    },
    { header: t('field.status'), value: (r) => enumLabel(r.status), facet: true, cell: (r) => <AssetStatusControl id={r.id} current={r.status} /> },
  ];

  const action = (
    <span className="flex items-center gap-3">
      <ViewSwitch
        label={t('common.view')}
        active={view}
        views={[
          { key: 'gallery', label: t('assets.view.gallery'), href: '/knowledge/assets' },
          { key: 'table', label: t('assets.view.table'), href: '/knowledge/assets?view=table' },
        ]}
      />
      <NewRecordButton entity="asset" />
    </span>
  );

  if (view === 'gallery') {
    return (
      <ListPage title={t('knowledge.assetsTitle')} count={rows.length} action={action}>
        {rows.length === 0 ? (
          <EmptyState title={t('knowledge.assetsEmpty')} hint={t('knowledge.assetsEmptyHint')} />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((r) => {
              const provider = providerByAsset.get(r.id) ?? 'NATIVE';
              const Icon = r.repositoryUrl || provider === 'GITHUB' ? FolderGit2 : Package;
              return (
                <li key={r.id} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4 text-sm">
                  <span className="flex items-start justify-between gap-2">
                    <span className="flex min-w-0 items-start gap-2">
                      <Icon className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-hidden />
                      <RecordLink entity="asset" id={r.id} className="min-w-0 break-words font-medium hover:underline">{r.name}</RecordLink>
                    </span>
                    <StatusBadge status={r.status} />
                  </span>
                  <span className="text-xs text-fg-muted">{[enumLabel(r.assetType), r.version].filter(Boolean).join(' · ')}</span>
                  <p className={`line-clamp-3 ${r.description ? 'text-fg-muted' : 'text-fg-subtle'}`}>{r.description ?? t('assets.noDescription')}</p>
                  <span className="mt-auto pt-1">
                    <SourceBadge
                      source={provider}
                      url={r.externalUrl ?? r.repositoryUrl}
                      linkLabel={r.externalUrl ? t('common.open') : r.repositoryUrl ? t('field.repositoryUrl') : undefined}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </ListPage>
    );
  }

  return (
    <ListPage
      title={t('knowledge.assetsTitle')}
      count={rows.length}
      action={action}
    >
      <RecordTable
        columns={columns}
        rows={rows}
        getKey={(r) => r.id}
        truncatedAt={LIST_LIMIT}
        empty={{ title: t('knowledge.assetsEmpty'), hint: t('knowledge.assetsEmptyHint') }}
        selectable
        archive={{ entityType: 'asset' }}
      />
    </ListPage>
  );
}
