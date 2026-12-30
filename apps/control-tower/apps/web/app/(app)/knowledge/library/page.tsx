import { getDb } from '@ct/db';
import { listKnowledgeItems, listSectors } from '@ct/application';
import { SECTOR_SUGGESTIONS } from '@ct/domain';
import { getCurrentContext } from '@/lib/auth-context';
import { EmptyState } from '@/components/ui/empty-state';
import { NewRecordButton } from '@/components/ui/new-record-button';
import { LibraryList } from '@/components/knowledge/library-list';
import { notionUrlsByKnowledgeItem } from '@/lib/knowledge-notion-urls';
import { t } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

export default async function LibraryPage() {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const [rows, notionUrls, usedSectors] = await Promise.all([
    listKnowledgeItems(getDb(), ctx.org),
    notionUrlsByKnowledgeItem(ctx.org),
    listSectors(getDb(), ctx.org),
  ]);
  const sectors = [...SECTOR_SUGGESTIONS, ...usedSectors];
  const items = rows.map((r) => ({ ...r, notionUrl: notionUrls.get(r.id) ?? null }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-title font-semibold tracking-tight">{t('knowledge.libraryCardTitle')} <span className="font-normal text-fg-subtle">({rows.length})</span></h1>
        <NewRecordButton entity="knowledge_item" />
      </div>
      {rows.length === 0 ? (
        <EmptyState title={t('knowledge.libraryEmpty')} />
      ) : (
        <LibraryList items={items} sectors={sectors} />
      )}
    </div>
  );
}
