import Link from 'next/link';
import {
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  Presentation,
  type LucideIcon,
} from 'lucide-react';
import { getDb } from '@ct/db';
import { listDocuments, LIST_LIMIT } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { type Column } from '@/components/ui/entity-table';
import { RecordTable } from '@/components/ui/record-table';
import { FolderTree } from '@/components/knowledge/folder-tree';
import { ListPage } from '@/components/ui/list-page';
import { ExternalSourceLink } from '@/components/ui/external-source-link';
import {
  docKind,
  folderTree,
  inFolder,
  NO_FOLDER,
  ROOT_FOLDER,
  type DocKind,
} from '@/lib/knowledge-views';
import { t } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

type Doc = Awaited<ReturnType<typeof listDocuments>>[number];

const KIND_ICON: Record<DocKind, LucideIcon> = {
  pdf: FileText,
  text: FileText,
  sheet: FileSpreadsheet,
  slides: Presentation,
  image: FileImage,
  other: File,
};

/**
 * **Documentos como explorador** (plan UI/UX, fase 7): las carpetas de Drive a la izquierda (`?folder=`) y los
 * ficheros de la carpeta —con sus subcarpetas— a la derecha. El contenido no entra en CT nunca (doc 4 §30): cada
 * fila lleva su enlace para abrirlo en Drive.
 *
 * Sin vista previa ni columnas de carpeta, fecha o fuente (owner 2026-12-30): el nombre y el enlace bastan. El tipo
 * va como **icono** junto al nombre (2026-09-27). `?doc=<id>` (lo usa ⌘K) abre la carpeta del documento y lo resalta.
 */
export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: Promise<{ folder?: string; doc?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const db = getDb();
  const rows = await listDocuments(db, ctx.org, undefined, LIST_LIMIT);
  const tree = folderTree(rows.map((r) => r.folderPath));
  const target = sp.doc ? (rows.find((r) => r.id === sp.doc) ?? null) : null;
  const folder =
    sp.folder ??
    (target
      ? target.folderPath == null
        ? NO_FOLDER
        : target.folderPath === ''
          ? ROOT_FOLDER
          : target.folderPath
      : null);
  const shown = rows.filter((r) => inFolder(r.folderPath, folder));

  const href = (next: { folder: string | null }) =>
    next.folder != null
      ? `/knowledge/documents?folder=${encodeURIComponent(next.folder)}`
      : '/knowledge/documents';

  const columns: Column<Doc>[] = [
    {
      header: t('knowledge.documentBadge'),
      value: (r) => r.name,
      cell: (r) => {
        const Icon = KIND_ICON[docKind(r.mimeType)];
        return (
          <span
            className={`flex items-center gap-2 font-medium ${target?.id === r.id ? 'text-primary' : ''}`}
          >
            <Icon
              className="size-4 shrink-0 text-fg-subtle"
              aria-label={t(`documents.kind.${docKind(r.mimeType)}`)}
            />
            <span className="min-w-0">{r.name}</span>
          </span>
        );
      },
    },
    {
      header: t('documents.colOpen'),
      className: 'w-36',
      cell: (r) =>
        r.externalUrl ? (
          <ExternalSourceLink url={r.externalUrl} label={t('knowledge.openInDrive')} />
        ) : (
          <span className="text-fg-subtle">—</span>
        ),
    },
  ];

  const crumbs = folder && folder !== ROOT_FOLDER && folder !== NO_FOLDER ? folder.split('/') : [];

  return (
    <ListPage title={t('documents.title')} count={rows.length}>
      <div className="flex items-start gap-4">
        <nav
          aria-label={t('documents.foldersLabel')}
          className="sticky top-4 flex w-80 shrink-0 flex-col gap-0.5 rounded-lg border border-line bg-surface p-2 text-sm"
        >
          <FolderLink
            href={href({ folder: null })}
            active={folder == null}
            depth={0}
            name={t('documents.allFolders')}
            count={rows.length}
            open
          />
          {/* «Carpeta raíz» sólo distingue algo si hay documentos sin carpeta: si no, es lo mismo que «Todos». */}
          {tree.root > 0 && tree.unfiled > 0 && (
            <FolderLink
              href={href({ folder: ROOT_FOLDER })}
              active={folder === ROOT_FOLDER}
              depth={0}
              name={t('documents.rootFolder')}
              count={tree.root}
              open={folder === ROOT_FOLDER}
            />
          )}
          {/* Con `key` por carpeta: al cambiar de carpeta, el árbol nace desplegado hasta ella. */}
          <FolderTree
            key={folder ?? ''}
            folders={tree.folders}
            active={folder}
            hrefs={Object.fromEntries(tree.folders.map((f) => [f.path, href({ folder: f.path })]))}
          />
          {tree.unfiled > 0 && (
            <FolderLink
              href={href({ folder: NO_FOLDER })}
              active={folder === NO_FOLDER}
              depth={0}
              name={t('documents.noFolder')}
              count={tree.unfiled}
              open={false}
            />
          )}
        </nav>

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {crumbs.length > 0 && (
            <nav
              aria-label={t('documents.pathLabel')}
              className="flex flex-wrap items-center gap-1 text-sm text-fg-muted"
            >
              <Link
                href={href({ folder: tree.unfiled > 0 ? ROOT_FOLDER : null })}
                className="hover:underline"
              >
                {t('documents.rootFolder')}
              </Link>
              {crumbs.map((c, i) => (
                <span key={i} className="flex items-center gap-1">
                  <span aria-hidden>/</span>
                  {i === crumbs.length - 1 ? (
                    <span className="text-fg">{c}</span>
                  ) : (
                    <Link
                      href={href({ folder: crumbs.slice(0, i + 1).join('/') })}
                      className="hover:underline"
                    >
                      {c}
                    </Link>
                  )}
                </span>
              ))}
            </nav>
          )}
          <RecordTable
            columns={columns}
            rows={shown}
            getKey={(r) => r.id}
            truncatedAt={LIST_LIMIT}
            empty={{
              title: t('knowledge.documentsEmpty'),
              hint: t('knowledge.documentsEmptyHint'),
            }}
            selectable
            archive={{ entityType: 'document' }}
          />
        </div>
      </div>
    </ListPage>
  );
}

function FolderLink({
  href,
  active,
  depth,
  name,
  count,
  open,
}: {
  href: string;
  active: boolean;
  depth: number;
  name: string;
  count: number;
  open: boolean;
}) {
  const Icon = open || active ? FolderOpen : Folder;
  return (
    <Link
      href={href}
      title={name}
      aria-current={active ? 'page' : undefined}
      style={{ paddingLeft: `${0.5 + depth * 0.75}rem` }}
      className={`flex items-center gap-1.5 rounded-md py-1 pr-2 ${active ? 'bg-surface-muted font-medium text-fg' : 'text-fg-muted hover:bg-surface-muted'}`}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <span className="shrink-0 text-xs tabular-nums text-fg-subtle">{count}</span>
    </Link>
  );
}
