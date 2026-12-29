import type { ReactNode } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { getDb } from '@ct/db';
import {
  globalSearch,
  listAssets,
  listDecisions,
  listDocuments,
  listInbox,
  listKnowledgeItems,
  listLearningItems,
  listReviewItems,
} from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { CaptureForm } from '@/components/knowledge/forms';
import { RecordLink } from '@/components/ui/record-link';
import { t, type MessageKey } from '@/lib/i18n';
import { formatDate } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

/** Tipos de la búsqueda global que son de Conocimiento (los demás —clientes, tareas…— no pintan aquí). */
const KNOWLEDGE_SEARCH = new Set(['knowledge', 'decision', 'asset', 'learning_item', 'review_item']);
const RECENT_SHOWN = 8;
const DOCS_FOUND = 10;

type Recent = { key: string; kind: string; at: Date; link: ReactNode };

/**
 * **Portada de Conocimiento** (plan UI/UX, fase 7). Antes eran siete tarjetas con un número, que sólo servían para
 * entrar en otra página. Ahora: un **buscador** acotado a Conocimiento (incluidos los documentos de Drive, por
 * nombre), la **captura** rápida a la Bandeja y lo **reciente** —lo último que cambió—. Las secciones quedan como
 * accesos con su número, como en Negocio.
 */
export default async function KnowledgeOverviewPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? '').trim();
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const db = getDb();
  const [inbox, items, decisions, assets, docs, learning, review, found, foundDocs] = await Promise.all([
    listInbox(db, ctx.org),
    listKnowledgeItems(db, ctx.org),
    listDecisions(db, ctx.org),
    listAssets(db, ctx.org),
    listDocuments(db, ctx.org),
    listLearningItems(db, ctx.org),
    listReviewItems(db, ctx.org),
    q ? globalSearch(db, ctx.org, q) : Promise.resolve({ groups: [], total: 0 }),
    q ? listDocuments(db, ctx.org, { q }, DOCS_FOUND) : Promise.resolve([]),
  ]);
  const pendingReview = review.filter((r) => r.status === 'TO_REVIEW' || r.status === 'REVIEWING').length;
  const pending = inbox.filter((i) => i.status === 'NEW' || i.status === 'PROCESSING').length;
  const groups = found.groups.filter((g) => KNOWLEDGE_SEARCH.has(g.type));
  const hits = groups.reduce((n, g) => n + g.items.length, 0) + foundDocs.length;

  const shortcuts = [
    { label: t('knowledge.inbox'), href: '/knowledge/inbox', n: pending, hint: t('knowledge.pendingShort') },
    { label: t('knowledge.libraryCardTitle'), href: '/knowledge/library', n: items.length },
    { label: t('knowledge.learningPathTitle'), href: '/knowledge/learning', n: learning.length },
    { label: t('review.title'), href: '/knowledge/review', n: pendingReview, hint: t('knowledge.pendingShort') },
    { label: t('decisions.title'), href: '/knowledge/decisions', n: decisions.length },
    { label: t('assets.title'), href: '/knowledge/assets', n: assets.length },
    { label: t('documents.title'), href: '/knowledge/documents', n: docs.length },
  ];

  const recent: Recent[] = [
    ...items.map((r) => ({ key: `k${r.id}`, kind: t('search.type.knowledge'), at: r.updatedAt, link: <RecordLink entity="knowledge_item" id={r.id} className="font-medium hover:underline">{r.title}</RecordLink> })),
    ...decisions.map((r) => ({ key: `d${r.id}`, kind: t('search.type.decision'), at: r.updatedAt, link: <RecordLink entity="decision" id={r.id} className="font-medium hover:underline">{r.title}</RecordLink> })),
    ...assets.map((r) => ({ key: `a${r.id}`, kind: t('search.type.asset'), at: r.updatedAt, link: <RecordLink entity="asset" id={r.id} className="font-medium hover:underline">{r.name}</RecordLink> })),
    ...learning.map((r) => ({ key: `l${r.id}`, kind: t('search.type.learning_item'), at: r.updatedAt, link: <RecordLink entity="learning" id={r.id} className="font-medium hover:underline">{r.title}</RecordLink> })),
    // El documento: la fecha que importa es la de Drive (cuándo lo tocaste tú), no la del último sync.
    ...docs.map((r) => ({ key: `f${r.id}`, kind: t('documents.title'), at: r.modifiedAt ?? r.createdAt, link: <Link href={docHref(r.id)} className="font-medium hover:underline">{r.name}</Link> })),
  ]
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, RECENT_SHOWN);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-title font-semibold tracking-tight">{t('nav.knowledge')}</h1>
        <ul className="flex flex-wrap gap-2 text-sm">
          {shortcuts.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 hover:bg-surface-muted">
                {s.label}
                <span className="tabular-nums text-fg-subtle" title={s.hint}>{s.n}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <section className="flex flex-col gap-3" aria-labelledby="kn-search">
        <h2 id="kn-search" className="border-b border-line pb-2 text-lg font-semibold">{t('knowledge.searchTitle')}</h2>
        <form method="get" action="/knowledge" role="search" className="flex max-w-2xl items-center gap-2">
          <label className="flex flex-1 items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2">
            <Search className="size-4 shrink-0 text-fg-subtle" aria-hidden />
            <span className="sr-only">{t('knowledge.searchTitle')}</span>
            <input name="q" defaultValue={q} placeholder={t('knowledge.searchPlaceholder')} className="min-w-0 flex-1 bg-transparent text-sm" />
          </label>
          <button className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-fg hover:opacity-90">{t('common.search')}</button>
        </form>
        {q && (
          hits === 0 ? (
            <p className="text-sm text-fg-muted">{t('knowledge.searchNone', { q })}</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {foundDocs.length > 0 && (
                <ResultGroup title={t('documents.title')}>
                  {foundDocs.map((d) => (
                    <li key={d.id} className="flex flex-col">
                      <Link href={docHref(d.id)} className="font-medium hover:underline">{d.name}</Link>
                      {d.folderPath != null && <span className="line-clamp-1 text-xs text-fg-subtle" title={d.folderPath}>{d.folderPath || t('documents.rootFolder')}</span>}
                    </li>
                  ))}
                </ResultGroup>
              )}
              {groups.map((g) => (
                <ResultGroup key={g.type} title={t(`search.type.${g.type}` as MessageKey)}>
                  {g.items.map((h) => (
                    <li key={h.id}>
                      <Link href={h.href} className="font-medium hover:underline">{h.title ?? t('common.untitled')}</Link>
                    </li>
                  ))}
                </ResultGroup>
              ))}
            </div>
          )
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section className="flex flex-col gap-3" aria-labelledby="kn-capture">
          <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
            <h2 id="kn-capture" className="text-lg font-semibold">{t('knowledge.captureTitle')}</h2>
            <Link className="text-sm text-link underline-offset-2 hover:underline" href="/knowledge/inbox">{t('knowledge.openInbox')}</Link>
          </div>
          <CaptureForm />
        </section>
        <section className="flex flex-col gap-3" aria-labelledby="kn-recent">
          <h2 id="kn-recent" className="border-b border-line pb-2 text-lg font-semibold">{t('knowledge.recentTitle')}</h2>
          {recent.length === 0 ? (
            <p className="text-sm text-fg-muted">{t('knowledge.recentEmpty')}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface text-sm">
              {recent.map((r) => (
                <li key={r.key} className="flex items-baseline justify-between gap-3 px-3 py-2">
                  <span className="flex min-w-0 flex-col">
                    {r.link}
                    <span className="text-xs text-fg-subtle">{r.kind}</span>
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-fg-muted">{formatDate(r.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/** Un documento se abre en el explorador con su vista previa (no tiene panel lateral: es sólo referencia). */
function docHref(id: string): string {
  return `/knowledge/documents?doc=${id}`;
}

function ResultGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3 text-sm">
      <h3 className="text-block font-semibold">{title}</h3>
      <ul className="flex flex-col gap-1.5">{children}</ul>
    </div>
  );
}
