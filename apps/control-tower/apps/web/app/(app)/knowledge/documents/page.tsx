import type { ReactNode } from 'react';
import Link from 'next/link';
import { File, FileImage, FileSpreadsheet, FileText, Folder, FolderOpen, Presentation, X, type LucideIcon } from 'lucide-react';
import { getDb } from '@ct/db';
import { listClients, listDocuments, listProjects, LIST_LIMIT } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { type Column } from '@/components/ui/entity-table';
import { RecordTable } from '@/components/ui/record-table';
import { SourceBadge } from '@/components/ui/source-badge';
import { ListPage } from '@/components/ui/list-page';
import { ExternalSourceLink } from '@/components/ui/external-source-link';
import { docKind, folderTree, inFolder, NO_FOLDER, ROOT_FOLDER, type DocKind } from '@/lib/knowledge-views';
import { t } from '@/lib/i18n';
import { formatDate, formatDateTime } from '@/lib/i18n/format';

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
 * **Documentos como explorador** (plan UI/UX, fase 7): las carpetas de Drive a la izquierda (`?folder=`), los
 * ficheros de la carpeta —con sus subcarpetas— en el centro, y una **vista previa** a la derecha (`?doc=`). La vista
 * previa enseña **sólo metadatos** (carpeta, tipo, fecha, a qué está vinculado): el contenido no entra en CT nunca
 * (doc 4 §30), así que para leerlo se abre en Drive. La carpeta y la fecha las trae el sync desde M54.
 *
 * El tipo va como **icono** junto al nombre, no como columna: la columna se quitó a petición de la owner
 * (2026-09-27) porque repetía la extensión del nombre.
 */
export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ folder?: string; doc?: string }> }) {
  const sp = await searchParams;
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const db = getDb();
  const rows = await listDocuments(db, ctx.org, undefined, LIST_LIMIT);
  const tree = folderTree(rows.map((r) => r.folderPath));
  const folder = sp.folder ?? null;
  const shown = rows.filter((r) => inFolder(r.folderPath, folder));
  const selected = sp.doc ? (rows.find((r) => r.id === sp.doc) ?? null) : null;
  // Los nombres del vínculo sólo hacen falta con un documento abierto en la vista previa.
  const [projects, clients] = await Promise.all([
    selected?.projectId ? listProjects(db, ctx.org) : Promise.resolve([]),
    selected?.clientId ? listClients(db, ctx.org) : Promise.resolve([]),
  ]);
  const link = selected
    ? {
        project: projects.find((p) => p.id === selected.projectId) ?? null,
        client: clients.find((c) => c.id === selected.clientId) ?? null,
      }
    : null;

  const href = (next: { folder?: string | null; doc?: string | null }) => {
    const q = new URLSearchParams();
    const f = next.folder === undefined ? folder : next.folder;
    const d = next.doc === undefined ? (selected?.id ?? null) : next.doc;
    if (f != null) q.set('folder', f);
    if (d) q.set('doc', d);
    const s = q.toString();
    return s ? `/knowledge/documents?${s}` : '/knowledge/documents';
  };

  const columns: Column<Doc>[] = [
    {
      header: t('knowledge.documentBadge'),
      value: (r) => r.name,
      cell: (r) => {
        const Icon = KIND_ICON[docKind(r.mimeType)];
        return (
          <Link
            scroll={false}
            href={href({ doc: r.id })}
            aria-current={selected?.id === r.id ? 'true' : undefined}
            className={`flex items-center gap-2 font-medium underline-offset-2 hover:underline ${selected?.id === r.id ? 'text-primary' : ''}`}
          >
            <Icon className="size-4 shrink-0 text-fg-subtle" aria-label={t(`documents.kind.${docKind(r.mimeType)}`)} />
            <span className="min-w-0">{r.name}</span>
          </Link>
        );
      },
    },
    // La carpeta sólo aporta cuando se ven varias a la vez; dentro de una hoja del árbol sería la misma en todas.
    {
      header: t('documents.colFolder'),
      value: (r) => folderLabel(r.folderPath),
      cell: (r) => <span className="line-clamp-1 text-xs text-fg-muted" title={folderLabel(r.folderPath)}>{lastSegment(r.folderPath)}</span>,
      className: 'w-56',
    },
    {
      header: t('documents.colModified'),
      value: (r) => (r.modifiedAt ? new Date(r.modifiedAt).toISOString() : ''),
      cell: (r) => (r.modifiedAt ? <span className="tabular-nums text-fg-muted">{formatDate(r.modifiedAt)}</span> : <span className="text-fg-subtle">—</span>),
      className: 'w-32 whitespace-nowrap',
    },
    {
      header: t('field.sourceType'),
      value: (r) => r.externalProvider,
      facet: true,
      cell: (r) => <SourceBadge source={r.externalProvider} url={r.externalUrl} linkLabel={t('knowledge.openInDrive')} />,
      className: 'whitespace-nowrap',
    },
  ];

  const crumbs = folder && folder !== ROOT_FOLDER && folder !== NO_FOLDER ? folder.split('/') : [];

  return (
    <ListPage title={t('documents.title')} count={rows.length}>
      <div className="flex items-start gap-4">
        <nav aria-label={t('documents.foldersLabel')} className="sticky top-4 flex w-64 shrink-0 flex-col gap-0.5 rounded-lg border border-line bg-surface p-2 text-sm">
          <FolderLink href={href({ folder: null, doc: null })} active={folder == null} depth={0} name={t('documents.allFolders')} count={rows.length} open />
          {/* «Carpeta raíz» sólo distingue algo si hay documentos sin carpeta: si no, es lo mismo que «Todos». */}
          {tree.root > 0 && tree.unfiled > 0 && (
            <FolderLink href={href({ folder: ROOT_FOLDER, doc: null })} active={folder === ROOT_FOLDER} depth={0} name={t('documents.rootFolder')} count={tree.root} open={folder === ROOT_FOLDER} />
          )}
          {tree.folders.map((f) => (
            <FolderLink
              key={f.path}
              href={href({ folder: f.path, doc: null })}
              active={folder === f.path}
              depth={f.depth + 1}
              name={f.name}
              count={f.count}
              open={folder != null && inFolder(folder, f.path)}
            />
          ))}
          {tree.unfiled > 0 && (
            <FolderLink href={href({ folder: NO_FOLDER, doc: null })} active={folder === NO_FOLDER} depth={0} name={t('documents.noFolder')} count={tree.unfiled} open={false} />
          )}
        </nav>

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {crumbs.length > 0 && (
            <nav aria-label={t('documents.pathLabel')} className="flex flex-wrap items-center gap-1 text-sm text-fg-muted">
              <Link href={href({ folder: tree.unfiled > 0 ? ROOT_FOLDER : null, doc: null })} className="hover:underline">{t('documents.rootFolder')}</Link>
              {crumbs.map((c, i) => (
                <span key={i} className="flex items-center gap-1">
                  <span aria-hidden>/</span>
                  {i === crumbs.length - 1 ? (
                    <span className="text-fg">{c}</span>
                  ) : (
                    <Link href={href({ folder: crumbs.slice(0, i + 1).join('/'), doc: null })} className="hover:underline">{c}</Link>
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
            empty={{ title: t('knowledge.documentsEmpty'), hint: t('knowledge.documentsEmptyHint') }}
            selectable
            archive={{ entityType: 'document' }}
          />
        </div>

        {selected && link && <Preview doc={selected} closeHref={href({ doc: null })} project={link.project} client={link.client} />}
      </div>
    </ListPage>
  );
}

function folderLabel(path: string | null): string {
  if (path == null) return t('documents.noFolder');
  return path === '' ? t('documents.rootFolder') : path;
}

function lastSegment(path: string | null): string {
  if (path == null) return t('documents.noFolder');
  if (path === '') return t('documents.rootFolder');
  return path.split('/').pop()!;
}

function FolderLink({ href, active, depth, name, count, open }: { href: string; active: boolean; depth: number; name: string; count: number; open: boolean }) {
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

/** Vista previa lateral: **sólo metadatos**. El contenido se abre en su origen. */
function Preview({
  doc,
  closeHref,
  project,
  client,
}: {
  doc: Doc;
  closeHref: string;
  project: { id: string; name: string } | null;
  client: { id: string; name: string } | null;
}) {
  const kind = docKind(doc.mimeType);
  const Icon = KIND_ICON[kind];
  const rows: { label: string; value: ReactNode }[] = [
    { label: t('field.kind'), value: t(`documents.kind.${kind}`) },
    { label: t('documents.colFolder'), value: folderLabel(doc.folderPath) },
    { label: t('documents.colModified'), value: doc.modifiedAt ? formatDateTime(doc.modifiedAt) : null },
    { label: t('field.provider'), value: doc.externalProvider ? <SourceBadge source={doc.externalProvider} /> : null },
    { label: t('entity.project'), value: project ? <Link className="text-link hover:underline" href={`/projects/${project.id}`}>{project.name}</Link> : null },
    { label: t('entity.client'), value: client ? <Link className="text-link hover:underline" href={`/crm/clients/${client.id}`}>{client.name}</Link> : null },
  ];
  return (
    <aside aria-label={t('documents.previewLabel')} className="sticky top-4 flex w-80 shrink-0 flex-col gap-4 rounded-lg border border-line bg-surface p-4 text-sm">
      <div className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 items-start gap-2">
          <Icon className="mt-0.5 size-5 shrink-0 text-fg-subtle" aria-hidden />
          <h2 className="min-w-0 break-words font-semibold">{doc.name}</h2>
        </span>
        <Link href={closeHref} scroll={false} aria-label={t('common.close')} className="rounded p-0.5 text-fg-muted hover:bg-surface-muted">
          <X className="size-4" aria-hidden />
        </Link>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2">
        {rows.map((r) => (
          <div key={r.label} className="contents">
            <dt className="text-fg-muted">{r.label}</dt>
            <dd className="min-w-0 break-words">{r.value ?? <span className="text-fg-subtle">—</span>}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-fg-muted">{t('knowledge.documentIsReference')}</p>
      <div className="flex flex-wrap items-center gap-4">
        {doc.externalUrl && <ExternalSourceLink url={doc.externalUrl} label={t('knowledge.openInDrive')} />}
        <Link className="text-link hover:underline" href={`/knowledge/documents/${doc.id}`}>{t('documents.openDetail')}</Link>
      </div>
    </aside>
  );
}
