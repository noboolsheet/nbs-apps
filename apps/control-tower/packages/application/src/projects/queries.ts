import { and, eq, asc, desc, count, sql, isNotNull, isNull, inArray, notInArray, lt, or } from 'drizzle-orm';
import type { Database } from '@ct/db';
import {
  projects,
  projectPhases,
  tasks,
  deliverables,
  clients,
  contacts,
  opportunities,
  services,
  contracts,
  assets,
  projectAssets,
} from '@ct/db/schema';
import {
  deriveProjectHealthDetail,
  computeProgress,
  ACTIVE_TASK_STATUSES,
  CLOSED_PROJECT_STATUSES,
  CLOSED_OPPORTUNITY_STAGES,
  type ProjectHealth,
  type ProjectHealthReason,
  type ProjectStatus,
} from '@ct/domain';

/**
 * Condición (para queries que hacen leftJoin de `projects`): la tarea NO pertenece a un proyecto cerrado/
 * archivado. Las tareas personales o de oportunidad no tienen proyecto (projectId NULL) → se conservan.
 */
function notInClosedProject() {
  return or(
    isNull(tasks.projectId),
    and(notInArray(projects.status, [...CLOSED_PROJECT_STATUSES]), isNull(projects.archivedAt)),
  );
}
import { orgEq, type OrgContext } from '../auth/index';
import { notFound } from '../errors';
import { rowCap } from '../list-limit';
import { orgTimezoneOf } from '../finance/index';

/** Consultas del módulo Projects, con datos derivados (health, progress). */

type ProjectRow = typeof projects.$inferSelect;
export interface ProjectWithDerived extends ProjectRow {
  taskTotal: number;
  taskDone: number;
  progress: number;
  health: ProjectHealth;
  /** POR QUÉ la salud no es «Saludable» (null si lo es). Lo pinta la ficha: «En riesgo» sin motivo no informaba. */
  healthReason: ProjectHealthReason | null;
  /** Fecha objetivo pasada, cuando el motivo es `TARGET_DATE_PASSED`. */
  healthTargetDate: string | null;
  clientName: string | null;
  contactName: string | null;
  /** El «tipo» de la colaboración es su servicio (ADR-011). */
  serviceName: string | null;
}

/** Nombre mostrable de un contacto: "Nombre Apellido" o email. */
function contactLabel(c: { firstName: string | null; lastName: string | null; email: string | null }): string | null {
  // Sin nombre ni email: `null`, y la vista pone su raya (F-40; antes se escribía «(contacto)» aquí, F-49 #20).
  return [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.email || null;
}

/** Cuenta tasks (total y done) por proyecto para una organización. */
async function taskCountsByProject(db: Database, ctx: OrgContext) {
  const rows = await db
    .select({
      projectId: tasks.projectId,
      total: count(),
      done: sql<number>`sum(case when ${tasks.status} = 'DONE' then 1 else 0 end)`,
    })
    .from(tasks)
    // Solo tareas de nivel superior (sin subtareas) y sin archivadas: es el mismo criterio con el que la FICHA del
    // proyecto calcula su progreso, y sin el `archivedAt` la lista y la ficha daban porcentajes distintos.
    .where(
      and(
        orgEq(tasks.organizationId, ctx),
        isNotNull(tasks.projectId),
        isNull(tasks.parentTaskId),
        isNull(tasks.archivedAt),
      ),
    )
    .groupBy(tasks.projectId);
  const map = new Map<string, { total: number; done: number }>();
  for (const r of rows) {
    if (r.projectId) map.set(r.projectId, { total: Number(r.total), done: Number(r.done) });
  }
  return map;
}

/** Hoy en la zona de la organización (`YYYY-MM-DD`), el mismo «hoy» que Inicio y las tareas vencidas. */
async function orgTodayOf(db: Database, ctx: OrgContext): Promise<string> {
  return new Intl.DateTimeFormat('en-CA', { timeZone: await orgTimezoneOf(db, ctx) }).format(new Date());
}

function enrich(
  p: ProjectRow,
  counts: { total: number; done: number } | undefined,
  today: string,
  clientName: string | null,
  contactName: string | null,
  serviceName: string | null = null,
): ProjectWithDerived {
  const total = counts?.total ?? 0;
  const done = counts?.done ?? 0;
  const healthDetail = deriveProjectHealthDetail({ status: p.status as ProjectStatus, targetDate: p.targetDate }, today);
  return {
    ...p,
    taskTotal: total,
    taskDone: done,
    progress: computeProgress(done, total),
    health: healthDetail.health,
    healthReason: healthDetail.reason,
    healthTargetDate: healthDetail.targetDate,
    clientName,
    contactName,
    serviceName,
  };
}

export async function listProjects(
  db: Database,
  ctx: OrgContext,
  filter?: { clientId?: string; type?: string; id?: string },
  /** Tope de la página que la pinta (F-28). Sin él no hay límite: la misma función alimenta los desplegables de
   *  relación y el dashboard, donde recortar en silencio sería peor que una lista larga. */
  limit?: number,
): Promise<ProjectWithDerived[]> {
  const today = await orgTodayOf(db, ctx);
  const where = and(
    orgEq(projects.organizationId, ctx),
    isNull(projects.archivedAt),
    filter?.clientId ? eq(projects.clientId, filter.clientId) : undefined,
    filter?.type ? eq(projects.type, filter.type) : undefined,
    // Una sola (el push en tiempo real a Notion): misma forma enriquecida, sin cargar la lista.
    filter?.id ? eq(projects.id, filter.id) : undefined,
  );
  const [rows, counts, clientRows, contactRows, serviceRows] = await Promise.all([
    // ADR-011: lo que tiene una próxima acción con fecha va primero (la más cercana arriba); lo demás, por creación.
    db
      .select()
      .from(projects)
      .where(where)
      .orderBy(sql`${projects.nextActionDate} asc nulls last`, desc(projects.createdAt))
      .limit(rowCap(limit)),
    taskCountsByProject(db, ctx),
    db.select({ id: clients.id, name: clients.name }).from(clients).where(orgEq(clients.organizationId, ctx)),
    db.select({ id: contacts.id, firstName: contacts.firstName, lastName: contacts.lastName, email: contacts.email }).from(contacts).where(orgEq(contacts.organizationId, ctx)),
    db.select({ id: services.id, name: services.name }).from(services).where(orgEq(services.organizationId, ctx)),
  ]);
  const clientById = new Map(clientRows.map((c) => [c.id, c.name]));
  const contactById = new Map(contactRows.map((c) => [c.id, contactLabel(c)]));
  const serviceById = new Map(serviceRows.map((s) => [s.id, s.name]));
  return rows.map((p) =>
    enrich(
      p,
      counts.get(p.id),
      today,
      p.clientId ? (clientById.get(p.clientId) ?? null) : null,
      p.contactId ? (contactById.get(p.contactId) ?? null) : null,
      p.serviceId ? (serviceById.get(p.serviceId) ?? null) : null,
    ),
  );
}

/**
 * Proyecto creado a partir de una oportunidad, si existe. Lo usa la ficha de la oportunidad para decidir entre
 * ofrecer «Crear proyecto» o enlazar al que ya hay — desde que la automatización del ganado está suspendida (el
 * owner quiere confirmarlo cada vez), ese estado intermedio «ganada y todavía sin proyecto» es normal y visible.
 */
export async function getProjectByOpportunity(db: Database, ctx: OrgContext, opportunityId: string) {
  const [row] = await db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(and(eq(projects.opportunityId, opportunityId), orgEq(projects.organizationId, ctx)));
  return row ?? null;
}

export async function getProjectDetail(db: Database, ctx: OrgContext, id: string) {
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), orgEq(projects.organizationId, ctx)));
  if (!project) throw notFound('project');

  const [phases, projectTasks, projectDeliverables] = await Promise.all([
    db.select().from(projectPhases).where(eq(projectPhases.projectId, id)).orderBy(asc(projectPhases.sortOrder)),
    db
      .select()
      .from(tasks)
      // Solo tareas de nivel superior: las subtareas se ven dentro de su tarea madre, no en la ficha del proyecto.
      .where(and(eq(tasks.projectId, id), orgEq(tasks.organizationId, ctx), isNull(tasks.archivedAt), isNull(tasks.parentTaskId)))
      .orderBy(desc(tasks.createdAt)),
    db
      .select()
      .from(deliverables)
      .where(and(eq(deliverables.projectId, id), orgEq(deliverables.organizationId, ctx), isNull(deliverables.archivedAt)))
      // E-12: orden manual primero; lo que no se ha arrastrado nunca desempata por fecha, como antes.
      .orderBy(asc(deliverables.sortOrder), desc(deliverables.createdAt)),
  ]);

  const done = projectTasks.filter((t) => t.status === 'DONE').length;
  const clientName = project.clientId
    ? ((await db.select({ name: clients.name }).from(clients).where(and(eq(clients.id, project.clientId), orgEq(clients.organizationId, ctx))))[0]?.name ?? null)
    : null;
  const contactRow = project.contactId
    ? (await db.select({ firstName: contacts.firstName, lastName: contacts.lastName, email: contacts.email }).from(contacts).where(and(eq(contacts.id, project.contactId), orgEq(contacts.organizationId, ctx))))[0]
    : undefined;
  const contactName = contactRow ? contactLabel(contactRow) : null;
  const serviceName = project.serviceId
    ? ((await db.select({ name: services.name }).from(services).where(and(eq(services.id, project.serviceId), orgEq(services.organizationId, ctx))))[0]?.name ?? null)
    : null;
  const enriched = enrich(project, { total: projectTasks.length, done }, await orgTodayOf(db, ctx), clientName, contactName, serviceName);

  // M48: el contrato que cubre la colaboración, para enlazarlo desde la ficha.
  const contract = project.contractId
    ? ((await db
        .select({ id: contracts.id, title: contracts.title, status: contracts.status, endDate: contracts.endDate })
        .from(contracts)
        .where(and(eq(contracts.id, project.contractId), orgEq(contracts.organizationId, ctx))))[0] ?? null)
    : null;

  return { project: enriched, phases, tasks: projectTasks, deliverables: projectDeliverables, contract };
}

export async function getTask(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), orgEq(tasks.organizationId, ctx)));
  if (!row) throw notFound('task');
  return row;
}

export async function getDeliverable(db: Database, ctx: OrgContext, id: string) {
  const [row] = await db
    .select()
    .from(deliverables)
    .where(and(eq(deliverables.id, id), orgEq(deliverables.organizationId, ctx)));
  if (!row) throw notFound('deliverable');
  return row;
}

/**
 * Todas las tareas ACTIVAS de la org (TODO/IN_PROGRESS/BLOCKED) con el nombre de su proyecto, para la
 * vista global de tareas (Fase 4). El bucketing por fecha/prioridad se hace en la capa de presentación.
 */
export function listActiveTasks(db: Database, ctx: OrgContext, limit?: number) {
  // Sólo tareas de nivel superior (las subtareas viven dentro del detalle de su tarea).
  return db
    .select({
      id: tasks.id,
      title: tasks.title,
      status: tasks.status,
      priority: tasks.priority,
      dueDate: tasks.dueDate,
      projectId: tasks.projectId,
      projectName: projects.name,
      personal: tasks.personal,
    })
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    // Las tareas de oportunidad tienen su propia vista (/crm/opportunities/tasks) → aquí se excluyen.
    // Se excluyen también las de proyectos cerrados/archivados (trabajo terminado).
    .where(and(orgEq(tasks.organizationId, ctx), isNull(tasks.archivedAt), isNull(tasks.parentTaskId), isNull(tasks.opportunityId), inArray(tasks.status, [...ACTIVE_TASK_STATUSES]), notInClosedProject()))
    .orderBy(asc(tasks.dueDate))
    .limit(rowCap(limit));
}

/**
 * Tareas VENCIDAS de la org (fecha anterior a `today`) para la sección "Vencidas" de la vista global (/tasks).
 * A diferencia de `listActiveTasks`, INCLUYE subtareas y tareas de oportunidad (preventa) — igual que el
 * dashboard de Home —, porque una tarea vencida hay que reprogramarla exista donde exista. Trae el nombre del
 * proyecto y de la oportunidad para etiquetar su origen. `today` en formato 'YYYY-MM-DD' (zona horaria de la org).
 */
export function listOverdueTasks(db: Database, ctx: OrgContext, today: string, limit?: number) {
  return db
    .select({
      id: tasks.id,
      title: tasks.title,
      status: tasks.status,
      priority: tasks.priority,
      dueDate: tasks.dueDate,
      projectId: tasks.projectId,
      projectName: projects.name,
      opportunityId: tasks.opportunityId,
      opportunityName: opportunities.name,
      parentTaskId: tasks.parentTaskId,
      personal: tasks.personal,
    })
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .leftJoin(opportunities, eq(opportunities.id, tasks.opportunityId))
    // Excluye subtareas: solo viven dentro de su tarea madre (en Home sí aparecen las subtareas vencidas).
    // Excluye también las de proyectos cerrados/archivados.
    .where(and(orgEq(tasks.organizationId, ctx), isNull(tasks.archivedAt), isNull(tasks.parentTaskId), inArray(tasks.status, [...ACTIVE_TASK_STATUSES]), isNotNull(tasks.dueDate), lt(tasks.dueDate, today), notInClosedProject()))
    .orderBy(asc(tasks.dueDate))
    .limit(rowCap(limit));
}

/** Estado de un proyecto (o null si no existe/otra org). Ligero: para saber si está CLOSED (congelado). */
export async function getProjectStatus(db: Database, ctx: OrgContext, id: string): Promise<string | null> {
  const [row] = await db
    .select({ status: projects.status })
    .from(projects)
    .where(and(eq(projects.id, id), orgEq(projects.organizationId, ctx)));
  return row?.status ?? null;
}

/** Tareas cerradas (DONE + CANCELLED) de nivel superior, para la pestaña "Completadas" de /tasks. */
export function listCompletedTasks(db: Database, ctx: OrgContext, limit?: number) {
  return db
    .select({
      id: tasks.id,
      title: tasks.title,
      status: tasks.status,
      priority: tasks.priority,
      dueDate: tasks.dueDate,
      completedAt: tasks.completedAt,
      projectId: tasks.projectId,
      projectName: projects.name,
      personal: tasks.personal,
    })
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    // Excluye también las de proyectos cerrados/archivados: si el proyecto ya no está activo, sus tareas
    // (hechas o canceladas) no tienen sentido en la lista universal — igual que en las vistas de activas/vencidas.
    .where(and(orgEq(tasks.organizationId, ctx), isNull(tasks.archivedAt), isNull(tasks.parentTaskId), isNull(tasks.opportunityId), inArray(tasks.status, ['DONE', 'CANCELLED']), notInClosedProject()))
    // Recencia de cierre: las canceladas no tienen completedAt (solo se setea en DONE) → coalesce con updatedAt.
    .orderBy(desc(sql`coalesce(${tasks.completedAt}, ${tasks.updatedAt})`))
    .limit(rowCap(limit));
}

/** Una fase de proyecto (para el panel de edición). Verifica pertenencia a la org vía su proyecto. */
export async function getProjectPhase(db: Database, ctx: OrgContext, id: string) {
  const [phase] = await db.select().from(projectPhases).where(eq(projectPhases.id, id));
  if (!phase) throw notFound('project_phase');
  const [proj] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, phase.projectId), orgEq(projects.organizationId, ctx)));
  if (!proj) throw notFound('project_phase');
  return phase;
}

/** Subtareas (hijas) de una tarea, todas (incluidas completadas), para el detalle. */
export function listSubtasks(db: Database, ctx: OrgContext, parentTaskId: string) {
  return db
    .select()
    .from(tasks)
    .where(and(orgEq(tasks.organizationId, ctx), isNull(tasks.archivedAt), eq(tasks.parentTaskId, parentTaskId)))
    // E-12: orden manual primero; las que nunca se han arrastrado (sort_order 0) desempatan por antigüedad.
    .orderBy(asc(tasks.sortOrder), asc(tasks.createdAt));
}

export function listProjectTasks(db: Database, ctx: OrgContext, projectId: string) {
  return db
    .select()
    .from(tasks)
    // Solo tareas de nivel superior: las subtareas viven dentro de su tarea madre, no en la lista del proyecto.
    // Y sin archivadas: era la única consulta de tareas que no las excluía —el comentario de `listOpportunityTasks`
    // decía «mismo criterio que las de proyecto» dando por hecho que aquí ya estaba, y no estaba.
    .where(
      and(
        eq(tasks.projectId, projectId),
        orgEq(tasks.organizationId, ctx),
        isNull(tasks.parentTaskId),
        isNull(tasks.archivedAt),
      ),
    )
    .orderBy(desc(tasks.createdAt));
}

/** Tareas de UNA oportunidad (para su ficha). Mismo criterio que las de proyecto: excluye archivadas. */
export function listOpportunityTasks(db: Database, ctx: OrgContext, opportunityId: string) {
  return db
    .select()
    .from(tasks)
    .where(and(eq(tasks.opportunityId, opportunityId), orgEq(tasks.organizationId, ctx), isNull(tasks.archivedAt)))
    .orderBy(desc(tasks.createdAt));
}

/**
 * TODAS las tareas de PREVENTA de la org (vista global). Une el nombre de la oportunidad. Oculta las tareas de
 * oportunidades **cerradas** (stage en la columna «Cerradas»: LOST/ONBOARDED) y **archivadas**. Se conservan
 * las de oportunidades abiertas (OPEN) y ganadas activas (WON no archivadas, con el traspaso al proyecto en marcha).
 */
export function listAllOpportunityTasks(db: Database, ctx: OrgContext, limit?: number) {
  return db
    .select({
      id: tasks.id,
      title: tasks.title,
      status: tasks.status,
      priority: tasks.priority,
      dueDate: tasks.dueDate,
      parentTaskId: tasks.parentTaskId,
      opportunityId: tasks.opportunityId,
      opportunityName: opportunities.name,
      opportunityArchivedAt: opportunities.archivedAt,
    })
    .from(tasks)
    .innerJoin(opportunities, eq(tasks.opportunityId, opportunities.id))
    .where(
      and(
        orgEq(tasks.organizationId, ctx),
        isNotNull(tasks.opportunityId),
        isNull(tasks.archivedAt),
        isNull(opportunities.archivedAt),
        notInArray(opportunities.stage, [...CLOSED_OPPORTUNITY_STAGES]),
      ),
    )
    .orderBy(desc(tasks.createdAt))
    .limit(rowCap(limit));
}


/** A-3 (ADR-007) — activos reutilizables enlazados a un proyecto (join por la tabla puente). */
export function listProjectAssets(db: Database, ctx: OrgContext, projectId: string) {
  return db
    .select({
      id: assets.id,
      name: assets.name,
      assetType: assets.assetType,
      status: assets.status,
      version: assets.version,
      externalUrl: assets.externalUrl,
      repositoryUrl: assets.repositoryUrl,
      linkedAt: projectAssets.createdAt,
    })
    .from(projectAssets)
    .innerJoin(assets, eq(assets.id, projectAssets.assetId))
    // Sin archivados: un reutilizable archivado seguía apareciendo en la sección «Reutilizables» de la ficha, que
    // es la fuga de archivados más visible que había (el enlace `project_assets` no se archiva, el activo sí).
    .where(and(eq(projectAssets.projectId, projectId), orgEq(assets.organizationId, ctx), isNull(assets.archivedAt)))
    .orderBy(asc(assets.name));
}

/** A-3 (ADR-007) — rollup inverso: en qué proyectos se usa un activo. */
export function listAssetProjects(db: Database, ctx: OrgContext, assetId: string) {
  return db
    .select({ id: projects.id, name: projects.name, status: projects.status })
    .from(projectAssets)
    .innerJoin(projects, eq(projects.id, projectAssets.projectId))
    .where(and(eq(projectAssets.assetId, assetId), orgEq(projects.organizationId, ctx), isNull(projects.archivedAt)))
    .orderBy(asc(projects.name));
}
