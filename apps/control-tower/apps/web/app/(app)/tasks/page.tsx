import type { ReactNode } from 'react';
import Link from 'next/link';
import { getDb } from '@ct/db';
import { listActiveTasks, listOverdueTasks, listCompletedTasks, getOrganization, listIdentitiesByInternalType } from '@ct/application';
import { taskBoardBucket, priorityRank, type TaskBoardBucket, type TaskStatus } from '@ct/domain';
import { TASK_VIEWS, VIEW_BUCKETS, parseTaskView, quickAddDueDate, viewCounts, type TaskView } from '@/lib/task-views';
import { TaskQuickAdd } from '@/components/tasks/quick-add';
import { getCurrentContext } from '@/lib/auth-context';
import { EmptyState } from '@/components/ui/empty-state';
import { SourceBadge } from '@/components/ui/source-badge';
import { StatusBadge } from '@/components/ui/status-badge';
import { TaskStatusControl, TaskDueDateControl } from '@/components/projects/forms';
import { RecordLink } from '@/components/ui/record-link';
import { NewRecordButton } from '@/components/ui/new-record-button';
import { type Column } from '@/components/ui/entity-table';
import { RecordTable } from '@/components/ui/record-table';
import { ListPage } from '@/components/ui/list-page';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { enumLabel } from '@/lib/labels';
import { t, type MessageKey } from '@/lib/i18n';
import { formatDate } from '@/lib/i18n/format';

export const dynamic = 'force-dynamic';

/** Hoy en la zona horaria de la organización (o UTC). Devuelve 'YYYY-MM-DD'. */
function todayInTz(tz?: string | null): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Título y tono de cada cubo de fecha. OVERDUE va en su caja roja, desde `listOverdueTasks` (incluye subtareas). */
const BUCKET_LABEL: Record<TaskBoardBucket, { label: string; tone: string }> = {
  OVERDUE: { label: t('common.overdue'), tone: 'text-danger' },
  TODAY: { label: t('common.today'), tone: 'text-fg' },
  THIS_WEEK: { label: t('common.thisWeek'), tone: 'text-fg' },
  UPCOMING: { label: t('common.upcoming'), tone: 'text-fg-muted' },
  BLOCKED: { label: t('common.blocked'), tone: 'text-warning' },
  NO_DATE: { label: t('common.noDate'), tone: 'text-fg-muted' },
};

type Task = Awaited<ReturnType<typeof listActiveTasks>>[number];
type OverdueTask = Awaited<ReturnType<typeof listOverdueTasks>>[number];
type DoneTask = Awaited<ReturnType<typeof listCompletedTasks>>[number];

function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return '—';
  return formatDate(d);
}

/**
 * Celda de asociación: Proyecto (link) · Oportunidad (link) · Personal · Sin proyecto, con sufijo «· subtarea»
 * cuando la tarea es hija de otra. Acepta también las tareas de la sección Vencidas (subtareas/oportunidad).
 */
function assocCell(task: {
  projectId: string | null;
  projectName?: string | null;
  personal?: boolean;
  opportunityId?: string | null;
  opportunityName?: string | null;
  parentTaskId?: string | null;
}) {
  const sub = task.parentTaskId ? <span className="text-xs text-fg-subtle">{t('tasks.subtaskSuffix')}</span> : null;
  if (task.projectId) {
    return <span className="text-xs"><Link className="underline underline-offset-2" href={`/projects/${task.projectId}`}>{task.projectName ?? t('entity.project')}</Link>{sub}</span>;
  }
  if (task.opportunityId) {
    return <span className="text-xs"><Link className="underline underline-offset-2" href={`/crm/opportunities/${task.opportunityId}`}>{task.opportunityName ?? t('entity.opportunity')}</Link>{sub}</span>;
  }
  if (task.personal) return <span className="text-xs text-fg-muted">{t('projects.personal')}{sub}</span>;
  return <span className="text-xs text-fg-subtle">{t('tasks.noProject')}{sub}</span>;
}

/**
 * Cáscara de la vista de Tareas: el `ListPage` común con las dos pestañas (Activas/Completadas) y, en el
 * hueco de la derecha, el contador y la zona horaria — dato que importa aquí porque «hoy» y «vencida» se
 * calculan en la zona de la organización, no en la del navegador.
 *
 * Las dos vistas (buckets por fecha y lista de completadas) comparten esta cáscara y sólo cambian `children`.
 */
function TasksLayout({
  view,
  counts,
  timezone,
  quickAdd,
  children,
}: {
  view: TaskView;
  counts: Record<TaskView, number>;
  timezone?: string | null;
  quickAdd?: ReactNode;
  children: ReactNode;
}) {
  return (
    <ListPage
      title={t('tasks.allTitle')}
      subtitle={
        <span className="text-sm text-fg-muted">
          {t('tasks.timezoneLabel')} {timezone ?? 'UTC'}
        </span>
      }
      action={<NewRecordButton entity="task" />}
      filters={
        <div className="flex flex-col gap-4">
          {/* Vistas (fase 4 del plan UI/UX): cortes de las mismas tareas. «Mi día» es la de por defecto. */}
          <FilterTabs
            activeKey={view}
            tabs={TASK_VIEWS.map((v) => ({
              key: v,
              label: t(`tasks.view.${v}` as MessageKey),
              href: v === 'today' ? '/tasks' : `/tasks?view=${v}`,
              count: counts[v],
            }))}
          />
          {quickAdd}
        </div>
      }
    >
      {children}
    </ListPage>
  );
}

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const ctx = await getCurrentContext();
  if (!ctx?.org) return <p className="text-warning">{t('common.noOrg')}</p>;
  const db = getDb();
  const view = parseTaskView((await searchParams).view);
  const [org, identities] = await Promise.all([
    getOrganization(db, ctx.org),
    listIdentitiesByInternalType(db, ctx.org, 'task'),
  ]);
  const providerByTask = new Map(identities.map((i) => [i.internalId, i.provider]));
  const today = todayInTz(org.settings.timezone);
  const weekEnd = addDays(today, 7);
  // Board = tareas de nivel superior (proyecto/personales). Vencidas = TODAS las vencidas, incluidas subtareas
  // y tareas de oportunidad (igual que Home), porque hay que reprogramarlas exista donde exista. Las completadas se
  // cargan siempre: su número va en la pestaña.
  const [rows, overdue, done] = await Promise.all([
    listActiveTasks(db, ctx.org),
    listOverdueTasks(db, ctx.org, today),
    listCompletedTasks(db, ctx.org),
  ]);
  const byPriorityThenDate = (a: { priority: string; dueDate: string | null }, b: { priority: string; dueDate: string | null }) =>
    priorityRank(b.priority) - priorityRank(a.priority) || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');
  overdue.sort(byPriorityThenDate);

  const grouped = new Map<TaskBoardBucket, Task[]>();
  for (const task of rows) {
    const bucket = taskBoardBucket(task.status as TaskStatus, task.dueDate, today, weekEnd);
    // Las vencidas se pintan desde `overdue`; aquí evitamos duplicar las de nivel superior.
    if (bucket === 'OVERDUE') continue;
    grouped.set(bucket, [...(grouped.get(bucket) ?? []), task]);
  }
  for (const arr of grouped.values()) arr.sort(byPriorityThenDate);

  const counts = viewCounts(
    {
      OVERDUE: overdue.length,
      ...Object.fromEntries([...grouped.entries()].map(([k, v]) => [k, v.length])),
    },
    { active: rows.length, completed: done.length },
  );
  const due = quickAddDueDate(view, today);
  const layout = (children: ReactNode) => (
    <TasksLayout
      view={view}
      counts={counts}
      timezone={org.settings.timezone}
      quickAdd={view === 'completed' ? undefined : <TaskQuickAdd dueDate={due} />}
    >
      {children}
    </TasksLayout>
  );

  // --- Completadas (hechas + canceladas), lista única ordenada por recencia de cierre ---
  if (view === 'completed') {
    const cols: Column<DoneTask>[] = [
      { header: t('entity.task'), cell: (task) => <RecordLink entity="task" id={task.id} className="font-medium underline-offset-2 hover:underline">{task.title}</RecordLink> },
      {
        header: t('entity.project'),
        className: 'w-44',
        cell: (task) => assocCell(task),
      },
      { header: t('field.priority'), className: 'w-24', value: (task) => enumLabel(task.priority), facet: true, cell: (task) => <span className="text-xs text-fg-muted">{enumLabel(task.priority)}</span> },
      { header: t('field.sourceType'), className: 'w-28 whitespace-nowrap', value: (task) => providerByTask.get(task.id) ?? 'NATIVE', facet: true, cell: (task) => <SourceBadge source={providerByTask.get(task.id) ?? 'NATIVE'} /> },
      { header: t('field.status'), className: 'w-36 whitespace-nowrap', value: (task) => enumLabel(task.status), facet: true, cell: (task) => <StatusBadge status={task.status} /> },
      { header: t('common.completed'), className: 'w-32', value: (task) => task.completedAt, cell: (task) => <span className="text-xs text-fg-muted">{fmtDate(task.completedAt)}</span> },
    ];
    return layout(
      <>
        <RecordTable
          columns={cols}
          rows={done}
          getKey={(task) => task.id}
          empty={{
            title: t('tasks.completedEmpty'),
            hint: t('tasks.completedEmptyHint'),
          }}
          selectable
          archive={{ entityType: 'task' }}
          remove={{ entityType: 'task' }}
          fixedLayout
        />
        {done.length > 0 && (
          <p className="text-xs text-fg-subtle">
            {t('tasks.retentionNoticeBefore')}{' '}
            <Link className="underline" href="/settings">
              {t('nav.settings')}
            </Link>
            {t('tasks.retentionNoticeAfter')}
          </p>
        )}
      </>,
    );
  }

  // Columnas compartidas por todos los cubos. Con `fixedLayout` + anchos fijos, TODAS las tablas apiladas
  // (Vencidas/Hoy/Esta semana/…) usan exactamente las mismas anchuras → columnas alineadas entre secciones.
  const columns: Column<Task>[] = [
    {
      header: t('entity.task'),
      cell: (task) => (
        <RecordLink entity="task" id={task.id} className="font-medium underline-offset-2 hover:underline">{task.title}</RecordLink>
      ),
    },
    {
      header: t('entity.project'),
      className: 'w-44',
      value: (task) => task.projectName ?? (task.personal ? t('projects.personal') : null),
      // En «Por colaboración» es la columna por la que se agrupa; agrupar sólo se ofrece sobre facetas.
      facet: view === 'byproject',
      cell: (task) => assocCell(task),
    },
    { header: t('field.priority'), className: 'w-24', value: (task) => enumLabel(task.priority), facet: true, cell: (task) => <span className="text-xs text-fg-muted">{enumLabel(task.priority)}</span> },
    { header: t('field.sourceType'), className: 'w-28 whitespace-nowrap', value: (task) => providerByTask.get(task.id) ?? 'NATIVE', facet: true, cell: (task) => <SourceBadge source={providerByTask.get(task.id) ?? 'NATIVE'} /> },
    { header: t('field.status'), className: 'w-40 whitespace-nowrap', value: (task) => enumLabel(task.status), facet: true, cell: (task) => <TaskStatusControl id={task.id} current={task.status} /> },
    { header: t('field.dueDate'), className: 'w-40', value: (task) => task.dueDate, cell: (task) => <TaskDueDateControl id={task.id} current={task.dueDate} /> },
  ];

  // --- Por colaboración: todas las activas en una tabla, agrupadas por su colaboración ---
  if (view === 'byproject') {
    const all = [...rows].sort(byPriorityThenDate);
    return layout(
      <RecordTable
        columns={columns}
        rows={all}
        getKey={(task) => task.id}
        empty={{ title: t('tasks.viewEmpty.byproject') }}
        selectable
        archive={{ entityType: 'task' }}
        remove={{ entityType: 'task' }}
        fixedLayout
        defaultGroup={t('entity.project')}
      />,
    );
  }

  // Columnas de la sección "Vencidas": mismos anchos que `columns` (alineación con `fixedLayout`), pero sobre
  // `OverdueTask` (incluye subtareas y tareas de oportunidad, que `assocCell` etiqueta con su origen).
  const overdueColumns: Column<OverdueTask>[] = [
    {
      header: t('entity.task'),
      cell: (task) => (
        <RecordLink entity="task" id={task.id} className="font-medium underline-offset-2 hover:underline">{task.title}</RecordLink>
      ),
    },
    { header: t('entity.project'), className: 'w-44', value: (task) => task.projectName ?? task.opportunityName ?? null, facet: true, cell: (task) => assocCell(task) },
    { header: t('field.priority'), className: 'w-24', value: (task) => enumLabel(task.priority), facet: true, cell: (task) => <span className="text-xs text-fg-muted">{enumLabel(task.priority)}</span> },
    { header: t('field.sourceType'), className: 'w-28 whitespace-nowrap', value: (task) => providerByTask.get(task.id) ?? 'NATIVE', facet: true, cell: (task) => <SourceBadge source={providerByTask.get(task.id) ?? 'NATIVE'} /> },
    { header: t('field.status'), className: 'w-40 whitespace-nowrap', value: (task) => enumLabel(task.status), facet: true, cell: (task) => <TaskStatusControl id={task.id} current={task.status} /> },
    { header: t('field.dueDate'), className: 'w-40', value: (task) => task.dueDate, cell: (task) => <TaskDueDateControl id={task.id} current={task.dueDate} /> },
  ];

  // --- Vistas por cubos (Mi día, Semana, Próximas, Vencidas, Sin fecha) ---
  const buckets = VIEW_BUCKETS[view];
  if (counts[view] === 0) {
    return layout(<EmptyState title={t(`tasks.viewEmpty.${view}` as MessageKey)} />);
  }
  return layout(
    <>
      {buckets.map((key) => {
        if (key === 'OVERDUE') {
          if (overdue.length === 0) return null;
          // Vencidas: TODAS las activas con fecha pasada (incl. subtareas y tareas de oportunidad), en caja roja.
          return (
            <section key={key} className="flex flex-col gap-2 rounded-lg border border-danger-border bg-danger-soft p-3">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                {/* Sobre el fondo rojo suave, el par de tokens pensado para él (con `text-danger`/`fg-subtle` no
                    llegaba a 4,5:1). */}
                <h2 className="text-block font-semibold text-danger-soft-fg">{BUCKET_LABEL.OVERDUE.label}</h2>
                <span className="text-xs text-danger-soft-fg">({overdue.length})</span>
                <span className="text-xs text-danger-soft-fg">{t('tasks.blockedHint')}</span>
              </div>
              <RecordTable
                columns={overdueColumns}
                rows={overdue}
                getKey={(task) => task.id}
                selectable
                archive={{ entityType: 'task' }}
                remove={{ entityType: 'task' }}
                fixedLayout
              />
            </section>
          );
        }
        const items = grouped.get(key) ?? [];
        if (items.length === 0) return null;
        return (
          <section key={key} className="flex flex-col gap-2">
            <div className="flex items-baseline gap-2">
              <h2 className={`text-block font-semibold ${BUCKET_LABEL[key].tone}`}>{BUCKET_LABEL[key].label}</h2>
              <span className="text-xs text-fg-subtle">({items.length})</span>
            </div>
            <RecordTable
              columns={columns}
              rows={items}
              getKey={(task) => task.id}
              selectable
              archive={{ entityType: 'task' }}
              remove={{ entityType: 'task' }}
              fixedLayout
            />
          </section>
        );
      })}
    </>,
  );
}
