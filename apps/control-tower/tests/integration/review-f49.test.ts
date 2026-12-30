import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import {
  createInvoice,
  createPayment,
  updatePayment,
  updatePaymentStatus,
  generateFiscalCalendar,
  listFiscalObligations,
  updateFiscalObligationStatus,
  syncTwenty,
  getHomeDashboard,
  connectIntegration,
  disconnectIntegration,
  setAutomationStatus,
  getAutomationOverrides,
  updateOrganization,
  createDecision,
  updateDecisionStatus,
  updateDecision,
  supersedeDecision,
  createProject,
  createTask,
  updateTask,
  type OrgContext,
} from '@ct/application';
import { TwentyAdapter, type TwentyDataSource, type TwentyRawRecord } from '@ct/integrations';

/** Segunda revisión del proyecto (F-49): un test por arreglo que toca la base. */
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
  const slug = `f49-${crypto.randomUUID().slice(0, 8)}`;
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

const today = () => new Date().toISOString().slice(0, 10) as unknown as Date;

describe('F-49 #1 — un campo obligatorio vacío se rechaza, no se guarda como 1970 o 0', () => {
  it('importe y fecha vacíos o null', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const p = await createPayment(tx, ctx, { concept: 'x', direction: 'IN', amount: 100 });
      await expect(updatePayment(tx, ctx, p.id, { amount: null })).rejects.toBeTruthy();
      await expect(updatePayment(tx, ctx, p.id, { amount: '' })).rejects.toBeTruthy();
      await expect(createInvoice(tx, ctx, { reference: 'F-1', issueDate: null, total: 10 })).rejects.toBeTruthy();
      const [row] = await tx.select().from(s.payments).where(eq(s.payments.id, p.id));
      expect(Number(row!.amount)).toBe(100);
    });
  });
});

describe('F-49 #2 — el vencimiento sigue al estado de su movimiento', () => {
  it('pasar el movimiento a pendiente devuelve el vencimiento a pendiente, y al revés', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await generateFiscalCalendar(tx, ctx, 2027);
      const ob = (await listFiscalObligations(tx, ctx, { year: 2027 })).find((r) => r.kind === 'INPS_SECOND_ADVANCE')!;
      const paid = await updateFiscalObligationStatus(tx, ctx, ob.id, { status: 'PAID', amount: 380 });
      await updatePaymentStatus(tx, ctx, paid.paymentId!, 'PENDING');
      const [o1] = await tx.select().from(s.fiscalObligations).where(eq(s.fiscalObligations.id, ob.id));
      expect(o1!.status).toBe('PENDING');
      await updatePaymentStatus(tx, ctx, paid.paymentId!, 'PAID');
      const [o2] = await tx.select().from(s.fiscalObligations).where(eq(s.fiscalObligations.id, ob.id));
      expect(o2!.status).toBe('PAID');
    });
  });
});

class Source implements TwentyDataSource {
  constructor(public data: { companies: TwentyRawRecord[]; people: TwentyRawRecord[]; opportunities: TwentyRawRecord[] }) {}
  async ping() {
    return true;
  }
  async companies() {
    return this.data.companies;
  }
  async people() {
    return this.data.people;
  }
  async opportunities() {
    return this.data.opportunities;
  }
  async tasks() {
    return [];
  }
  async update() {}
}

describe('F-49 #3 — lo que se vacía en Twenty se vacía en CT', () => {
  it('web, email, cargo, importe y fecha de cierre', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const sys = { ...ctx, userId: 'system' };
      const src = new Source({
        companies: [{ id: 'c1', name: 'Acme', domainName: 'acme.com' }],
        people: [{ id: 'p1', name: { firstName: 'Ana', lastName: 'Ruiz' }, emails: { primaryEmail: 'ana@acme.com' }, jobTitle: 'CEO', companyId: 'c1' }],
        opportunities: [{ id: 'o1', name: 'Deal', stage: 'LEAD', companyId: 'c1', amount: { amountMicros: 5_000_000_000, currencyCode: 'EUR' }, closeDate: '2027-03-01' }],
      });
      await syncTwenty(tx, sys, new TwentyAdapter(src));
      src.data = {
        companies: [{ id: 'c1', name: 'Acme' }],
        people: [{ id: 'p1', name: { firstName: 'Ana', lastName: 'Ruiz' }, companyId: 'c1' }],
        opportunities: [{ id: 'o1', name: 'Deal', stage: 'LEAD', companyId: 'c1' }],
      };
      await syncTwenty(tx, sys, new TwentyAdapter(src));
      const [client] = await tx.select().from(s.clients).where(eq(s.clients.organizationId, ctx.organizationId));
      const [contact] = await tx.select().from(s.contacts).where(eq(s.contacts.organizationId, ctx.organizationId));
      const [opp] = await tx.select().from(s.opportunities).where(eq(s.opportunities.organizationId, ctx.organizationId));
      expect(client!.websiteUrl).toBeNull();
      expect(contact!.email).toBeNull();
      expect(contact!.jobTitle).toBeNull();
      expect(opp!.estimatedValue).toBeNull();
      expect(opp!.expectedCloseDate).toBeNull();
    });
  });
});

describe('F-49 #5 — un evento de día completo de varios días sale cada día', () => {
  it('Inicio lo enseña en un día de en medio', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const d = (offset: number) => {
        const x = new Date();
        x.setUTCDate(x.getUTCDate() + offset);
        return x.toISOString().slice(0, 10);
      };
      await tx.insert(s.calendarEvents).values([
        { organizationId: ctx.organizationId, provider: 'GCALENDAR', externalId: 'vac', title: 'Vacaciones', isAllDay: true, startDate: d(-2), endDate: d(3) },
        { organizationId: ctx.organizationId, provider: 'GCALENDAR', externalId: 'old', title: 'Antiguo', isAllDay: true, startDate: d(-1) },
      ]);
      const home = await getHomeDashboard(tx, ctx);
      expect(home.todaysEvents.map((e) => e.title)).toEqual(['Vacaciones']);
    });
  });
});

describe('F-49 #6 — los indicadores de Inicio cuentan todo, no sólo la lista', () => {
  it('12 tareas para hoy: la lista trae 10 y el total dice 12', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const p = await createProject(tx, ctx, { name: 'P' });
      for (let i = 0; i < 12; i++) await createTask(tx, ctx, { title: `t${i}`, projectId: p.id, dueDate: today() });
      const home = await getHomeDashboard(tx, ctx);
      expect(home.todaysWork).toHaveLength(10);
      expect(home.todaysWorkTotal).toBe(12);
    });
  });
});

describe('F-49 #7 — desconectar cancela los syncs que esperaban', () => {
  it('el job PENDING de esa integración pasa a CANCELLED', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const integ = await connectIntegration(tx, ctx, { provider: 'GCALENDAR', displayName: 'Calendar' });
      const [job] = await tx
        .insert(s.jobs)
        .values({ organizationId: ctx.organizationId, jobType: 'integration.gcalendar.sync', status: 'PENDING', payload: { organizationId: ctx.organizationId, integrationId: integ.id } })
        .returning();
      await disconnectIntegration(tx, ctx, integ.id);
      const [after] = await tx.select().from(s.jobs).where(eq(s.jobs.id, job!.id));
      expect(after!.status).toBe('CANCELLED');
    });
  });
});

describe('F-49 #8 — los ajustes se escriben por clave', () => {
  it('pausar una automatización no borra la otra, ni los ajustes la pausa', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await setAutomationStatus(tx, ctx, 'sync.notion', 'PAUSED');
      await setAutomationStatus(tx, ctx, 'sync.github', 'PAUSED');
      await updateOrganization(tx, ctx, { timezone: 'Europe/Rome' });
      expect(await getAutomationOverrides(tx, ctx.organizationId)).toMatchObject({ 'sync.notion': 'PAUSED', 'sync.github': 'PAUSED' });
      const [org] = await tx.select().from(s.organizations).where(eq(s.organizations.id, ctx.organizationId));
      expect((org!.settings as { timezone?: string }).timezone).toBe('Europe/Rome');
    });
  });
});

describe('F-49 #9 — reemplazar decisiones no deja la cadena sin ninguna vigente', () => {
  async function approved(tx: typeof db, ctx: OrgContext, title: string) {
    const d = await createDecision(tx, ctx, { title, decision: title });
    await updateDecisionStatus(tx, ctx, d.id, 'REVIEW');
    return updateDecisionStatus(tx, ctx, d.id, 'APPROVED');
  }
  const status = async (tx: typeof db, id: string) => (await tx.select().from(s.decisions).where(eq(s.decisions.id, id)))[0]!.status;

  it('desenlazar devuelve la reemplazada a aprobada', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const a = await approved(tx, ctx, 'A');
      const b = await approved(tx, ctx, 'B');
      await updateDecision(tx, ctx, b.id, { supersedesDecisionId: a.id });
      expect(await status(tx, a.id)).toBe('SUPERSEDED');
      await updateDecision(tx, ctx, b.id, { supersedesDecisionId: null });
      expect(await status(tx, a.id)).toBe('APPROVED');
    });
  });

  it('re-apuntar libera la anterior, y un ciclo se rechaza', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const a = await approved(tx, ctx, 'A');
      const b = await approved(tx, ctx, 'B');
      const c = await approved(tx, ctx, 'C');
      await updateDecision(tx, ctx, c.id, { supersedesDecisionId: a.id });
      await updateDecision(tx, ctx, c.id, { supersedesDecisionId: b.id });
      expect(await status(tx, a.id)).toBe('APPROVED');
      expect(await status(tx, b.id)).toBe('SUPERSEDED');
      // c reemplaza a b; que b reemplace a c cerraría el círculo.
      await expect(supersedeDecision(tx, ctx, c.id, b.id)).rejects.toMatchObject({ code: 'DECISION_SUPERSEDE_CYCLE' });
      expect(await status(tx, c.id)).toBe('APPROVED');
    });
  });
});

describe('F-49 #10 — las subtareas viven donde vive su tarea', () => {
  it('se mueven con ella, heredan su sitio y no se anidan', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const a = await createProject(tx, ctx, { name: 'A' });
      const b = await createProject(tx, ctx, { name: 'B' });
      const t = await createTask(tx, ctx, { title: 'T', projectId: a.id });
      // Aunque el cuerpo diga otro proyecto, la subtarea va al de su padre.
      const sub = await createTask(tx, ctx, { title: 'S', parentTaskId: t.id, projectId: b.id });
      expect(sub.projectId).toBe(a.id);
      await expect(createTask(tx, ctx, { title: 'SS', parentTaskId: sub.id })).rejects.toMatchObject({ code: 'TASK_NESTING_TOO_DEEP' });
      await updateTask(tx, ctx, t.id, { projectId: b.id });
      const [moved] = await tx.select().from(s.tasks).where(and(eq(s.tasks.id, sub.id), eq(s.tasks.organizationId, ctx.organizationId)));
      expect(moved!.projectId).toBe(b.id);
    });
  });
});
