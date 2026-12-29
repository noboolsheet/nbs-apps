import { getDb } from '@ct/db';
import { LIST_LIMIT, listServices } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { type Column } from '@/components/ui/entity-table';
import { RecordTable } from '@/components/ui/record-table';
import { StatusBadge } from '@/components/ui/status-badge';
import { ListPage } from '@/components/ui/list-page';
import { NewRecordButton } from '@/components/ui/new-record-button';
import { RecordLink } from '@/components/ui/record-link';
import { t } from '@/lib/i18n';
import { enumLabel } from '@/lib/labels';

export const dynamic = 'force-dynamic';

type Service = Awaited<ReturnType<typeof listServices>>[number];

export default async function ServicesPage() {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const rows = await listServices(getDb(), ctx.org, LIST_LIMIT);

  const columns: Column<Service>[] = [
    {
      header: t('field.name'),
      value: (r) => r.name,
      cell: (r) => (
        <RecordLink entity="service" id={r.id} className="font-medium underline-offset-2 hover:underline">
          {r.name}
        </RecordLink>
      ),
    },
    { header: t('field.status'), value: (r) => enumLabel(r.status), facet: true, cell: (r) => <StatusBadge status={r.status} /> },
    // Tipo (M53): cuatro valores fijos, traducidos. El `slug` ya no sale (fase 6 del plan UI/UX): es un identificador
    // interno que no ayudaba a nada en la lista.
    {
      header: t('field.kind'),
      value: (r) => (r.serviceType ? enumLabel(r.serviceType) : null),
      facet: true,
      cell: (r) => (r.serviceType ? enumLabel(r.serviceType) : '—'),
    },
  ];

  return (
    <ListPage
      title={t('business.servicesTitle')}
      count={rows.length}
      action={<NewRecordButton entity="service" />}
    >
      <RecordTable
        columns={columns}
        rows={rows}
        truncatedAt={LIST_LIMIT}
        getKey={(r) => r.id}
        empty={{ title: t('business.servicesEmpty'), hint: t('common.createFirstHint') }}
        selectable
        archive={{ entityType: 'service' }}
      />
    </ListPage>
  );
}
