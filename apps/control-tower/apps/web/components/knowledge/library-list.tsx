import { KNOWLEDGE_TYPE } from '@ct/domain';
import { CellSelect } from '@/components/ui/cell-select';
import { RecordTable } from '@/components/ui/record-table';
import { type Column } from '@/components/ui/entity-table';
import { KnowledgeItemStatusControl } from '@/components/knowledge/forms';
import { enumLabel } from '@/lib/labels';
import { t } from '@/lib/i18n';

export interface LibraryRow {
  id: string;
  title: string;
  knowledgeType: string;
  sector: string | null;
  status: string;
  sourceType: string;
  /** URL de la página espejo en Notion (de `external_identities`), si el ítem está sincronizado. */
  notionUrl?: string | null;
}

/**
 * Biblioteca de conocimiento.
 *
 * **Sólo la lista** (owner 2026-12-30): el contenido se lee en Notion, así que el título abre la página de Notion y no
 * hay panel lateral; tampoco barra de buscar/filtrar/agrupar/vistas (ninguna columna declara `value`). Lo único que
 * se cambia aquí es el **tipo**, el **sector** y el **estado**, con desplegables en la propia fila.
 *
 * `lockedType` = la lista ya viene acotada a un tipo desde el servidor (**Negocio › Procesos**): ahí la columna de
 * tipo no se muestra, porque tendría un único valor. `sectors` = las opciones del desplegable de sector.
 */
export function LibraryList({
  items,
  sectors,
  lockedType = false,
}: {
  items: LibraryRow[];
  sectors: readonly string[];
  lockedType?: boolean;
}) {
  const endpoint = (r: LibraryRow) => `/api/v1/knowledge-items/${r.id}`;
  const sectorOptions = [...new Set(sectors)].sort((a, b) => a.localeCompare(b)).map((s) => ({ value: s, label: s }));
  const typeOptions = KNOWLEDGE_TYPE.map((k) => ({ value: k, label: enumLabel(k) }));
  const columns: Column<LibraryRow>[] = [
    {
      header: t('entity.knowledge_item'),
      cell: (r) =>
        r.notionUrl ? (
          <a
            href={r.notionUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium underline-offset-2 hover:underline"
          >
            {r.title}
          </a>
        ) : (
          <span className="font-medium">{r.title}</span>
        ),
    },
    ...(lockedType
      ? []
      : [
          {
            header: t('field.kind'),
            cell: (r: LibraryRow) => (
              <CellSelect endpoint={endpoint(r)} field="knowledgeType" value={r.knowledgeType} options={typeOptions} label={t('field.kind')} emptyLabel={null} />
            ),
          },
        ]),
    {
      header: t('field.sector'),
      cell: (r) => (
        <CellSelect endpoint={endpoint(r)} field="sector" value={r.sector} options={sectorOptions} label={t('field.sector')} />
      ),
    },
    { header: t('field.status'), cell: (r) => <KnowledgeItemStatusControl id={r.id} current={r.status} /> },
  ];

  return (
    <RecordTable
      columns={columns}
      rows={items}
      getKey={(r) => r.id}
      empty={{ title: t('knowledge.libraryEmpty') }}
      selectable
      archive={{ entityType: 'knowledge_item' }}
    />
  );
}
