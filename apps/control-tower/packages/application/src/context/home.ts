import { and, eq, count, sum, desc, lt, lte, gt, gte, or, inArray, notInArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Database } from '@ct/db';
import {
  opportunities,
  tasks,
  deliverables,
  decisions,
  knowledgeInbox,
  projects,
  integrations,
  jobs,
  outboxEvents,
  organizations,
  calendarEvents,
  payments,
  fiscalObligations,
  contracts,
  clients,
} from '@ct/db/schema';
import { ACTIVE_TASK_STATUSES, CLOSED_PROJECT_STATUSES, CLOSED_OPPORTUNITY_STAGES } from '@ct/domain';
import { orgEq, type OrgContext } from '../auth/index';
import { financeSummary, listInvoices } from '../finance/index';
import { listProjects } from '../projects/index';
import { listRecentAudit } from '../audit/index';
import { resolveEntityNames } from '../maintenance/archive';
import { zonedDayRange } from '../integrations/index';
import { checkDbHealth } from '@ct/db';

/**
 * Context Service para Home (doc 3 §3A.3 / doc old_9 §12). Home es una PROYECCIÓN: todo es
 * derivado de las entidades existentes y cada item enlaza a su fuente. No es fuente de verdad.
 *
 * **Criterio de la vista (owner 2026-09-27):** un dato sólo está en Inicio si (a) pide una acción, (b) es una señal
 * de salud, y (c) **no está ya desplegado más abajo en la misma página**. Antes se incumplía lo tercero de forma
 * sistemática: la misma cosa aparecía como contador, como alerta de «Requiere atención» y como lista completa —
 * tareas vencidas, tareas de hoy, decisiones y proyectos, las cuatro—. Ahora cada dato vive en UN sitio:
 *  · lo que tiene lista en Home (tareas, proyectos, decisiones en revisión) **no** tiene contador ni alerta;
 *  · lo que NO tiene lista (carga de tareas abiertas, embudo, capturas) es un contador;
 *  · «Requiere atención» se queda sólo con lo que no aparece en ningún otro bloque.
 */

/**
 * Un aviso de «Requiere atención». Lleva **código y datos, no texto** (F-40, 2026-09-27): antes traía el `label` ya
 * escrito en español, o sea que esta capa decidía cómo se lee algo en pantalla y el diccionario dejaba de ser la
 * fuente única. Ahora la vista traduce `kind` con `params`.
 */
/**
 * Una cosa con fecha en los **próximos 30 días** (Fase 4, ADR-011): tareas, vencimientos fiscales, fines de contrato
 * y cobros de facturas, en UNA agenda ordenada por fecha. Como los avisos, lleva **datos y no texto** (F-40): el
 * título es el del registro (dato del usuario) y, en un vencimiento de plantilla, `fiscalKind` para que la vista lo
 * nombre. `amount` sólo en lo que es dinero.
 */
export interface AgendaItem {
  kind: 'task' | 'fiscal' | 'contract_end' | 'invoice_due';
  id: string;
  date: string;
  title: string | null;
  fiscalKind?: string;
  /** Cliente de un contrato o una factura; colaboración de una tarea. */
  context: string | null;
  contextId?: string | null;
  amount?: number | null;
  currencyCode?: string;
}

/** Horizonte de «lo que viene» en Inicio. Antes eran 7 días y sólo tareas. */
export const HOME_HORIZON_DAYS = 30;

/** Estados de una colaboración que cuentan como «activa» en Inicio: en marcha, aunque esté parada esperando algo. */
const LIVE_PROJECT_STATUSES = ['ACTIVE', 'BLOCKED', 'WAITING', 'REVIEW'];

export interface AttentionItem {
  kind: string;
  /** Datos para el texto: `{ name }` del proyecto en riesgo, `{ n }` de los entregables en revisión. */
  params?: Record<string, string | number>;
  href: string;
  severity: 'high' | 'medium';
}

function todayStr(now: Date, tz?: string | null): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

// Proyectos cerrados/archivados: sus tareas NO cuentan ni aparecen en Home (trabajo terminado). Requiere
// leftJoin de `projects` en la query. Las personales o de oportunidad no tienen proyecto (projectId NULL) → se conservan.
// Y oportunidades cerradas o archivadas (F-49 #12): sus tareas de preventa se quedan congeladas
// (`assertOpportunityNotFrozen`) los 7 días que tardan en archivarse, así que en Inicio sólo eran filas que no se
// podían completar. Va como subconsulta para no tener que añadir otro join a cada bloque.
const notInClosedWork = and(
  or(isNull(tasks.projectId), and(notInArray(projects.status, [...CLOSED_PROJECT_STATUSES]), isNull(projects.archivedAt))),
  or(
    isNull(tasks.opportunityId),
    sql`not exists (select 1 from ${opportunities} o where o.id = ${tasks.opportunityId} and (o.archived_at is not null or o.stage in (${sql.join(
      CLOSED_OPPORTUNITY_STAGES.map((st) => sql`${st}`),
      sql`, `,
    )})))`,
  ),
);

/**
 * Tareas vencidas: activas, sin archivar, con fecha anterior a hoy y fuera de colaboraciones cerradas (incluye
 * subtareas). **Una sola definición** para la lista de Inicio, su contador y el de la barra lateral: el contador
 * de Inicio no filtraba las archivadas y podía decir más de las que enseñaba la lista (2026-12-28).
 */
function overdueTaskWhere(ctx: OrgContext, today: string) {
  return and(
    orgEq(tasks.organizationId, ctx),
    isNull(tasks.archivedAt),
    inArray(tasks.status, [...ACTIVE_TASK_STATUSES]),
    isNotNull(tasks.dueDate),
    lt(tasks.dueDate, today),
    notInClosedWork,
  );
}

/** Capturas de la bandeja que esperan que alguien las procese. */
function pendingInboxWhere(ctx: OrgContext) {
  return and(orgEq(knowledgeInbox.organizationId, ctx), inArray(knowledgeInbox.status, ['NEW', 'PROCESSING']));
}

async function orgToday(db: Database, ctx: OrgContext, now: Date): Promise<{ tz: string | null; today: string }> {
  const [orgRow] = await db
    .select({ settings: organizations.settings })
    .from(organizations)
    .where(eq(organizations.id, ctx.organizationId));
  const tz = (orgRow?.settings as { timezone?: string } | null)?.timezone ?? null;
  return { tz, today: todayStr(now, tz) };
}

/**
 * Contadores de la barra lateral (plan UI/UX, fase 2): sólo lo que pide una acción y sale barato —tareas vencidas y
 * capturas por procesar—. Dos `count()` por página, con los mismos filtros que Inicio para que las cifras coincidan.
 */
export async function getNavCounts(db: Database, ctx: OrgContext): Promise<{ overdueTasks: number; inboxPending: number }> {
  const { today } = await orgToday(db, ctx, new Date());
  const [overdueTasks, inboxPending] = await Promise.all([
    toCount(db.select({ n: count() }).from(tasks).leftJoin(projects, eq(projects.id, tasks.projectId)).where(overdueTaskWhere(ctx, today))),
    toCount(db.select({ n: count() }).from(knowledgeInbox).where(pendingInboxWhere(ctx))),
  ]);
  return { overdueTasks, inboxPending };
}

async function toCount(query: Promise<{ n: number }[]>): Promise<number> {
  const rows = await query;
  return rows[0]?.n ?? 0;
}

export async function getHomeDashboard(db: Database, ctx: OrgContext) {
  const now = new Date();
  const { tz, today } = await orgToday(db, ctx, now);
  // Rango del día de hoy en el timezone de la org, para los eventos de calendario (Today's Events).
  const { dayStart, dayEnd } = zonedDayRange(now, tz);
  const timeFmt = new Intl.DateTimeFormat('es-ES', { timeZone: tz || 'UTC', hour: '2-digit', minute: '2-digit', hour12: false });

  // Ventana de «lo que viene»: de mañana a +30 días (Fase 4; antes +7 y sólo tareas). Home mostraba sólo vencidas y
  // HOY, así que una tarea para mañana —o sin fecha— era invisible desde aquí (owner 2026-09-27).
  const weekEnd = new Date(`${today}T00:00:00Z`);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + HOME_HORIZON_DAYS);
  const weekEndStr = weekEnd.toISOString().slice(0, 10);

  const [
    oppsOpenN,
    tasksOpenN,
    allProjects,
    todaysWork,
    upcoming,
    tasksNoDueN,
    todaysEventsRaw,
    overdue,
    overdueN,
    deliverablesReview,
    inboxPending,
    decisionsInReview,
    wonWithoutProject,
    paymentsPending,
    paymentsOverdue,
    integrationsAll,
    jobsPending,
    outboxPending,
    dbHealth,
    recentAudit,
    fiscalSoon,
    fiscalLate,
    contractsEnding,
    openInvoices,
  ] = await Promise.all([
    toCount(db.select({ n: count() }).from(opportunities).where(and(orgEq(opportunities.organizationId, ctx), isNull(opportunities.archivedAt), eq(opportunities.status, 'OPEN')))),
    toCount(db.select({ n: count() }).from(tasks).leftJoin(projects, eq(projects.id, tasks.projectId)).where(and(orgEq(tasks.organizationId, ctx), isNull(tasks.archivedAt), inArray(tasks.status, [...ACTIVE_TASK_STATUSES]), notInClosedWork))),
    listProjects(db, ctx),
    // Today's Work: sólo tareas activas de nivel superior con fecha == hoy (sin subtareas, vencidas ni completadas).
    // Las subtareas solo asoman fuera de su tarea madre cuando están VENCIDAS (bloque Overdue de abajo).
    db
      .select({ id: tasks.id, title: tasks.title, status: tasks.status, dueDate: tasks.dueDate, projectId: tasks.projectId })
      .from(tasks)
      .leftJoin(projects, eq(projects.id, tasks.projectId))
      .where(and(orgEq(tasks.organizationId, ctx), isNull(tasks.archivedAt), isNull(tasks.parentTaskId), inArray(tasks.status, [...ACTIVE_TASK_STATUSES]), eq(tasks.dueDate, today), notInClosedWork))
      .orderBy(tasks.dueDate)
      .limit(10),
    // Próximos 7 días (de mañana en adelante): lo que viene, que antes no se veía hasta el día mismo.
    db
      .select({ id: tasks.id, title: tasks.title, status: tasks.status, dueDate: tasks.dueDate, projectId: tasks.projectId })
      .from(tasks)
      .leftJoin(projects, eq(projects.id, tasks.projectId))
      .where(and(orgEq(tasks.organizationId, ctx), isNull(tasks.archivedAt), isNull(tasks.parentTaskId), inArray(tasks.status, [...ACTIVE_TASK_STATUSES]), gt(tasks.dueDate, today), lte(tasks.dueDate, weekEndStr), notInClosedWork))
      .orderBy(tasks.dueDate)
      .limit(20),
    // Tareas activas SIN fecha: no se listan (serían un cajón de sastre), pero se dice cuántas hay y se enlaza.
    toCount(
      db
        .select({ n: count() })
        .from(tasks)
        .leftJoin(projects, eq(projects.id, tasks.projectId))
        .where(and(orgEq(tasks.organizationId, ctx), isNull(tasks.archivedAt), isNull(tasks.parentTaskId), inArray(tasks.status, [...ACTIVE_TASK_STATUSES]), isNull(tasks.dueDate), notInClosedWork)),
    ),
    // Today's Events: eventos de calendario SÓLO de hoy (con hora dentro del día en tz de la org, o de día completo).
    db
      .select({ id: calendarEvents.id, title: calendarEvents.title, htmlLink: calendarEvents.htmlLink, startAt: calendarEvents.startAt, isAllDay: calendarEvents.isAllDay, location: calendarEvents.location })
      .from(calendarEvents)
      .where(
        and(
          orgEq(calendarEvents.organizationId, ctx),
          or(
            and(eq(calendarEvents.isAllDay, false), gte(calendarEvents.startAt, dayStart), lt(calendarEvents.startAt, dayEnd)),
            // Día completo que CUBRE hoy (F-49 #5), no sólo el que empieza hoy: fin exclusivo; sin fin, un día.
            and(
              eq(calendarEvents.isAllDay, true),
              lte(calendarEvents.startDate, today),
              sql`coalesce(${calendarEvents.endDate}, ${calendarEvents.startDate} + 1) > ${today}`,
            ),
          ),
        ),
      )
      .orderBy(calendarEvents.isAllDay, calendarEvents.startAt)
      .limit(30),
    // Overdue: activas con fecha ANTERIOR a hoy (se listan en Home, la más antigua primero) para reprogramar.
    db
      .select({ id: tasks.id, title: tasks.title, status: tasks.status, dueDate: tasks.dueDate, projectId: tasks.projectId })
      .from(tasks)
      .leftJoin(projects, eq(projects.id, tasks.projectId))
      .where(overdueTaskWhere(ctx, today))
      .orderBy(tasks.dueDate)
      .limit(25),
    // Contador de vencidas (exacto) para el aviso de Attention Required.
    toCount(db.select({ n: count() }).from(tasks).leftJoin(projects, eq(projects.id, tasks.projectId)).where(overdueTaskWhere(ctx, today))),
    toCount(db.select({ n: count() }).from(deliverables).where(and(orgEq(deliverables.organizationId, ctx), isNull(deliverables.archivedAt), eq(deliverables.status, 'REVIEW')))),
    toCount(db.select({ n: count() }).from(knowledgeInbox).where(pendingInboxWhere(ctx))),
    // Decisiones EN REVISIÓN, no «las últimas»: una decisión ya aprobada es lectura y su sitio es su sección; lo que
    // pide algo de ti es lo que está esperando que la cierres (owner 2026-09-27).
    db
      .select({ id: decisions.id, title: decisions.title, status: decisions.status, createdAt: decisions.createdAt })
      .from(decisions)
      .where(and(orgEq(decisions.organizationId, ctx), isNull(decisions.archivedAt), eq(decisions.status, 'REVIEW')))
      .orderBy(desc(decisions.createdAt))
      .limit(5),
    // Ganadas SIN proyecto: desde que la automatización del ganado está suspendida (el owner confirma cada vez),
    // este estado es normal y hay que PROPONERLO aquí; si no, una oportunidad ganada se queda sin proyecto y sin
    // que nada lo diga hasta que alguien entra en su ficha.
    db
      .select({ id: opportunities.id, name: opportunities.name })
      .from(opportunities)
      .leftJoin(projects, eq(projects.opportunityId, opportunities.id))
      .where(
        and(
          orgEq(opportunities.organizationId, ctx),
          eq(opportunities.status, 'WON'),
          isNull(opportunities.archivedAt),
          isNull(projects.id),
        ),
      )
      .limit(10),
    // DINERO (owner 2026-09-27: «cuánto debo o me deben»). Pendiente por dirección y moneda: IN = te deben,
    // OUT = debes. Sumar euros con dólares no significa nada, así que se agrupa por moneda y la vista pinta una
    // línea por cada una. Es la misma consulta que ya usa la página de Pagos.
    db
      .select({ direction: payments.direction, currencyCode: payments.currencyCode, total: sum(payments.amount), n: count() })
      .from(payments)
      .where(and(orgEq(payments.organizationId, ctx), isNull(payments.archivedAt), eq(payments.status, 'PENDING')))
      .groupBy(payments.direction, payments.currencyCode),
    // Y lo RETRASADO (pendiente con fecha pasada), que es lo que de verdad hay que mirar hoy. Antes sólo existía
    // como aviso con el número de pagos, sin importe: «2 pagos retrasados» no dice si son 40 € o 4.000 €.
    db
      .select({ direction: payments.direction, currencyCode: payments.currencyCode, total: sum(payments.amount), n: count() })
      .from(payments)
      .where(
        and(
          orgEq(payments.organizationId, ctx),
          isNull(payments.archivedAt),
          eq(payments.status, 'PENDING'),
          isNotNull(payments.dueDate),
          lt(payments.dueDate, today),
        ),
      )
      .groupBy(payments.direction, payments.currencyCode),
    toCount(db.select({ n: count() }).from(integrations).where(orgEq(integrations.organizationId, ctx))),
    toCount(db.select({ n: count() }).from(jobs).where(eq(jobs.status, 'PENDING'))),
    toCount(db.select({ n: count() }).from(outboxEvents).where(eq(outboxEvents.status, 'PENDING'))),
    checkDbHealth(),
    listRecentAudit(db, ctx, 5),
    // MariFer (Fase 4): vencimientos fiscales pendientes en la ventana…
    db
      .select()
      .from(fiscalObligations)
      .where(and(orgEq(fiscalObligations.organizationId, ctx), isNull(fiscalObligations.archivedAt), eq(fiscalObligations.status, 'PENDING'), gte(fiscalObligations.dueDate, today), lte(fiscalObligations.dueDate, weekEndStr)))
      .orderBy(fiscalObligations.dueDate)
      .limit(10),
    // …y los que ya pasaron sin marcarse pagados: no salen en ningún otro bloque, así que son un aviso.
    db
      .select()
      .from(fiscalObligations)
      .where(and(orgEq(fiscalObligations.organizationId, ctx), isNull(fiscalObligations.archivedAt), eq(fiscalObligations.status, 'PENDING'), lt(fiscalObligations.dueDate, today)))
      .orderBy(fiscalObligations.dueDate)
      .limit(5),
    // Contratos en vigor o firmados que terminan en la ventana: hay que renovarlos o cerrar sus colaboraciones.
    db
      .select({ id: contracts.id, title: contracts.title, endDate: contracts.endDate, clientId: contracts.clientId, clientName: clients.name })
      .from(contracts)
      .leftJoin(clients, eq(clients.id, contracts.clientId))
      .where(and(orgEq(contracts.organizationId, ctx), isNull(contracts.archivedAt), inArray(contracts.status, ['ACTIVE', 'SIGNED']), gte(contracts.endDate, today), lte(contracts.endDate, weekEndStr)))
      .orderBy(contracts.endDate)
      .limit(10),
    // Facturas emitidas (el cobro pendiente se deriva en `listInvoices`); se filtran abajo por fecha y saldo.
    listInvoices(db, ctx, {}),
  ]);

  const atRisk = allProjects.filter((p) => p.health === 'AT_RISK');
  // Colaboraciones en marcha (Fase 4): también las bloqueadas, en espera o en revisión — siguen siendo encargos vivos
  // y son justo las que piden mirar. `listProjects` ya las trae por próxima acción, la más cercana primero.
  const activeProjects = allProjects.filter((p) => LIVE_PROJECT_STATUSES.includes(p.status)).slice(0, 8);

  // Ni el título de relleno ni «Todo el día» se deciden aquí (F-40): se devuelve el dato —`title` puede ser null,
  // `isAllDay` es un booleano— y la vista pone el texto. La HORA sí se formatea aquí porque depende de la zona
  // horaria de la organización, que es dato del servidor, no de la interfaz.
  const todaysEvents = todaysEventsRaw.map((e) => ({
    id: e.id,
    title: e.title,
    href: e.htmlLink ?? null,
    isAllDay: e.isAllDay,
    time: e.isAllDay || !e.startAt ? null : timeFmt.format(e.startAt),
    location: e.location ?? null,
  }));

  // Actividad reciente con NOMBRE de la entidad («Actualizó el proyecto "Web Acme"») y, si el audit guardó un
  // estado/etapa, también el detalle: sin eso la lista decía sólo "Actualizó proyecto" y no informaba de nada.
  // Referencia a la que apunta una entrada del feed. Para una NOTA, el registro interesante no es la nota (que no
  // tiene ficha) sino **el registro del que habla**, que la auditoría guarda en `metadata.targetType/targetId`.
  const targetOf = (meta: Record<string, unknown>) =>
    typeof meta.targetType === 'string' && typeof meta.targetId === 'string'
      ? { entityType: meta.targetType, entityId: meta.targetId }
      : null;

  const metaOf = (a: (typeof recentAudit)[number]) => (a.metadata ?? {}) as Record<string, unknown>;

  // Un solo `resolveEntityNames` para las entidades del audit Y para los destinos de las notas: sólo resuelve las
  // que son archivables, que son justo las que tienen ficha o panel (las demás no se podrían abrir de todas formas).
  const names = await resolveEntityNames(db, ctx, [
    ...recentAudit.map((a) => ({ entityType: a.entityType, entityId: a.entityId ?? '' })),
    ...recentAudit.flatMap((a) => {
      const t = targetOf(metaOf(a));
      return t ? [t] : [];
    }),
  ]);

  const recentActivity = recentAudit.map((a) => {
    const meta = metaOf(a);
    const detail = [meta.status, meta.stage, meta.visibility]
      .filter((v): v is string => typeof v === 'string')
      .at(0);
    const target = targetOf(meta);
    const entityName = a.entityId ? (names.get(`${a.entityType}:${a.entityId}`) ?? null) : null;
    const targetName = target ? (names.get(`${target.entityType}:${target.entityId}`) ?? null) : null;
    // A DÓNDE lleva la entrada, si a algún sitio. Se decide aquí (con los nombres ya resueltos) y la web lo
    // traduce a ruta; la capa de aplicación no conoce rutas ni el registro del panel.
    //  · Un DELETE no enlaza a nada: el registro ya no existe y el enlace estaría roto por definición.
    //  · Una nota enlaza al registro del que habla, no a la nota.
    const linkTo =
      a.action === 'DELETE'
        ? null
        : target && targetName
          ? { ...target, label: targetName }
          : a.entityId && entityName
            ? { entityType: a.entityType, entityId: a.entityId, label: entityName }
            : null;
    return {
      action: a.action,
      entityType: a.entityType,
      entityName,
      detail: detail ?? null,
      /** Registro al que lleva esta entrada (ya con su nombre), o `null` si no hay nada que abrir. */
      linkTo,
      actorType: a.actorType,
      at: a.createdAt,
    };
  });

  /**
   * «Requiere atención» = **triaje de lo que no aparece en ningún otro bloque de esta página**. Se le quitaron las
   * cuatro alertas que repetían una lista de más abajo (tareas vencidas, tareas de hoy, decisiones en revisión y
   * capturas por procesar) y la de pagos retrasados, que ahora vive en el bloque de dinero **con su importe**.
   */
  const attention: AttentionItem[] = [];
  for (const p of atRisk) {
    attention.push({ kind: 'project_at_risk', params: { name: p.name }, href: `/projects/${p.id}`, severity: 'high' });
  }
  for (const o of fiscalLate) {
    // La vista nombra el vencimiento (por su tipo, o por su nombre si es uno añadido a mano).
    attention.push({
      kind: 'fiscal_overdue',
      params: { fiscalKind: o.kind, name: o.label ?? '', date: o.dueDate },
      href: '/marifer?tab=calendario',
      severity: 'high',
    });
  }
  for (const o of wonWithoutProject) {
    attention.push({
      kind: 'opportunity_won_no_project',
      params: { name: o.name },
      href: `/crm/opportunities/${o.id}`,
      severity: 'medium',
    });
  }
  if (deliverablesReview > 0) {
    attention.push({ kind: 'deliverables_review', params: { n: deliverablesReview }, href: '/projects', severity: 'medium' });
  }

  // El PROYECTO de cada tarea de Home: sin él, con varios proyectos activos no se sabe de cuál es cada tarea
  // (petición del owner). Se resuelve con `allProjects`, que ya está cargado: ninguna consulta nueva.
  const projectNameById = new Map(allProjects.map((p) => [p.id, p.name]));
  const withProject = <T extends { projectId: string | null }>(rows: T[]) =>
    rows.map((r) => ({
      ...r,
      projectName: r.projectId ? (projectNameById.get(r.projectId) ?? null) : null,
    }));

  /** Totales de dinero ya normalizados (la consulta devuelve `sum` como string). */
  const money = (rows: { direction: string; currencyCode: string; total: string | null; n: number }[]) =>
    rows.map((r) => ({
      direction: r.direction,
      currencyCode: r.currencyCode,
      total: Number(r.total ?? 0),
      count: Number(r.n),
    }));

  // MariFer (M49): facturado del año, lo que queda por apartar y lo pendiente de cobro. Es la MISMA función que la
  // sección, para que Inicio y MariFer no puedan enseñar dos «30 %» distintos.
  const finance = await financeSummary(db, ctx, Number(today.slice(0, 4)), today);

  // «Próximos 30 días»: todo lo que tiene fecha, en una sola agenda (Fase 4). Las tareas de HOY y las vencidas siguen
  // en sus bloques; las facturas vencidas están en el bloque de dinero con su importe; aquí sólo lo que VIENE.
  const projectNames = new Map(allProjects.map((p) => [p.id, p.name]));
  const agenda: AgendaItem[] = [
    ...upcoming.map((tk): AgendaItem => ({
      kind: 'task',
      id: tk.id,
      date: tk.dueDate!,
      title: tk.title,
      context: tk.projectId ? (projectNames.get(tk.projectId) ?? null) : null,
      contextId: tk.projectId,
    })),
    ...fiscalSoon.map((o): AgendaItem => ({
      kind: 'fiscal',
      id: o.id,
      date: o.dueDate,
      title: o.label,
      fiscalKind: o.kind,
      context: null,
      amount: o.estimatedAmount != null ? Number(o.estimatedAmount) : null,
      currencyCode: o.currencyCode,
    })),
    ...contractsEnding.map((c): AgendaItem => ({
      kind: 'contract_end',
      id: c.id,
      date: c.endDate!,
      title: c.title,
      context: c.clientName,
      contextId: c.clientId,
    })),
    ...openInvoices
      .filter((i) => i.status === 'ISSUED' && i.outstanding > 0.005 && i.dueDate != null && i.dueDate >= today && i.dueDate <= weekEndStr)
      .map((i): AgendaItem => ({
        kind: 'invoice_due',
        id: i.id,
        date: i.dueDate!,
        title: i.number,
        context: i.clientName,
        contextId: i.clientId,
        amount: i.outstanding,
        currencyCode: i.currencyCode,
      })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  // El tope de 10 de «Trabajo de hoy» es de la lista; el número del indicador tiene que ser el real.
  const todaysWorkTotal =
    todaysWork.length < 10
      ? todaysWork.length
      : await toCount(
          db
            .select({ n: count() })
            .from(tasks)
            .leftJoin(projects, eq(projects.id, tasks.projectId))
            .where(and(orgEq(tasks.organizationId, ctx), isNull(tasks.archivedAt), isNull(tasks.parentTaskId), inArray(tasks.status, [...ACTIVE_TASK_STATUSES]), eq(tasks.dueDate, today), notInClosedWork)),
        );
  return {
    /**
     * Carga de trabajo, embudo y bandeja. **Inicio ya no las pinta** desde la fase 4 del plan UI/UX (2026-12-29):
     * arriba van los cuatro indicadores del día y la bandeja tiene su contador en la barra lateral. Se siguen
     * calculando porque son tres `count()` baratos y los tests de integración las usan para comprobar el cierre de
     * oportunidades y la bandeja; si algún día estorban, se quitan con esos tests.
     */
    snapshot: {
      tasksOpen: tasksOpenN,
      opportunitiesOpen: oppsOpenN,
      inboxPending,
    },
    today,
    /** Zona horaria de la organización (o `null` = UTC): la vista la usa para el saludo y la fecha larga. */
    timezone: tz,
    money: { pending: money(paymentsPending), overdue: money(paymentsOverdue) },
    finance,
    attention,
    activeProjects,
    todaysWork: withProject(todaysWork),
    /** Cuántas hay HOY de verdad: la lista va topada a 10 y el indicador no puede contar la lista (F-49 #6). */
    todaysWorkTotal,
    upcoming: withProject(upcoming),
    agenda,
    horizonDays: HOME_HORIZON_DAYS,
    overdue: withProject(overdue),
    tasksNoDue: tasksNoDueN,
    overdueTasks: overdueN,
    todaysEvents,
    decisionsInReview,
    recentActivity,
    inboxPending,
    systemHealth: {
      db: dbHealth.ok,
      dbLatencyMs: dbHealth.latencyMs ?? null,
      integrations: integrationsAll,
      jobsPending,
      outboxPending,
    },
  };
}
