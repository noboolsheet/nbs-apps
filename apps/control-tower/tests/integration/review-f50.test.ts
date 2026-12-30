import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import {
  createProject,
  createTask,
  createTaskIn,
  createClient,
  createOpportunity,
  changeOpportunityStage,
  createProjectFromWonOpportunity,
  archiveRecords,
  restoreRecords,
  purgeArchivedByIds,
  discardInboxItem,
  deleteInboxItem,
  addProjectAsset,
  retryFailedOutbox,
  discardFailedOutbox,
  requestIntegrationSync,
  connectIntegration,
  disconnectIntegration,
  createResource,
  updateResource,
  updateTask,
  createGoal,
  createFiscalObligation,
  updateFiscalObligation,
  updateFiscalObligationStatus,
  createNote,
  updateNote,
  createInboxChannel,
  regenerateInboxChannelToken,
  setInboxChannelStatus,
  createQuickNote,
  fileQuickNote,
  listQuickNotes,
  createKnowledgeItem,
  createDeliverable,
  createContact,
  updateContact,
  unlinkProjectAsset,
  createReviewItem,
  promoteReviewItemToKnowledge,
  getAutomationSpec,
  type OrgContext,
} from '@ct/application';

/** Tercera revisión (F-50): un test por arreglo que antes sólo cubrían los e2e, o nada. */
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
  const slug = `f50-${crypto.randomUUID().slice(0, 8)}`;
  await tx.insert(s.organizations).values({ id: organizationId, name: slug, slug, status: 'ACTIVE', settings: { timezone: 'Europe/Rome' } });
  await tx.insert(s.users).values({ id: userId, name: slug, email: `${slug}@ex.com` });
  await tx.insert(s.organizationMembers).values({ organizationId, userId, role: 'OWNER' });
  return { userId, organizationId, role: 'OWNER' };
}
const viewer = (c: OrgContext): OrgContext => ({ ...c, role: 'VIEWER' });
const sync = (c: OrgContext): OrgContext => ({ ...c, userId: 'system' });

beforeAll(async () => {
  await db.execute(sql`select 1`);
});
afterAll(async () => {
  await closeDb();
});

describe('F-50 #7 — la tarea creada desde un contexto va a ese contexto', () => {
  it('desde una colaboración: ni otro proyecto, ni un padre de otra colaboración, ni oportunidad, ni personal', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const aqui = await createProject(tx, ctx, { name: 'Aquí' });
      const otra = await createProject(tx, ctx, { name: 'Otra' });
      const padreAjeno = await createTask(tx, ctx, { title: 'Padre ajeno', projectId: otra.id });
      const t = await createTaskIn(tx, ctx, { projectId: aqui.id }, {
        title: 'Nueva',
        projectId: otra.id,
        parentTaskId: padreAjeno.id,
        personal: true,
      });
      expect(t).toMatchObject({ projectId: aqui.id, parentTaskId: null, opportunityId: null });
    });
  });

  it('desde una oportunidad: un projectId en el cuerpo no se la lleva a una colaboración', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const opp = await createOpportunity(tx, sync(ctx), { name: 'Trato', stage: 'QUALIFIED' });
      const p = await createProject(tx, ctx, { name: 'P' });
      const t = await createTaskIn(tx, ctx, { opportunityId: opp.id }, { title: 'Preventa', projectId: p.id });
      expect(t).toMatchObject({ opportunityId: opp.id, projectId: null });
    });
  });
});

describe('F-50 #9 — descartar sólo lo que sigue sin resolver', () => {
  it('una captura ya procesada no pasa a descartada', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const [row] = await tx
        .insert(s.knowledgeInbox)
        .values({ organizationId: ctx.organizationId, rawContent: 'x', sourceType: 'MANUAL', status: 'PROCESSED' })
        .returning();
      await expect(discardInboxItem(tx, ctx, row!.id)).rejects.toMatchObject({ code: 'INBOX_ALREADY_RESOLVED' });
      const [after] = await tx.select().from(s.knowledgeInbox).where(eq(s.knowledgeInbox.id, row!.id));
      expect(after!.status).toBe('PROCESSED');
      await expect(discardInboxItem(tx, ctx, crypto.randomUUID())).rejects.toMatchObject({ kind: 'NOT_FOUND' });
    });
  });
});

describe('F-50 #10 — la colaboración de una oportunidad ganada', () => {
  it('404 si la oportunidad no existe (antes «no está ganada»)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await expect(createProjectFromWonOpportunity(tx, ctx, crypto.randomUUID())).rejects.toMatchObject({
        kind: 'NOT_FOUND',
      });
    });
  });

  it('si la que tenía está archivada, la restaura en vez de crear otra', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const client = await createClient(tx, ctx, { name: 'Cliente' });
      const opp = await createOpportunity(tx, sync(ctx), { name: 'Trato', clientId: client.id, stage: 'QUALIFIED' });
      await changeOpportunityStage(tx, ctx, opp.id, 'WON');
      const first = await createProjectFromWonOpportunity(tx, ctx, opp.id);
      await archiveRecords(tx, ctx, { entityType: 'project', ids: [first!] });

      expect(await createProjectFromWonOpportunity(tx, ctx, opp.id)).toBe(first);
      const all = await tx.select().from(s.projects).where(eq(s.projects.opportunityId, opp.id));
      expect(all).toHaveLength(1);
      expect(all[0]!.archivedAt).toBeNull();
    });
  });
});

describe('F-50 #11 — un tipo de entidad que no existe es un 404, no un 500', () => {
  it('«constructor» y «toString» no pasan por archivables', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      for (const entityType of ['constructor', 'toString', '__proto__']) {
        const input = { entityType, ids: [crypto.randomUUID()] };
        await expect(archiveRecords(tx, ctx, input), entityType).rejects.toMatchObject({ kind: 'NOT_FOUND' });
        await expect(restoreRecords(tx, ctx, input), entityType).rejects.toMatchObject({ kind: 'NOT_FOUND' });
        await expect(purgeArchivedByIds(tx, ctx, input), entityType).rejects.toMatchObject({ kind: 'NOT_FOUND' });
      }
    });
  });
});

describe('F-50 #12 — reutilizable desde una colaboración, todo o nada', () => {
  it('si la colaboración no existe, el reutilizable no queda creado y suelto', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await expect(
        addProjectAsset(tx, ctx, crypto.randomUUID(), { name: 'Plantilla', assetType: 'TEMPLATE' }),
      ).rejects.toMatchObject({ kind: 'NOT_FOUND' });
      expect(await tx.select().from(s.assets).where(eq(s.assets.organizationId, ctx.organizationId))).toHaveLength(0);
    });
  });

  it('con una colaboración de verdad, lo crea y lo enlaza', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const p = await createProject(tx, ctx, { name: 'P' });
      const id = await addProjectAsset(tx, ctx, p.id, { name: 'Plantilla', assetType: 'TEMPLATE' });
      const links = await tx.select().from(s.projectAssets).where(eq(s.projectAssets.projectId, p.id));
      expect(links.map((l) => l.assetId)).toEqual([id]);
    });
  });
});

describe('F-50 #16 — escrituras que piden permiso', () => {
  it('un VIEWER no reintenta ni descarta envíos, ni lanza syncs, ni borra capturas', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const integ = await connectIntegration(tx, ctx, { provider: 'GITHUB', displayName: 'GitHub' });
      const [ev] = await tx
        .insert(s.outboxEvents)
        .values({ organizationId: ctx.organizationId, eventType: 'notion.push', aggregateType: 'x', aggregateId: crypto.randomUUID(), payload: {}, status: 'FAILED' })
        .returning();
      const [cap] = await tx
        .insert(s.knowledgeInbox)
        .values({ organizationId: ctx.organizationId, rawContent: 'x', sourceType: 'MANUAL', status: 'NEW' })
        .returning();
      const forbidden = { code: 'FORBIDDEN' };
      await expect(retryFailedOutbox(tx, viewer(ctx), ev!.id)).rejects.toMatchObject(forbidden);
      await expect(discardFailedOutbox(tx, viewer(ctx), ev!.id)).rejects.toMatchObject(forbidden);
      await expect(requestIntegrationSync(tx, viewer(ctx), integ.id)).rejects.toMatchObject(forbidden);
      await expect(deleteInboxItem(tx, { ...ctx, role: 'MEMBER' }, cap!.id)).rejects.toMatchObject(forbidden);

      // Y la dueña sí: el sync queda encolado como manual, y el envío vuelve a la cola.
      const job = await requestIntegrationSync(tx, ctx, integ.id);
      expect(job).toMatchObject({ jobType: 'integration.github.sync', payload: { manual: true } });
      expect(await retryFailedOutbox(tx, ctx, ev!.id)).toBe(true);
    });
  });
});

describe('F-50 #17 — una integración por proveedor, y sólo proveedores conocidos', () => {
  it('conectar dos veces el mismo proveedor deja una fila', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const a = await connectIntegration(tx, ctx, { provider: 'NOTION', displayName: 'Notion' });
      const b = await connectIntegration(tx, ctx, { provider: 'NOTION', displayName: 'Notion 2' });
      expect(b.id).toBe(a.id);
      const rows = await tx.select().from(s.integrations).where(eq(s.integrations.organizationId, ctx.organizationId));
      expect(rows).toHaveLength(1);
    });
  });

  it('la base rechaza un duplicado y un proveedor inventado', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await connectIntegration(tx, ctx, { provider: 'NOTION', displayName: 'Notion' });
      const row = { organizationId: ctx.organizationId, status: 'CONFIGURED', displayName: 'x' };
      // Savepoints: cada INSERT que falla se deshace solo, sin abortar la transacción del test.
      // Drizzle envuelve el error de Postgres: el nombre de la restricción viene en la causa.
      const violated = (provider: string) =>
        tx.transaction((t) => t.insert(s.integrations).values({ ...row, provider })).then(
          () => null,
          (e: { cause?: { constraint_name?: string } }) => e.cause?.constraint_name ?? null,
        );
      expect(await violated('NOTION')).toBe('integrations_org_provider_uq');
      expect(await violated('notion')).toBe('integrations_provider_check');
    });
  });
});

describe('F-50 — desconectar una integración es todo o nada', () => {
  it('desconectar Calendar borra su caché y la integración, y deja la huella', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const integ = await connectIntegration(tx, ctx, { provider: 'GCALENDAR', displayName: 'Calendar' });
      await tx.insert(s.calendarEvents).values({
        organizationId: ctx.organizationId,
        provider: 'GCALENDAR',
        externalId: 'e1',
        title: 'Evento',
        startAt: new Date(),
      } as typeof s.calendarEvents.$inferInsert);
      await disconnectIntegration(tx, ctx, integ.id);
      expect(await tx.select().from(s.calendarEvents).where(eq(s.calendarEvents.organizationId, ctx.organizationId))).toHaveLength(0);
      expect(await tx.select().from(s.integrations).where(eq(s.integrations.organizationId, ctx.organizationId))).toHaveLength(0);
      const audit = await tx
        .select()
        .from(s.auditLogs)
        .where(and(eq(s.auditLogs.organizationId, ctx.organizationId), eq(s.auditLogs.action, 'DISCONNECT')));
      expect(audit).toHaveLength(1);
    });
  });
});

describe('F-50 — lo que encontró la revisión de rutas', () => {
  it('un recurso de una colaboración sin cliente conserva el suyo; sin cliente ni colaboración no se queda', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const cliente = await createClient(tx, ctx, { name: 'Cliente' });
      const sinCliente = await createProject(tx, ctx, { name: 'Interna' });
      const conCliente = await createProject(tx, ctx, { name: 'Externa', clientId: cliente.id });
      const r = await createResource(tx, ctx, { name: 'Hosting', type: 'Servidor', clientId: cliente.id });
      expect((await updateResource(tx, ctx, r.id, { projectId: sinCliente.id })).clientId).toBe(cliente.id);
      const otro = await createClient(tx, ctx, { name: 'Otro' });
      await expect(updateResource(tx, ctx, r.id, { projectId: conCliente.id, clientId: otro.id })).rejects.toMatchObject({
        code: 'RESOURCE_CLIENT_MISMATCH',
      });
      await expect(updateResource(tx, ctx, r.id, { projectId: null, clientId: null })).rejects.toMatchObject({
        code: 'RESOURCE_NEEDS_OWNER',
      });
    });
  });

  it('una subtarea no se mueve sola a otra colaboración; reenviar su mismo sitio sí vale', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const a = await createProject(tx, ctx, { name: 'A' });
      const b = await createProject(tx, ctx, { name: 'B' });
      const madre = await createTask(tx, ctx, { title: 'Madre', projectId: a.id });
      const hija = await createTask(tx, ctx, { title: 'Hija', projectId: a.id, parentTaskId: madre.id });
      await expect(updateTask(tx, ctx, hija.id, { projectId: b.id })).rejects.toMatchObject({ code: 'SUBTASK_FOLLOWS_PARENT' });
      await expect(updateTask(tx, ctx, hija.id, { personal: true })).rejects.toMatchObject({ code: 'SUBTASK_FOLLOWS_PARENT' });
      expect((await updateTask(tx, ctx, hija.id, { projectId: a.id, title: 'Hija 2' })).title).toBe('Hija 2');
    });
  });

  it('el objetivo padre tiene que ser de la organización', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const ajena = await makeOrg(tx);
      const suyo = await createGoal(tx, ajena, { name: 'Ajeno' });
      await expect(createGoal(tx, ctx, { name: 'Hijo', parentGoalId: suyo.id })).rejects.toMatchObject({ kind: 'NOT_FOUND' });
      const mio = await createGoal(tx, ctx, { name: 'Mío' });
      expect((await createGoal(tx, ctx, { name: 'Hijo', parentGoalId: mio.id })).parentGoalId).toBe(mio.id);
    });
  });

  it('el catálogo de automatizaciones no confunde «constructor» con una automatización', () => {
    expect(getAutomationSpec('constructor')).toBeUndefined();
    expect(getAutomationSpec('__proto__')).toBeUndefined();
    expect(getAutomationSpec('toString')).toBeUndefined();
  });

  it('un vencimiento añadido a mano cambia de año con su fecha, y pagarlo/despagarlo deja huella en el movimiento', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const o = await createFiscalObligation(tx, ctx, { label: 'Commercialista', dueDate: '2026-12-20', estimatedAmount: 300 });
      expect(o.fiscalYear).toBe(2026);
      expect((await updateFiscalObligation(tx, ctx, o.id, { dueDate: '2027-01-10' })).fiscalYear).toBe(2027);

      const paid = await updateFiscalObligationStatus(tx, ctx, o.id, { status: 'PAID' });
      await updateFiscalObligationStatus(tx, ctx, o.id, { status: 'PENDING' });
      const events = await tx
        .select()
        .from(s.changeEvents)
        .where(and(eq(s.changeEvents.organizationId, ctx.organizationId), eq(s.changeEvents.entityType, 'payment'), eq(s.changeEvents.entityId, paid.paymentId!)));
      expect(events.map((e) => [(e.previousState as { status: string }).status, (e.newState as { status: string }).status])).toEqual([['PAID', 'PENDING']]);
    });
  });

  it('una nota sólo se cuelga de un registro que existe en la organización; un ADMIN no la ve como suya', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const ajena = await makeOrg(tx);
      const suyo = await createClient(tx, ajena, { name: 'Ajeno' });
      await expect(createNote(tx, ctx, { entityType: 'client', entityId: suyo.id, body: 'x' })).rejects.toMatchObject({ kind: 'NOT_FOUND' });
      const p = await createProject(tx, ctx, { name: 'P' });
      const [fase] = await tx.insert(s.projectPhases).values({ projectId: p.id, name: 'Fase', status: 'PLANNED', sortOrder: 0 }).returning();
      const n = await createNote(tx, ctx, { entityType: 'project_phase', entityId: fase!.id, body: 'en la fase' });

      // Otra persona: MEMBER no puede tocarla; ADMIN sí, pero no es «suya».
      const otraId = crypto.randomUUID();
      await tx.insert(s.users).values({ id: otraId, name: 'Otra', email: `${otraId}@ex.com` });
      await expect(updateNote(tx, { ...ctx, userId: otraId, role: 'MEMBER' }, n.id, { body: 'y' })).rejects.toMatchObject({ code: 'NOTE_NOT_YOURS' });
      expect((await updateNote(tx, { ...ctx, userId: otraId, role: 'ADMIN' }, n.id, { body: 'y' })).mine).toBe(false);
    });
  });

  it('regenerar el token de un canal y pausarlo dejan huella', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const { channel } = await createInboxChannel(tx, ctx, { name: 'Atajo' });
      await regenerateInboxChannelToken(tx, ctx, channel.id);
      await setInboxChannelStatus(tx, ctx, channel.id, { status: 'DISABLED' });
      const audit = await tx
        .select()
        .from(s.auditLogs)
        .where(and(eq(s.auditLogs.organizationId, ctx.organizationId), eq(s.auditLogs.entityId, channel.id), eq(s.auditLogs.action, 'UPDATE')));
      expect(audit.map((a) => a.metadata)).toEqual(expect.arrayContaining([{ tokenRegenerated: true }, { status: 'DISABLED' }]));
    });
  });

  it('una nota rápida cuyo destino no se puede crear sigue ahí, y el error es de validación (400), no un 500', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const n = await createQuickNote(tx, ctx, { body: `Enlace largo https://ejemplo.com/${'a'.repeat(2100)}` });
      await expect(fileQuickNote(tx, ctx, n.id, { destination: 'review_item' })).rejects.toMatchObject({ name: 'ZodError' });
      expect((await listQuickNotes(tx, ctx)).map((x) => x.id)).toEqual([n.id]);
    });
  });

  it('lo que nace terminado nace con su fecha de terminado', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      expect((await createProject(tx, ctx, { name: 'Ya entregada', status: 'DELIVERED' })).completedAt).not.toBeNull();
      expect((await createProject(tx, ctx, { name: 'En marcha' })).completedAt).toBeNull();
      const p = await createProject(tx, ctx, { name: 'P' });
      expect((await createDeliverable(tx, ctx, p.id, { name: 'E', status: 'DELIVERED' })).completedAt).not.toBeNull();
      const k = await createKnowledgeItem(tx, ctx, { title: 'K', status: 'APPROVED' });
      expect(k.reviewedAt).not.toBeNull();
      expect(k.approvedAt).not.toBeNull();
    });
  });

  it('un contacto no se queda sin nombre, apellido ni email', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const c = await createContact(tx, ctx, { firstName: 'Mar', email: 'mar@ex.com' });
      expect((await updateContact(tx, ctx, c.id, { firstName: null })).email).toBe('mar@ex.com');
      await expect(updateContact(tx, ctx, c.id, { email: null })).rejects.toMatchObject({ code: 'CONTACT_NEEDS_IDENTITY' });
    });
  });

  it('quitar un reutilizable que no estaba no deja huella', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const p = await createProject(tx, ctx, { name: 'P' });
      await unlinkProjectAsset(tx, ctx, p.id, crypto.randomUUID());
      const audit = await tx
        .select()
        .from(s.auditLogs)
        .where(and(eq(s.auditLogs.organizationId, ctx.organizationId), eq(s.auditLogs.entityId, p.id), eq(s.auditLogs.action, 'UPDATE')));
      expect(audit).toHaveLength(0);
    });
  });

  it('pasar «Por revisar» a la Biblioteca dos veces da un solo elemento', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const r = await createReviewItem(tx, ctx, { title: 'Artículo', url: 'https://ejemplo.com/a', status: 'REVIEWED' });
      const first = await promoteReviewItemToKnowledge(tx, ctx, r.id);
      await promoteReviewItemToKnowledge(tx, ctx, r.id).catch(() => null);
      const items = await tx.select().from(s.knowledgeItems).where(eq(s.knowledgeItems.organizationId, ctx.organizationId));
      expect(items).toHaveLength(1);
      expect(first).toBeTruthy();
    });
  });

  it('crear la colaboración de una oportunidad ganada restaura la archivada aunque quien lo pida sólo pueda escribir', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const opp = await createOpportunity(tx, sync(ctx), { name: 'Deal', stage: 'QUALIFIED' });
      await changeOpportunityStage(tx, ctx, opp.id, 'WON');
      const p = await createProjectFromWonOpportunity(tx, ctx, opp.id);
      await archiveRecords(tx, ctx, { entityType: 'project', ids: [p!] });
      expect(await createProjectFromWonOpportunity(tx, { ...ctx, role: 'MEMBER' }, opp.id)).toBe(p);
      const [row] = await tx.select().from(s.projects).where(eq(s.projects.id, p!));
      expect(row!.archivedAt).toBeNull();
    });
  });
});
