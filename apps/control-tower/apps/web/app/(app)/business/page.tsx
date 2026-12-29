import Link from 'next/link';
import { getDb } from '@ct/db';
import { priorityRank } from '@ct/domain';
import { getBusinessOverview, getOrganization, listGoals, listProjects, listServices, listStrategicAreas } from '@ct/application';
import { getCurrentContext } from '@/lib/auth-context';
import { RecordLink } from '@/components/ui/record-link';
import { NewRecordButton } from '@/components/ui/new-record-button';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState } from '@/components/ui/empty-state';
import { enumLabel } from '@/lib/labels';
import { t, tPlural } from '@/lib/i18n';
import { formatDate } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

/** Estados de una colaboración «viva» (los mismos que Inicio y Clientes › Operativa). */
const LIVE_PROJECT = ['ACTIVE', 'BLOCKED', 'WAITING', 'REVIEW'];

/**
 * **Negocio como tablero estratégico** (plan UI/UX, fase 6). Antes eran cinco tarjetas con un número cada una, que
 * sólo servían para entrar en otra página. Ahora se ven los **objetivos** (por área estratégica, los urgentes y con
 * fecha más cercana primero) y los **servicios** con cuántas colaboraciones vivas tiene cada uno —qué vendes y qué
 * está en marcha—; áreas, capacidades y procesos quedan como accesos con su número.
 */
export default async function BusinessOverviewPage() {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const db = getDb();
  const [overview, areas, goals, services, projects, org] = await Promise.all([
    getBusinessOverview(db, ctx.org),
    listStrategicAreas(db, ctx.org),
    listGoals(db, ctx.org),
    listServices(db, ctx.org),
    listProjects(db, ctx.org),
    getOrganization(db, ctx.org),
  ]);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: org.settings.timezone || 'UTC' }).format(new Date());
  const day = (d: Date | string | null) => (d ? new Date(d).toISOString().slice(0, 10) : null);

  const openGoals = goals
    .filter((g) => !g.archivedAt && !g.completedAt)
    .sort(
      (a, b) =>
        priorityRank(b.priority) - priorityRank(a.priority) ||
        (day(a.targetDate) ?? '9999').localeCompare(day(b.targetDate) ?? '9999'),
    );
  const doneGoals = goals.filter((g) => !g.archivedAt && g.completedAt).length;
  // Por área, en el orden de las áreas; los objetivos sin área, al final.
  const areaName = new Map(areas.map((a) => [a.id, a.name]));
  const groups = [...new Set(openGoals.map((g) => g.strategicAreaId ?? ''))]
    .sort((a, b) => (a === '' ? 1 : b === '' ? -1 : (areaName.get(a) ?? '').localeCompare(areaName.get(b) ?? '')))
    .map((id) => ({ id, name: id ? (areaName.get(id) ?? '—') : t('business.noArea'), goals: openGoals.filter((g) => (g.strategicAreaId ?? '') === id) }));

  const liveByService = new Map<string, number>();
  for (const p of projects) if (p.serviceId && LIVE_PROJECT.includes(p.status)) liveByService.set(p.serviceId, (liveByService.get(p.serviceId) ?? 0) + 1);
  const liveServices = services.filter((s) => !s.archivedAt && s.status !== 'RETIRED');

  const shortcuts = [
    { label: t('business.areasTitle'), href: '/business/strategic-areas', n: overview.strategicAreas },
    { label: t('business.capabilitiesTitle'), href: '/business/capabilities', n: overview.capabilities },
    { label: t('business.processesTitle'), href: '/business/processes', n: overview.processes },
  ];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-title font-semibold tracking-tight">{t('nav.business')}</h1>
        <ul className="flex flex-wrap gap-2 text-sm">
          {shortcuts.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 hover:bg-surface-muted">
                {s.label} <span className="tabular-nums text-fg-subtle">{s.n}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
          <h2 className="text-lg font-semibold">
            {t('business.goalsTitle')}
            {doneGoals > 0 && <span className="ml-2 text-sm font-normal text-fg-muted">{tPlural('business.goalsDone', doneGoals)}</span>}
          </h2>
          <span className="flex items-center gap-4">
            <Link className="text-sm text-link underline-offset-2 hover:underline" href="/business/goals">
              {t('business.seeAll')}
            </Link>
            <NewRecordButton entity="goal" />
          </span>
        </div>
        {openGoals.length === 0 ? (
          <EmptyState title={t('business.goalsBoardEmpty')} hint={t('common.createFirstHint')} />
        ) : (
          groups.map((g) => (
            <div key={g.id || 'none'} className="flex flex-col gap-2">
              <h3 className="text-block font-semibold">
                {g.id ? (
                  <RecordLink entity="strategic_area" id={g.id} className="hover:underline">{g.name}</RecordLink>
                ) : (
                  <span className="text-fg-muted">{g.name}</span>
                )}
              </h3>
              <ul className="grid gap-2 md:grid-cols-2">
                {g.goals.map((goal) => {
                  const target = day(goal.targetDate);
                  const late = target != null && target < today;
                  return (
                    <li key={goal.id} className="flex items-start justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm">
                      <RecordLink entity="goal" id={goal.id} className="min-w-0 font-medium hover:underline">
                        {goal.name}
                      </RecordLink>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className={`text-xs ${goal.priority === 'HIGH' || goal.priority === 'URGENT' ? 'font-medium text-warning' : 'text-fg-muted'}`}>
                          {enumLabel(goal.priority)}
                        </span>
                        {target && <span className={`text-xs tabular-nums ${late ? 'font-medium text-danger' : 'text-fg-subtle'}`}>{formatDate(target)}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
          <h2 className="text-lg font-semibold">{t('business.servicesTitle')}</h2>
          <span className="flex items-center gap-4">
            <Link className="text-sm text-link underline-offset-2 hover:underline" href="/business/services">
              {t('business.seeAll')}
            </Link>
            <NewRecordButton entity="service" />
          </span>
        </div>
        {liveServices.length === 0 ? (
          <EmptyState title={t('business.servicesEmpty')} hint={t('common.createFirstHint')} />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {liveServices.map((s) => {
              const n = liveByService.get(s.id) ?? 0;
              return (
                <li key={s.id} className="flex flex-col gap-2 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm">
                  <span className="flex items-start justify-between gap-2">
                    <Link href={`/business/services/${s.id}`} className="min-w-0 font-medium hover:underline">
                      {s.name}
                    </Link>
                    <StatusBadge status={s.status} />
                  </span>
                  <span className="text-xs text-fg-muted">{s.serviceType ? enumLabel(s.serviceType) : t('business.noType')}</span>
                  <span className={`text-xs ${n > 0 ? 'text-fg' : 'text-fg-subtle'}`}>{n > 0 ? tPlural('business.liveCollabs', n) : t('business.noLiveCollabs')}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
