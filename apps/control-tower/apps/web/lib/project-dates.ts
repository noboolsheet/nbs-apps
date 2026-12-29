/**
 * Pestaña «Calendario» de la ficha de colaboración (plan UI/UX, fase 5): todo lo que tiene fecha en ESTA
 * colaboración, en una lista. Es una proyección, como el Calendario general, pero acotada: inicio y fecha objetivo,
 * próxima acción, tareas, vencimientos de sus facturas y fin de su contrato. Puro, para poder probarlo.
 */
export type ProjectDateKind = 'start' | 'target' | 'next_action' | 'task' | 'invoice_due' | 'contract_end';

export interface ProjectDate {
  kind: ProjectDateKind;
  id: string;
  date: string;
  title: string | null;
  /** Hecho / cobrado: se enseña tachado, sin esconderlo. */
  done: boolean;
  /** Ya pasó y sigue pendiente. */
  late: boolean;
}

const DONE_TASK = ['DONE', 'CANCELLED'];

export function projectDates(input: {
  project: { id: string; name: string; startDate: string | null; targetDate: string | null; nextAction: string | null; nextActionDate: string | null };
  tasks: { id: string; title: string; dueDate: string | null; status: string }[];
  invoices: { id: string; number: string; dueDate: string | null; status: string; outstanding: number }[];
  contract: { id: string; title: string; endDate?: string | null; status: string } | null;
  today: string;
}): { upcoming: ProjectDate[]; past: ProjectDate[] } {
  const { project, tasks, invoices, contract, today } = input;
  const all: Omit<ProjectDate, 'late'>[] = [];
  if (project.startDate) all.push({ kind: 'start', id: project.id, date: project.startDate, title: null, done: false });
  if (project.targetDate) all.push({ kind: 'target', id: project.id, date: project.targetDate, title: null, done: false });
  if (project.nextActionDate)
    all.push({ kind: 'next_action', id: project.id, date: project.nextActionDate, title: project.nextAction, done: false });
  for (const tk of tasks)
    if (tk.dueDate) all.push({ kind: 'task', id: tk.id, date: tk.dueDate, title: tk.title, done: DONE_TASK.includes(tk.status) });
  for (const inv of invoices)
    if (inv.dueDate && inv.status !== 'CANCELLED')
      all.push({ kind: 'invoice_due', id: inv.id, date: inv.dueDate, title: inv.number, done: inv.outstanding <= 0.005 });
  if (contract?.endDate) all.push({ kind: 'contract_end', id: contract.id, date: contract.endDate, title: contract.title, done: false });

  const withLate = all.map((d): ProjectDate => ({ ...d, late: !d.done && d.kind !== 'start' && d.date < today }));
  // Lo que viene, del más cercano al más lejano; lo pasado, del más reciente al más antiguo. Lo vencido y sin hacer
  // va arriba en «lo que viene»: sigue pidiendo algo.
  const upcoming = withLate
    .filter((d) => d.date >= today || d.late)
    .sort((a, b) => Number(b.late) - Number(a.late) || a.date.localeCompare(b.date));
  const past = withLate.filter((d) => d.date < today && !d.late).sort((a, b) => b.date.localeCompare(a.date));
  return { upcoming, past };
}
