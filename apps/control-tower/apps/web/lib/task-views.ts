import type { TaskBoardBucket } from '@ct/domain';

/**
 * Vistas de la sección **Tareas** (plan UI/UX, fase 4). Cada una es un corte de las mismas tareas activas por su
 * cubo de fecha (`taskBoardBucket`, en la zona de la organización), salvo Completadas, que es otra consulta.
 *
 * - **Mi día** (por defecto): lo vencido, lo de hoy y lo bloqueado — lo que hay que mirar hoy.
 * - **Semana**: hoy y los próximos 7 días. **Próximas**: más allá. **Vencidas** y **Sin fecha**, solas.
 * - **Por colaboración**: todas las activas en una tabla agrupada por su colaboración.
 *
 * Una tarea **bloqueada** sale en su cubo `BLOCKED` aunque tenga fecha de esta semana (así lo decide el dominio):
 * por eso está en Mi día, donde se ve que algo la frena, y en Por colaboración.
 */
export const TASK_VIEWS = [
  'today',
  'week',
  'upcoming',
  'overdue',
  'nodate',
  'byproject',
  'completed',
] as const;
export type TaskView = (typeof TASK_VIEWS)[number];

export function parseTaskView(v: string | undefined): TaskView {
  return (TASK_VIEWS as readonly string[]).includes(v ?? '') ? (v as TaskView) : 'today';
}

/** Cubos que pinta cada vista, en orden. `byproject` y `completed` no van por cubos. */
export const VIEW_BUCKETS: Record<
  Exclude<TaskView, 'byproject' | 'completed'>,
  TaskBoardBucket[]
> = {
  today: ['OVERDUE', 'TODAY', 'BLOCKED'],
  week: ['TODAY', 'THIS_WEEK'],
  upcoming: ['UPCOMING'],
  overdue: ['OVERDUE'],
  nodate: ['NO_DATE'],
};

/** Cuántas tareas enseña cada vista, para el número de su pestaña. */
export function viewCounts(
  byBucket: Partial<Record<TaskBoardBucket, number>>,
  totals: { active: number; completed: number },
): Record<TaskView, number> {
  const sum = (b: TaskBoardBucket[]) => b.reduce((n, k) => n + (byBucket[k] ?? 0), 0);
  return {
    today: sum(VIEW_BUCKETS.today),
    week: sum(VIEW_BUCKETS.week),
    upcoming: sum(VIEW_BUCKETS.upcoming),
    overdue: sum(VIEW_BUCKETS.overdue),
    nodate: sum(VIEW_BUCKETS.nodate),
    byproject: totals.active,
    completed: totals.completed,
  };
}

/** Fecha con la que nace una tarea de la entrada rápida: la de hoy en Mi día; en el resto, sin fecha. */
export function quickAddDueDate(view: TaskView, today: string): string | null {
  return view === 'today' ? today : null;
}
