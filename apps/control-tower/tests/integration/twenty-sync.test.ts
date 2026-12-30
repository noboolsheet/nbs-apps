import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import { getDb, closeDb } from '@ct/db';
import * as s from '@ct/db/schema';
import {
  syncTwenty,
  resolveInternalId,
  updateTask,
  changeOpportunityStage,
  listFailedOutbox,
  retryFailedOutbox,
  discardFailedOutbox,
  type OrgContext,
} from '@ct/application';
import { TwentyAdapter, type TwentyDataSource, type TwentyRawRecord } from '@ct/integrations';

/**
 * M12 — sync idempotente de Twenty con un DataSource FIXTURE (sin Twenty real).
 * Aislado por transacción con rollback.
 */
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
  const slug = `tw-${crypto.randomUUID().slice(0, 8)}`;
  await tx.insert(s.organizations).values({ id: organizationId, name: slug, slug, status: 'ACTIVE' });
  await tx.insert(s.users).values({ id: userId, name: slug, email: `${slug}@ex.com` });
  await tx.insert(s.organizationMembers).values({ organizationId, userId, role: 'OWNER' });
  return { userId, organizationId, role: 'OWNER' };
}

class FixtureSource implements TwentyDataSource {
  constructor(
    private data: {
      companies: TwentyRawRecord[];
      people: TwentyRawRecord[];
      opportunities: TwentyRawRecord[];
      tasks?: TwentyRawRecord[];
    },
  ) {}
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
    return this.data.tasks ?? [];
  }
  async update() {
    // El sync (pull) no escribe; el write-back se prueba aparte (twenty-push.test.ts).
  }
}

function fixture() {
  return {
    companies: [
      { id: 'c1', name: 'Acme', industry: 'Retail' },
      { id: 'c2', name: 'Globex' },
    ],
    people: [{ id: 'p1', name: { firstName: 'Jane', lastName: 'Doe' }, emails: { primaryEmail: 'jane@acme.com' }, companyId: 'c1' }],
    opportunities: [{ id: 'o1', name: 'Acme deal', stage: 'PROPOSAL_SENT', companyId: 'c1' }],
  };
}

beforeAll(async () => {
  await db.execute(sql`select 1`);
});
afterAll(async () => {
  await closeDb();
});
/** Contexto del SYNC (actor SYSTEM), como lo invoca el worker: sólo el sistema crea oportunidades. */
const sync = (c: OrgContext): OrgContext => ({ ...c, userId: 'system' });


describe('twenty sync (fixture)', () => {
  it('primera ejecución crea entidades + external_identities', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const adapter = new TwentyAdapter(new FixtureSource(fixture()));
      const summary = await syncTwenty(tx, sync(ctx), adapter);
      expect(summary.companies.created).toBe(2);
      expect(summary.people.created).toBe(1);
      expect(summary.opportunities.created).toBe(1);

      const clients = await tx.select().from(s.clients).where(eq(s.clients.organizationId, ctx.organizationId));
      expect(clients).toHaveLength(2);
      // opp enlazada al client de c1 via identidad
      const c1Internal = await resolveInternalId(tx, ctx, 'TWENTY', 'company', 'c1');
      const [opp] = await tx.select().from(s.opportunities).where(eq(s.opportunities.organizationId, ctx.organizationId));
      expect(opp!.clientId).toBe(c1Internal);
      expect(opp!.stage).toBe('PROPOSAL_SENT');
    });
  });

  it('re-ejecutar es idempotente (no duplica; actualiza)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const data = fixture();
      await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(data)));
      // cambia el nombre de Acme en la "fuente" y re-sincroniza
      data.companies[0]!.name = 'Acme Corp';
      const second = await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(data)));
      expect(second.companies.created).toBe(0);
      expect(second.companies.updated).toBe(2);

      const clients = await tx.select().from(s.clients).where(eq(s.clients.organizationId, ctx.organizationId));
      expect(clients).toHaveLength(2); // sin duplicados
      const names = clients.map((c) => c.name).sort();
      expect(names).toContain('Acme Corp'); // proyección actualizada
      const identities = await tx.select().from(s.externalIdentities).where(eq(s.externalIdentities.organizationId, ctx.organizationId));
      expect(identities).toHaveLength(4); // 2 companies + 1 person + 1 opportunity
    });
  });

  it('guarda metadata.url (deep link "Open in CRM") cuando hay crmBaseUrl (F-1)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const adapter = new TwentyAdapter(new FixtureSource(fixture()));
      await syncTwenty(tx, sync(ctx), adapter, { crmBaseUrl: 'http://100.1.2.3:3000/' });
      const c1 = await resolveInternalId(tx, ctx, 'TWENTY', 'company', 'c1');
      const [ident] = await tx
        .select()
        .from(s.externalIdentities)
        .where(eq(s.externalIdentities.internalId, c1!));
      expect((ident!.metadata as { url?: string }).url).toBe('http://100.1.2.3:3000/object/company/c1');
    });
  });

  it('sin crmBaseUrl, metadata.url queda null', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(fixture())));
      const c1 = await resolveInternalId(tx, ctx, 'TWENTY', 'company', 'c1');
      const [ident] = await tx
        .select()
        .from(s.externalIdentities)
        .where(eq(s.externalIdentities.internalId, c1!));
      expect((ident!.metadata as { url?: string | null }).url).toBeNull();
    });
  });

  it('un registro inválido no aborta el resto del pull (resiliencia F-13)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      // c2 "Globex" trae un tipo de organización larguísimo → `createClient` lo rechaza (`industry` tiene tope);
      // c1 debe crearse igual. Desde el 2026-09-27 `industry` se llena del **Organization Type** de Twenty, así que
      // el dato inválido se inyecta por ese campo: por el viejo `industry` ya no entra nada.
      const data = fixture();
      (data.companies[1] as { organizationType?: string }).organizationType = 'x'.repeat(200);
      const summary = await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(data)));
      expect(summary.companies.created).toBe(1); // sólo Acme
      // Los saltados de REGISTROS se cuentan aparte de los avisos de configuración (`entity: 'config'`), que en
      // esta fixture incluyen «el campo de roles de relación no viene».
      const registros = summary.skipped.filter((k) => k.entity !== 'config');
      expect(registros).toHaveLength(1);
      expect(registros[0]).toMatchObject({ entity: 'company', externalId: 'c2' });
      const clients = await tx.select().from(s.clients).where(eq(s.clients.organizationId, ctx.organizationId));
      expect(clients.map((c) => c.name)).toContain('Acme');
      expect(clients.map((c) => c.name)).not.toContain('Globex');
    });
  });

  it('importa tasks de Twenty como tasks de CT (origen Twenty, sin proyecto)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const data = { ...fixture(), tasks: [{ id: 't1', title: 'Llamar a Acme', status: 'TODO', dueAt: '2026-12-31T10:00:00Z' }] };
      const summary = await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(data)));
      expect(summary.tasks.created).toBe(1);
      const [task] = await tx.select().from(s.tasks).where(and(eq(s.tasks.organizationId, ctx.organizationId), eq(s.tasks.title, 'Llamar a Acme')));
      expect(task!.status).toBe('TODO');
      expect(task!.dueDate).toBe('2026-12-31');
      expect(task!.projectId).toBeNull(); // Twenty no tiene proyecto
      const ids = await tx.select().from(s.externalIdentities).where(and(eq(s.externalIdentities.organizationId, ctx.organizationId), eq(s.externalIdentities.internalType, 'task')));
      expect(ids).toHaveLength(1);
    });
  });

  // ADR-009 (2026-09-26): título Y fecha de una task de Twenty son de Twenty. Antes la fecha se podía reprogramar
  // en CT y se empujaba con `taskPatch`; al retirarse el write-back, dejarla editable guardaría en CT una fecha que
  // Twenty no conoce y que desaparecería en el siguiente sync.
  it('un segundo sync re-sincroniza título Y fecha, y CT no deja reprogramar una task de Twenty', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const data = { ...fixture(), tasks: [{ id: 't1', title: 'Llamar a Acme', status: 'TODO', dueAt: '2026-12-31T10:00:00Z' }] };
      await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(data)));
      const [task] = await tx.select().from(s.tasks).where(and(eq(s.tasks.organizationId, ctx.organizationId), eq(s.tasks.title, 'Llamar a Acme')));

      // Reprogramar en CT ya no se permite: la fecha es de Twenty.
      await expect(updateTask(tx, ctx, task!.id, { dueDate: new Date('2027-03-01') })).rejects.toMatchObject({ code: 'FIELD_OWNED_EXTERNALLY' });

      // Y el pull reescribe las dos cosas.
      const data2 = { ...fixture(), tasks: [{ id: 't1', title: 'Llamar a Acme (act.)', status: 'TODO', dueAt: '2027-05-05T10:00:00Z' }] };
      await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(data2)));
      const [after] = await tx.select().from(s.tasks).where(eq(s.tasks.id, task!.id));
      expect(after!.title).toBe('Llamar a Acme (act.)');
      expect(after!.dueDate).toBe('2027-05-05');
    });
  });

  /**
   * ADR-010 — una Person con el rol `INDIVIDUAL_CLIENT` es un **cliente** de CT, no un contacto. Lo que hay que atar
   * no es el caso feliz, sino el **movimiento**: cuando alguien cambia de rol, su registro pasa de una familia a la
   * otra sin perder el enlace con Twenty y sin borrar nada (un proyecto o un pago pueden estar apuntando a la fila
   * vieja). Y que **sin el campo de roles no se reclasifique a nadie**.
   */
  it('una persona con INDIVIDUAL_CLIENT entra como CLIENTE, no como contacto', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const data = {
        ...fixture(),
        people: [
          { id: 'p1', name: { firstName: 'Jane', lastName: 'Doe' }, emails: { primaryEmail: 'jane@acme.com' }, companyId: 'c1' },
          { id: 'p2', name: { firstName: 'Luis', lastName: 'Particular' }, emails: { primaryEmail: 'luis@ex.com' }, relationshipRoles: ['INDIVIDUAL_CLIENT'] },
        ],
      };
      await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(data)));

      // Luis es cliente y NO contacto.
      const cl = await tx.select().from(s.clients).where(eq(s.clients.organizationId, ctx.organizationId));
      expect(cl.map((c) => c.name)).toContain('Luis Particular');
      const co = await tx.select().from(s.contacts).where(eq(s.contacts.organizationId, ctx.organizationId));
      expect(co.map((c) => c.email)).toEqual(['jane@acme.com']);

      // Su identidad apunta al CLIENTE, con el tipo interno correcto (si mintiera, la reconciliación lo borraría).
      const [ident] = await tx
        .select()
        .from(s.externalIdentities)
        .where(and(eq(s.externalIdentities.organizationId, ctx.organizationId), eq(s.externalIdentities.externalId, 'p2')));
      expect(ident!.internalType).toBe('client');
      expect(ident!.externalType).toBe('person');
      const luis = cl.find((c) => c.name === 'Luis Particular')!;
      expect(ident!.internalId).toBe(luis.id);
    });
  });

  it('si la persona cambia de rol, su registro se MUEVE y el viejo se archiva (no se borra)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const asContact = {
        ...fixture(),
        people: [{ id: 'p9', name: { firstName: 'Mar', lastName: 'Cambia' }, emails: { primaryEmail: 'mar@ex.com' }, relationshipRoles: ['COLLABORATOR'] }],
      };
      await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(asContact)));
      const [contacto] = await tx.select().from(s.contacts).where(and(eq(s.contacts.organizationId, ctx.organizationId), eq(s.contacts.email, 'mar@ex.com')));
      expect(contacto).toBeDefined();

      // En Twenty la marcan como cliente individual.
      const asClient = {
        ...fixture(),
        people: [{ id: 'p9', name: { firstName: 'Mar', lastName: 'Cambia' }, emails: { primaryEmail: 'mar@ex.com' }, relationshipRoles: ['INDIVIDUAL_CLIENT'] }],
      };
      await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(asClient)));

      // Ahora es cliente…
      const [clienteNuevo] = await tx.select().from(s.clients).where(and(eq(s.clients.organizationId, ctx.organizationId), eq(s.clients.name, 'Mar Cambia')));
      expect(clienteNuevo).toBeDefined();
      // …el contacto viejo sigue EXISTIENDO pero archivado (puede haber un proyecto o un pago apuntándolo)…
      const [contactoDespues] = await tx.select().from(s.contacts).where(eq(s.contacts.id, contacto!.id));
      expect(contactoDespues!.archivedAt).not.toBeNull();
      // …y la identidad apunta al cliente, con su tipo actualizado.
      const [ident] = await tx
        .select()
        .from(s.externalIdentities)
        .where(and(eq(s.externalIdentities.organizationId, ctx.organizationId), eq(s.externalIdentities.externalId, 'p9')));
      expect(ident!.internalType).toBe('client');
      expect(ident!.internalId).toBe(clienteNuevo!.id);

      // Un tercer sync no debe duplicar nada (idempotencia con la identidad re-apuntada).
      await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(asClient)));
      const clientes = await tx.select().from(s.clients).where(and(eq(s.clients.organizationId, ctx.organizationId), eq(s.clients.name, 'Mar Cambia')));
      expect(clientes).toHaveLength(1);
    });
  });

  it('sin el campo de roles NO se reclasifica a nadie, y el sync lo dice', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      // `fixture()` no trae el campo: en un Twenty donde se llame de otra forma, esto es lo que se ve.
      const summary = await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(fixture())));
      const co = await tx.select().from(s.contacts).where(eq(s.contacts.organizationId, ctx.organizationId));
      expect(co).toHaveLength(1); // Jane sigue siendo contacto
      expect(summary.skipped.some((k) => k.entity === 'config' && k.error.includes('roles de relación'))).toBe(true);
    });
  });

  /**
   * Roles de relación de las EMPRESAS (M46, owner 2026-10-03): la columna «Relación» de Clientes. Lo que importa aquí
   * es lo mismo que en el tipo de organización: que un campo que no viene **no borre** lo que ya estaba guardado.
   */
  it('guarda los roles de relación de la empresa y no los pisa si el campo deja de venir', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const conRoles = {
        ...fixture(),
        companies: [{ id: 'c1', name: 'Acme', relationshipRoles: ['Commercial Account', 'Supplier'] }],
        opportunities: [],
      };
      await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(conRoles)));
      const [acme] = await tx.select().from(s.clients).where(and(eq(s.clients.organizationId, ctx.organizationId), eq(s.clients.name, 'Acme')));
      expect(acme!.relationshipRoles).toEqual(['COMMERCIAL_ACCOUNT', 'SUPPLIER']);

      // Segundo sync SIN el campo (en ese Twenty se llama de otra forma): no se borra y se avisa.
      const sinCampo = { ...fixture(), companies: [{ id: 'c1', name: 'Acme' }], opportunities: [] };
      const summary = await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(sinCampo)));
      const [despues] = await tx.select().from(s.clients).where(eq(s.clients.id, acme!.id));
      expect(despues!.relationshipRoles).toEqual(['COMMERCIAL_ACCOUNT', 'SUPPLIER']);
      expect(
        summary.skipped.some((k) => k.entity === 'config' && k.error.includes('roles de relación de las empresas')),
      ).toBe(true);

      // Y si Twenty dice que ya no tiene ninguno, eso SÍ se escribe (vacío declarado ≠ campo ausente).
      const vacio = { ...fixture(), companies: [{ id: 'c1', name: 'Acme', relationshipRoles: [] }], opportunities: [] };
      await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(vacio)));
      const [limpio] = await tx.select().from(s.clients).where(eq(s.clients.id, acme!.id));
      expect(limpio!.relationshipRoles).toEqual([]);
    });
  });

  it('una etiqueta de rol de empresa que CT no conoce se avisa aparte de las de personas', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const data = {
        ...fixture(),
        companies: [{ id: 'c1', name: 'Acme', relationshipRoles: ['Investor'] }],
        people: [{ id: 'p1', name: { firstName: 'Jane', lastName: 'Doe' }, relationshipRoles: ['Inversor'] }],
        opportunities: [],
      };
      const summary = await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(data)));
      const avisos = summary.skipped.filter((k) => k.entity === 'config' && k.error.includes('no conoce'));
      // Dos avisos distintos: los vocabularios son distintos y hay que saber qué etiqueta alinear y dónde.
      expect(avisos).toHaveLength(2);
      expect(avisos.find((a) => a.error.includes('empresa'))!.externalId).toBe('Investor');
      expect(avisos.find((a) => !a.error.includes('empresa'))!.externalId).toBe('Inversor');
      const [acme] = await tx.select().from(s.clients).where(and(eq(s.clients.organizationId, ctx.organizationId), eq(s.clients.name, 'Acme')));
      expect(acme!.relationshipRoles).toEqual([]); // lo desconocido no se guarda
    });
  });

  it('mantiene el aislamiento por organización', async () => {
    await inRollback(async (tx) => {
      const a = await makeOrg(tx);
      const b = await makeOrg(tx);
      await syncTwenty(tx, sync(a), new TwentyAdapter(new FixtureSource(fixture())));
      const bClients = await tx.select().from(s.clients).where(eq(s.clients.organizationId, b.organizationId));
      expect(bClients).toHaveLength(0);
    });
  });

  // El write-back a Twenty puede fallar (p. ej. Twenty rechaza el valor de `stage`). Si además el pull reescribiera
  // la fila con el dato viejo, el cambio del usuario desaparecería sin dejar rastro — el síntoma que reportó el owner.
  it('el pull NO pisa un cambio local cuyo write-back está pendiente o falló', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const data = fixture();
      await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(data)));
      const oppId = (await resolveInternalId(tx, ctx, 'TWENTY', 'opportunity', 'o1'))!;

      // El usuario mueve la oportunidad en CT → queda un `twenty.push` PENDING (aún no ha llegado a Twenty).
      await changeOpportunityStage(tx, ctx, oppId, 'NEGOTIATION');
      const [pending] = await tx
        .select()
        .from(s.outboxEvents)
        .where(and(eq(s.outboxEvents.organizationId, ctx.organizationId), eq(s.outboxEvents.eventType, 'twenty.push')));
      expect(pending).toBeDefined();
      // Simula que el envío agotó los reintentos (Twenty rechazó el stage).
      await tx
        .update(s.outboxEvents)
        .set({ status: 'FAILED', lastError: 'Twenty: stage no válido' })
        .where(eq(s.outboxEvents.id, pending!.id));

      // El sync trae la oportunidad con el stage VIEJO…
      const summary = await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(data)));

      // …y NO la sobrescribe: el cambio del usuario sigue ahí, y el motivo queda en los saltados del run.
      const [opp] = await tx.select().from(s.opportunities).where(eq(s.opportunities.id, oppId));
      expect(opp!.stage).toBe('NEGOTIATION');
      expect(summary.opportunities.updated).toBe(0);
      expect(summary.skipped.map((k) => k.entity)).toContain('opportunity');

      // El fallo es visible y reintentable desde la app.
      const failed = await listFailedOutbox(tx, ctx.organizationId);
      expect(failed).toHaveLength(1);
      expect(failed[0]!.lastError).toContain('stage no válido');
      expect(await retryFailedOutbox(tx, ctx, failed[0]!.id)).toBe(true);
      expect(await listFailedOutbox(tx, ctx.organizationId)).toHaveLength(0);
    });
  });

  it('sin push pendiente, el pull sí actualiza (Twenty sigue siendo dueño del stage)', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const data = fixture();
      await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(data)));
      data.opportunities[0]!.stage = 'NEGOTIATION';
      await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(data)));
      const oppId = (await resolveInternalId(tx, ctx, 'TWENTY', 'opportunity', 'o1'))!;
      const [opp] = await tx.select().from(s.opportunities).where(eq(s.opportunities.id, oppId));
      expect(opp!.stage).toBe('NEGOTIATION');
    });
  });

  it('descartar un envío fallido lo cierra: deja de avisar y el pull vuelve a actualizar ese registro', async () => {
    await inRollback(async (tx) => {
      const ctx = await makeOrg(tx);
      const data = fixture();
      await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(data)));
      const oppId = (await resolveInternalId(tx, ctx, 'TWENTY', 'opportunity', 'o1'))!;

      await changeOpportunityStage(tx, ctx, oppId, 'NEGOTIATION');
      const [push] = await tx
        .select()
        .from(s.outboxEvents)
        .where(and(eq(s.outboxEvents.organizationId, ctx.organizationId), eq(s.outboxEvents.eventType, 'twenty.push')));
      await tx.update(s.outboxEvents).set({ status: 'FAILED', lastError: 'Twenty: stage no válido' }).where(eq(s.outboxEvents.id, push!.id));

      // El owner lo arregla a mano en Twenty y da el envío por cerrado.
      expect(await discardFailedOutbox(tx, ctx, push!.id)).toBe(true);
      expect(await listFailedOutbox(tx, ctx.organizationId)).toHaveLength(0); // deja de avisar

      // Y el pull vuelve a mandar sobre esa oportunidad (antes se saltaba para no perder el cambio local).
      data.opportunities[0]!.stage = 'WON';
      const summary = await syncTwenty(tx, sync(ctx), new TwentyAdapter(new FixtureSource(data)));
      expect(summary.opportunities.updated).toBe(1);
      const [opp] = await tx.select().from(s.opportunities).where(eq(s.opportunities.id, oppId));
      expect(opp!.stage).toBe('WON');
    });
  });
});
