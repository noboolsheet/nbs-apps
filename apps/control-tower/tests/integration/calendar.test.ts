import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { sql } from 'drizzle-orm';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import {
  listCalendarRange,
  createClient,
  createProject,
  createTask,
  createContract,
  updateContractStatus,
  createInvoice,
  createFiscalObligation,
  updateOrganization,
  type OrgContext,
} from '@ct/application';

/** Fase 5 (ADR-011) — la vista Calendario junta Google Calendar y las fechas de CT, cada una en su día local. */
const db = getDb();
const ROLLBACK = new Error('__rollback__');

async function inRollback(fn: (tx: typeof db) => Promise<void>) {
  try {
    await db.transaction(async (tx) => {
      await fn(tx as typeof db);
      throw ROLLBACK;
    });
  } catch (e) {
    if (e !== ROLLBACK) throw e;
  }
}

async function makeOrg(tx: typeof db): Promise<OrgContext> {
  const organizationId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const slug = `cal-${crypto.randomUUID().slice(0, 8)}`;
  await tx.insert(s.organizations).values({ id: organizationId, name: slug, slug, status: 'ACTIVE' });
  await tx.insert(s.users).values({ id: userId, name: slug, email: `${slug}@ex.com` });
  await tx.insert(s.organizationMembers).values({ organizationId, userId, role: 'OWNER' });
  return { userId, organizationId, role: 'OWNER' };
}

beforeAll(async () => {
  await db.execute(sql`select 1`);
});
afterAll(async () => {
  await closeDb();
});

describe('calendario', () => {
  it('junta eventos, tareas, fiscal, contratos y cobros en el rango, por día y hora', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await updateOrganization(tx, ctx, { timezone: 'Europe/Rome' });
      const c = await createClient(tx, ctx, { name: 'Tempsa' });
      const p = await createProject(tx, ctx, { name: 'Curso', clientId: c.id });
      await createTask(tx, ctx, { title: 'Preparar', projectId: p.id, dueDate: '2027-02-10' as unknown as Date });
      await createFiscalObligation(tx, ctx, { label: 'Diritto camerale', dueDate: '2027-02-10' });
      const k = await createContract(tx, ctx, { clientId: c.id, title: 'Marco', endDate: '2027-02-12' });
      await updateContractStatus(tx, ctx, k.id, 'ACTIVE');
      await createInvoice(tx, ctx, { number: '4', issueDate: '2027-01-20', clientId: c.id, taxableAmount: 300, dueDate: '2027-02-15' });
      // Un evento a las 23:30 de Roma del 9/02 es el 9/02 local aunque en UTC sea 22:30 del mismo día;
      // uno a las 00:30 de Roma del 11/02 es el 10/02 a las 23:30 UTC → tiene que caer el 11.
      await tx.insert(s.calendarEvents).values([
        { organizationId: ctx.organizationId, provider: 'GCALENDAR', externalId: 'a', title: 'Llamada', startAt: new Date('2027-02-09T22:30:00Z'), isAllDay: false, status: 'confirmed' },
        { organizationId: ctx.organizationId, provider: 'GCALENDAR', externalId: 'b', title: 'Madrugada', startAt: new Date('2027-02-10T23:30:00Z'), isAllDay: false, status: 'confirmed' },
        { organizationId: ctx.organizationId, provider: 'GCALENDAR', externalId: 'c', title: 'Feria', isAllDay: true, startDate: '2027-02-10', status: 'confirmed' },
      ]);
      // Fuera del rango: no sale.
      await createFiscalObligation(tx, ctx, { label: 'Marzo', dueDate: '2027-03-01' });

      const { items } = await listCalendarRange(tx, ctx, '2027-02-08', '2027-02-14');
      expect(items.map((i) => [i.date, i.kind, i.title, i.time])).toEqual([
        ['2027-02-09', 'event', 'Llamada', '23:30'],
        // Dentro del día: lo que pide algo (fiscal, luego la tarea) antes que el evento de día entero.
        ['2027-02-10', 'fiscal', 'Diritto camerale', null],
        ['2027-02-10', 'task', 'Preparar', null],
        ['2027-02-10', 'event', 'Feria', null],
        ['2027-02-11', 'event', 'Madrugada', '00:30'],
        ['2027-02-12', 'contract_end', 'Marco', null],
      ]);
      const task = items.find((i) => i.kind === 'task')!;
      expect(task.context).toBe('Curso');
      expect(task.href).toBe(`/tasks/${task.id}`);

      const later = await listCalendarRange(tx, ctx, '2027-02-15', '2027-02-21');
      const inv = later.items.find((i) => i.kind === 'invoice_due')!;
      expect(inv.title).toBe('4');
      expect(inv.context).toBe('Tempsa');
      expect(inv.done).toBe(false);
    });
  });
});
