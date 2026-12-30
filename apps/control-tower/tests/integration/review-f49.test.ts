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
  createOpportunity,
  getNavCounts,
  getBusinessOverview,
  createCapability,
  archiveRecords,
  createClient,
  createResource,
  updateResource,
  listPayments,
  listInvoices,
  runAutomationNow,
  getAutomation,
  closeDay,
  createAsset,
  updateAsset,
  upsertIdentity,
  getIdentityForInternal,
  createNote,
  deleteResource,
  createReviewItem,
  updateReviewItemStatus,
  purgeReviewedItems,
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
  // Con la zona de la owner (F-50 #15): sin zona, Inicio caía a UTC y los «hoy» del test coincidían por casualidad.
  await tx.insert(s.organizations).values({ id: organizationId, name: slug, slug, status: 'ACTIVE', settings: { timezone: TZ } });
  await tx.insert(s.users).values({ id: userId, name: slug, email: `${slug}@ex.com` });
  await tx.insert(s.organizationMembers).values({ organizationId, userId, role: 'OWNER' });
  return { userId, organizationId, role: 'OWNER' };
}

const TZ = 'Europe/Rome';
/** Día local de la organización a `offset` días de hoy, como lo calcula Inicio. */
function localDay(offset: number): string {
  const d = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

beforeAll(async () => {
  await db.execute(sql`select 1`);
});
afterAll(async () => {
  await closeDb();
});

const today = () => localDay(0) as unknown as Date;

describe('F-49 #1 — un campo obligatorio vacío se rechaza, no se guarda como 1970 o 0', () => {
  it('importe y fecha vacíos o null', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const p = await createPayment(tx, ctx, { concept: 'x', direction: 'IN', amount: 100 });
      await expect(updatePayment(tx, ctx, p.id, { amount: null })).rejects.toMatchObject({ issues: [expect.objectContaining({ path: ['amount'] })] });
      await expect(updatePayment(tx, ctx, p.id, { amount: '' })).rejects.toMatchObject({ issues: [expect.objectContaining({ path: ['amount'] })] });
      const c = await createClient(tx, ctx, { name: 'C' });
      const inv = { number: 'F-1', clientId: c.id, taxableAmount: 10 };
      // El error tiene que ser de la FECHA, no de otro campo.
      await expect(createInvoice(tx, ctx, { ...inv, issueDate: null })).rejects.toMatchObject({ issues: [expect.objectContaining({ path: ['issueDate'] })] });
      await expect(createInvoice(tx, ctx, { ...inv, issueDate: '' })).rejects.toMatchObject({ issues: [expect.objectContaining({ path: ['issueDate'] })] });
      await createInvoice(tx, ctx, { ...inv, issueDate: '2027-01-01' });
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
      const d = localDay;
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

const daysAgo = (n: number) => localDay(-n);

describe('F-49 #12 — las tareas de una oportunidad cerrada salen de Inicio', () => {
  it('no cuentan como vencidas', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const opp = await createOpportunity(tx, { ...ctx, userId: 'system' }, { name: 'Deal', stage: 'LEAD' });
      await createTask(tx, ctx, { title: 'preventa', opportunityId: opp.id, dueDate: daysAgo(3) as unknown as Date });
      expect((await getNavCounts(tx, ctx)).overdueTasks).toBe(1);
      await tx.update(s.opportunities).set({ stage: 'LOST' }).where(eq(s.opportunities.id, opp.id));
      expect((await getNavCounts(tx, ctx)).overdueTasks).toBe(0);
      expect((await getHomeDashboard(tx, ctx)).overdue).toHaveLength(0);
    });
  });
});

describe('F-49 #13 — lo archivado no cuenta', () => {
  it('Negocio no cuenta capacidades archivadas', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const cap = await createCapability(tx, ctx, { name: 'Cap' });
      await createCapability(tx, ctx, { name: 'Otra' });
      await archiveRecords(tx, ctx, { entityType: 'capability', ids: [cap.id] });
      expect((await getBusinessOverview(tx, ctx)).capabilities).toBe(1);
    });
  });
});

describe('F-49 #14 y #15 — colaboraciones con el mismo nombre; lo creado ya hecho', () => {
  it('dos «Web corporativa» conviven, y una tarea creada hecha lleva su fecha', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const a = await createProject(tx, ctx, { name: 'Web corporativa' });
      const b = await createProject(tx, ctx, { name: 'Web corporativa' });
      expect([a.slug, b.slug]).toEqual(['web-corporativa', 'web-corporativa-2']);
      const t = await createTask(tx, ctx, { title: 'hecha', projectId: a.id, status: 'DONE' });
      expect(t.completedAt).not.toBeNull();
      const d = await createDecision(tx, ctx, { title: 'Ya', decision: 'Ya', status: 'APPROVED' });
      expect(d.decidedAt).not.toBeNull();
    });
  });
});

describe('F-49 #16 — quitar el proyecto a un recurso no le quita el cliente', () => {
  it('sigue siendo del cliente', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const cl = await createClient(tx, ctx, { name: 'Cliente' });
      const p = await createProject(tx, ctx, { name: 'P', clientId: cl.id, type: 'CLIENT' });
      const r = await createResource(tx, ctx, { name: 'Servidor', type: 'hosting', projectId: p.id });
      const after = await updateResource(tx, ctx, r.id, { projectId: null });
      expect(after.projectId).toBeNull();
      expect(after.clientId).toBe(cl.id);
    });
  });
});

describe('F-49 #17 — los topes de MariFer cortan por el lado bueno', () => {
  it('se quedan los movimientos más nuevos y las facturas pendientes más viejas', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const old = await createPayment(tx, ctx, { concept: 'viejo', direction: 'IN', amount: 1, dueDate: '2020-01-01' });
      const nuevo = await createPayment(tx, ctx, { concept: 'nuevo', direction: 'IN', amount: 1, dueDate: '2027-06-01' });
      const capped = await listPayments(tx, ctx, undefined, 1);
      expect(capped.map((p) => p.id)).toEqual([nuevo.id]);
      expect((await listPayments(tx, ctx, { ids: [old.id] })).map((p) => p.id)).toEqual([old.id]);
      // La factura vieja sin cobrar sale aunque la nueva (cobrada) ocupe el tope.
      const c = await createClient(tx, ctx, { name: 'C' });
      const vieja = await createInvoice(tx, ctx, { number: 'F-1', issueDate: '2024-01-10', clientId: c.id, taxableAmount: 100 });
      const cobrada = await createInvoice(tx, ctx, { number: 'F-2', issueDate: '2027-01-10', clientId: c.id, taxableAmount: 100 });
      await createPayment(tx, ctx, { concept: 'x', direction: 'IN', amount: 100, invoiceId: cobrada.id, status: 'PAID' });
      expect((await listInvoices(tx, ctx, { outstanding: true }, 1)).map((i) => i.id)).toEqual([vieja.id]);
    });
  });
});

describe('F-49 #19 — «Ejecutar ahora» avisa de lo que la purga conservó', () => {
  it('una purga bloqueada queda «con advertencias»', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await updateOrganization(tx, ctx, { archivedRetentionDays: 30 });
      const cl = await createClient(tx, ctx, { name: 'Con proyecto vivo' });
      await createProject(tx, ctx, { name: 'Vivo', clientId: cl.id, type: 'CLIENT' });
      await tx.update(s.clients).set({ archivedAt: new Date(Date.now() - 60 * 86_400_000) }).where(eq(s.clients.id, cl.id));
      await runAutomationNow(tx, ctx, 'sweep.archived_purge');
      expect((await getAutomation(tx, ctx, 'sweep.archived_purge')).lastRunStatus).toBe('COMPLETED_WITH_WARNINGS');
    });
  });
});

describe('F-49 #20 — sueltos', () => {
  it('una zona horaria mal escrita se rechaza', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await expect(updateOrganization(tx, ctx, { timezone: 'Europa/Roma' })).rejects.toMatchObject({ issues: [expect.objectContaining({ path: ['timezone'] })] });
      await updateOrganization(tx, ctx, { timezone: 'Europe/Rome' });
    });
  });
  it('la fecha de cierre de Twenty se lee en la zona de la organización', () => {
    expect(closeDay('2027-03-01T23:30:00.000Z', '2027-03-01', 'Europe/Rome')).toBe('2027-03-02');
    expect(closeDay('2027-01-02T11:20:00.000Z', '2027-01-02', 'Europe/Rome')).toBe('2027-01-02');
    expect(closeDay('2027-01-02', '2027-01-02', 'Europe/Rome')).toBe('2027-01-02');
    expect(closeDay(undefined, undefined, 'UTC')).toBeUndefined();
  });
});

describe('F-49 (tercera tanda) #4 — un registro con origen y espejo es del origen', () => {
  it('un reutilizable de GitHub espejado en Notion no deja editar lo que manda GitHub', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const a = await createAsset(tx, ctx, { name: 'repo', assetType: 'TEMPLATE' });
      // La de Notion primero: antes la consulta podía devolver ésta y el candado desaparecía.
      await upsertIdentity(tx, ctx, { provider: 'NOTION', externalType: 'page', externalId: `n-${a.id}`, internalType: 'asset', internalId: a.id });
      await upsertIdentity(tx, ctx, { provider: 'GITHUB', externalType: 'repo', externalId: `g-${a.id}`, internalType: 'asset', internalId: a.id });
      expect((await getIdentityForInternal(tx, ctx, 'asset', a.id))!.provider).toBe('GITHUB');
      await expect(updateAsset(tx, ctx, a.id, { name: 'otro' })).rejects.toMatchObject({ code: 'FIELD_OWNED_EXTERNALLY' });
    });
  });
});

describe('F-49 (tercera tanda) #5 — los borrados se llevan sus rastros', () => {
  it('borrar un recurso borra sus notas', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const cl = await createClient(tx, ctx, { name: 'Cliente' });
      const r = await createResource(tx, ctx, { name: 'Servidor', type: 'hosting', clientId: cl.id });
      await createNote(tx, ctx, { entityType: 'resource', entityId: r.id, body: 'contraseña en 1Password' });
      await deleteResource(tx, ctx, r.id);
      expect(await tx.select().from(s.notes).where(eq(s.notes.entityId, r.id))).toHaveLength(0);
    });
  });

  it('la purga de «Por revisar» borra también lo que tiene página en Notion y pide archivarla allí', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const a = await createReviewItem(tx, ctx, { title: 'Sin Notion' });
      const b = await createReviewItem(tx, ctx, { title: 'Con Notion' });
      for (const it of [a, b]) await updateReviewItemStatus(tx, ctx, it.id, 'DISCARDED');
      await upsertIdentity(tx, ctx, { provider: 'NOTION', externalType: 'page', externalId: `p-${b.id}`, internalType: 'review_item', internalId: b.id });
      const res = await purgeReviewedItems(tx, ctx, { retentionDays: 1, now: new Date(Date.now() + 3 * 86_400_000) });
      expect(res).toEqual({ deleted: 2 });
      expect(await tx.select().from(s.reviewItems).where(eq(s.reviewItems.organizationId, ctx.organizationId))).toHaveLength(0);
      // Decisión de la owner (2026-12-30): su página de Notion va a la papelera, por el worker. Sólo la que tenía.
      const evs = await tx.select().from(s.outboxEvents).where(and(eq(s.outboxEvents.organizationId, ctx.organizationId), eq(s.outboxEvents.eventType, 'notion.archive')));
      expect(evs.map((e) => (e.payload as { pageId: string }).pageId)).toEqual([`p-${b.id}`]);
    });
  });
});
