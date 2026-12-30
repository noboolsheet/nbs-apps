import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { sql } from 'drizzle-orm';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import {
  getHomeDashboard,
  createProject,
  changeProjectStatus,
  createTask,
  createClient,
  createOpportunity,
  captureKnowledge,
  createPayment,
  createDecision,
  updateDecisionStatus,
  createContract,
  updateContractStatus,
  createInvoice,
  createFiscalObligation,
  updateProject,
  type OrgContext,
} from '@ct/application';

/** M09 — Home dashboard (proyección derivada) contra PostgreSQL real. */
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

const TZ = 'Europe/Rome';
/** Día local (en la zona de la organización) a `offset` días de hoy, como lo calcula Inicio. */
function localDay(offset: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

async function makeOrg(tx: typeof db): Promise<OrgContext> {
  const organizationId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const slug = `h-${crypto.randomUUID().slice(0, 8)}`;
  // Con la zona de la owner (F-50 #15): sin zona caía a UTC y los «hoy» de los tests coincidían por casualidad.
  await tx.insert(s.organizations).values({ id: organizationId, name: slug, slug, status: 'ACTIVE', settings: { timezone: TZ } });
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
/** Contexto del SYNC: las oportunidades sólo las crea el sistema (nacen en Twenty). */
const sync = (c: OrgContext): OrgContext => ({ ...c, userId: 'system' });


describe('home dashboard', () => {
  it('agrega snapshot y active projects derivados de las entidades', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await createClient(tx, ctx, { name: 'Acme' });
      const p = await createProject(tx, ctx, { name: 'Proj' });
      await changeProjectStatus(tx, ctx, p.id, 'ACTIVE');
      await createOpportunity(tx, sync(ctx), { name: 'Opp', stage: 'LEAD' });

      const d = await getHomeDashboard(tx, ctx);
      // Las tres cifras que quedan son las que NO tienen lista en Home (owner 2026-09-27): carga, embudo y bandeja.
      // «Clientes», «Decisiones» y «Proyectos activos» se retiraron — el último repetía la lista de abajo.
      expect(d.snapshot.opportunitiesOpen).toBe(1);
      expect(d.snapshot.tasksOpen).toBe(0);
      expect(d.activeProjects.map((x) => x.id)).toContain(p.id);
    });
  });

  it('genera attention items (proyecto AT_RISK e inbox pendiente) con enlace a la fuente', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const p = await createProject(tx, ctx, { name: 'Vencido', status: 'ACTIVE', targetDate: '2000-01-01' as unknown as Date });
      await captureKnowledge(tx, ctx, { rawContent: 'idea' });

      const d = await getHomeDashboard(tx, ctx);
      const atRisk = d.attention.find((a) => a.kind === 'project_at_risk');
      expect(atRisk).toBeTruthy();
      expect(atRisk!.href).toBe(`/projects/${p.id}`);
      // La bandeja pendiente es una CIFRA, no una alerta: «Requiere atención» se quedó sólo con lo que no aparece en
      // ningún otro bloque de la página. Si vuelve a colarse como alerta, esto falla.
      expect(d.attention.some((a) => a.kind === 'inbox_pending')).toBe(false);
      expect(d.snapshot.inboxPending).toBe(1);
    });
  });

  it('cada tarea cae en su cubo: vencidas · hoy · próximos 30 días · sin fecha', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const p = await createProject(tx, ctx, { name: 'P' });
      const day = (offset: number) => localDay(offset) as unknown as Date;
      await createTask(tx, ctx, { title: 'hoy', projectId: p.id, dueDate: day(0) });
      await createTask(tx, ctx, { title: 'vencida', projectId: p.id, dueDate: day(-30) });
      await createTask(tx, ctx, { title: 'en tres días', projectId: p.id, dueDate: day(3) });
      await createTask(tx, ctx, { title: 'lejana', projectId: p.id, dueDate: day(60) });
      await createTask(tx, ctx, { title: 'sin fecha', projectId: p.id });

      const d = await getHomeDashboard(tx, ctx);
      expect(d.todaysWork.map((t) => t.title)).toEqual(['hoy']);
      expect(d.overdue.map((t) => t.title)).toEqual(['vencida']);
      // «Próximos 30 días» (antes 7): el agujero que había — una tarea para mañana no se veía desde Inicio hasta el día mismo.
      expect(d.upcoming.map((t) => t.title)).toEqual(['en tres días']);
      // Y las que no tienen fecha se cuentan (no se listan, serían un cajón de sastre).
      expect(d.tasksNoDue).toBe(1);
      expect(d.overdueTasks).toBe(1);
      // Las vencidas YA NO son un aviso: tienen su propia lista, con acciones, en la misma página.
      expect(d.attention.some((a) => a.kind === 'tasks_overdue')).toBe(false);
      expect(d.attention.some((a) => a.kind === 'tasks_due')).toBe(false);
    });
  });

  it('el dashboard está aislado por organización', async () => {
    await inRollback(async (tx) => {
      const a = await makeOrg(tx);
      const b = await makeOrg(tx);
      await createClient(tx, b, { name: 'B client' });
      await createOpportunity(tx, sync(b), { name: 'Opp de B', stage: 'LEAD' });
      await createPayment(tx, b, { concept: 'Cobro de B', amount: 500 });
      const d = await getHomeDashboard(tx, a);
      expect(d.snapshot.opportunitiesOpen).toBe(0);
      expect(d.money.pending).toEqual([]);
    });
  });

  it('la actividad reciente dice QUÉ se tocó, con nombre y detalle', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const p = await createProject(tx, ctx, { name: 'Web corporativa Acme' });
      await changeProjectStatus(tx, ctx, p.id, 'ACTIVE');

      const home = await getHomeDashboard(tx, ctx);
      const act = home.recentActivity.find((a) => a.entityType === 'project' && a.detail === 'ACTIVE');
      expect(act).toBeDefined();
      // Antes sólo se sabía "Actualizó proyecto"; ahora se sabe cuál y a qué estado.
      expect(act!.entityName).toBe('Web corporativa Acme');
    });
  });

  it('el dinero sale con importes: te deben, debes y lo retrasado', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await createPayment(tx, ctx, { concept: 'Factura vencida', amount: 500, dueDate: new Date('2020-01-01') });
      await createPayment(tx, ctx, { concept: 'Factura futura', amount: 100, dueDate: new Date('2999-01-01') });
      await createPayment(tx, ctx, { concept: 'Hosting', amount: 40, direction: 'OUT', payeeLabel: 'Proveedor' });

      const home = await getHomeDashboard(tx, ctx);
      const pendIn = home.money.pending.find((r) => r.direction === 'IN');
      const pendOut = home.money.pending.find((r) => r.direction === 'OUT');
      expect(pendIn).toMatchObject({ total: 600, count: 2 });
      expect(pendOut).toMatchObject({ total: 40, count: 1 });
      // Lo retrasado, con IMPORTE: antes era un aviso con el número de pagos, que no dice si son 40 € o 4.000 €.
      expect(home.money.overdue).toMatchObject([{ direction: 'IN', total: 500, count: 1 }]);
      // Y ya no se duplica como alerta.
      expect(home.attention.some((a) => a.kind === 'payments_overdue')).toBe(false);
    });
  });

  it('las decisiones de Home son las que están EN REVISIÓN, no las últimas', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const borrador = await createDecision(tx, ctx, { title: 'Sin decidir', decision: 'X' });
      const enRevision = await createDecision(tx, ctx, { title: 'Esperando cierre', decision: 'Y' });
      await updateDecisionStatus(tx, ctx, enRevision.id, 'REVIEW');

      const home = await getHomeDashboard(tx, ctx);
      expect(home.decisionsInReview.map((x) => x.id)).toEqual([enRevision.id]);
      expect(home.decisionsInReview.map((x) => x.id)).not.toContain(borrador.id);
    });
  });
  it('Fase 4: la agenda de 30 días junta tareas, vencimientos fiscales, fines de contrato y cobros, por fecha', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const day = localDay;
      const c = await createClient(tx, ctx, { name: 'Tempsa' });
      const p = await createProject(tx, ctx, { name: 'Curso', clientId: c.id });
      await createTask(tx, ctx, { title: 'preparar', projectId: p.id, dueDate: day(20) as unknown as Date });
      await createFiscalObligation(tx, ctx, { label: 'Diritto camerale', dueDate: day(10), estimatedAmount: 53 });
      const k = await createContract(tx, ctx, { clientId: c.id, title: 'Marco', endDate: day(5) });
      await updateContractStatus(tx, ctx, k.id, 'ACTIVE');
      await createInvoice(tx, ctx, { number: '9', issueDate: day(0), clientId: c.id, taxableAmount: 400, dueDate: day(15) });
      // Fuera de la ventana: no salen.
      await createFiscalObligation(tx, ctx, { label: 'lejano', dueDate: day(45) });
      await createContract(tx, ctx, { clientId: c.id, title: 'Borrador', endDate: day(3) }); // DRAFT: no cuenta

      const d = await getHomeDashboard(tx, ctx);
      expect(d.horizonDays).toBe(30);
      expect(d.agenda.map((a) => [a.kind, a.title])).toEqual([
        ['contract_end', 'Marco'],
        ['fiscal', 'Diritto camerale'],
        ['invoice_due', '9'],
        ['task', 'preparar'],
      ]);
      const inv = d.agenda.find((a) => a.kind === 'invoice_due')!;
      expect(inv.amount).toBe(400);
      expect(inv.context).toBe('Tempsa');
    });
  });

  it('Fase 4: colaboraciones vivas con su próxima acción, y un vencimiento fiscal pasado es un aviso', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const a = await createProject(tx, ctx, { name: 'Activa', status: 'ACTIVE' });
      await updateProject(tx, ctx, a.id, { nextAction: 'Enviar propuesta', nextActionDate: '2027-01-10', statusSummary: 'Esperando el OK' });
      const w = await createProject(tx, ctx, { name: 'En espera', status: 'ACTIVE' });
      await changeProjectStatus(tx, ctx, w.id, 'WAITING');
      await createProject(tx, ctx, { name: 'Planificada' });
      await createFiscalObligation(tx, ctx, { label: 'Pasado', dueDate: '2020-06-30' });

      const d = await getHomeDashboard(tx, ctx);
      const names = d.activeProjects.map((p) => p.name);
      expect(names).toContain('Activa');
      expect(names).toContain('En espera'); // parada, pero viva: es justo la que pide mirar
      expect(names).not.toContain('Planificada');
      const act = d.activeProjects.find((p) => p.name === 'Activa')!;
      expect(act.nextAction).toBe('Enviar propuesta');
      expect(act.statusSummary).toBe('Esperando el OK');
      const fiscal = d.attention.find((x) => x.kind === 'fiscal_overdue');
      expect(fiscal?.params).toMatchObject({ fiscalKind: 'CUSTOM', name: 'Pasado', date: '2020-06-30' });
      expect(fiscal?.href).toBe('/marifer?tab=calendario');
    });
  });
});
