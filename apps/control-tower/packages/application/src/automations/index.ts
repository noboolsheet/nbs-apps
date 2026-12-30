import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '@ct/db';
import { opportunities, projects } from '@ct/db/schema';
import { orgEq, type OrgContext } from '../auth/index';
import { createProject } from '../projects/commands';
import { cascadeArchive } from '../maintenance/archive';
import { recordAudit } from '../audit/index';
import { notFound } from '../errors';

export * from './catalog';
export * from './state';
export * from './run';
export * from './runs';

/**
 * Oportunidad GANADA → crear su colaboración, **cuando la owner lo confirma** (botón de la ficha de la oportunidad,
 * `POST /api/v1/opportunities/[id]/project`; Inicio avisa de las ganadas sin colaboración). Hasta el 2026-12-27
 * había además una automatización por evento (`opportunity.won`) que lo hacía sola; estaba suspendida desde el
 * 2026-09-27 y se eliminó. Idempotente: si ya existe un proyecto de esa oportunidad, no crea otro. El proyecto hereda el
 * cliente de la oportunidad (y con él el tipo CLIENT) y queda enlazado por `opportunityId`.
 *
 * Devuelve el id del proyecto (creado o preexistente), o null si la oportunidad no existe / no está ganada.
 */
export async function createProjectFromWonOpportunity(
  db: Database,
  ctx: OrgContext,
  opportunityId: string,
): Promise<string | null> {
  return db.transaction(async (raw) => {
    const tx = raw as unknown as Database; // savepoints dentro de los comandos que reusa
    // Bloqueada (F-50 #10): con dos pestañas, las dos veían «sin proyecto» y creaban dos. La segunda espera aquí y
    // encuentra el que creó la primera.
    const [opp] = await tx
      .select({ name: opportunities.name, clientId: opportunities.clientId, status: opportunities.status })
      .from(opportunities)
      .where(and(eq(opportunities.id, opportunityId), orgEq(opportunities.organizationId, ctx)))
      .for('update');
    // No existe ⇒ 404 (antes salía «no está ganada», un 409 que no era verdad).
    if (!opp) throw notFound('opportunity');
    if (opp.status !== 'WON') return null;

    // Idempotencia: ¿ya hay un proyecto de esta oportunidad? Si está archivado, se restaura (F-50 #10): llevar a una
    // ficha archivada, que no sale en ninguna lista, era como no tenerlo, y crear otro lo duplicaba.
    const [existing] = await tx
      .select({ id: projects.id, archivedAt: projects.archivedAt })
      .from(projects)
      .where(and(eq(projects.opportunityId, opportunityId), orgEq(projects.organizationId, ctx)))
      .orderBy(sql`${projects.archivedAt} is not null`)
      .limit(1);
    if (existing) {
      if (existing.archivedAt) {
        // A mano y no con `restoreRecords` (F-50): ése pide permiso de borrar, y crear la colaboración sólo pide
        // escribir. Misma restauración: la fila, sus hijos con la misma marca y la huella.
        await tx.update(projects).set({ archivedAt: null }).where(eq(projects.id, existing.id));
        await cascadeArchive(tx, ctx, 'project', [existing.id], null, existing.archivedAt);
        await recordAudit(tx, ctx, { action: 'RESTORE', entityType: 'project', entityId: existing.id });
      }
      return existing.id;
    }

    const project = await createProject(tx, ctx, {
      name: opp.name,
      clientId: opp.clientId ?? undefined,
      opportunityId,
      // A-1 (ADR-005): si la oportunidad trae cliente, el proyecto nace de tipo CLIENT; si no, INTERNAL
      // (el invariante "CLIENT exige cliente" rechazaría lo contrario).
      type: opp.clientId ? 'CLIENT' : 'INTERNAL',
    });
    return project.id;
  });
}
