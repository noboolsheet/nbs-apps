# Plan único de transformación de Control Tower (v2)

> **⚑ Progreso** (se actualiza al cerrar cada fase; el detalle, en `BUILD_LOG.md`). Decisiones: [ADR-011](./adr/ADR-011-colaboraciones-contratos-marifer.md).
>
> | Fase | Estado |
> |---|---|
> | 0 · Base | ✅ 2026-12-27: 224 unit, 223 integration, build y e2e en verde antes de tocar nada; `pg_dump` en `backups/control-tower-20261227-antes-colaboraciones.sql.gz` |
> | 1 · Colaboraciones | ✅ 2026-12-27: migración M47, lista única con cliente, servicio y próxima acción, ficha con el bloque de la colaboración, renombrado en la interfaz y `Service` hacia Notion. **Pendiente de la owner:** lanzar el sync de Notion (para archivar lo borrado allí), ~~crear la propiedad `Service`~~ (ya existía como **relación** a Services: el push se corrigió el 2026-12-27 para escribirla así) y asignar cliente y servicio a cada colaboración activa desde el panel |
> | 2 · Contratos y ficha de cliente | ✅ 2026-12-27: migración M48 (`contracts` + `projects.contract_id`), panel, pestaña «Contratos» y resumen «en vigor / colaboraciones activas» en la ficha del cliente, contrato enlazado en la ficha de la colaboración y journey J19 |
> | 3 · MariFer | ✅ 2026-12-27: migración M49 (`invoices`, `fiscal_obligations`, `payments` con categoría, factura y colaboración), sección `/marifer` con Resumen · Facturas · Movimientos · Calendario fiscal, reserva del 30 % sobre lo facturado (también en Inicio), facturación en las fichas de cliente y colaboración, `/payments` → `/marifer` y journey J20 |
> | 4 · Inicio | ✅ 2026-12-27: colaboraciones vivas a todo el ancho (cliente · servicio, punto actual, próxima acción), agenda única de 30 días (tareas, vencimientos fiscales, fines de contrato, cobros), aviso de vencimiento fiscal pasado y el bloque de dinero de MariFer. Sin migraciones |
> | 5 · Calendario | ✅ 2026-12-27: el sync de Google Calendar trae una ventana (31 días atrás, 90 adelante) en vez de sólo hoy; `/calendar` con vista mensual y semanal (lunes primero) que junta eventos, tareas, vencimientos fiscales, fines de contrato y cobros en su día local; entrada en el menú y journey J21. Sin migraciones |
> | **Tras el plan** | Código terminado y en `dev` = `prod`; corre sólo en local (no hay servidor). Pendiente de la owner: cliente, servicio y próxima acción de las 4 colaboraciones activas; contrato de Tempsa (el marco de Management Academy ya existe); calendario fiscal 2027 y facturas; **Sync now** de Google Calendar |
>
> **Desviaciones respecto al plan (Fase 3):** cuatro pestañas, no cinco: el porcentaje de reserva se edita en el
> propio Resumen y la plantilla del calendario no es editable como tal (se edita cada vencimiento generado, y se
> añaden otros a mano). La factura **no** guarda `PARTIALLY_PAID`/`PAID`: su estado es `ISSUED`/`CANCELLED` y lo
> cobrado se **deriva** de los cobros, para que no pueda quedarse viejo. Factura **sin `contact_id`**, igual que el
> contrato. Inicio ya usa la regla nueva (facturado · por apartar · te deben · vencido · debes); su rediseño completo
> sigue siendo la Fase 4. De paso se arregló **`mapDbError`**, que desde drizzle 0.44 no reconocía duplicados ni FKs
> rotas (el error de Postgres llega envuelto en `.cause`) y los devolvía como 500.
>
> **Desviaciones respecto al plan (Fase 2):** el contrato es **solo de cliente**, sin `contact_id`, porque un
> particular ya es cliente desde ADR-010. **No se autoarchiva** (no está en `TERMINAL_STATUS`): un contrato vencido
> sigue a la vista en la ficha. Y al purgarlo **no arrastra** a sus colaboraciones: se quedan sin enlace
> (`ON DELETE SET NULL`), porque un encargo existe por sí mismo. La ficha de **contacto** no recibe contratos.
>
> **Desviación respecto al plan (Fase 1):** no se escribe el script `link-engagements.ts`. Quedan 4–5 colaboraciones
> activas, y asignarles cliente y servicio desde el panel deja historial (`recordFieldChanges`) y encola el push a
> Notion, cosa que un script directo a la base no haría.

Revisión examinada: rama `dev`, commit `6f54dbb` (2026-12-27). Fuentes: los dos `.docx` de `~/Downloads`, el código y
la base local `control-tower-db-dev`, consultada solo en lectura.

## Context

Nanda es autónoma, con partita IVA en régimen **forfettario**. Necesita ver de un vistazo qué encargos tiene, en qué
punto están, qué contratos tiene firmados y cuánto ha facturado, cobrado y tiene que guardar para impuestos.

Hoy:
- **Pagos** es una lista plana de entradas y salidas.
- Los **proyectos** no guardan objetivos, estado, horas ni importes.
- Los **contratos** no existen en ninguna parte.
- El **calendario** carga solo el día de hoy.

De los dos documentos se toma lo que sirve a ese objetivo. El resto se deja para más adelante. Las decisiones de Nanda
corrigen la propuesta anterior:

| Tema | Decisión de Nanda |
|---|---|
| «Espacios» | **No hay espacios ni selector.** Todos los encargos van en **una sola lista**, sea cual sea el tipo de trabajo o el cliente. El detalle de cada uno se ve dentro de su ficha |
| Proyectos | En la interfaz pasan a llamarse **Colaboraciones**. En Notion, la base «Projects» se renombra a Colaboraciones, y la de Twenty se elimina |
| Clientes y contratos | Management Academy, Tempsa y los demás se gestionan **desde su ficha de cliente**, contratos incluidos. **No hay una entrada del menú por cliente** |
| MariFer | **Sección propia** para la actividad de Nanda: todo lo fiscal italiano. Sustituye a Pagos |
| Impuestos | El porcentaje se queda **redondeado al 30 %** y se calcula **sobre lo facturado**, no con la fórmula exacta del forfettario |
| Inicio | Rehacer los bloques para ver lo esencial de un vistazo. Nanda da por buena la propuesta |
| IET · HCT · UAI-UTCS | IET no existe. HCT y UAI-UTCS no se darán de alta como empresas por ahora. Nanda ha borrado los proyectos que no estaban activos |
| «Figura Sales & Marketing» | Es una **categoría de oportunidad**, no un espacio. El tipo de cada encargo es el **servicio** asociado (`projects.service_id`, que ya existe) |

**De dónde viene cada dato:**
- **Empresas y personas**: Twenty.
- **Encargos**: Notion, en la base «Colaboraciones».
- **Qué cliente tiene cada encargo**: lo decide CT. Se pone en CT y CT envía el nombre a Notion como texto. Esto ya
  funciona así: `projectSpec` en `notion-specs.ts:153` empuja `Client` como texto.

## Hallazgos del código que condicionan el plan

| Tema | Evidencia | Consecuencia |
|---|---|---|
| Pagos es plano | `payments` (migración `0019_m35`): IN/OUT, PENDING/PAID, sin factura, encargo ni categoría. Hoy tiene 0 filas | Se amplía y pasa a ser la tabla de **movimientos** de MariFer |
| Reserva del 30 % | `domain/tax-reserve.ts`: `TAX_RESERVE_PCT = 30`, que hoy se aplica a lo **pendiente de cobro** | Se mantiene el 30 %, pero se aplica a lo **facturado en el año** |
| Encargo sin datos | `projects` (`schema/operations.ts`) solo tiene descripción, estado, prioridad, fechas y tipo (`INTERNAL`/`CLIENT`/`LAB`) | Se añaden los campos del encargo |
| Ningún encargo tiene cliente | En la base, los 9 proyectos son `INTERNAL` y ninguno tiene cliente ni contacto | Hay que asignar el cliente en CT (ver Migración) |
| Proyectos borrados en Notion | Los 9 siguen activos en CT, y cada uno tiene su identidad de Notion | El próximo sync de Notion debería **archivarlos solo** (`reconcileMissing`, `onlyIfSoleIdentity`). Se comprueba en la Fase 0 |
| Renombrar la base en Notion | El sync va por `database_id` (`configuration.databases.projects`) | Renombrarla no rompe nada. Solo se actualiza `NOTION_INFORMATION_ARCHITECTURE.md` |
| La ficha de cliente ya existe | `crm/clients/[id]/page.tsx`: pestañas, `listProjects({clientId})` y recursos | Contratos, colaboraciones y facturación del cliente se añaden **aquí** |
| Calendario solo de hoy | `apps/worker/src/index.ts:224` (`resolveOrgTodayRange`); `sync-calendar.ts` borra lo que no llega | Horizonte de 90 días para la vista Calendario |
| Twenty escribe solo el stage | ADR-009 y `push-twenty.ts`. Sin releer el stage antes del PATCH | Sigue igual; el endurecimiento queda para después |

## Diseño

### 1. Colaboraciones (los encargos, sobre `projects`)
La tabla, la API (`/api/v1/projects`) y la ruta interna se quedan como están. Lo que cambia son **la etiqueta y el
menú**: «Colaboraciones», en `lib/i18n/es.ts` y `sidebar.tsx`. La ruta `/projects` se mantiene para no romper enlaces
ni el espejo.

**El tipo de encargo es el servicio** al que está asociado (decisión de Nanda). La columna ya existe:
`projects.service_id` → `services`. El panel ya la edita (`record-registry.ts:251`, relación `SERVICE_REL`). Hoy hay
5 servicios:
- Formación en IA
- Creación de productos personalizados con IA
- Análisis de procesos internos
- Automatización con IA
- Presencia digital y marketing

**No se crea ninguna columna de tipo nueva.** Lo que falta es que `listProjects`
(`packages/application/src/projects/index.ts`) haga join con `services` y devuelva `serviceName`, para la columna y su
faceta.

Migración aditiva `0031_m47_engagement_fields` en `projects`:
- **`objectives`** (texto).
- **`status_summary`** + **`status_summary_at`**: «en qué punto estamos», con fecha.
- **`next_action`** + **`next_action_date`**.
- **`contracted_hours`**, **`agreed_amount`** + **`currency_code`** y **`contract_id`**, que apunta a un contrato
  (§2).

La columna `type` (`INTERNAL`/`CLIENT`/`LAB`) se mantiene: `CLIENT` exige cliente. Para un particular, como Cataldo,
basta `contact_id` o un cliente de Twenty con `INDIVIDUAL_CLIENT`; las dos cosas ya existen.

**Lista única** (`app/(app)/projects/page.tsx`): todos los encargos juntos. Columnas: nombre, cliente, servicio
(el tipo), estado, próxima acción con su fecha, y horas y dinero resumidos. Facetas por cliente, servicio y estado (con
`facet: true` en `DataTable`). Se ordena por `next_action_date`.

**Ficha** (`projects/[id]/page.tsx`), en este orden:
1. Cabecera: cliente, tipo, estado, fechas y contrato enlazado.
2. **Objetivos**.
3. **Punto actual y próxima acción**.
4. **Horas**: contratadas e impartidas.
5. **Dinero**: acordado, facturado, cobrado y pendiente, sacado de `invoices`.
6. Lo que ya existe: fases, tareas, entregables, decisiones, recursos, notas e historial.

Los campos se editan en el `RecordSpec` de `project` (`lib/record-registry.ts`).

**Espejo a Notion** (`projectSpec`): se añade `Service` como texto push de CT (el nombre del servicio, igual
que hoy se hace con `Client`). Los demás campos nuevos son solo de
CT. Se documenta en `NOTION_INFORMATION_ARCHITECTURE.md`. Si Nanda los quiere ver también en Notion, basta con
añadirlos al spec.

### 2. Contratos, desde la ficha del cliente
Tabla nueva **`contracts`** (migración `0032_m48_contracts`):
- `client_id` o `contact_id` (uno de los dos; lo valida el comando).
- `title`, `kind` (etiqueta libre: contrato marco, orden de servicio, incarico, etc.).
- `status`: `DRAFT`, `SIGNED`, `ACTIVE`, `EXPIRED`, `TERMINATED`.
- `signed_at`, `start_date`, `end_date`, `amount` + `currency_code` y `hours`.
- `document_url` (Drive) y `notes`.

Un contrato puede cubrir **varias colaboraciones**: dos cursos de Management Academy bajo un mismo contrato marco
siguen siendo dos encargos independientes. El contrato es nativo de CT y no se envía ni a Twenty ni a Notion.

**Ficha de cliente** (`crm/clients/[id]/page.tsx`), con estas pestañas:
- **Resumen**: contratos vivos, colaboraciones activas con su próxima acción, facturado y cobrado del año, y
  facturas vencidas.
- **Contratos**: lista y creación contextual con `ContextNewButton`, usando `contextCreate.client` en el registro.
- **Colaboraciones**: ya existe.
- **Facturación**: las facturas y los cobros de ese cliente.
- **Recursos y documentos**: ya existe.

La ficha de contacto recibe lo mismo para los particulares.

`contract` entra en el panel lateral: `RecordSpec`, `ARCHIVABLE`, `PURGE_ORDER` (antes que `clients`) y
`TERMINAL_STATUS` (`EXPIRED`/`TERMINATED`). Su fecha de fin aparece en Inicio y en el calendario.

### 3. MariFer: la sección fiscal (sustituye a Pagos)
La entrada del menú «Pagos» pasa a ser **«MariFer»**, en la ruta `/marifer`; `/payments` redirige a ella. Tiene cinco
pestañas.

| Pestaña | Contenido |
|---|---|
| **Resumen** | Año en curso: **facturado total**, **30 % a apartar**, cobrado, pendiente de cobro, impuestos ya pagados y **lo que queda por apartar**. Próximos vencimientos fiscales |
| **Facturas** | Referencias a las facturas emitidas en el software externo, introducidas a mano |
| **Movimientos** | Cobros y gastos: la tabla `payments` ampliada |
| **Calendario fiscal** | Vencimientos del año con importe estimado y estado (pagado o no) |
| **Ajustes** | Porcentaje de reserva (30 por defecto) y plantilla de vencimientos |

**Datos** (migración `0033_m49_finance`):
- **`invoices`**: referencia manual a una factura.
  - Campos: `number`, `issue_date`, `client_id`/`contact_id`, `project_id` (la colaboración), `contract_id`,
    `taxable_amount`, `stamp_duty` (bollo opcional), `total`, `due_date`, `external_url` y `notes`.
  - `status`: `ISSUED`, `PARTIALLY_PAID`, `PAID`, `CANCELLED`. Restricción `UNIQUE(org, number, year)`.
  - El estado se **deriva** de los cobros asociados y se guarda en el comando que registra cada cobro.
  - Cuando exista la app de facturación propia, se conectará como integración nueva (`provider = INVOICING`) a
    través de `external_identities`, sin cambiar este modelo.
- **`payments`** ampliada con:
  - `invoice_id`, para cobros parciales sin contar dos veces;
  - `project_id`;
  - `category`: `INCOME`, `EXPENSE`, `TAX` (F24 del impuesto), `INPS`, `STAMP_DUTY`, `OTHER`.
- **`fiscal_obligations`**: `fiscal_year`, `kind`, `label`, `due_date`, `estimated_amount`, `payment_id` (cuando se
  paga) y `status`. Restricción `UNIQUE(org, fiscal_year, kind)`.
  - El comando idempotente `generateFiscalCalendar(year)` las crea desde una plantilla editable, con estas fechas
    iniciales: 30/6 saldo + 1.er anticipo, 30/11 2.º anticipo, bollo trimestral y Modello Redditi PF. El importe se
    escribe a mano o desde el aviso del commercialista. Nanda puede añadir vencimientos propios.

**Regla del 30 %** (`domain/tax-reserve.ts`, ampliada y con test):
- `reserve = facturado_año × pct`, donde facturado es la suma de `taxable_amount` de las facturas del año que no
  están `CANCELLED`.
- `por_apartar = reserve − pagado_en_TAX_e_INPS_del_año`.
- El `pct` sale de `organizations.settings.taxReservePct` (30 por defecto).

Inicio y MariFer usan **la misma** función, así que no puede haber dos treintas distintos. El bloque actual de
«30 % de lo pendiente» se retira de Inicio y de la página de pagos.

### 4. Inicio, para ver lo esencial de un vistazo
`app/(app)/page.tsx` sigue la regla de F-39: si un dato tiene lista, no lleva además contador. Bloques nuevos, en este
orden:
1. **Dinero del año**: facturado · 30 % por apartar · pendiente de cobro (con las facturas vencidas), con enlace a
   MariFer.
2. **Colaboraciones activas**: una fila por encargo con cliente, tipo, punto actual y próxima acción con su fecha.
3. **Próximos 30 días**: vencimientos fiscales, fin de contratos, facturas que vencen y tareas con fecha.
4. Los bloques que funcionan se quedan: hoy y tareas, bloc de notas y estado del sistema, reordenados.

La consulta nueva va en `packages/application/src/context/home.ts` y devuelve códigos y datos: la vista traduce
(F-40).

### 5. Calendario
`/calendar`, con vista semanal y mensual en Europe/Rome. Muestra:
- eventos de Google con horizonte de 90 días: se cambia `resolveOrgTodayRange` por una ventana y la reconciliación
  borra solo dentro de esa ventana;
- vencimientos fiscales, de facturas, de contratos y de tareas.

Va **después** de lo anterior.

### Fuera de este plan (anotado en `FINDINGS_AND_DEFERRED.md`)
- **Twenty**: volver a leer el stage antes de escribirlo y exigir evidencia en `PROPOSAL_SENT` y `ONBOARDED`.
- **Academy**: solo «ocupado» en el calendario. El aviso queda anotado: hoy `calendar_events.raw` guarda el evento
  entero.
- Sesiones y saldos de horas por clase.
- Pantalla de Integraciones con 5 pestañas, Learning, agentes y Gmail/Sheets.

## Migración de datos (Fase 1)
1. `pg_dump` de la base local en `backups/` antes de empezar.
2. **Sync de Notion lanzado por Nanda** desde la interfaz. Hay que comprobar que archiva los proyectos borrados en
   Notion. Si no lo hace, se investiga antes de seguir.
3. Script `packages/db/src/scripts/link-engagements.ts`, modelado sobre `cleanup-duplicates.ts`:
   - en seco por defecto, `--apply` para escribir;
   - recibe un mapa explícito colaboración → cliente o contacto, `type` y servicio;
   - por ejemplo: «MA: Management Academy cursos live IA» → Management Academy · `CLIENT`; «Curso: IA Cataldo» →
     Cataldo Otranto; «Alondra» → Alondra Music Academy;
   - lo dudoso se queda sin cliente;
   - compara recuentos y `external_identities` antes y después.
4. Reversión: restaurar el `pg_dump`. No toca Twenty, Notion ni Drive. El nombre del cliente llega a Notion en el
   siguiente push normal.

## Fases y esfuerzo

| Fase | Contenido | Esfuerzo | Confianza |
|---|---|---|---|
| 0 · Base | Pruebas de partida, `pg_dump`, comprobar el archivado de Notion, ADR-011 (colaboraciones, contratos y MariFer) | 0,5–1 j | alta |
| 1 · Colaboraciones | Migración `m47`, Zod, comandos, `RecordSpec`, lista única, ficha, renombrado, servicio en la lista y en Notion y vinculación de cliente y servicio | 3–4 j | media |
| 2 · Contratos y ficha de cliente | Migración `m48`, entidad completa (panel, archivado, purga) y pestañas del cliente y del contacto | 2–3 j | media |
| 3 · MariFer | Migración `m49`, facturas, movimientos, calendario fiscal, regla del 30 % sobre lo facturado y redirección desde `/payments` | 4–5 j | media |
| 4 · Inicio | Bloques nuevos y consulta en `home.ts` | 1,5–2 j | alta |
| 5 · Calendario | Ventana de 90 días y vista semanal y mensual | 2–3 j | media |

**Primer bloque recomendado:** Fases 0 y 1. Contratos, MariFer e Inicio cuelgan de los campos de la colaboración.

## Patrón por cambio (exigido por `CLAUDE.md`)
Cada cambio recorre: `domain` (enum o regla pura con test) → `validation` (Zod) → `application` (comando con
`requireCan`, `orgEq`, `recordAudit`/`recordFieldChanges`, `rowCap`) → API `app/api/v1/**` con `withContext` → UI.

Además:
- textos en `lib/i18n/es.ts`;
- enums cerrados en el diccionario;
- entidades nuevas en `ARCHIVABLE`, `PURGE_ORDER` y `TERMINAL_STATUS`;
- listas con `LIST_LIMIT`;
- migraciones aditivas `NNNN_mXX_*` con su journal.

Al cerrar cada fase se actualizan `BUILD_LOG.md`, `FINDINGS_AND_DEFERRED.md`, `user-guide.md` (con la matriz de
datos: contratos, facturas y obligaciones son de CT, y la colaboración se reparte entre Notion y CT),
`NOTION_INFORMATION_ARCHITECTURE.md` e `IMPLEMENTATION_ROADMAP.md`. Después, commit en `dev`, merge FF a `prod` y se
suben las dos ramas.

## Verificación
- En cada fase: `pnpm -r typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:integration` (con `DATABASE_URL` local),
  `pnpm build` y `bash scripts/e2e-journeys.sh`, más un journey nuevo de colaboración → contrato → factura → cobro.
- Pruebas concretas:
  - Dos colaboraciones bajo un mismo contrato de Tempsa: al cerrar una, la otra conserva sus fechas, horas y dinero.
  - Una factura de 1.000 € con un cobro de 400 € queda `PARTIALLY_PAID`. Con un segundo cobro de 600 € pasa a
    `PAID`. El cobrado nunca suma más que el facturado.
  - La reserva con 3.000 € facturados es 900 €. Con un F24 de 200 € pagado, quedan 700 € por apartar. Una factura
    `CANCELLED` no cuenta.
  - Ejecutar `generateFiscalCalendar(2027)` dos veces no duplica filas.
  - `/payments` redirige a `/marifer`. La guarda de i18n pasa, sin literales a pelo.
  - Un contrato con colaboraciones archivado y purgado arrastra a sus hijos (test de `archive.ts`).
- A mano en `localhost:4270`, con datos ficticios:
  1. Crear un contrato en la ficha de Management Academy.
  2. Enlazarle una colaboración con objetivos y próxima acción.
  3. Registrar una factura y un cobro parcial.
  4. Ver cómo cambian Inicio, MariFer y la ficha del cliente.

## Pendiente de confirmar al ejecutar (no bloquea el plan)
- Mapa exacto colaboración → cliente para las activas que queden tras el archivado. Se le enseña a Nanda en seco
  antes de `--apply`.
- Si quiere ver en Notion, además de `Service`, la próxima acción o el estado resumido.
