import {
  selectableStatus,
  CLIENT_STATUS,
  SERVICE_TYPE,
  OPPORTUNITY_STAGE,
  PAYMENT_DIRECTION,
  PAYMENT_STATUS,
  CONTRACT_STATUS,
  PAYMENT_CATEGORY,
  INVOICE_STATUS,
  FISCAL_OBLIGATION_KIND,
  categoryDirection,
  type PaymentCategory,
  REVIEW_ITEM_STATUS,
  REVIEW_ITEM_KIND_SUGGESTIONS,
  PROJECT_STATUS,
  PROJECT_TYPE,
  PRIORITY,
  TASK_STATUS,
  DELIVERABLE_STATUS,
  SERVICE_STATUS,
  CAPABILITY_STATUS,
  CAPABILITY_MATURITY,
  KNOWLEDGE_ITEM_STATUS,
  KNOWLEDGE_TYPE,
  DECISION_STATUS,
  ASSET_STATUS,
  LEARNING_STATUS,
  RESOURCE_STATUS,
  RESOURCE_HOSTING,
  PORTFOLIO_ITEM_STATUS,
  PORTFOLIO_ITEM_VISIBILITY,
} from '@ct/domain';
import { PORTFOLIO_ITEM_TYPE, PROJECT_PHASE_STATUS } from '@ct/validation';
import { CURRENCIES } from './currencies';
import { t, tOptional } from './i18n';
import { NAV_SECTIONS, sectionOf } from './nav';

/**
 * Registro por entidad para el panel lateral (creación/edición de metadatos, estilo Twenty).
 * Una sola fuente que describe, por entidad: sus campos editables (derivados de los schemas Zod `update*`),
 * los endpoints REST y la ruta de la ficha completa. El panel (`record-panel.tsx`) lo consume genéricamente.
 *
 * `commit`: en modo EDICIÓN cada campo autoguarda; por defecto hace `PATCH {patchPath}` con `{ [name]: value }`.
 * Algunos campos (estado/stage) van a un sub-endpoint propio → se indican con `commitPath`/`commitKey`.
 * En modo CREACIÓN todos los campos se envían juntos a `createPath`.
 */
export type FieldType = 'text' | 'textarea' | 'select' | 'relation' | 'date' | 'number' | 'boolean';

/**
 * Grupo del panel (plan UI/UX, fase 3): los campos se pintan en secciones desplegables y sólo «esencial» y
 * «planificación» salen abiertas. Sin `group`, lo decide `fieldGroup` (las notas a «detalles», el orden manual a
 * «avanzado», el resto a «esencial»): así una entidad corta no necesita declarar nada.
 */
export type FieldGroup = 'essential' | 'planning' | 'details' | 'advanced';
export const FIELD_GROUPS: readonly FieldGroup[] = ['essential', 'planning', 'details', 'advanced'];
/** Los grupos que se abren solos. */
export const OPEN_GROUPS: ReadonlySet<FieldGroup> = new Set(['essential', 'planning']);

export function fieldGroup(f: { name: string; group?: FieldGroup }): FieldGroup {
  if (f.group) return f.group;
  if (f.name === 'notes') return 'details';
  if (f.name === 'sortOrder') return 'advanced';
  return 'essential';
}

export interface PanelField {
  name: string;
  /** Sección del panel. Ver `FieldGroup`. */
  group?: FieldGroup;
  label: string;
  type: FieldType;
  options?: readonly string[]; // enums (type 'select')
  /**
   * GET de lista + cómo etiquetar (type 'relation'). `dependsOn` acota las opciones a las que pertenecen al valor
   * elegido en OTRO campo: p. ej. los contactos de un proyecto se limitan a los del cliente seleccionado
   * (`{ field: 'clientId', rowKey: 'clientId' }`). Sin ese otro campo relleno, se ofrecen todas.
   */
  relation?: {
    source: string;
    labelFields: string[];
    dependsOn?: { field: string; rowKey: string };
  };
  suggest?: string; // endpoint GET → { data: string[] }: sugerencias para un campo de texto libre (datalist)
  required?: boolean;
  /** Texto del selector vacío («Seleccionar cliente…»). Sin él se compone con la etiqueta del campo. */
  placeholder?: string;
  readOnly?: boolean;
  /** Valor inicial en modo CREACIÓN (p. ej. estado 'TODO' por defecto en una tarea nueva). */
  defaultValue?: string;
  /**
   * Oculta el campo (y lo excluye de crear/autoguardar) según los valores ACTUALES del formulario.
   * Recibe los valores como strings, incluyendo la relación al padre fijada por creación contextual.
   * P. ej.: un proyecto personal oculta cliente/oportunidad/servicio; una tarea con proyecto/oportunidad/
   * tarea-padre oculta "personal" (hereda el tipo del padre).
   */
  hidden?: (values: Record<string, string>) => boolean;
  /**
   * Información HEREDADA / de solo lectura: no se edita ni se envía; se muestra en el bloque "Contexto"
   * del panel (con su etiqueta resuelta si es relación/derivado). P. ej. el Proyecto y la Oportunidad de
   * una tarea se heredan de su padre → no se tocan, solo se ven. Solo se muestra si tiene valor.
   */
  context?: boolean;
  /**
   * Campo de SOLO LECTURA cuyo valor se DERIVA en vivo de un registro padre (no se guarda en este registro):
   * se hace GET de `entity` identificado por el valor de `idField` de este registro, y se lee `valueField`.
   * Nunca se envía al crear/guardar. Si no hay padre, cae al valor propio del registro (`name`).
   * P. ej. la oportunidad de una tarea se hereda del proyecto (idField 'projectId' → project.opportunityId),
   * así la tarea NO queda marcada como de oportunidad y sigue en la lista de tareas de proyecto.
   */
  derivedFrom?: { entity: string; idField: string; valueField: string };
  /** Proveedores externos que POSEEN este campo: se bloquea (solo lectura) si el registro vino de uno de ellos. */
  ownedBy?: readonly string[];
  /**
   * Lo contrario de `ownedBy`: campo PROPIO de CT en un registro que viene de un proveedor (p. ej. el estado de un
   * cliente de Twenty). Se edita aquí y nunca viaja al origen; el panel lo dice para que no parezca un descuido de
   * la regla «lo de Twenty no se toca» (F-44).
   */
  localOnly?: boolean;
  commitPath?: (id: string) => string; // override del endpoint de autoguardado (edición)
  commitKey?: string; // override de la clave del payload (por defecto = name)
}

export interface RecordSpec {
  entity: string; // clave del ?rec=<entity>:<id>
  /**
   * Nombre CANÓNICO del registro en auditoría, historial (`change_events`) y notas, cuando no coincide con
   * `entity` (que es la clave de la URL del panel). Hoy sólo `learning` → `learning_item`.
   */
  auditEntity?: string;
  /** `false` = sin bloque «Notas» (E-15) en el panel. Hoy sólo `contact` (owner 2026-12-30: todo de él vive en Twenty). */
  notes?: false;
  /**
   * `true` = botón «Archivar» en el pie del panel (owner 2026-12-30). Para las listas sin tabla con selección, que
   * es por donde se archiva lo demás: hoy sólo `decision` (su lista es la línea temporal). Debe estar en `ARCHIVABLE`.
   */
  archivable?: true;
  label: string; // "Cliente", "Contacto"…
  listPath: string; // ruta de la lista (para volver)
  detailPath?: (id: string) => string; // "Abrir ficha completa" — solo entidades con secciones internas
  createPath?: string; // POST (ausente = no se crea a nivel de lista, p. ej. task vive dentro de un proyecto)
  itemPath: (id: string) => string; // GET/PATCH del registro
  pick?: (data: unknown) => Record<string, unknown>; // extrae el registro plano del GET (por defecto identidad)
  fields: PanelField[];
  source?: boolean; // muestra "Fuente" (origen Twenty/Notion…) en el bloque de contexto
  readOnly?: boolean; // entidad de solo-referencia (Documents/Calendar…)
  // Creación contextual desde la sección de un padre (?rec=<e>:new&in=<ctxKey>:<parentId>):
  // fija (y oculta) la relación al padre. `createPath` opcional para rutas anidadas (task/deliverable).
  /**
   * Creación dentro de un padre: `presetField` se fija y se **oculta** (lo da el contexto).
   *
   * Lo que el backend DERIVA de ese padre no se oculta aquí sino con el `hidden` del propio campo: `contextCreate`
   * sólo existe al CREAR, y editando después el campo derivado volvía a aparecer vacío para rellenar (era el caso
   * del cliente de un recurso de proyecto, que reportó el owner).
   */
  contextCreate?: Record<string, { presetField: string; createPath?: (parentId: string) => string }>;
  /**
   * `false` = tiene `createPath` pero **no** sale en «＋ Crear» de la barra lateral, porque sólo tiene sentido
   * dentro de su padre (un contrato se crea siempre desde la ficha de su cliente, ADR-011).
   */
  globalCreate?: false;
}

const CLIENT_REL = { source: '/api/v1/clients', labelFields: ['name'] };
const CONTACT_REL = { source: '/api/v1/contacts', labelFields: ['firstName', 'lastName', 'email'] };
const OPPORTUNITY_REL = { source: '/api/v1/opportunities', labelFields: ['name'] };
const SERVICE_REL = { source: '/api/v1/services', labelFields: ['name'] };
const PROJECT_REL = { source: '/api/v1/projects', labelFields: ['name'] };
const AREA_REL = { source: '/api/v1/strategic-areas', labelFields: ['name'] };
const ASSET_REL = { source: '/api/v1/assets', labelFields: ['name'] };
/** Contactos ACOTADOS al cliente ya elegido en el mismo formulario (si no hay cliente, se ofrecen todos). */
const CONTACT_OF_CLIENT_REL = { ...CONTACT_REL, dependsOn: { field: 'clientId', rowKey: 'clientId' } };
const DECISION_REL = { source: '/api/v1/decisions', labelFields: ['title'] };
/** M48 — contratos ACOTADOS al cliente elegido en la colaboración (un encargo sólo cuelga de un contrato suyo). */
const CONTRACT_OF_CLIENT_REL = {
  source: '/api/v1/contracts',
  labelFields: ['title'],
  dependsOn: { field: 'clientId', rowKey: 'clientId' },
};
/** M49 — facturas ACOTADAS al cliente del cobro (un cobro sólo paga facturas de su cliente). */
const INVOICE_OF_CLIENT_REL = {
  source: '/api/v1/invoices',
  labelFields: ['number', 'clientName'],
  dependsOn: { field: 'clientId', rowKey: 'clientId' },
};
/** Colaboraciones ACOTADAS al cliente elegido (la de una factura tiene que ser de su cliente). */
const PROJECT_OF_CLIENT_REL = { ...PROJECT_REL, dependsOn: { field: 'clientId', rowKey: 'clientId' } };

/** Dirección efectiva de un movimiento en el formulario: la impone la categoría, salvo «Otro». */
const movementIsOut = (v: Record<string, string>) =>
  (v.category ? categoryDirection(v.category as PaymentCategory) : null) === 'OUT' ||
  ((!v.category || v.category === 'OTHER') && v.direction === 'OUT');

/**
 * `entityType` de **auditoría** → clave del registro del panel, cuando no coinciden. Hoy sólo `learning_item`
 * (el panel lo llama `learning`). Es el mismo puente que `RecordSpec.auditEntity`, al revés.
 */
const AUDIT_ENTITY_ALIAS: Record<string, string> = { learning_item: 'learning' };

/**
 * Entidades sin panel pero **con página propia**: el feed de actividad puede llevar a ellas aunque no estén en el
 * registro. `document` es la única (decisión: queda como referencia de solo lectura, sin panel).
 */
const AUDIT_ENTITY_PAGE: Record<string, (id: string) => string> = {
  document: (id) => `/knowledge/documents/${id}`,
};

/**
 * ¿A dónde se abre un registro del que sólo sabemos su `entityType` de auditoría y su id? Lo usa la **Actividad
 * reciente** de Inicio, que antes nombraba el registro («Actualizó proyecto "Web Acme"») sin dejar abrirlo.
 * Devuelve `null` para lo que no se puede abrir (integración, organización, usuario, canal del Inbox…).
 */
export function auditEntityTarget(entityType: string): { rec: string } | { href: (id: string) => string } | null {
  const key = AUDIT_ENTITY_ALIAS[entityType] ?? entityType;
  if (RECORDS[key]) return { rec: key };
  const page = AUDIT_ENTITY_PAGE[entityType];
  return page ? { href: page } : null;
}

/**
 * Texto para CREAR un registro de esta entidad: el botón «＋ …» de su lista y el título del panel en creación
 * («Registrar factura», «Nueva colaboración»). F-44: antes todo decía «Nuevo». Vive en el diccionario como
 * `create.<entity>`; si faltara, se compone «Nuevo · <entidad>» (y `record-registry.test.ts` lo detecta).
 */
export function createLabel(entity: string): string {
  return tOptional(`create.${entity}`) ?? `${t('common.new')} · ${RECORDS[entity]?.label ?? entity}`;
}

export const RECORDS: Record<string, RecordSpec> = {
  /**
   * ADR-009 (owner 2026-09-26): **todo lo que llega de Twenty es propiedad de Twenty**. Los campos que rellena su
   * pull van con `ownedBy: ['TWENTY']` → se bloquean SOLO si este cliente concreto vino de Twenty («se edita en el
   * origen»); un cliente creado en CT sigue siendo editable entero. `status` y `notes` son columnas propias de CT.
   */
  client: {
    entity: 'client',
    label: t('entity.client'),
    listPath: '/crm/clients',
    detailPath: (id) => `/crm/clients/${id}`, // Cliente tiene secciones internas → ficha completa
    // Sin `createPath` (owner 2026-09-27): los clientes nacen en Twenty, como las oportunidades (ADR-008/009/010).
    // El panel muestra «Este registro no se crea desde Control Tower» si alguien llega a `?rec=client:new`.
    itemPath: (id) => `/api/v1/clients/${id}`,
    source: true,
    pick: (d) => (d as { client: Record<string, unknown> }).client,
    fields: [
      { name: 'name', label: t('field.name'), type: 'text', required: true, ownedBy: ['TWENTY'] },
      // Propio de CT (ADR-009): no se envía a Twenty. `localOnly` lo dice en el panel.
      { name: 'status', label: t('field.status'), type: 'select', options: CLIENT_STATUS, localOnly: true },
      // Guarda el **Organization Type** de Twenty (Empresa, Centro educativo, Autónomo…), de ahí la etiqueta.
      { name: 'industry', label: t('field.organizationType'), type: 'text', ownedBy: ['TWENTY'] },
      { name: 'websiteUrl', label: t('field.websiteUrl'), type: 'text', ownedBy: ['TWENTY'] },
      { name: 'notes', label: t('field.notes'), type: 'textarea' },
    ],
  },
  /** ADR-009: lo que trae el pull de Twenty (person) no se edita aquí. Sin notas desde el 2026-12-30 (owner). */
  contact: {
    entity: 'contact',
    notes: false,
    label: t('entity.contact'),
    listPath: '/crm/clients', // sin sección propia desde el 2026-12-30: se ven en la ficha de su cliente
    // Sin secciones internas → el panel es la ficha (no hay "Abrir ficha completa").
    // Sin `createPath`: los contactos nacen en Twenty (ADR-009).
    itemPath: (id) => `/api/v1/contacts/${id}`,
    source: true,
    // Tampoco creación contextual desde el cliente: la sección «Contactos» de una ficha de cliente ya no tiene
    // botón de crear, porque un contacto nace en Twenty. Dejar la config aquí invitaba a volver a montarlo.
    fields: [
      { name: 'firstName', label: t('field.name'), type: 'text', ownedBy: ['TWENTY'] },
      { name: 'lastName', label: t('field.lastName'), type: 'text', ownedBy: ['TWENTY'] },
      { name: 'email', label: t('field.email'), type: 'text', ownedBy: ['TWENTY'] },
      { name: 'phone', label: t('field.phone'), type: 'text', ownedBy: ['TWENTY'] },
      { name: 'jobTitle', label: t('field.jobTitle'), type: 'text', ownedBy: ['TWENTY'] },
      { name: 'clientId', label: t('field.clientId'), type: 'relation', relation: CLIENT_REL, ownedBy: ['TWENTY'] },
    ],
  },
  /**
   * Owner 2026-09-02: para las oportunidades, CT es **sólo una máquina de estados**. No hay `createPath` (nacen en
   * Twenty) ni creación contextual desde el cliente, y **el único campo editable es `stage`**, que se autoguarda en
   * su sub-endpoint. Los campos que posee Twenty se bloquean por procedencia (`ownedBy`, mensaje "se edita en el
   * origen"); los tres que hoy NO viajan a Twenty —contacto principal, procedencia y notas— quedan de solo lectura
   * en espera de que el owner decida si se quedan como datos propios de CT o se retiran.
   */
  opportunity: {
    entity: 'opportunity',
    label: t('entity.opportunity'),
    listPath: '/crm/opportunities',
    detailPath: (id) => `/crm/opportunities/${id}`, // ficha con tareas de preventa → "Abrir ficha completa ↗"
    itemPath: (id) => `/api/v1/opportunities/${id}`,
    source: true,
    fields: [
      // Lo ÚNICO editable, y por eso va primero: mover la oportunidad por el embudo.
      { name: 'stage', label: t('field.stage'), type: 'select', options: OPPORTUNITY_STAGE, commitPath: (id) => `/api/v1/opportunities/${id}/stage`, commitKey: 'stage' },
      { name: 'name', label: t('field.name'), type: 'text', required: true, ownedBy: ['TWENTY'] },
      { name: 'clientId', label: t('entity.client'), type: 'relation', relation: CLIENT_REL, ownedBy: ['TWENTY'] },
      // F-44: empresa y contacto escritos en la oportunidad, para el prospecto que aún no es empresa del CRM.
      { name: 'companyName', label: t('field.prospectCompany'), type: 'text', ownedBy: ['TWENTY'] },
      { name: 'contactName', label: t('field.prospectContact'), type: 'text', ownedBy: ['TWENTY'] },
      { name: 'estimatedValue', group: 'planning', label: t('field.estimatedValue'), type: 'number', ownedBy: ['TWENTY'] },
      { name: 'currencyCode', group: 'planning', label: t('field.currencyCode'), type: 'select', options: CURRENCIES, ownedBy: ['TWENTY'] },
      { name: 'expectedCloseDate', group: 'planning', label: t('field.expectedCloseDate'), type: 'date', ownedBy: ['TWENTY'] },
      { name: 'primaryContactId', group: 'advanced', label: t('field.primaryContactId'), type: 'relation', relation: CONTACT_OF_CLIENT_REL, readOnly: true },
      { name: 'source', group: 'advanced', label: t('field.source'), type: 'text', readOnly: true },
      { name: 'notes', group: 'advanced', label: t('field.notes'), type: 'textarea', readOnly: true },
    ],
  },

  // ── Projects ──────────────────────────────────────────────────────────────
  project: {
    entity: 'project',
    label: t('entity.project'),
    listPath: '/projects',
    detailPath: (id) => `/projects/${id}`, // fases/tareas/deliverables → ficha completa
    createPath: '/api/v1/projects',
    itemPath: (id) => `/api/v1/projects/${id}`,
    pick: (d) => (d as { project: Record<string, unknown> }).project,
    contextCreate: { client: { presetField: 'clientId' } },
    fields: [
      { name: 'name', label: t('field.name'), type: 'text', required: true },
      // Al inicio: si se marca personal, los campos de cliente/oportunidad/servicio se ocultan (no aplican).
      { name: 'personal', label: t('field.personal'), type: 'boolean' },
      { name: 'status', label: t('field.status'), type: 'select', options: selectableStatus(PROJECT_STATUS), commitPath: (id) => `/api/v1/projects/${id}/status` },
      // A-1 (ADR-005): tipo. CLIENT exige cliente (el back rechaza lo contrario con PROJECT_CLIENT_REQUIRED).
      // ADR-011: el «tipo» de la colaboración es su SERVICIO (abajo). Esto es el ámbito: interno, de cliente o laboratorio.
      { name: 'type', group: 'details', label: t('field.projectScope'), type: 'select', options: PROJECT_TYPE, defaultValue: 'INTERNAL', hidden: (v) => v.personal === 'true' },
      { name: 'description', label: t('field.description'), type: 'textarea' },
      { name: 'clientId', label: t('entity.client'), type: 'relation', relation: CLIENT_REL, hidden: (v) => v.personal === 'true' },
      { name: 'contactId', label: t('entity.contact'), type: 'relation', relation: CONTACT_OF_CLIENT_REL, hidden: (v) => v.personal === 'true' },
      // La oportunidad NO se edita aquí (owner 2026-09-27): un proyecto existe porque su oportunidad se ganó y se
      // cerró, así que reasignarla desde el panel no tiene sentido. El enlace entre ambos se ve en la ficha de la
      // oportunidad («Proyecto») y lo fija quien crea el proyecto desde ella.
      { name: 'serviceId', label: t('field.projectService'), type: 'relation', relation: SERVICE_REL, hidden: (v) => v.personal === 'true' },
      { name: 'priority', group: 'planning', label: t('field.priority'), type: 'select', options: PRIORITY },
      { name: 'startDate', group: 'planning', label: t('field.startDate'), type: 'date' },
      { name: 'targetDate', group: 'planning', label: t('projects.targetDate'), type: 'date' },
      // M47 (ADR-011) — la colaboración: qué se quiere, dónde estamos, qué toca, cuánto se acordó.
      { name: 'objectives', group: 'planning', label: t('field.objectives'), type: 'textarea' },
      { name: 'statusSummary', group: 'planning', label: t('field.statusSummary'), type: 'textarea' },
      { name: 'nextAction', group: 'planning', label: t('field.nextAction'), type: 'text' },
      { name: 'nextActionDate', group: 'planning', label: t('field.nextActionDate'), type: 'date' },
      { name: 'contractedHours', group: 'details', label: t('field.contractedHours'), type: 'number' },
      { name: 'agreedAmount', group: 'details', label: t('field.agreedAmount'), type: 'number' },
      { name: 'currencyCode', group: 'details', label: t('field.currencyCode'), type: 'select', options: CURRENCIES, defaultValue: 'EUR' },
      // M48: el contrato que la cubre. Sólo los del cliente elegido; el back rechaza uno de otro cliente.
      { name: 'contractId', group: 'details', label: t('entity.contract'), type: 'relation', relation: CONTRACT_OF_CLIENT_REL, hidden: (v) => v.personal === 'true' },
    ],
  },
  task: {
    entity: 'task',
    label: t('entity.task'),
    listPath: '/tasks',
    detailPath: (id) => `/tasks/${id}`, // ficha con subtareas (solo tareas de primer nivel; el panel la oculta si es subtarea)
    createPath: '/api/v1/tasks', // crear a nivel global (nativa de CT), con proyecto opcional
    itemPath: (id) => `/api/v1/tasks/${id}`,
    // Se crea dentro de un proyecto, dentro de una oportunidad (preventa) o dentro de otra tarea (subtarea).
    contextCreate: {
      project: { presetField: 'projectId', createPath: (pid) => `/api/v1/projects/${pid}/tasks` },
      opportunity: { presetField: 'opportunityId', createPath: (pid) => `/api/v1/opportunities/${pid}/tasks` },
      task: { presetField: 'parentTaskId', createPath: (pid) => `/api/v1/tasks/${pid}/subtasks` },
    },
    source: true, // puede venir de Twenty; título/fecha se bloquean si es así
    fields: [
      { name: 'title', label: t('field.title'), type: 'text', required: true, ownedBy: ['TWENTY'] },
      // Estado por defecto al crear: "Por hacer" (TODO); editable como cualquier otro campo.
      { name: 'status', label: t('field.status'), type: 'select', options: TASK_STATUS, defaultValue: 'TODO', commitPath: (id) => `/api/v1/tasks/${id}/status` },
      { name: 'description', label: t('field.description'), type: 'textarea' },
      { name: 'priority', group: 'planning', label: t('field.priority'), type: 'select', options: PRIORITY },
      // ADR-009: la fecha de una task de Twenty también es de Twenty (antes se reprogramaba en CT y se empujaba
      // con `taskPatch`; ese write-back se retiró). En una task nativa de CT sigue siendo editable.
      { name: 'dueDate', group: 'planning', label: t('field.dueDate'), type: 'date', ownedBy: ['TWENTY'] },
      // F-8: proyecto SELECCIONABLE. Al crear desde la vista global (`/tasks`) permite elegir proyecto en vez de
      // dejar la tarea huérfana; en edición permite reasignarla (el comando aplica la exclusión proyecto/
      // oportunidad/personal). Se oculta cuando es heredado: subtarea (parentTaskId) o tarea de preventa.
      { name: 'projectId', label: t('entity.project'), type: 'relation', relation: PROJECT_REL, hidden: (v) => Boolean(v.parentTaskId || v.opportunityId) },
      // Oportunidad: se hereda del proyecto (o es la propia de una tarea de preventa) → solo lectura, en "Contexto".
      { name: 'opportunityId', label: t('entity.opportunity'), type: 'relation', relation: OPPORTUNITY_REL, context: true, derivedFrom: { entity: 'project', idField: 'projectId', valueField: 'opportunityId' } },
      // "Personal" solo aplica a una tarea suelta (sin proyecto/oportunidad/tarea-padre): hereda el tipo del padre.
      { name: 'personal', label: t('field.personalTask'), type: 'boolean', hidden: (v) => Boolean(v.projectId || v.opportunityId || v.parentTaskId) },
    ],
  },
  project_phase: {
    entity: 'project_phase',
    label: t('entity.project_phase'),
    listPath: '/projects', // no hay lista global; se gestiona desde la ficha del proyecto (panel-only).
    itemPath: (id) => `/api/v1/project-phases/${id}`,
    contextCreate: { project: { presetField: 'projectId', createPath: (pid) => `/api/v1/projects/${pid}/phases` } },
    fields: [
      { name: 'name', label: t('field.name'), type: 'text', required: true },
      // Se crea PLANIFICADA: la fase o fases en curso son las que estén «Activa» (ya no hay «fase actual» aparte).
      { name: 'status', label: t('field.status'), type: 'select', options: PROJECT_PHASE_STATUS, defaultValue: 'PLANNED' },
      { name: 'description', label: t('field.description'), type: 'textarea' },
      { name: 'sortOrder', label: t('field.sortOrder'), type: 'number' },
    ],
  },
  deliverable: {
    entity: 'deliverable',
    label: t('entity.deliverable'),
    listPath: '/projects', // no hay lista global; se crea/edita desde el proyecto
    itemPath: (id) => `/api/v1/deliverables/${id}`,
    contextCreate: { project: { presetField: 'projectId', createPath: (pid) => `/api/v1/projects/${pid}/deliverables` } },
    fields: [
      { name: 'name', label: t('field.name'), type: 'text', required: true },
      { name: 'status', label: t('field.status'), type: 'select', options: selectableStatus(DELIVERABLE_STATUS), commitPath: (id) => `/api/v1/deliverables/${id}/status` },
      { name: 'description', label: t('field.description'), type: 'textarea' },
      { name: 'dueDate', group: 'planning', label: t('field.dueDate'), type: 'date' },
      { name: 'externalUrl', group: 'details', label: t('field.externalUrl'), type: 'text' },
    ],
  },

  // ── Business ──────────────────────────────────────────────────────────────
  strategic_area: {
    entity: 'strategic_area',
    label: t('entity.strategic_area'),
    listPath: '/business/strategic-areas',
    detailPath: (id) => `/business/strategic-areas/${id}`, // objetivos vinculados → ficha completa
    createPath: '/api/v1/strategic-areas',
    itemPath: (id) => `/api/v1/strategic-areas/${id}`,
    fields: [
      { name: 'name', label: t('field.name'), type: 'text', required: true },
      { name: 'description', label: t('field.description'), type: 'textarea' },
      { name: 'sortOrder', label: t('field.sortOrder'), type: 'number' },
    ],
  },
  goal: {
    entity: 'goal',
    label: t('entity.goal'),
    listPath: '/business/goals',
    createPath: '/api/v1/goals',
    itemPath: (id) => `/api/v1/goals/${id}`,
    contextCreate: { strategic_area: { presetField: 'strategicAreaId' } },
    fields: [
      { name: 'name', label: t('field.name'), type: 'text', required: true },
      { name: 'description', label: t('field.description'), type: 'textarea' },
      { name: 'priority', group: 'planning', label: t('field.priority'), type: 'select', options: PRIORITY },
      { name: 'strategicAreaId', label: t('entity.strategic_area'), type: 'relation', relation: AREA_REL },
      { name: 'targetDate', group: 'planning', label: t('field.targetDateGoal'), type: 'date' },
    ],
  },
  capability: {
    entity: 'capability',
    label: t('entity.capability'),
    listPath: '/business/capabilities',
    createPath: '/api/v1/capabilities',
    itemPath: (id) => `/api/v1/capabilities/${id}`,
    // Desde un servicio: crea la capacidad y la vincula (N:N) en un paso. `presetField` es nominal
    // (la capacidad no tiene serviceId): con `createPath` el padre va en la URL, no en el payload.
    contextCreate: {
      service: { presetField: 'serviceId', createPath: (sid) => `/api/v1/services/${sid}/capabilities/new` },
    },
    fields: [
      { name: 'name', label: t('field.name'), type: 'text', required: true },
      { name: 'status', label: t('field.status'), type: 'select', options: CAPABILITY_STATUS, commitPath: (id) => `/api/v1/capabilities/${id}/status` },
      { name: 'description', label: t('field.description'), type: 'textarea' },
      { name: 'maturity', group: 'details', label: t('field.maturity'), type: 'select', options: CAPABILITY_MATURITY },
      { name: 'notes', label: t('field.notes'), type: 'textarea' },
    ],
  },
  service: {
    entity: 'service',
    label: t('entity.service'),
    listPath: '/business/services',
    detailPath: (id) => `/business/services/${id}`, // capacidades vinculadas → ficha completa
    createPath: '/api/v1/services',
    itemPath: (id) => `/api/v1/services/${id}`,
    pick: (d) => (d as { service: Record<string, unknown> }).service,
    fields: [
      { name: 'name', label: t('field.name'), type: 'text', required: true },
      { name: 'status', label: t('field.status'), type: 'select', options: SERVICE_STATUS, commitPath: (id) => `/api/v1/services/${id}/status` },
      { name: 'description', label: t('field.description'), type: 'textarea' },
      { name: 'serviceType', group: 'details', label: t('field.kind'), type: 'select', options: SERVICE_TYPE },
      { name: 'notes', label: t('field.notes'), type: 'textarea' },
    ],
  },

  // ── Knowledge ─────────────────────────────────────────────────────────────
  knowledge_inbox: {
    entity: 'knowledge_inbox',
    label: t('entity.knowledge_inbox'),
    listPath: '/knowledge/inbox',
    // Panel-only (sin ficha completa). Se capturan con el formulario rápido → sin createPath.
    itemPath: (id) => `/api/v1/knowledge-inbox/${id}`,
    fields: [
      { name: 'title', label: t('field.title'), type: 'text' },
      { name: 'rawContent', label: t('field.rawContent'), type: 'textarea', required: true },
      { name: 'sourceType', label: t('field.sourceType'), type: 'text', readOnly: true },
      { name: 'knowledgeType', label: t('field.kind'), type: 'select', options: KNOWLEDGE_TYPE },
      { name: 'sector', label: t('field.sector'), type: 'text', suggest: '/api/v1/knowledge/sectors' },
    ],
  },
  knowledge_item: {
    entity: 'knowledge_item',
    label: t('entity.knowledge_item'),
    listPath: '/knowledge/library',
    createPath: '/api/v1/knowledge-items',
    itemPath: (id) => `/api/v1/knowledge-items/${id}`,
    // El cuerpo del ítem (y de los SOP) vive en Notion: el panel ofrece el salto a la página de origen.
    source: true,
    fields: [
      { name: 'title', label: t('field.title'), type: 'text', required: true },
      { name: 'status', label: t('field.status'), type: 'select', options: selectableStatus(KNOWLEDGE_ITEM_STATUS), commitPath: (id) => `/api/v1/knowledge-items/${id}/status` },
      { name: 'knowledgeType', label: t('field.kind'), type: 'select', options: KNOWLEDGE_TYPE },
      { name: 'sector', label: t('field.sector'), type: 'text', suggest: '/api/v1/knowledge/sectors' },
      { name: 'summary', label: t('common.summary'), type: 'textarea' },
    ],
  },
  decision: {
    entity: 'decision',
    archivable: true,
    label: t('entity.decision'),
    listPath: '/knowledge/decisions',
    createPath: '/api/v1/decisions',
    itemPath: (id) => `/api/v1/decisions/${id}`,
    contextCreate: { project: { presetField: 'projectId' }, service: { presetField: 'serviceId' } },
    fields: [
      { name: 'title', label: t('field.title'), type: 'text', required: true },
      { name: 'status', label: t('field.status'), type: 'select', options: selectableStatus(DECISION_STATUS), commitPath: (id) => `/api/v1/decisions/${id}/status` },
      { name: 'context', label: t('field.context'), type: 'textarea' },
      { name: 'decision', label: t('entity.decision'), type: 'textarea', required: true },
      { name: 'rationale', label: t('field.rationale'), type: 'textarea' },
      // A-2 (ADR-006): al fijarlo, la decisión elegida pasa a SUPERSEDED (debe estar APROBADA) y queda el enlace.
      { name: 'supersedesDecisionId', group: 'advanced', label: t('field.supersedesDecisionId'), type: 'relation', relation: DECISION_REL },
    ],
  },
  asset: {
    entity: 'asset',
    label: t('entity.asset'),
    listPath: '/knowledge/assets',
    createPath: '/api/v1/assets',
    itemPath: (id) => `/api/v1/assets/${id}`,
    // A-3 (ADR-007): crear un activo desde la ficha de un proyecto lo CREA y lo ENLAZA (tabla puente N:M);
    // no hay `projectId` en `assets`, por eso el createPath override hace las dos cosas en la ruta.
    contextCreate: { project: { presetField: 'projectId', createPath: (pid) => `/api/v1/projects/${pid}/assets` } },
    source: true, // puede venir de GitHub; nombre/descr/URLs se bloquean si es así
    fields: [
      { name: 'name', label: t('field.name'), type: 'text', required: true, ownedBy: ['GITHUB'] },
      { name: 'status', label: t('field.status'), type: 'select', options: selectableStatus(ASSET_STATUS), commitPath: (id) => `/api/v1/assets/${id}/status` },
      { name: 'assetType', label: t('field.kind'), type: 'text', required: true },
      { name: 'description', label: t('field.description'), type: 'textarea', ownedBy: ['GITHUB'] },
      { name: 'version', group: 'details', label: t('field.version'), type: 'text' },
      { name: 'externalUrl', group: 'details', label: t('field.externalUrl'), type: 'text', ownedBy: ['GITHUB'] },
      { name: 'repositoryUrl', group: 'details', label: t('field.repositoryUrl'), type: 'text', ownedBy: ['GITHUB'] },
    ],
  },
  learning: {
    entity: 'learning',
    // El nombre canónico en auditoría/historial/notas es `learning_item` (así lo escriben los comandos); el
    // `entity` de aquí es la clave de la URL del panel (`?rec=learning:<id>`). Sin este puente, el bloque
    // «Historial» de un aprendizaje salía SIEMPRE vacío (preguntaba por `learning`) — visto al hacer E-15.
    auditEntity: 'learning_item',
    label: t('entity.learning'),
    listPath: '/knowledge/learning',
    createPath: '/api/v1/learning',
    itemPath: (id) => `/api/v1/learning/${id}`,
    fields: [
      { name: 'title', label: t('field.title'), type: 'text', required: true },
      { name: 'kind', label: t('field.kind'), type: 'text', required: true },
      { name: 'status', label: t('field.status'), type: 'select', options: LEARNING_STATUS },
      { name: 'sector', label: t('field.sector'), type: 'text', suggest: '/api/v1/knowledge/sectors' },
      // «Progreso (%)» retirado (owner 2026-09-27): el estado del ítem ya dice por dónde va.
      { name: 'url', group: 'details', label: t('field.url'), type: 'text' },
      { name: 'notes', label: t('field.notes'), type: 'textarea' },
    ],
  },

  // ── Portfolio ─────────────────────────────────────────────────────────────
  portfolio_item: {
    entity: 'portfolio_item',
    label: t('entity.portfolio_item'),
    listPath: '/portfolio',
    createPath: '/api/v1/portfolio-items',
    itemPath: (id) => `/api/v1/portfolio-items/${id}`,
    // Fase 10 UI/UX: la ficha tiene portada y la comprobación de confidencialidad, que no caben en el panel.
    detailPath: (id) => `/portfolio/${id}`,
    fields: [
      { name: 'name', label: t('field.name'), type: 'text', required: true },
      { name: 'status', label: t('field.status'), type: 'select', options: selectableStatus(PORTFOLIO_ITEM_STATUS), commitPath: (id) => `/api/v1/portfolio-items/${id}/status` },
      { name: 'visibility', label: t('field.visibility'), type: 'select', options: PORTFOLIO_ITEM_VISIBILITY, commitPath: (id) => `/api/v1/portfolio-items/${id}/visibility` },
      { name: 'type', label: t('field.kind'), type: 'select', options: PORTFOLIO_ITEM_TYPE },
      { name: 'description', label: t('field.description'), type: 'textarea' },
      { name: 'externalUrl', group: 'details', label: t('field.externalUrl'), type: 'text' },
      { name: 'projectId', group: 'details', label: t('entity.project'), type: 'relation', relation: PROJECT_REL },
      { name: 'assetId', group: 'details', label: t('entity.asset'), type: 'relation', relation: ASSET_REL },
    ],
  },

  review_item: {
    entity: 'review_item',
    label: t('review.title'),
    listPath: '/knowledge/review',
    createPath: '/api/v1/review-items',
    itemPath: (id) => `/api/v1/review-items/${id}`,
    fields: [
      { name: 'title', label: t('field.title'), type: 'text', required: true },
      { name: 'url', label: t('field.url'), type: 'text' },
      // Tipo y sector son etiquetas libres con sugerencias: la lista no tiene por qué ser cerrada.
      { name: 'kind', label: t('field.kind'), type: 'select', options: REVIEW_ITEM_KIND_SUGGESTIONS },
      { name: 'status', label: t('field.status'), type: 'select', options: REVIEW_ITEM_STATUS, defaultValue: 'TO_REVIEW', commitPath: (id) => `/api/v1/review-items/${id}/status` },
      { name: 'sector', group: 'details', label: t('field.sector'), type: 'text', suggest: '/api/v1/knowledge/sectors' },
      { name: 'notes', label: t('field.notes'), type: 'textarea' },
    ],
  },

  // ── MariFer: movimientos (antes Pagos), facturas y calendario fiscal (M49) ──
  payment: {
    entity: 'payment',
    label: t('entity.payment'),
    listPath: '/marifer',
    createPath: '/api/v1/payments',
    itemPath: (id) => `/api/v1/payments/${id}`,
    fields: [
      { name: 'concept', label: t('field.concept'), type: 'text', required: true },
      // La categoría decide la dirección (un F24 siempre sale, un ingreso siempre entra); sólo «Otro» deja elegirla.
      { name: 'category', label: t('field.category'), type: 'select', options: PAYMENT_CATEGORY, defaultValue: 'INCOME' },
      { name: 'direction', label: t('field.direction'), type: 'select', options: PAYMENT_DIRECTION, defaultValue: 'IN', hidden: (v) => !!v.category && v.category !== 'OTHER' },
      { name: 'status', label: t('field.status'), type: 'select', options: PAYMENT_STATUS, defaultValue: 'PENDING', commitPath: (id) => `/api/v1/payments/${id}/status` },
      { name: 'amount', label: t('field.amount'), type: 'number', required: true },
      { name: 'currencyCode', label: t('field.currencyCode'), type: 'select', options: CURRENCIES, defaultValue: 'EUR' },
      // Sólo en ENTRADA: a quién se lo cobras y qué factura paga.
      { name: 'clientId', label: t('field.clientId'), type: 'relation', relation: CLIENT_REL, hidden: movementIsOut },
      { name: 'contactId', label: t('entity.contact'), type: 'relation', relation: CONTACT_OF_CLIENT_REL, hidden: movementIsOut },
      { name: 'invoiceId', label: t('field.invoice'), type: 'relation', relation: INVOICE_OF_CLIENT_REL, hidden: movementIsOut },
      // Sólo en SALIDA: a quién le pagas (texto libre; un proveedor no tiene por qué estar en el CRM).
      { name: 'payeeLabel', label: t('field.payeeLabel'), type: 'text', hidden: (v) => !movementIsOut(v) },
      { name: 'projectId', group: 'details', label: t('entity.project'), type: 'relation', relation: PROJECT_REL },
      { name: 'dueDate', group: 'planning', label: t('field.paymentDueDate'), type: 'date' },
      // El día en que se pagó de verdad (se apunta a menudo días después): sin él, «Cobrado» y la reserva lo
      // contarían el día del clic. Sólo tiene sentido pagado; vacío al crear = hoy.
      { name: 'paidAt', group: 'planning', label: t('field.paidAt'), type: 'date', hidden: (v) => v.status !== 'PAID' },
      { name: 'notes', label: t('field.notes'), type: 'textarea' },
    ],
  },
  invoice: {
    entity: 'invoice',
    label: t('entity.invoice'),
    listPath: '/marifer',
    createPath: '/api/v1/invoices',
    itemPath: (id) => `/api/v1/invoices/${id}`,
    contextCreate: { client: { presetField: 'clientId' }, project: { presetField: 'projectId' } },
    fields: [
      { name: 'number', label: t('field.invoiceNumber'), type: 'text', required: true },
      { name: 'issueDate', label: t('field.issueDate'), type: 'date', required: true },
      { name: 'status', label: t('field.status'), type: 'select', options: INVOICE_STATUS, defaultValue: 'ISSUED', commitPath: (id) => `/api/v1/invoices/${id}/status` },
      // Desde la ficha de una colaboración el cliente se hereda de ella: no hace falta pedirlo.
      { name: 'clientId', label: t('entity.client'), type: 'relation', relation: CLIENT_REL, hidden: (v) => !!v.projectId && !v.clientId },
      { name: 'projectId', label: t('entity.project'), type: 'relation', relation: PROJECT_OF_CLIENT_REL },
      { name: 'contractId', group: 'planning', label: t('entity.contract'), type: 'relation', relation: CONTRACT_OF_CLIENT_REL },
      { name: 'taxableAmount', label: t('field.taxableAmount'), type: 'number', required: true },
      { name: 'stampDuty', label: t('field.stampDuty'), type: 'number' },
      { name: 'total', label: t('field.invoiceTotal'), type: 'number', readOnly: true },
      { name: 'currencyCode', label: t('field.currencyCode'), type: 'select', options: CURRENCIES, defaultValue: 'EUR' },
      { name: 'dueDate', group: 'planning', label: t('field.invoiceDueDate'), type: 'date' },
      { name: 'externalUrl', group: 'details', label: t('field.invoiceUrl'), type: 'text' },
      { name: 'notes', label: t('field.notes'), type: 'textarea' },
    ],
  },
  fiscal_obligation: {
    entity: 'fiscal_obligation',
    label: t('entity.fiscal_obligation'),
    listPath: '/marifer',
    // Crear desde aquí es siempre un vencimiento a mano; los de la plantilla salen de «Generar calendario».
    createPath: '/api/v1/fiscal-obligations',
    itemPath: (id) => `/api/v1/fiscal-obligations/${id}`,
    fields: [
      { name: 'kind', label: t('field.fiscalKind'), type: 'select', options: FISCAL_OBLIGATION_KIND, readOnly: true, hidden: (v) => !v.kind },
      { name: 'label', label: t('field.fiscalLabel'), type: 'text', required: true, hidden: (v) => !!v.kind && v.kind !== 'CUSTOM' },
      { name: 'dueDate', label: t('field.dueDate'), type: 'date', required: true },
      { name: 'estimatedAmount', group: 'details', label: t('field.estimatedAmount'), type: 'number' },
      { name: 'currencyCode', group: 'details', label: t('field.currencyCode'), type: 'select', options: CURRENCIES, defaultValue: 'EUR' },
      { name: 'notes', label: t('field.notes'), type: 'textarea' },
    ],
  },

  // ── Contratos (M48, ADR-011) ──────────────────────────────────────────────
  // Se crean y se ven desde la ficha del cliente: no hay lista propia ni ficha completa.
  contract: {
    entity: 'contract',
    label: t('entity.contract'),
    listPath: '/crm/clients',
    createPath: '/api/v1/contracts',
    globalCreate: false,
    itemPath: (id) => `/api/v1/contracts/${id}`,
    contextCreate: { client: { presetField: 'clientId' } },
    fields: [
      { name: 'title', label: t('field.title'), type: 'text', required: true },
      { name: 'kind', label: t('field.kind'), type: 'text' },
      { name: 'status', label: t('field.status'), type: 'select', options: CONTRACT_STATUS, defaultValue: 'DRAFT', commitPath: (id) => `/api/v1/contracts/${id}/status` },
      // El cliente lo da la ficha desde la que se crea y no se cambia: un contrato con otro cliente es otro contrato.
      { name: 'clientId', label: t('entity.client'), type: 'relation', relation: CLIENT_REL, context: true },
      { name: 'signedAt', group: 'planning', label: t('field.signedAt'), type: 'date' },
      { name: 'startDate', group: 'planning', label: t('field.startDate'), type: 'date' },
      { name: 'endDate', group: 'planning', label: t('field.endDate'), type: 'date' },
      { name: 'amount', group: 'details', label: t('field.amount'), type: 'number' },
      { name: 'currencyCode', group: 'details', label: t('field.currencyCode'), type: 'select', options: CURRENCIES, defaultValue: 'EUR' },
      { name: 'hours', group: 'details', label: t('field.hours'), type: 'number' },
      { name: 'documentUrl', group: 'details', label: t('field.documentUrl'), type: 'text' },
      { name: 'notes', label: t('field.notes'), type: 'textarea' },
    ],
  },

  // ── Resources ─────────────────────────────────────────────────────────────
  resource: {
    entity: 'resource',
    label: t('entity.resource'),
    listPath: '/resources',
    createPath: '/api/v1/resources',
    itemPath: (id) => `/api/v1/resources/${id}`,
    contextCreate: { project: { presetField: 'projectId' }, client: { presetField: 'clientId' } },
    fields: [
      { name: 'name', label: t('field.name'), type: 'text', required: true },
      { name: 'type', label: t('field.kind'), type: 'text', required: true },
      { name: 'status', label: t('field.status'), type: 'select', options: RESOURCE_STATUS },
      { name: 'hosting', label: t('field.hosting'), type: 'select', options: RESOURCE_HOSTING },
      // ADR-004: si el recurso es de un PROYECTO, su cliente lo copia el backend del cliente del proyecto. Así que
      // el campo no se pide —ni al crear ni al editar—: rellenarlo no serviría de nada, y en un proyecto **personal**
      // (que no tiene cliente) pedirlo era directamente engañoso. Sigue visible para un recurso de sólo cliente.
      { name: 'clientId', label: t('entity.client'), type: 'relation', relation: CLIENT_REL, hidden: (v) => !!v.projectId },
      // Contexto de solo lectura: un recurso creado dentro de un proyecto pertenece a ese proyecto. Se ve en
      // «Contexto», no como un desplegable que invite a moverlo de proyecto por accidente.
      { name: 'projectId', label: t('entity.project'), type: 'relation', relation: PROJECT_REL, context: true },
      { name: 'provider', group: 'details', label: t('field.provider'), type: 'text' },
      { name: 'url', group: 'details', label: t('field.url'), type: 'text' },
      { name: 'credentialLocation', group: 'details', label: t('field.credentialLocation'), type: 'text' },
      { name: 'notes', label: t('field.notes'), type: 'textarea' },
    ],
  },
};

/**
 * Lo que se puede crear desde «＋ Crear» de la barra lateral (plan UI/UX, fase 2), **agrupado por la sección** de su
 * lista y en el orden del menú. Sale del registro: toda entidad con `createPath` entra sola, salvo las marcadas
 * `globalCreate: false`. El CRM no sale porque no se crea en CT (ADR-009): el menú ofrece abrir Twenty.
 */
export function globalCreateGroups(): { section: string; entities: string[] }[] {
  const bySection = new Map<string, string[]>();
  for (const spec of Object.values(RECORDS)) {
    if (!spec.createPath || spec.globalCreate === false) continue;
    const href = sectionOf(spec.listPath)?.href ?? spec.listPath;
    bySection.set(href, [...(bySection.get(href) ?? []), spec.entity]);
  }
  return NAV_SECTIONS.filter((s) => bySection.has(s.href)).map((s) => ({
    section: t(s.key),
    entities: bySection.get(s.href)!,
  }));
}
