import { getDb } from '@ct/db';
import { listContacts, listClients, listIdentitiesByInternalType , LIST_LIMIT } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { type Column } from '@/components/ui/entity-table';
import { RecordTable } from '@/components/ui/record-table';
import { SourceBadge } from '@/components/ui/source-badge';
import { ListPage } from '@/components/ui/list-page';
import { RecordLink } from '@/components/ui/record-link';
import { Avatar } from '@/components/ui/avatar';
import { t } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

type Contact = Awaited<ReturnType<typeof listContacts>>[number];

export default async function ContactsPage() {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const db = getDb();
  const [rows, clients, identities] = await Promise.all([
    listContacts(db, ctx.org, LIST_LIMIT),
    listClients(db, ctx.org),
    listIdentitiesByInternalType(db, ctx.org, 'contact'),
  ]);
  const clientById = new Map(clients.map((c) => [c.id, c.name]));
  const providerByContact = new Map(identities.map((i) => [i.internalId, i.provider]));

  const columns: Column<Contact>[] = [
    {
      header: t('field.name'),
      value: (r) => [r.firstName, r.lastName].filter(Boolean).join(' '),
      // Fase 6 del plan UI/UX: avatar con iniciales (color estable por nombre) y el cargo debajo, para reconocer a
      // la persona de un vistazo. El avatar es decorativo: el nombre ya está escrito al lado.
      cell: (r) => {
        const full = [r.firstName, r.lastName].filter(Boolean).join(' ');
        return (
          <span className="flex items-center gap-2.5">
            <span aria-hidden>
              <Avatar name={full || '?'} size="sm" />
            </span>
            <span className="min-w-0">
              <RecordLink entity="contact" id={r.id} className="block truncate font-medium underline-offset-2 hover:underline">
                {full || t('common.unnamed')}
              </RecordLink>
              {r.jobTitle && <span className="block truncate text-xs text-fg-muted">{r.jobTitle}</span>}
            </span>
          </span>
        );
      },
    },
    { header: t('entity.client'), value: (r) => (r.clientId ? (clientById.get(r.clientId) ?? null) : null), facet: true, cell: (r) => (r.clientId ? (clientById.get(r.clientId) ?? '—') : '—') },
    {
      header: t('field.email'),
      value: (r) => r.email,
      cell: (r) => (r.email ? <a className="underline-offset-2 hover:underline" href={`mailto:${r.email}`}>{r.email}</a> : '—'),
    },
    { header: t('field.phone'), value: (r) => r.phone, cell: (r) => r.phone ?? '—' },
    { header: t('field.sourceType'), value: (r) => providerByContact.get(r.id) ?? 'NATIVE', facet: true, cell: (r) => <SourceBadge source={providerByContact.get(r.id) ?? 'NATIVE'} /> },
  ];

  return (
    <ListPage
      title={t('crm.contactsTitle')}
      count={rows.length}
      // Sin botón de «Nuevo»: los contactos nacen en Twenty (ADR-009). Un contacto creado aquí no existiría en
      // el CRM, que es su dueño.
    >
      {/* Sin «Archivar»: igual que los clientes, los contactos son de Twenty (ADR-009/ADR-010). */}
      <RecordTable
        columns={columns}
        rows={rows}
        getKey={(r) => r.id}
        truncatedAt={LIST_LIMIT}
        empty={{ title: t('crm.contactsEmpty'), hint: t('common.createFirstHint') }}
      />
    </ListPage>
  );
}
