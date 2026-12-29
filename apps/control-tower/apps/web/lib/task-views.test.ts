import { describe, it, expect } from 'vitest';
import { TASK_BOARD_BUCKET } from '@ct/domain';
import { parseTaskView, quickAddDueDate, VIEW_BUCKETS, viewCounts } from './task-views';

describe('vistas de Tareas (plan UI/UX, fase 4)', () => {
  it('una vista desconocida, o ninguna, es Mi día', () => {
    expect(parseTaskView(undefined)).toBe('today');
    expect(parseTaskView('nope')).toBe('today');
    expect(parseTaskView('completed')).toBe('completed');
  });

  it('todos los cubos del dominio salen en alguna vista', () => {
    const shown = new Set(Object.values(VIEW_BUCKETS).flat());
    expect(TASK_BOARD_BUCKET.filter((b) => !shown.has(b))).toEqual([]);
  });

  it('cada pestaña cuenta lo que enseña', () => {
    const c = viewCounts(
      { OVERDUE: 2, TODAY: 1, BLOCKED: 1, THIS_WEEK: 3, NO_DATE: 4 },
      { active: 11, completed: 5 },
    );
    expect(c).toEqual({
      today: 4,
      week: 4,
      upcoming: 0,
      overdue: 2,
      nodate: 4,
      byproject: 11,
      completed: 5,
    });
  });

  it('la entrada rápida pone hoy sólo en Mi día', () => {
    expect(quickAddDueDate('today', '2026-12-29')).toBe('2026-12-29');
    expect(quickAddDueDate('nodate', '2026-12-29')).toBeNull();
  });
});
