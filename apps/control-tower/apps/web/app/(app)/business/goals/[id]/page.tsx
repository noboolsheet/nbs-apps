import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@ct/db';
import { getGoal, listServices } from '@ct/application';
import { LIFECYCLE_STATUS, PRIORITY } from '@ct/domain';
import { isAppError } from '@ct/shared';
import { getCurrentContext } from '@/lib/auth-context';
import { DescriptionList } from '@/components/ui/description-list';
import { InlineEditSection } from '@/components/ui/inline-edit';
import { t } from '@/lib/i18n';
import { formatDate, formatDateTime } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

export default async function GoalDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;

  let goal: Awaited<ReturnType<typeof getGoal>>;
  try {
    goal = await getGoal(getDb(), ctx.org, id);
  } catch (e) {
    if (isAppError(e) && e.kind === 'NOT_FOUND') notFound();
    throw e;
  }
  const services = await listServices(getDb(), ctx.org);
  const service = goal.serviceId ? services.find((sv) => sv.id === goal.serviceId) : null;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-title font-semibold tracking-tight">{goal.name}</h1>
      </div>

      <InlineEditSection
        title={t('entity.goal')}
        endpoint={`/api/v1/goals/${goal.id}`}
        fields={[
          { name: 'name', label: t('field.name'), type: 'text', value: goal.name },
          { name: 'description', label: t('field.description'), type: 'textarea', value: goal.description },
          { name: 'status', label: t('field.status'), type: 'select', options: LIFECYCLE_STATUS, value: goal.status },
          { name: 'priority', label: t('field.priority'), type: 'select', options: PRIORITY, value: goal.priority },
          {
            name: 'serviceId',
            label: t('entity.service'),
            type: 'select',
            options: services.map((sv) => ({ value: sv.id, label: sv.name })),
            value: goal.serviceId,
            display: service?.name ?? null,
          },
          {
            name: 'targetDate',
            label: t('field.targetDateGoal'),
            type: 'date',
            value: goal.targetDate ? new Date(goal.targetDate).toISOString().slice(0, 10) : null,
            display: goal.targetDate ? formatDate(goal.targetDate) : null,
          },
        ]}
      />

      <section className="flex flex-col gap-2">
        <DescriptionList
          items={[
            {
              label: t('entity.service'),
              value: goal.serviceId ? (
                <Link className="underline underline-offset-2" href={`/business/services/${goal.serviceId}`}>
                  {service?.name ?? goal.serviceId.slice(0, 8) + '…'}
                </Link>
              ) : null,
            },
            { label: t('meta.sourceOfTruth'), value: t('business.goalNativeSource') },
            { label: t('meta.createdAt'), value: formatDateTime(goal.createdAt) },
          ]}
        />
      </section>
    </div>
  );
}
