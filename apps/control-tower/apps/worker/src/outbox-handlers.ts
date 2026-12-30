import type { Logger } from '@ct/shared';
import {
  OutboxDeferred,
  getIntegrationByProvider,
  runNotionEntityPush,
  runTwentyEntityPush,
  isAutomationEnabled,
  type OutboxRegistry,
  type OrgContext,
} from '@ct/application';
import { HttpNotionDataSource, HttpTwentyDataSource, type NotionDataSource } from '@ct/integrations';

type Env = Record<string, string | undefined>;

/**
 * Handlers del outbox del worker. Viven aparte de `index.ts` (F-50 #13) para poder probarlos sin arrancar el bucle:
 * que una automatización en pausa APLACE el evento (`OutboxDeferred`) y no lo dé por procesado es justo lo que F-48
 * arregló, y sin test volver a un `return` no ponía nada en rojo.
 *
 * `notion.push` empuja a Notion la entidad en tiempo real (Fase 5); `twenty.push` el `stage` de una oportunidad
 * (ADR-009); el resto se loguea. Sin clave de API configurada no hacen nada: es el despliegue sin esa integración.
 */
export function makeOutboxRegistry(
  env: Env,
  log: Logger,
  notion: (apiKey: string) => NotionDataSource = (apiKey) => new HttpNotionDataSource({ apiKey }),
): OutboxRegistry {
  return {
    'notion.push': async (event, edb) => {
      const apiKey = env.NOTION_API_KEY;
      if (!apiKey || !event.organizationId) return;
      if (!(await isAutomationEnabled(edb, event.organizationId, 'event.notion_push'))) throw new OutboxDeferred('event.notion_push en pausa');
      const ctx: OrgContext = { userId: 'system', organizationId: event.organizationId, role: 'OWNER' };
      const integ = await getIntegrationByProvider(edb, ctx, 'NOTION');
      const databases = (integ?.configuration as { databases?: Record<string, string> } | null)?.databases ?? {};
      const ds = notion(apiKey);
      const res = await runNotionEntityPush(edb, ctx, ds, databases, event.aggregateType, event.aggregateId);
      log.info('notion.push', { entity: event.aggregateType, id: event.aggregateId, res });
    },
    // Un registro borrado en CT cuya página de Notion hay que archivar (hoy sólo «Por revisar»; ver
    // `NOTION_ARCHIVE_ON_DELETE`). Misma pausa que el push: es la misma automatización vista desde Notion.
    'notion.archive': async (event, edb) => {
      const apiKey = env.NOTION_API_KEY;
      const pageId = (event.payload as { pageId?: unknown } | null)?.pageId;
      if (!apiKey || !event.organizationId || typeof pageId !== 'string') return;
      if (!(await isAutomationEnabled(edb, event.organizationId, 'event.notion_push'))) throw new OutboxDeferred('event.notion_push en pausa');
      await notion(apiKey).archivePage(pageId);
      log.info('notion.archive', { pageId });
    },
    'twenty.push': async (event, edb) => {
      const baseUrl = env.TWENTY_API_URL;
      const apiKey = env.TWENTY_API_KEY;
      if (!baseUrl || !apiKey || !event.organizationId) return;
      if (!(await isAutomationEnabled(edb, event.organizationId, 'event.twenty_push'))) throw new OutboxDeferred('event.twenty_push en pausa');
      const ctx: OrgContext = { userId: 'system', organizationId: event.organizationId, role: 'OWNER' };
      const ds = new HttpTwentyDataSource({ baseUrl, apiKey });
      const res = await runTwentyEntityPush(edb, ctx, ds, event.aggregateType, event.aggregateId);
      log.info('twenty.push', { entity: event.aggregateType, id: event.aggregateId, res });
    },
    '*': async (event) => {
      log.info('outbox event', { eventType: event.eventType, aggregate: `${event.aggregateType}:${event.aggregateId}` });
    },
  };
}
