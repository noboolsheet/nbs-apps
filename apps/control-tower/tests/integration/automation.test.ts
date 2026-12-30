import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import {
  enqueueJob,
  processNextJob,
  emitOutbox,
  dispatchOutboxOnce,
  OutboxDeferred,
  changeProjectStatus,
  createProject,
  createClient,
  createOpportunity,
  changeOpportunityStage,
  createProjectFromWonOpportunity,
  listJobsForExport,
  listRecentJobErrors,
  rotateJobLog,
  rotateOutboxLog,
  listLogArchives,
  getLogArchiveCsv,
  setAutomationStatus,
  type JobRegistry,
  type OutboxRegistry,
  type OrgContext,
} from '@ct/application';
import { createLogger } from '@ct/shared';
import type { NotionDataSource } from '@ct/integrations';
import { makeOutboxRegistry } from '../../apps/worker/src/outbox-handlers';

/**
 * M11 — infraestructura de automatización (jobs + outbox) contra PostgreSQL real.
 *
 * ⚑ F-49 (2026-12-30): **todo en una transacción aislada que se deshace.** La cola de trabajos y el outbox son
 * COMPARTIDOS: `claimNextJob`, `dispatchOutboxOnce` y las rotaciones trabajan sobre toda la tabla, no sobre una
 * organización. Antes estos tests corrían sobre la base de dev confirmando filas, y con eso:
 *  - el despachador se comía los `notion.push`/`twenty.push` PENDIENTES de la owner (los marcaba hechos sin enviarlos);
 *  - la rotación archivaba en un lote de la organización de prueba TODO el historial de trabajos terminados y el
 *    `finally` borraba el lote: el historial real desapareció (pasó el 2026-12-30);
 *  - con el worker vivo, el worker se adelantaba a los eventos del test.
 * Ahora cada test, dentro de su transacción, **aparta todos los trabajos y eventos ajenos** (los borra ahí dentro),
 * crea su organización y al terminar se deshace todo: no confirma nada que el worker pueda ver ni toca lo real.
 * Las transacciones que abren los comandos por dentro pasan a ser savepoints.
 */
const db = getDb();
const WORKER = 'test-worker';
const ROLLBACK = new Error('__rollback__');

beforeAll(async () => {
  await db.execute(sql`select 1`);
});
afterAll(async () => {
  await closeDb();
});

async function makeOrg(tx: typeof db): Promise<OrgContext> {
  const organizationId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const slug = `auto-${crypto.randomUUID().slice(0, 8)}`;
  await tx.insert(s.organizations).values({ id: organizationId, name: slug, slug, status: 'ACTIVE' });
  await tx.insert(s.users).values({ id: userId, name: slug, email: `${slug}@ex.com` });
  await tx.insert(s.organizationMembers).values({ organizationId, userId, role: 'OWNER' });
  return { userId, organizationId, role: 'OWNER' };
}
/** Contexto del SYNC: las oportunidades sólo las crea el sistema (nacen en Twenty). */
const sync = (c: OrgContext): OrgContext => ({ ...c, userId: 'system' });

/** Mundo aislado: sin trabajos ni eventos ajenos, con una organización nueva, y deshecho al terminar. */
async function isolated(fn: (tx: typeof db, ctx: OrgContext) => Promise<void>) {
  try {
    await db.transaction(async (raw) => {
      const tx = raw as unknown as typeof db;
      await tx.delete(s.jobs);
      await tx.delete(s.outboxEvents);
      await fn(tx, await makeOrg(tx));
      throw ROLLBACK;
    });
  } catch (e) {
    if (e !== ROLLBACK) throw e;
  }
}

describe('job queue', () => {
  it('procesa un job con handler → COMPLETED', async () => {
    await isolated(async (tx) => {
      const ran: string[] = [];
      const registry: JobRegistry = { 'test.ok': async (job) => { ran.push(job.id); } };
      const job = await enqueueJob(tx, { jobType: 'test.ok', payload: { x: 1 } });
      const r = await processNextJob(tx, registry, WORKER);
      expect(r).toBe('completed');
      expect(ran).toEqual([job.id]);
      const [row] = await tx.select().from(s.jobs).where(eq(s.jobs.id, job.id));
      expect(row!.status).toBe('COMPLETED');
      expect(row!.attempts).toBe(1);
    });
  });

  it('reintenta con backoff y agota a FAILED (retryable → failed)', async () => {
    await isolated(async (tx) => {
      const registry: JobRegistry = { 'test.fail': async () => { throw new Error('boom'); } };
      const job = await enqueueJob(tx, { jobType: 'test.fail', maxAttempts: 2, availableAt: new Date(0) });
      const r1 = await processNextJob(tx, registry, WORKER);
      expect(r1).toBe('retry');
      // fuerza disponibilidad inmediata (evita esperar el backoff)
      await tx.update(s.jobs).set({ availableAt: new Date(0) }).where(eq(s.jobs.id, job.id));
      const r2 = await processNextJob(tx, registry, WORKER);
      expect(r2).toBe('failed');
      const [row] = await tx.select().from(s.jobs).where(eq(s.jobs.id, job.id));
      expect(row!.status).toBe('FAILED');
      expect(row!.attempts).toBe(2);
      expect(row!.lastError).toContain('boom');
    });
  });

  it('no hay handler → falla controlado', async () => {
    await isolated(async (tx) => {
      await enqueueJob(tx, { jobType: 'test.unknown', maxAttempts: 1 });
      const r = await processNextJob(tx, {}, WORKER);
      expect(r).toBe('failed');
    });
  });

  it('processNextJob idle cuando no hay jobs disponibles', async () => {
    await isolated(async (tx) => {
      const r = await processNextJob(tx, {}, WORKER);
      expect(r).toBe('idle');
    });
  });
});

describe('transactional outbox', () => {
  it('changeProjectStatus emite un outbox event atómico y el dispatcher lo procesa', async () => {
    await isolated(async (tx, ctx) => {
      const p = await createProject(tx, ctx, { name: 'Outbox proj' });
      await changeProjectStatus(tx, ctx, p.id, 'ACTIVE');

      // Nota: además del outbox de cambio de estado, un proyecto (entidad reflejada) también emite un
      // `notion.push` de espejo en tiempo real vía recordAudit; por eso filtramos por el eventType que probamos.
      const pending = await tx
        .select()
        .from(s.outboxEvents)
        .where(and(eq(s.outboxEvents.aggregateId, p.id), eq(s.outboxEvents.eventType, 'project.status_changed')));
      expect(pending).toHaveLength(1);
      expect(pending[0]!.status).toBe('PENDING');

      const seen: string[] = [];
      const registry: OutboxRegistry = { '*': async (ev) => { seen.push(ev.eventType); } };
      await dispatchOutboxOnce(tx, registry);
      expect(seen).toContain('project.status_changed');

      const [after] = await tx
        .select()
        .from(s.outboxEvents)
        .where(and(eq(s.outboxEvents.aggregateId, p.id), eq(s.outboxEvents.eventType, 'project.status_changed')));
      expect(after!.status).toBe('PROCESSED');
    });
  });

  it('notion.archive manda a la papelera de Notion la página del registro borrado', async () => {
    await isolated(async (tx, ctx) => {
      const archived: string[] = [];
      const fake = { archivePage: async (id: string) => void archived.push(id) } as unknown as NotionDataSource;
      const registry = makeOutboxRegistry({ NOTION_API_KEY: 'x' }, createLogger({ service: 'test' }), () => fake);
      const aggregateId = crypto.randomUUID();
      await emitOutbox(tx, { organizationId: ctx.organizationId, eventType: 'notion.archive', aggregateType: 'notion_page', aggregateId, payload: { pageId: 'pag-1' } });
      await dispatchOutboxOnce(tx, registry);
      expect(archived).toEqual(['pag-1']);
      const [ev] = await tx.select().from(s.outboxEvents).where(eq(s.outboxEvents.aggregateId, aggregateId));
      expect(ev!.status).toBe('PROCESSED');
    });
  });

  it('los handlers REALES del worker aplazan con su automatización en pausa (F-50 #13)', async () => {
    await isolated(async (tx, ctx) => {
      // Claves falsas: con la pausa, el handler tiene que parar ANTES de llamar a nadie. Si alguien vuelve a poner un
      // `return`, el evento sale PROCESSED y este test se pone en rojo.
      const registry = makeOutboxRegistry(
        { NOTION_API_KEY: 'x', TWENTY_API_URL: 'http://127.0.0.1:9', TWENTY_API_KEY: 'x' },
        createLogger({ service: 'test' }),
      );
      for (const [eventType, key] of [['notion.push', 'event.notion_push'], ['notion.archive', 'event.notion_push'], ['twenty.push', 'event.twenty_push']] as const) {
        await setAutomationStatus(tx, ctx, key, 'PAUSED');
        const aggregateId = crypto.randomUUID();
        await emitOutbox(tx, { organizationId: ctx.organizationId, eventType, aggregateType: 'project', aggregateId, payload: { pageId: 'p' } });
        await dispatchOutboxOnce(tx, registry);
        const [ev] = await tx.select().from(s.outboxEvents).where(eq(s.outboxEvents.aggregateId, aggregateId));
        expect(ev!.status, eventType).toBe('PENDING');
        expect(ev!.attempts, eventType).toBe(0);
      }
    });
  });

  it('un handler que aplaza (automatización en pausa) deja el evento PENDIENTE, sin gastar intento ni darlo por hecho', async () => {
    await isolated(async (tx, ctx) => {
      const aggregateId = crypto.randomUUID();
      await emitOutbox(tx, { organizationId: ctx.organizationId, eventType: 'test.deferred', aggregateType: 'x', aggregateId, payload: {} });
      const registry: OutboxRegistry = {
        'test.deferred': async () => {
          throw new OutboxDeferred('en pausa');
        },
      };
      await dispatchOutboxOnce(tx, registry);
      const [ev] = await tx.select().from(s.outboxEvents).where(eq(s.outboxEvents.aggregateId, aggregateId));
      expect(ev!.status).toBe('PENDING');
      expect(ev!.attempts).toBe(0);
      expect(ev!.availableAt.getTime()).toBeGreaterThan(Date.now());
    });
  });

  it('emitOutbox es atómico con la transacción que lo emite', async () => {
    await isolated(async (tx, ctx) => {
      const ok = crypto.randomUUID();
      const lost = crypto.randomUUID();
      await tx.transaction(async (t) => {
        await emitOutbox(t, { organizationId: ctx.organizationId, eventType: 'test.evt', aggregateType: 'x', aggregateId: ok, payload: { a: 1 } });
      });
      // Si la transacción del cambio se deshace, su evento también: no se manda nada de un cambio que no ocurrió.
      await tx
        .transaction(async (t) => {
          await emitOutbox(t, { organizationId: ctx.organizationId, eventType: 'test.evt', aggregateType: 'x', aggregateId: lost, payload: {} });
          throw new Error('falla el cambio');
        })
        .catch(() => {});
      const rows = await tx.select().from(s.outboxEvents).where(eq(s.outboxEvents.organizationId, ctx.organizationId));
      expect(rows.map((r) => r.aggregateId)).toEqual([ok]);
    });
  });
});

describe('oportunidad ganada → colaboración (sólo a petición)', () => {
  it('ganar una oportunidad NO crea nada; el comando del botón la crea (idempotente)', async () => {
    await isolated(async (tx, ctx) => {
      const client = await createClient(tx, ctx, { name: 'Cliente Auto' });
      const opp = await createOpportunity(tx, sync(ctx), { name: 'Trato grande', clientId: client.id, stage: 'QUALIFIED' });

      await changeOpportunityStage(tx, ctx, opp.id, 'WON');

      // La automatización por evento se eliminó el 2026-12-27: ganar no encola nada salvo el write-back del stage.
      const events = await tx.select().from(s.outboxEvents).where(eq(s.outboxEvents.aggregateId, opp.id));
      expect(events.map((e) => e.eventType).filter((t) => t !== 'twenty.push')).toEqual([]);
      expect(await tx.select().from(s.projects).where(eq(s.projects.opportunityId, opp.id))).toHaveLength(0);

      // Lo que hace el botón de la ficha: crea la colaboración, hereda el cliente y queda enlazada.
      const id = await createProjectFromWonOpportunity(tx, ctx, opp.id);
      const projs = await tx.select().from(s.projects).where(eq(s.projects.opportunityId, opp.id));
      expect(projs).toHaveLength(1);
      expect(projs[0]!.id).toBe(id);
      expect(projs[0]!.clientId).toBe(client.id);
      expect(projs[0]!.name).toBe('Trato grande');

      // Idempotencia: pulsarlo otra vez no crea una segunda.
      expect(await createProjectFromWonOpportunity(tx, ctx, opp.id)).toBe(id);
      expect(await tx.select().from(s.projects).where(eq(s.projects.opportunityId, opp.id))).toHaveLength(1);
    });
  });

  it('el histórico de procesos incluye los de la org y los globales, con el error de los fallidos', async () => {
    await isolated(async (tx, ctx) => {
      // Job de la organización + job global (los barridos y tareas de sistema no llevan organizationId).
      await enqueueJob(tx, { jobType: 'demo.export.org', payload: {}, organizationId: ctx.organizationId });
      await enqueueJob(tx, { jobType: 'demo.export.global', payload: {} });

      const types = (await listJobsForExport(tx, ctx)).map((j) => j.jobType);
      expect(types).toContain('demo.export.org');
      expect(types).toContain('demo.export.global'); // los globales también salen en la descarga

      // Un job que agota los intentos aparece en los errores recientes con su motivo. En el mundo aislado no hay
      // más trabajos que estos dos: el que se procesa es éste, no uno real (F-41).
      await tx.delete(s.jobs).where(eq(s.jobs.jobType, 'demo.export.global'));
      await tx.update(s.jobs).set({ jobType: 'demo.export.fail', maxAttempts: 1 }).where(eq(s.jobs.organizationId, ctx.organizationId));
      const failing: JobRegistry = {
        'demo.export.fail': async () => {
          throw new Error('explota a propósito');
        },
      };
      expect(await processNextJob(tx, failing, WORKER)).toBe('failed');
      const errors = await listRecentJobErrors(tx);
      expect(errors.some((e) => e.error.includes('explota a propósito'))).toBe(true);
    });
  });

  // F-24 — rotación del log de procesos: la tabla `jobs` es el "fichero activo" y al llenarse se cierra un lote.
  it('al superar el umbral se archiva lo TERMINADO y los procesos vivos se quedan', async () => {
    await isolated(async (tx, ctx) => {
      const marker = `rot-${crypto.randomUUID().slice(0, 8)}`;
      // 3 terminados + 1 vivo (PENDING).
      for (let i = 0; i < 3; i++) {
        const j = await enqueueJob(tx, { jobType: `${marker}.done`, payload: { i }, organizationId: ctx.organizationId });
        await tx.update(s.jobs).set({ status: 'COMPLETED', completedAt: new Date() }).where(eq(s.jobs.id, j.id));
      }
      const vivo = await enqueueJob(tx, { jobType: `${marker}.pending`, payload: {}, organizationId: ctx.organizationId });

      // Por debajo del umbral no pasa nada.
      expect(await rotateJobLog(tx, ctx, { maxRows: 10_000 })).toBeNull();

      const res = await rotateJobLog(tx, ctx, { maxRows: 1 });
      expect(res).not.toBeNull();
      expect(res!.seq).toBe(1);
      expect(res!.sizeBytes).toBeGreaterThan(0);

      // Lo terminado desaparece de la tabla caliente; lo vivo NO se toca.
      const quedan = await tx.select().from(s.jobs);
      expect(quedan.map((j) => j.id)).toEqual([vivo.id]);

      // El lote se lista y se descarga con su contenido real: exactamente los tres (ningún job ajeno).
      const archives = await listLogArchives(tx, ctx);
      expect(archives).toHaveLength(1);
      expect(archives[0]!.rowCount).toBe(3);
      const { csv } = await getLogArchiveCsv(tx, ctx, archives[0]!.id);
      expect(csv).toContain(`${marker}.done`);
      expect(csv).not.toContain(`${marker}.pending`);

      // El siguiente lote es el 2 (numeración incremental = "nombre del fichero").
      await tx.update(s.jobs).set({ status: 'COMPLETED' }).where(eq(s.jobs.id, vivo.id));
      const segundo = await rotateJobLog(tx, ctx, { maxRows: 1 });
      expect(segundo!.seq).toBe(2);
    });
  });

  it('la bandeja de salida rota igual: se archiva lo PROCESADO/DESCARTADO y lo pendiente y lo FALLIDO se quedan', async () => {
    await isolated(async (tx, ctx) => {
      for (const status of ['PROCESSED', 'DISCARDED', 'FAILED', 'PENDING']) {
        const aggregateId = crypto.randomUUID();
        await emitOutbox(tx, { organizationId: ctx.organizationId, eventType: 'demo.rot', aggregateType: 'demo', aggregateId, payload: {} });
        await tx.update(s.outboxEvents).set({ status }).where(eq(s.outboxEvents.aggregateId, aggregateId));
      }

      expect(await rotateOutboxLog(tx, ctx, { maxRows: 10_000 })).toBeNull(); // por debajo del umbral
      const res = await rotateOutboxLog(tx, ctx, { maxRows: 1 });
      expect(res!.kind).toBe('OUTBOX');
      expect(res!.rowCount).toBe(2); // ni el PENDING (vivo) ni el FAILED (sostiene F-22 y espera reintento)

      const vivos = await tx.select().from(s.outboxEvents);
      expect(vivos.map((e) => e.status).sort()).toEqual(['FAILED', 'PENDING']);

      // Los dos logs numeran sus lotes por separado.
      const archives = await listLogArchives(tx, ctx);
      expect(archives.filter((a) => a.kind === 'OUTBOX').map((a) => a.seq)).toEqual([1]);
      const { csv } = await getLogArchiveCsv(tx, ctx, archives[0]!.id);
      expect(csv.split('\n').filter((l) => l.includes('demo.rot'))).toHaveLength(2);
    });
  });
});
