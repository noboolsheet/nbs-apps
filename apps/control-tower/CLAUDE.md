# CLAUDE.md

Guía para Claude Code (claude.ai/code) al trabajar en **Control Tower**. Léela entera antes de tocar nada.

## Qué es

App web **self-hosted** de gobernanza / puesto de mando que unifica y controla varios sistemas externos sobre un
modelo propio: **Twenty CRM**, **Notion**, **GitHub** y **Google Drive**. Monorepo **pnpm workspaces**. El objetivo
final era desplegarla en un servidor propio. **Hoy no hay servidor (2026-12-27): corre sólo en local, en el Mac.** El
servidor casero que hubo se apagó el 2026-12-26 y no vuelve; antes hubo una Raspberry Pi. Puede que llegue un **VPS**,
pero no por ahora: no despliegues ni lo propongas sin que el owner lo pida. La documentación antigua (bitácora,
historial de hallazgos) todavía nombra esas máquinas: es historia.

## ⚑ Para retomar una sesión: dónde está el estado

- **`docs/BUILD_LOG.md`** = **fuente de verdad del progreso** (bitácora cronológica, lo más reciente arriba). Léelo
  primero para saber "en qué punto nos quedamos" (su cabecera «⚑ DÓNDE NOS QUEDAMOS» de arriba es la vigente).
  **Estado (2026-12-27):** **plan de transformación 2027 completo** (Colaboraciones · Contratos · MariFer · Inicio ·
  Calendario, ver abajo), en `dev` = `prod` y **sólo en local** (no hay servidor); lo que queda es
  meter los datos reales (cliente/servicio de las colaboraciones, contratos, facturas, calendario fiscal) y E-20.
  **Estado anterior (2026-09-27):** roadmap **M01–M18 completo**, Bloque 2
  completo (integraciones + automatización por evento), panel lateral estilo Twenty terminado y probado por el owner,
  auditorías técnica y de UI/UX **cerradas** y el backlog vaciado hasta lo que necesita una decisión. Las últimas
  tandas: **ADR-009/010** (el CRM es de Twenty · una Person con `INDIVIDUAL_CLIENT` es cliente) · **F-38** (el
  archivado, en un solo mecanismo) · **F-39** (Inicio revisado: dinero, tareas en tres cubos, bloc de notas rápidas) ·
  **E-8/F-40/F-28** (huella de los barridos · el texto de interfaz sólo desde el diccionario · topes de lista).
  **Lo grande que queda son las automatizaciones**, bloqueadas por HAB-1 (canal de notificación: el owner ya eligió
  **bot de Telegram**, pero pidió NO implementarlo todavía). Lo demás abierto, con su motivo, en la cabecera de
  `FINDINGS_AND_DEFERRED.md`. *(Lo que era «acción del owner en el servidor» —F-31, F-37, contraseña de Postgres— quedó
  ⏸ en espera de servidor o ❌ descartado el 2026-12-27.)*
- **`docs/AUDIT_2026-08-30.md`** (técnica) y **`docs/AUDIT_UIUX_2026-08-30.md`** (UI/UX) = fotos críticas con el estado
  de cada hallazgo. **`docs/AUTOMATION_BACKLOG.md`** = catálogo de automatizaciones (HAB-1/HAB-2 son los habilitadores
  que bloquean el resto; hoy **no existe canal de notificación al humano**).
- **⚑ Plan de transformación 2027 (2026-12-27):** `docs/TRANSFORMATION_PLAN_2027.md` (progreso por fase arriba) +
  **ADR-011**. **Proyectos se llama ahora «Colaboraciones» en la interfaz** (tabla, API y `/projects` sin cambios); el
  **tipo** de una colaboración es su **servicio** (`service_id`); la lista es **sólo tabla** (owner 2026-12-30; se
  quitaron tablero, tarjetas y cronograma) y la ficha ocho pestañas (`?tab=`,
  fase 5 del plan UI/UX); el antiguo `type` se muestra como «Ámbito». **No hay
  espacios ni selector**: todos los encargos van en una sola lista. **Contratos** (M48, tabla `contracts`): se crean
  desde la **ficha del cliente**, siempre de un cliente; una colaboración solo cuelga de un contrato **de su mismo
  cliente** (`CONTRACT_CLIENT_MISMATCH`), y `projects.contract_id` es `ON DELETE SET NULL`. **MariFer** (M49,
  `/marifer`, sustituye a Pagos): `invoices` (referencia manual; **lo cobrado se deriva** de `payments.invoice_id`,
  nunca se guarda), `fiscal_obligations` (plantilla del forfettario en `domain/fiscal/forfettario.ts`) y `payments`
  con **categoría que decide la dirección**. Reserva = **30 % de lo facturado** − F24/INPS pagados
  (`taxReserveSummary`, la misma en Inicio). **Inicio** rehecho (Fase 4, ver abajo) y **Calendario** (Fase 5): **plan completo**. Lo que se deja fuera: **E-20**.
- **Secciones de la app:** Inicio · **Calendario** · **Tareas** (sección propia desde la fase 2 del plan UI/UX; vistas
  `?view=` en `lib/task-views.ts` y entrada rápida desde la fase 4) · Negocio · CRM · Colaboraciones · Conocimiento · Portafolio · **MariFer** · **Sistema** (ruta `/automation`; se llamaba «Automatización» hasta el 2026-12-27) ·
  Ajustes. **CRM no tiene sección de Contactos** (owner 2026-12-30): se ven en la ficha de su cliente y se abren en
  Twenty; `/crm/contacts` sólo redirige. Los estados de dos valores se pintan como **interruptor** (`binaryStatus`).
  **Negocio** (owner 2026-12-30): **no hay áreas estratégicas** (M58 borró la tabla); un **objetivo cuelga de un
  servicio** (`goals.service_id`, `ON DELETE SET NULL`) y la ficha del servicio lista los suyos con orden manual.
  **Decisiones** vive en Negocio (`/business/decisions`; `/knowledge/decisions` redirige).
  **Negocio › Procesos (SOP)** (2026-09-02) es la Biblioteca acotada a `knowledgeType = PROCESS`: un SOP **no
  es una entidad**, es un `knowledge_item` de tipo proceso (el documento vive en Notion y sus anexos en Drive; ver
  `docs/INFORMATION_ORGANIZATION.md`). Antes de proponer una tabla nueva para algo documental, mira si encaja aquí. Los movimientos de MariFer (tabla `payments`, migración 0019/m35 + M49) son CT-nativos: cobros (IN, con cliente/contacto y factura) y salidas (OUT, con etiqueta
  libre), con estado pendiente/pagado y totales por moneda.
- **Inicio (F-39, 2026-09-27):** es una **proyección** y sigue una regla — un dato está ahí si pide una acción o es
  señal de salud, y **si tiene lista en la página no tiene además contador ni alerta** (antes la misma cosa salía tres
  veces). Orden (**fase 4 del plan UI/UX, 2026-12-29**): saludo y fecha (en la zona de la organización) · **cuatro
  indicadores** (tareas de hoy · eventos de hoy · requieren atención · cobros pendientes) que son el **índice** de sus
  bloques —anclas `#hoy`, `#agenda`, `#atencion`; el bloque ya no repite el número— · «Trabajo de hoy» (65 %: vencidas
  y hoy) junto a «Agenda» (35 %: eventos y **agenda de 30 días**, `AgendaItem`, los 8 primeros), los dos en el primer
  pantallazo a 1512×821 · **colaboraciones vivas** («Sin planificación» si no tienen tareas; «＋ Definir próxima
  acción» abre el panel con `&focus=nextAction`) · «Seguimiento» (atención, decisiones en revisión, dinero del año,
  estado del sistema —una línea si la base responde— y actividad). Los indicadores son una excepción a F-39 **confirmada
  por la owner** (2026-12-29, addendum de F-39): un resumen que lleva a su lista sí; un segundo contador, no. Inicio es **sólo lectura** salvo completar/reprogramar tareas. **Jerarquía (2026-12-27), tres niveles y sólo tres:** `h1` de página → **`Section`** (`h2`
  `text-lg` con línea debajo) → bloque (`h3` con `BLOCK_TITLE`, negrita sin mayúsculas) → texto. No vuelvas a poner
  los títulos de bloque como rótulo gris en mayúsculas: así eran todos antes y no se distinguían las secciones.
- **Barra lateral (2026-12-27):** fija (`sticky`, alto de pantalla; scrollea sólo su parte de arriba). Lleva el
  nombre de la app con la **lupa** de búsqueda (⌘K sigue), las secciones, los **Favoritos**, un divisor, el **bloc de
  notas rápidas** y, abajo del todo y fuera de la zona con scroll (si no, su menú sale recortado), el **avatar** con el
  nombre al lado (contraída, sólo el avatar) y el menú de usuario. **«Más usados»/«Recientes» ya no se pinta**
  (owner 2026-12-29): `VisitTracker` sigue anotando visitas porque las lee la paleta ⌘K. **No hay cabecera**: el layout `(app)` carga las notas (`listQuickNotes`) y se las pasa al shell.
- **Navegación (fase 2 UI/UX, 2026-12-28):** el menú sale de **`NAV_GROUPS`** en `lib/nav.ts` (grupos → secciones →
  `children`); una subpágina nueva de un nivel **tiene que** ir en los `children` de su sección (lo vigila
  `nav.test.ts`) y, si su título no cabe, en `NAV_SHORT`. Un contador nuevo se declara en `NAV_COUNTS` y se calcula en
  `getNavCounts` (barato: es una consulta por página). **Favoritos** (tabla `favorites`, M51) son de la persona: se
  acotan por organización **y** usuario, sin auditoría y fuera de `REORDERABLE`. La paleta ⌘K y «＋ Crear» se nutren
  del registro (`globalCreateGroups`) y del menú: una entidad nueva con `createPath` aparece sola en los dos.
- **CRM y Negocio (fase 6 UI/UX, 2026-12-29):** `/crm` es el resumen comercial (cifras **derivadas** en
  `lib/crm-summary.ts`, nada se guarda) y Clientes es **una sola tabla** (owner 2026-12-30): nombre, estado, tipo de
  organización, colaboraciones activas y enlace a Twenty.
  El **tipo de servicio** es un enum cerrado (`SERVICE_TYPE`, M53: Consultoría · Desarrollo · Automatización ·
  Marketing) y lo que llega de Notion pasa por `parseServiceType`. **Una página no escribe su ruta de navegación**
  (la pinta el shell) y un `<nav>` de página lleva `aria-label`: lo vigila `components/ui/breadcrumbs.test.ts`.
- **Validación y responsive (fase 11 UI/UX, 2026-12-30; el plan UI/UX está COMPLETO):** `node scripts/uiux-validate.mjs
  '<cookie>' <carpeta> [a11y|objectives|all]` pasa axe (WCAG 2.2 AA) por todas las secciones en claro/oscuro/móvil/
  tablet, comprueba el foco de los diálogos y mide los diez objetivos del §20 (`scripts/uiux-objectives.mjs`). Se dejó a
  **cero incidencias**: pásalo al tocar el shell, una primitiva o un color, y **sólo contra una organización de
  prueba** (crea una tarea). **La forma cómoda es `bash scripts/uiux-run.sh [carpeta] [modo]`** (F-51, tras `pnpm
  build`): monta esa organización con datos para los objetivos, lo pasa y la borra al salir (con `CHROMIUM=` si la
  versión de Playwright no cuadra). Por debajo de `lg` (1024 px) la barra lateral es un **menú superpuesto** (`inert` cerrada)
  y `components/mobile-nav.tsx` pinta la barra inferior (Inicio · Agenda · Tareas · Capturar · Buscar · Menú); sigue
  sin haber barra superior. **Nada del shell usa `useSearchParams`**: su `Suspense` partía el HTML y rompía 24
  comprobaciones del e2e (que cuenta líneas). ⌘K busca también **documentos** por nombre (`SEARCH_NAME_ONLY_TYPES`).
- **Portafolio (fase 10 UI/UX, 2026-12-29, addendum de ADR-001):** **publicable** (`visibility`) es un permiso y
  **publicado** (`status`) un hecho; el servidor exige la comprobación de confidencialidad para lo primero y lo primero
  para lo segundo (`portfolioBlocker` en `@ct/domain/portfolio`). Portada y comprobación en `portfolio_items` (**M55**);
  la portada es un data URL, como la foto de perfil, y no entra en el historial. Galería con `?stage=` y `?layout=table`.
- **Sistema y Ajustes (fase 9 UI/UX, 2026-12-29):** Integraciones en tarjetas **de peor a mejor** con el estado en una
  frase (`integrationHealth` y `systemChecks` en `lib/system-health.ts`, puros). La configuración de Drive/Notion se
  edita con campos (`components/integrations/integration-config.tsx`) y se **valida en dominio y servidor**
  (`@ct/domain/integration-config`: `NOTION_DATABASE_KEYS`, `checkIntegrationConfiguration`); **una base de datos de
  Notion nueva va en esa lista** —los runners de `notion-specs.ts` están tipados con ella— y en `system.notionDb.*`.
  Automatizaciones: vista «Qué hacen» (frase en `automation.does.<clave>`) y ficha `/automation/list/[key]` con historial.
  **Ajustes son pestañas** que salen de los `children` de `/settings` en `lib/nav.ts`; `/settings` es el Perfil.
- **MariFer (fase 8 UI/UX, 2026-12-29):** seis cifras (lo estimado lleva «Estimado»), gráfico mensual
  (`financeMonthly`), alta de movimiento por tipo (`NewMovementMenu`, `&set=category:`), calendario fiscal anual y
  facturas pendientes en `?tab=facturas&pending=1`. La lógica pura está en `lib/finance-views.ts`. **Un gráfico nuevo
  usa `--series-1/2` en ese orden y lleva vista de tabla** (ver `DESIGN_TOKENS.md`).
- **Conocimiento (fase 7 UI/UX, 2026-12-29):** la portada busca sólo en Conocimiento (búsqueda global filtrada + los
  documentos por nombre). **Documentos** es un explorador: `documents.folder_path`/`modified_at` (**M54**) los rellena
  el sync de Drive, y el árbol, la ruta de aprendizaje y la cadena de decisiones salen de `lib/knowledge-views.ts`
  (puro, con test). El avance de la ruta **se deriva del estado** (owner): no vuelvas a poner un % por ítem. Documentos no tiene vista previa (owner 2026-12-30): cada fila enlaza a Drive. La Biblioteca ya no tiene «URLs relacionadas» (lo importante va en la página de Notion) y un contacto no lleva notas (`notes: false` en su `RecordSpec`). Las decisiones se archivan desde el panel (`archivable: true`). Los
  canales de la Bandeja se configuran en **Sistema › Integraciones**.
- **Tablas y panel (fase 3 UI/UX, 2026-12-29):** toda lista sale por `RecordTable` → `DataTable`, que trae la barra
  común (buscar · Filtrar · Ordenar · Agrupar · Columnas · densidad · Vistas) desde `TOOLBAR_MIN_ROWS` (6) filas, el
  menú contextual por fila y el encabezado fijo; la lógica pura vive en `lib/table-view.ts`. **Agrupar** usa las
  mismas columnas que las facetas (`facet: true`), así que no hay nada que declarar aparte. Las **vistas guardadas**
  (tabla `saved_views`, M52) son de la persona, como los favoritos, y se guardan **por nombre de columna**: cambiar una
  cabecera de una lista deja huérfanas sus vistas (no falla, simplemente no aplican esa parte). En el **panel**, cada
  campo tiene `group` (`essential` · `planning` · `details` · `advanced`; por defecto lo decide `fieldGroup`) y un
  test exige que un formulario de 8 campos o más tenga algo plegado: **al añadir un campo, piensa en qué grupo va**.
- **Huella de las automatizaciones (E-8, M45):** tabla `automation_runs` — una fila por ejecución de cada barrido, con
  lo que hizo. Es lo que el panel de Sistema › Automatizaciones enseña como «última ejecución»; los `sync.*` la siguen sacando de
  la tabla `jobs`, porque ésos sí pasan por la cola.
- **⚑ Notas rápidas de la barra lateral = Bandeja (owner 2026-12-30):** escriben en `knowledge_inbox` (fuente
  `MANUAL`) y enseñan las capturas sin procesar (`listPendingInbox`); lo de abajo sobre `quick_notes` es historia —la
  tabla y su API siguen, sin uso desde la interfaz—. La **Biblioteca** es una lista sin panel ni barra: el título abre
  Notion y tipo/sector se cambian en la fila (`CellSelect`).
- **Bloc de notas rápidas (M44, barra lateral desde 2026-12-27):** tabla `quick_notes` + `packages/application/src/quick-notes/`. Es un cajón de
  **paso**: una nota sale por `fileQuickNote` (se convierte en tarea/decisión/conocimiento/«por revisar») o se descarta,
  y en los dos casos **se borra** —el rastro queda en `audit_logs` con `targetType`/`targetId`—. Por eso **no** tiene
  `archived_at` ni estado, no entra en `ARCHIVABLE` y no se espeja a Notion. Los destinos se declaran en
  `QUICK_NOTE_DESTINATIONS` (dominio) y el reparto del texto (título/cuerpo/URL) en `parseQuickNote`, que es puro y
  tiene test. No confundir con `notes` (cuelgan de un registro) ni con `knowledge_inbox` (contenido capturado, con
  canales y promoción a la Biblioteca).
- **⚑ Plan de rediseño UI/UX (2026-12-27):** `docs/UIUX_PLAN_2027.md`, sacado del análisis heurístico que encargó la
  owner. Sigue la barra lateral sin cabecera, no hay selector de ámbito y se adoptan la paleta índigo y Lucide. La fase 0
  es **F-44**; lo que deja fuera, **E-21**. **Plan COMPLETO el 2026-12-30** (fases 0–11). **Fases 0 y 1 cerradas** (2026-12-28): paleta con escala de superficies
  (`scripts/check-contrast.mjs`), Lucide y primitivas nuevas (ver `docs/DESIGN_TOKENS.md`).
- **`docs/FINDINGS_AND_DEFERRED.md`** = backlog vivo (hallazgos `F-*` y diferidos `E-*`, con estado 🔴/🟡/🟢).
- **`docs/adr/`** + **`docs/DECISIONS_FROZEN.md`** = decisiones de arquitectura (por qué es como es). Hay **ADR-001..011**
  (005 tipo de proyecto · 006 cadena de decisiones · 007 activos reutilizables por proyecto · **008 CT es sólo la
  máquina de estados de las oportunidades** · **009 Twenty es el dueño del CRM** · **010 una Person con
  `INDIVIDUAL_CLIENT` es un cliente**, con addendum · **011 colaboraciones, contratos y MariFer**).
- **`docs/NOTION_INFORMATION_ARCHITECTURE.md`** = contrato del espejo a Notion (propiedad por campo, IDs de las DBs).
- `docs/IMPLEMENTATION_ROADMAP.md` (plan de 18 milestones), `docs/DEPLOYMENT.md`, `docs/SECURITY.md`.
- **`apps/web/content/user-guide.md`** = guía de uso para el usuario final + **matriz de información** (dueño/origen/
  dirección de cada dato). Legible desde la app en **Settings › Guía** (`/settings/guide`), que la inlinea vía la regla
  `asset/source` de `next.config.mjs` y la pinta con `components/markdown.tsx` (renderer propio, sin dependencias). Es la
  MISMA fuente para repo y app: al cambiar datos de propiedad/flujo, actualiza también este fichero.

**Rama de trabajo: `dev`.** Documentar cada paso en `BUILD_LOG.md` y marcar el backlog en
`FINDINGS_AND_DEFERRED.md` (feedback del owner: en proyectos largos, plan + progreso en `.md` dentro del repo).

## ⚑⚑ REGLA DE CIERRE (owner, 2026-09-01): lo que se termina, se marca

**Una tarea no está terminada hasta que su anotación dice que está terminada.** Si algo estaba escrito como pendiente
en cualquier documento y lo resuelves, **cerrarlo forma parte del trabajo**, no es un extra: sin eso el backlog miente
y no sabemos por dónde vamos de verdad. Pasó (sesión 14b): nueve ítems llevaban semanas hechos y seguían abiertos,
más media docena de documentos que hablaban de cosas que ya no eran ciertas.

**Al cerrar cualquier tarea, antes de commitear:**
1. **Busca dónde estaba anotada** — normalmente `FINDINGS_AND_DEFERRED.md` (`A-*`/`B-*`/`C-*`/`E-*`/`F-*`), pero
   revisa también los otros documentos vivos de la tabla de abajo: el mismo tema suele estar anotado en dos sitios
   (p. ej. la paginación de GitHub estaba en F-17 **y** dentro de E-4, y en la auditoría técnica).
   `grep -rn "<palabra clave>" docs/` antes de dar nada por cerrado.
2. **Cámbiale el estado** (🟡/🔴/⬜ → ✅ con la fecha) y **escribe CÓMO se resolvió**, no solo que se hizo: la decisión
   tomada, el fichero/tabla donde vive y lo que quedó fuera a propósito. Un "✅ hecho" sin contexto no sirve dentro de
   dos meses.
3. **Si sólo se resolvió una parte**, deja el ítem abierto pero recorta el enunciado a lo que queda de verdad.
4. **Si se descarta**, márcalo ❌ con el motivo y quién lo decidió — cerrado, no pendiente eterno.
5. **Añade la entrada al `BUILD_LOG.md`** (arriba del todo) y actualiza su encabezado "⚑ DÓNDE NOS QUEDAMOS".

**Cada cierto tiempo (o cuando el owner lo pida), repaso de estados:** revisar el backlog **contra el código**, no
contra lo que dice el documento — verificar con `grep`/lectura que lo anotado como pendiente sigue siéndolo. La
cabecera de `FINDINGS_AND_DEFERRED.md` mantiene la lista agrupada de lo que sigue REALMENTE abierto; actualízala.

### Documentos vivos: qué mantener al día y cuándo

| Documento | Qué es | Cuándo se toca |
|---|---|---|
| **`docs/BUILD_LOG.md`** | Bitácora + estado autoritativo ("dónde nos quedamos") | **Siempre**, al cerrar cualquier trabajo |
| **`docs/FINDINGS_AND_DEFERRED.md`** | Backlog vivo de hallazgos y diferidos | **Siempre** que se resuelva, se acote o se descarte algo anotado |
| **`docs/AUDIT_2026-08-30.md`** · **`docs/AUDIT_UIUX_2026-08-30.md`** | Auditorías técnica y de UI/UX con el estado de cada hallazgo | Al resolver un hallazgo suyo (ojo: repiten temas del backlog) |
| **`docs/SECURITY_CHECKLIST.md`** | Checklist de seguridad (Parte I self-hosted · Parte II público) | Al tocar auth, cabeceras, secretos, infra o dependencias |
| **`docs/AUTOMATION_BACKLOG.md`** | Catálogo de automatizaciones (ACT-* activas · AUT-* propuestas · HAB-* habilitadores) | Al activar una automatización o un barrido nuevo → pasa a la tabla **ACT** |
| **`docs/IMPLEMENTATION_ROADMAP.md`** | Plan de 18 milestones + tracker | Al cerrar un milestone o cuando una salvedad del tracker deja de ser cierta |
| **`apps/web/content/user-guide.md`** | Guía del usuario final + **matriz de información** | Al añadir/cambiar un dato visible, su dueño o su dirección de sync |
| **`docs/adr/`** + **`DECISIONS_FROZEN.md`** | Decisiones de arquitectura | Al tomar una decisión estructural o desviarse de lo congelado |
| **`docs/NOTION_INFORMATION_ARCHITECTURE.md`** | Contrato del espejo a Notion | Al cambiar campos, propiedad o DBs del sync |
| **`docs/DEPLOYMENT.md`** · **`docs/SECURITY.md`** | Despliegue y postura de seguridad | Al cambiar variables de entorno, compose, puertos o el modelo de secretos |
| **`docs/UIUX_PLAN_2027.md`** | Plan de rediseño UI/UX (fases 0–11) con su progreso arriba | Al cerrar una fase o subfase del rediseño |
| **`docs/DESIGN_TOKENS.md`** | Tema, tokens y primitivas | Al tocar color, tipografía, foco o primitivas de UI |
| **`CLAUDE.md`** (este fichero) | Cómo trabajar en el repo | Cuando cambia una convención, un flujo o el estado general |

**Regla práctica:** si al terminar un trabajo NO tocas ningún `.md`, sospecha — o el trabajo era trivial, o te dejaste
una anotación sin cerrar.

**⚑ FLUJO DE ENTREGA (feedback owner 2026-08-16):** al terminar CADA cambio (verificado: typecheck·lint·build),
commitea en `dev` y **SIEMPRE** haz merge **FF `dev` → `prod`** y sube **las dos**. No esperes visto bueno para
mergear: el owner valida contra `prod` ya desplegado.

**Ramas que existen de verdad en `nbs-apps` (comprobado 2026-12-26):** **`dev`** (trabajo) y **`prod`**
(desplegable), **las dos con remoto** en `origin`. `dev` es la antigua `control-tower-mvp`, renombrada el
2026-12-26 a petición del owner, que quiere las dos en GitHub para volver a desplegar en un VPS; hasta entonces
la rama de trabajo era local y sólo viajaba `prod`. Si encuentras `control-tower-mvp` mencionada en otro
documento, es esta misma. `nbs-infra` y los repos de cliente siguen trabajando sólo sobre `prod`.

⚠ **`dev` aquí es una RAMA, no el perfil de despliegue `dev`** (contenedores, `.env.dev`, puerto 4270). Comparten
nombre y no son lo mismo: por eso la rama había desaparecido en su día.

```sh
git checkout prod && git merge --ff-only dev && git push origin prod
git checkout dev && git push origin dev
```

## ⚑ Patrón de creación/edición: panel lateral estilo Twenty (TERMINADO)

**Qué es:** la inserción/edición de objetos está unificada al patrón de Twenty. En cada lista hay un botón **"＋ Nuevo"**
arriba a la derecha; al pulsarlo o al hacer **clic en una fila** se abre un **panel lateral** con los metadatos. **Crear
al guardar** (POST al pulsar "Crear" → pasa a edición) y luego **autoguardado por campo**. Las entidades con **secciones
internas** conservan su **ficha completa** (enlace "Abrir ficha completa ↗"); las de **solo metadatos** viven solo en el
panel. **Iniciativa terminada y validada por el owner con datos reales** — esto es ya el patrón vigente, no trabajo en curso.

**Arquitectura (todo en `apps/web`):**
- `lib/record-registry.ts` — **fuente única**: un `RecordSpec` por entidad (campos editables + endpoints + relaciones +
  `detailPath?` + `contextCreate?`). Para añadir/editar una entidad en el panel, se toca **aquí**.
- `components/ui/record-panel.tsx` — el drawer global (montado en `app-shell.tsx`), controlado por `?rec=<entidad>:<id|new>`
  (+ `&in=<ctxKey>:<parentId>` para creación contextual). Autoguarda por campo (con dirty-check); estado por sub-endpoint
  (`/status`, `/visibility`) si no está en el `update*` schema. Bloque "Contexto" (Fuente/Creado/Actualizado) en edición, **Notas** (E-15: texto libre por registro, tabla
  polimórfica `notes`, sin espejo a Notion) e **Historial**. Ambos usan `spec.auditEntity ?? spec.entity`: el nombre
  canónico de auditoría, que en `learning` NO es el `entity` del panel.
- `components/ui/{new-record-button,context-new-button,record-link}.tsx` — botones/enlaces que abren el panel
  preservando la query (p. ej. `?status=`). `lib/source-meta.ts` — `meta.source` de los GET.

**Cobertura:** todas las familias. Ficha completa: project, task, service, opportunity. Panel-only:
goal, capability, knowledge_item, decision, asset, learning, portfolio_item, resource, deliverable, project_phase y
**subtarea** (el panel oculta "Abrir ficha completa" si hay `parentTaskId` → corta la recursión). Jerarquía elegida por
el owner: Proyecto → Tarea (ficha con su lista de subtareas) → Subtarea (solo panel). **Fases (2026-09-27):** nacen
`PLANNED` y la fase en curso es la que esté `ACTIVE` — se retiró `projects.current_phase_id` de la UI y de los comandos
(la columna sigue en la tabla, sin escribirse).
**Creación contextual** en secciones: Proyecto (tareas/entregables/decisiones/activos/fases), Cliente (contactos/
proyectos/activos), Servicio (objetivos y capacidades), Tarea (subtareas), Oportunidad (tareas de preventa).
**`opportunity` es un caso aparte (ADR-008):** NO se crea desde CT (sin `createPath` ni creación contextual) y su
**único campo editable es `stage`**; el resto va bloqueado (`ownedBy: ['TWENTY']` o `readOnly`).

**Decisiones cerradas:** `document` **NO** tendrá panel (queda como referencia de solo lectura). `decision` desde
`service`: la config `contextCreate.service` está en el registro pero la sección **no se añade** hasta que aparezca el
caso de uso real.

**Al añadir una entidad al panel** (receta): 1) asegúrate de que existan `GET`/`PATCH` en `api/v1/<recurso>/[id]` y un
`update*Schema`+comando (créalos espejando `updateGoal`); 2) añade el `RecordSpec` en `record-registry.ts`
(status por `commitPath` si no está en el `update*`); 3) en la lista, botón `NewRecordButton` + fila con `RecordLink`;
4) si se crea dentro de un padre, `contextCreate` + `ContextNewButton` en la sección. Verifica typecheck·lint·build.

**Traducción al español:** capa de etiquetas de enums `apps/web/lib/labels.ts` (`enumLabel`, código→español **solo
display**; el value/DB/API no se toca), cableada en `StatusBadge`/`StatusSelect`/`InlineEditSection`/`record-panel`.
**Al añadir un enum cerrado nuevo que se muestre → añade sus códigos→español en `lib/labels.ts`.** Si es un **estado**, dale
también su tono en `components/ui/status-tone.ts` según su fase (jerarquía en la cabecera de ese fichero, 2026-12-30):
un test falla si no lo tiene o si repite color dentro de su enum. Los datos del
usuario o importados de terceros **nunca** se traducen.

## Estructura (capas)

```
apps/web       Next.js 15 App Router (standalone). Server Components leen queries de @ct/application directamente;
               los forms cliente usan postJson/patchJson/deleteJson de @/lib/client. API en app/api/v1/**.
apps/worker    Node + tsx. Tick de 2s: procesa jobs (FOR UPDATE SKIP LOCKED), despacha el Outbox, scheduler de sync,
               barrido de retención.
packages/domain        Enums + transiciones + reglas PURAS (sin IO).
packages/validation    Esquemas Zod (create*/update*) + env (loadEnv).
packages/db            Drizzle + postgres.js. schema/, migraciones en drizzle/, runners migrate/seed.
packages/application   Casos de uso. AQUÍ vive la lógica de negocio.
packages/integrations  Adapters + DataSources (Http* con fetch real) + mappers, por proveedor (twenty/notion/git/drive).
packages/shared        Logger JSON + taxonomía de errores AppError.
```

**Patrón por entidad (respétalo al añadir features):** `domain` (enum/transición) → `validation` (Zod) → `application`
(comando/query con `requireCan(ctx.role, action)`, `orgEq`/scoping por organización, `recordAudit`, `mapDbError`,
`notFound`) → `api` (`withContext` de `@/lib/api`: CSRF-origin + rate-limit + sesión) → `ui`. Toda tabla lleva
`organization_id` y se filtra por él.

## Comandos (ejecutar desde `apps/control-tower/`)

```sh
pnpm dev                 # web en http://localhost:4270 (dev de Next)
pnpm -r typecheck        # typecheck de todos los paquetes
pnpm lint                # eslint
pnpm test                # unit (vitest, SIN base de datos)
pnpm test:integration    # integración: REQUIERE Postgres y el worker PARADO (ver abajo). DATABASE_URL='postgres://control_tower:control_tower@localhost:5432/control_tower'
bash scripts/e2e-journeys.sh   # e2e por journeys (J1..J14). Requiere web levantada + DATABASE_URL
pnpm build               # build (web standalone). El warning de BETTER_AUTH_SECRET en dev es esperado
pnpm --filter @ct/db generate|migrate|seed
```

Los tests de integración corren **todos** dentro de una transacción que se deshace (`inRollback`, o `isolated` en
`automation`/`twenty-push`/`retention`). **Un test que llame a algo global** —despachar el outbox, reclamar un job,
rotar logs, un barrido `run*Sweep`— tiene que apartar antes, dentro de su transacción, los trabajos y eventos
ajenos: esas funciones no miran la organización, y confirmándolos se comían los envíos reales, borraban el historial
de jobs y purgaban lo archivado de la owner (F-50, pasó el 2026-12-30). Aun así, córrelos **con el worker parado**: `docker compose stop worker` antes y `docker compose start worker` después. Si
está levantado, reclama cada 2 s los eventos del outbox que crean los tests, se los quita (falla
`twenty-push.test.ts`, sólo en la suite completa) y los manda al Twenty de dev con la clave real (pasó el
2026-12-30: `PATCH /rest/opportunities/EXT-O1 → 400`). Añade `DATABASE_URL=...` delante del comando.

## Docker / datos

- **Local** (`compose.yml`, `docker compose up`): `control-tower-{web,worker,db}-dev`. web → `localhost:4270`,
  Postgres → `127.0.0.1:5432` (user/pass/db = `control_tower`, imagen `postgres:18.3`). Es el **único** Postgres que
  queda fuera de `nbs-db`, a propósito: existe para levantar la app entera sin depender del repo `nbs-infra`, y los
  tests de integración apuntan a `localhost:5432`. **No corre en el servidor.** Los **datos persisten** en el volumen nombrado
  `ct_pgdata_dev` (Postgres 18: `PGDATA=/var/lib/postgresql/18/docker`, dentro del montaje). Sólo se borran con
  `docker compose down -v`.
- **Servidor** (`control-tower.docker-compose.{dev,prod,demo}.yml` + `deploy-control-tower.sh <dev|prod|demo>`):
  **control-tower ya NO lleva Postgres propio**. Su database `control_tower` vive en **`nbs-db`**, el único cluster
  del servidor (repo `nbs-infra`, carpeta `postgres/`, Postgres 18.3 + pgvector), con el rol `control_tower` como
  propietario y sin acceso a las databases de n8n/Twenty/Zammad. El compose sólo levanta `web` + `worker`, en la red
  `noboolsheet_db_<perfil>` además de `noboolsheet_network`. `nbs-db` se despliega **antes**
  (`nbs-infra/postgres/deploy-postgres.sh <perfil>`) y `deploy-control-tower.sh` aborta si no está healthy —
  `depends_on` no cruza proyectos de Compose. El deploy sigue corriendo las migraciones en el worker.
  Puertos 4270/4272/4274, ruta Caddy `control-tower.noboolsheet.local`. Migrar local→servidor = `pg_dump` +
  restore dentro de la database `control_tower` de `nbs-db`.

### Imágenes horneadas y hot-reload local
Las imágenes son **horneadas** (self-contained, inmutables) — correcto y **obligatorio en el servidor**. En **local**,
`compose.override.yml` (que `docker compose` fusiona automáticamente; el servidor NO lo usa) monta los `src/` del **worker**
y corre `tsx watch` → **el código del worker/application/integrations recarga en caliente al guardar**, sin rebuild.
- **`web`** sigue horneada: para iterar la UI usa `pnpm dev` (Next dev en :4270) en el host, o reconstruye la imagen web.
- **Cambio de dependencias** (`package.json`) o **cambio de `web`** sí requieren rebuild:
  ```sh
  docker compose build worker && docker compose up -d --force-recreate --no-deps worker
  ```
- **Cambio en `.env` / `env_file`:** `docker compose restart <servicio>` **NO** relee el `env_file` — reinicia el mismo
  contenedor con su entorno ya inyectado (creado). Para que las variables nuevas/cambiadas del `.env` entren hay que
  **recrear** el contenedor: `docker compose up -d --force-recreate --no-deps <servicio>`. (`docker restart` a secas
  tampoco relee `.env`; solo reinicia el proceso, útil para reforzar imports nuevos del worker con `tsx watch`.)

## Integraciones

Conectar en la UI `/automation/integrations` → **Sync now** encola `integration.<provider>.sync` → el worker corre
`adapter.pull()` (+ push). Idempotencia vía tabla `external_identities` (`UNIQUE(provider, external_type, external_id)`,
guarda `metadata.url` para "Open external"). Config por integración en `integrations.configuration` (jsonb): p. ej. los
IDs de las DBs de Notion en `configuration.databases.<key>` y el `folderId` de Drive.

- **Twenty (⚑ ADR-009, 2026-09-26): Twenty es el dueño del CRM y CT NO le escribe nada salvo el `stage`.** Pull
  (company→client, **person→contact _o_ client** —⚑ ADR-010: una Person con el rol `INDIVIDUAL_CLIENT` se sincroniza
  como **CLIENTE**; empresa vs particular se **deriva** del `external_type` de su identidad, no hay columna; el nombre
  del campo de roles es configuración: `configuration.fields.personRelationshipRoles`, y si no viene **no se
  reclasifica a nadie** y el run queda «con advertencias»; **M46**: de las empresas se trae además
  `relationshipRoles` → columna «Relación» con faceta en Clientes, con su propio nombre de campo configurable
  (`fields.companyRelationshipRoles`) y su propio vocabulario (`COMPANY_RELATIONSHIP_ROLE`), porque distinguir un
  proveedor de un cliente en la misma lista es identificar, no decidir (E-19). Esas dos columnas sólo las rellena el
  pull de companies, así que en un cliente que es **persona** se **derivan** de su origen —«Cliente individual» +
  «Cuenta comercial»— en `apps/web/lib/client-crm-display.ts`, igual que «Empresa / Particular»: nunca se guardan—, opportunity→opportunity, task) y **un único write-back**: al mover el **stage** de
  una oportunidad (UPDATE de un USER), `recordAudit` encola `twenty.push` → `runTwentyEntityPush` →
  `PATCH /rest/opportunities/{id}` con `{ stage }`. Solo actualiza existentes (id por `external_identities`).
  **Todo lo demás que llega de Twenty es inmutable en CT** (`FIELD_OWNERSHIP` en `@ct/domain/ownership`, bloqueo **por
  procedencia**): client `name`/`industry`/`relationshipRoles`/`websiteUrl`, contact `firstName`/`lastName`/`email`/
  `phone`/`jobTitle`/`clientId`, task `title`+`dueDate`, opportunity todo menos `stage`. Se bloquea en el panel (🔒 «se edita en el
  origen») **y** en el comando (`assertNotEditingOwnedFields`), así que tampoco cuela por API. Lo que SÍ es de CT y
  sigue editable: `status` y `notes` del cliente, `notes` del contacto, y **cualquier cliente/contacto creado en CT**
  (sin identidad de Twenty). Se retiraron `companyPatch`/`personPatch`/`taskPatch`. Twenty está alineado 1:1 con CT
  (**13 stages**) — si los enums se separan no salta ningún error: el pull cae a `LEAD` y el push devuelve `400`
  (pasó, ver ADR-002 addendum 2026-09-02). **Tareas: no se crean en Twenty** (owner 2026-09-26); el pull de tasks
  sigue en el código pero está **inerte** (ver F-18).
- **⚑ De clientes y contactos, CT sólo trae lo que los IDENTIFICA (owner 2026-10-03).** Nombre, email, teléfono, cargo,
  empresa, web y tipo de organización: lo justo para reconocerlos y distinguirlos. **NO** se traen los campos que
  sirven para *decidir* —bloque de facturación (`legalName`, `vatNumber`, `fiscalCode`, `billingEmail`, `pec`,
  `sdiCode`, `taxCountry`, `personalTaxId`), `doNotContact`, `preferredContactChannel`, `preferredLanguage`— porque
  esas decisiones se toman **en Twenty**, y una copia aquí sólo podría estar vieja justo cuando se usa. Por eso
  `billing-rules.ts` y `contactability.ts` son **reglas puras sin consumidor**: no están a medias, están esperando a
  que algo de CT necesite decidirlo, y entonces leerán Twenty en el momento (ver E-19). Antes de añadir un campo del
  CRM, la pregunta es: ¿identifica, o decide?
- **Notion**: bidireccional con **propiedad por campo** — CT es dueño de las propiedades estructuradas (push CT→Notion),
  Notion es dueño del cuerpo de la página. Motor genérico `syncNotionEntity` + `notion-specs.ts` (una spec por entidad).
  Specs **push-only** (sin `importFromNotion`, p. ej. `resources`): CT único dueño, nunca importa → sin ciclos.
- **Reconciliación de borrados (M40):** *(desde ADR-010 es por **tipo interno**: las personas se reconcilian dos veces,
  contra `contacts` y contra `clients`, porque una Person puede estar en cualquiera de las dos. `upsertIdentity`
  actualiza también `internal_type` al re-apuntar: si no, el puntero mentiría y la reconciliación lo borraría.)* lo que deja de venir en el pull se **archiva** (no se borra) y, si vuelve al
  origen, se **restaura** solo. Núcleo compartido en `integrations/reconcile.ts` (`reconcileMissing`), que además
  purga identidades huérfanas — un puntero a una fila borrada hacía que el sync actualizara 0 filas en silencio y el
  registro no volviera jamás. **Al escribir un sync nuevo:** llama a `reconcileMissing` **antes** del bucle de
  create/update (necesita ver las identidades como las dejó el sync anterior), pásale el `seen` del pull **crudo**
  (no del bucle, para no archivar lo que sólo falló), y asegúrate de que la entidad está en `ARCHIVABLE`. Guardias
  que no se tocan: **pull vacío ⇒ no se archiva nada** (un token caído devuelve `[]` con HTTP 200) y **pull truncado
  ⇒ error** (tope de páginas, o página llena sin `pageInfo` en Twenty). Notion usa `onlyIfSoleIdentity: true`: allí
  CT es espejo, no fuente de existencia. Calendar queda fuera: es una caché (de una ventana, desde la Fase 5) y sigue borrando.
- **Migrar CT de servidor = `pg_dump` + restore COMPLETO**, con `external_identities`. Repoblar desde Notion/GitHub
  **duplica por diseño** (pasó en la migración de servidor de 2026-09): la idempotencia vive entera en esa tabla local. Igual de
  peligroso: `pnpm --filter @ct/db seed` hace `TRUNCATE` de todo, ella incluida — sólo para `demo`. Para arreglar una
  base ya duplicada: `packages/db/src/scripts/cleanup-duplicates.ts` (seco por defecto, `--apply` para escribir).
- **Si un write-back falla** (F-22), el pull **no sobrescribe** ese registro (una **oportunidad** con un
  `twenty.push` PENDING/PROCESSING/FAILED se salta; client/contact salieron del guard con ADR-009, porque CT ya no
  les escribe y un pendiente suyo sólo puede ser un residuo que congelaría la fila para siempre) y el fallo se ve y se reintenta en **Sistema › Estado del
  sistema › Envíos fallidos**. Así un cambio hecho en CT no desaparece en el siguiente sync.
- **Logs internos (F-24):** `jobs` y `outbox_events` son los logs **activos**; el barrido diario los **rota por
  tamaño** (5.000 filas terminadas → un lote comprimido en **`log_archives`**, con `kind` JOBS/OUTBOX y `seq` por tipo,
  y la tabla caliente vuelve a empezar). Lo PENDING/PROCESSING **no se archiva nunca** (es trabajo vivo), y del outbox **tampoco lo FAILED** (F-48: sostiene el guard de F-22 y espera reintento en «Envíos fallidos»). Todo
  descargable en CSV desde Estado del sistema (activo y lotes anteriores). Los logs de **Docker** rotan por compose
  (`max-size 10m`, `max-file 3`).
- **Historial de syncs (F-16):** cada ejecución escribe una fila en **`sync_runs`** (contadores + registros saltados
  con su motivo + error). Se ve en `/automation/integrations` ("última sync…", chip de saltados, badge «Con
  advertencias»). Un barrido diario conserva los 50 runs más recientes por proveedor.
- **GitHub / Drive**: sólo pull (referencias; nunca contenido de ficheros). Drive con service-account (`GOOGLE_SA_KEY_B64`);
  el listado es **recursivo** con `configuration.folderId` (recorre subcarpetas, salta las carpetas, indexa ficheros a
  cualquier profundidad).
- **Google Calendar** (vistas Mes · Semana · Día · Agenda desde la fase 5 del plan UI/UX; la cuadrícula horaria
  coloca los solapes con `lib/calendar-layout.ts` y la leyenda filtra con `?hide=`): sólo pull, eventos de una **ventana** (`CALENDAR_WINDOW`: 31 días atrás, 90 adelante, Fase 5)
  → caché `calendar_events` (reconcilia borrados). La vista **`/calendar`** (`listCalendarRange`) los junta con tareas,
  vencimientos fiscales, fines de contrato y cobros, cada uno en su día **local**; Inicio sigue leyendo sólo los de hoy. `GCAL_CALENDAR_ID`
  admite varios calendarios por coma. Ver `docs/INFORMATION_ORGANIZATION.md` para la organización de Drive/Notion.

**Push en tiempo real (Fase 5):** `recordAudit` encola `notion.push` en el Outbox **sólo** para actores `USER` (no
SYSTEM/sync → no hay bucles) y sólo para entidades del set `NOTION_MIRRORED` (`packages/application/src/audit/index.ts`).

**Automatizaciones por evento (Fase 6, sin constructor visual — ERRATA-009):** handlers de código sobre el **Outbox
transaccional** (`emitOutbox` en la misma tx que el cambio). Hoy los handlers son `notion.push`, `notion.archive` y
`twenty.push`, en **`apps/worker/src/outbox-handlers.ts`** (`makeOutboxRegistry`, con test en `automation.test.ts`).
`notion.archive` lo encola `deleteRecordTraces` al borrar una entidad de `NOTION_ARCHIVE_ON_DELETE` (sólo
`review_item`, decisión de la owner 2026-12-30): su página va a la papelera de Notion. **Un handler que no puede trabajar ahora** (su automatización en pausa)
lanza `OutboxDeferred`: el evento vuelve a PENDING sin gastar intento. Nunca hagas `return` en ese caso, que lo marca
PROCESSED y el cambio se pierde (F-48). Y un job lanzado a mano lleva `payload.manual` y se salta la pausa. **La de «oportunidad ganada → crear proyecto» se ELIMINÓ (owner
2026-12-27):** estaba suspendida desde el 2026-09-27; CT sólo **propone** la colaboración (aviso en Inicio + botón en la
ficha → `POST /api/v1/opportunities/[id]/project`). Si se añade una automatización que cree cosas solas, pregunta antes
si la owner la quiere automática o propuesta.

## Reglas duras de seguridad (NO negociables)

- **SÓLO referencias, NUNCA secretos.** `credential_location` es un **puntero** al gestor de secretos (p. ej.
  "1Password → Clientes"), jamás el secreto. Las credenciales NO van en la DB ni en Notion.
- Secretos de integración en **`apps/control-tower/.env.<perfil>`** (gitignored; `.env.*` ignorado salvo
  `.env.example`), inyectados al **worker** vía `env_file`. **Uno por perfil, no un `.env` a secas:** `.env.dev` es
  el que lee `compose.yml` en el Mac y `.env.prod`/`.env.demo` los que carga `deploy-control-tower.sh <perfil>`.
  Varios documentos antiguos todavía dicen «`.env`» a secas; el nombre bueno es el del perfil.
- Tokens de canales del Inbox: se guardan **hasheados** (SHA-256); el texto plano se muestra una sola vez al crear/regenerar.

## Convenciones

- Alias de import entre paquetes: `@ct/domain`, `@ct/db`, `@ct/db/schema`, `@ct/validation`, `@ct/application`, etc.
- **⚑ Archivado (owner 2026-09-27): un solo mecanismo, `archived_at`.** Lo archivado sale de las listas, aparece en
  **Ajustes › Archivados** y desde ahí se **restaura** o se **elimina definitivamente** (`purgeArchivedByIds`, botón por
  selección; la política `archivedRetentionDays` sigue borrando por antigüedad). Tres cosas que no se tocan:
  1. **`ARCHIVED` ya no es un estado elegible.** Ocho entidades lo ofrecían y no archivaba nada. Los selectores usan
     `selectableStatus(ENUM)` (`@ct/domain/archiving`) y hay un test que falla si alguien vuelve a pasar el enum crudo.
     El valor sigue en el modelo (hay CHECKs y filas viejas) y es uno de los **estados terminales** del barrido.
  2. **Estados terminales → autoarchivado a los 7 días** (`TERMINAL_STATUS` + `archiveTerminalRecords`, barrido diario
     `sweep.terminal_archive`). La edad se mide con `updated_at`. Al añadir una entidad, declara sus estados ahí; un
     estado que no exista en su enum no falla, simplemente no archiva nunca — lo vigila un test.
  3. **Los hijos van con el padre** (`ARCHIVE_CASCADE` → `cascadeArchive`, punto único de los tres caminos: a mano,
     barrido terminal y cierre de oportunidades). Sin esto el padre no se purgaba NUNCA: su hijo vivo bloquea la FK.
     Al restaurar sólo vuelven los hijos con la misma marca de tiempo que el padre.
  **El CRM es la excepción:** `client`, `contact` y `opportunity` (`EXTERNALLY_ARCHIVED_ENTITIES`) **no se archivan ni
  se restauran desde CT** — aparecen o desaparecen según lo que viva en Twenty (ADR-009/ADR-010). `setArchived` rechaza
  al actor USER y deja pasar al SYSTEM (el sync archiva lo que desapareció del pull y mueve una Person que cambia de
  rol); ninguna vista monta esos botones y hay un test que lo sostiene. Eliminarlos definitivamente sí se permite: es
  la única forma de limpiar lo que el CRM ya no tiene, sabiendo que si allí sigue existiendo, el sync lo recrea.
- **Entidad archivable nueva** ⇒ además de `ARCHIVABLE` (en `packages/application/src/maintenance/archive.ts`) hay
  que darle su sitio en `PURGE_ORDER` (hijo→padre, según las FKs reales) y, si tiene hijas NO archivables con FK hacia
  ella, borrarlas en `deleteDependents`. Si no, se archiva y **no se purga nunca**, sin error. Lo vigila
  `archive.test.ts` (`purgeOrderMissingEntities()` debe devolver `[]`).
- **Filtros de lista:** el buscador de texto y las **facetas** viven una sola vez en `DataTable` (lógica pura en
  `apps/web/lib/facets.ts`). Para que una columna se pueda filtrar por valor basta `facet: true` **junto a `value`**,
  y el `value` debe ser ya la **etiqueta legible** (`enumLabel(...)`), porque es lo que se ve en el desplegable y lo
  que busca el texto. Sólo en conjuntos cerrados o de baja cardinalidad: en nombres, fechas, importes o enlaces no
  aporta nada. Las opciones se derivan de las filas cargadas, así que no hay que declarar ningún enum.
- **Lista reordenable nueva** (E-12) ⇒ tres cosas o no funciona: columna `sort_order` en su tabla (migración
  aditiva), entrada en **`REORDERABLE`** (`packages/application/src/ordering/`) declarando su `parent` si es una lista
  hija **y** cómo se acota por organización (`org`, o `parentScope` si la tabla no tiene `organization_id`, como
  `project_phases`), y el `orderBy(asc(<tabla>.sortOrder), …)` en la consulta que la pinta. En la vista, `reorder={{
  entityType }}` en el `RecordTable`. Lo vigilan dos tests: uno ata la allowlist a las columnas reales y otro busca en
  el código todos los `reorder=` y comprueba que existan en la allowlist.
- **Hija polimórfica nueva** (tabla con `entity_type`/`entity_id` en vez de FK, como `notes` o `change_events`) ⇒ no
  hay FK que la arrastre: **añade su limpieza a `deleteRecordTraces`** (`maintenance/archive.ts`), el único sitio que
  conocen los tres caminos de borrado duro (purga de archivados · `deleteTasks` · purga de tareas completadas). Y dale
  su **allowlist** de entidades válidas (`NOTE_TARGETS` para las notas, atada por test al registro del panel): sin
  ella, un `entity_type` mal escrito crea filas que no se ven desde ninguna pantalla, sin error.
- **Borrado definitivo de una entidad sincronizada** ⇒ hay que llevarse también sus rastros externos:
  `external_identities` y `outbox_events` (`deleteExternalTraces` en `archive.ts`, y el equivalente inline en
  `deleteTasks`). Si no, queda un puntero huérfano y **el registro no vuelve nunca** desde su origen, sin error.
- **Vocabulario (2026-09-01):** `resources` = **«Recursos»** (infraestructura operativa de proyecto/cliente) y
  `assets` = **«Reutilizables»** (catálogo de plantillas/repos). No volver a llamar «Activos» a ninguno de los dos: la
  palabra significaba las dos cosas y además el filtro de estado (`filter.active`). `deliverables` = «Entregables».
- **Fechas y números en Zod (F-49):** nunca `z.coerce.date()` ni `z.coerce.number()` a pelo en un esquema de entrada:
  convierten `null` en 1970 y `null`/`""` en 0, y un campo vaciado se guarda sin error. Usa `dateInput()` y
  `numberInput(z.coerce.number()...)` de `packages/validation/src/coerce.ts`; para permitir vaciar, `.nullish()` encima.
- **Slug a partir de un nombre** ⇒ `uniqueSlug` (`packages/application/src/slug.ts`), nunca `slugify` a pelo en un
  `create*`: el slug es interno y dos registros con el mismo nombre tienen que poder convivir (F-49 #14).
- **Migraciones aditivas** (el modelo base está congelado): `pnpm --filter @ct/db generate`, luego renombra el `.sql`
  con tag `NNNN_mXX_...` y edita `drizzle/meta/_journal.json`. **Ojo:** desde la `0024` no hay snapshots, así que
  `generate` compara contra uno viejo y saca un SQL enorme: déjalo sólo en el `ALTER` que toca, borra el
  `meta/NNNN_snapshot.json` que crea y pon un `when` **mayor** que el de la anterior (si no, Drizzle no la aplica). `status`/enums nuevos con CHECK salvo que se quiera etiqueta libre.
- **Tema y foco:** el color vive en los tokens de `apps/web/app/globals.css` (ver `docs/DESIGN_TOKENS.md`) — nada de
  `neutral-*`/`dark:` a mano. El **foco de teclado** está resuelto globalmente (`:where(...):focus-visible` con
  `--ring`), así que un control nuevo no necesita nada; **nunca pongas `outline-none` sin dar una alternativa visible**.
- **Confirmar y deshacer (plan UI/UX, fase 1):** **nunca `confirm()`** —hay un test—, sino
  `await confirmDialog({ title, confirmLabel, danger })`. Y la regla: **lo reversible no pregunta**, se hace y avisa
  con `toast({ message, action: { label: t('common.undo'), onClick } })`. Sólo lo irreversible (borrar, eliminar
  definitivamente, desconectar) pide confirmación. La **ruta de navegación** la pinta el shell desde `lib/nav.ts`: no
  la escribas en una página; si su antepasado es un dato, `<ParentCrumb>`.
- **Fechas:** siempre con `formatDate`/`formatDateTime`/`formatTime` de `lib/i18n/format.ts` (día/mes/año). **Nunca
  `toLocaleDateString()` a pelo**: sin locale usa el del navegador y salía `12/31/2026`.
- **Barrido nuevo** (`sweep.*`) ⇒ tres sitios o no sirve: la **spec** en `automations/catalog.ts` (para que se pueda
  pausar y ejecutar a mano), el **tick** del worker, y el bucle **`sweepEachOrg`** de `maintenance/retention.ts`, que
  es quien recorre las organizaciones **y deja la huella** en `automation_runs` (E-8). Lo que devuelva `fn` se guarda
  tal cual y es lo que el panel enseña como «última ejecución»; devolver `null` significa «sin política configurada» y
  **no cuenta como ejecución**. Un `skipped`/`blocked` > 0 marca el run «con advertencias» solo.
- **Consulta de lista nueva** (`list*`) ⇒ o acepta `limit?: number` y aplica `rowCap(limit)` —y la página que la pinta
  le pasa `LIST_LIMIT` y un `truncatedAt`—, o entra en el mapa de excepciones de `list-limit.test.ts` **con su motivo
  escrito** (F-28). El tope es *opt-in* a propósito: las mismas funciones las usa el push a Notion, y ahí recortar en
  silencio dejaría de sincronizar a partir de la fila N. Cuidado con las consultas de **apoyo** (identidades, sectores):
  un tope ahí no recorta una pantalla, **rompe** lo que se pinta con ellas.
- **⚑ i18n (E-10): TODO el texto de la interfaz va en `apps/web/lib/i18n/es.ts`** y se usa con `t('clave')` (o
  `tPlural('base', n)` para plurales). **Nunca escribas un literal visible en una vista.** Lo que **no** se traduce:
  los datos del usuario y lo importado de terceros (nombres de clientes, títulos de tareas, texto de Notion/Twenty).
  Los códigos de enum se muestran con `enumLabel` (lee `enum.<CODIGO>` del diccionario) → **al añadir un enum cerrado
  nuevo, añade sus códigos ahí**; hay un test que falla si falta alguno. Para añadir un idioma: copiar `es.ts`,
  traducir los valores y hacer que `resolveLocale()` devuelva la preferencia real (ninguna vista cambia).
  **⚑ Y la capa de aplicación NO escribe texto de interfaz (F-40, 2026-09-27):** devuelve **códigos y datos** y la
  vista los traduce —las alertas de Inicio viajan como `kind` + `params`, y `ARCHIVABLE` ya no trae etiquetas—. Los
  rellenos visibles («(sin título)», «Todo el día», «(sin nombre)») también son de la vista: la consulta devuelve
  `null`. Dos guardas en `i18n.test.ts` lo vigilan: una busca frases en castellano pintadas a pelo en **todos** los
  `.tsx` y otra que `home.ts`/`archive.ts` no vuelvan a mandar frases hechas. **Excepción consciente:** los mensajes
  de **error** de dominio/aplicación siguen en español, y el `'(sin título)'` de `notion-specs.ts` no es interfaz —es
  el nombre que se **guarda** cuando la página de Notion no tiene título.
- **Auditoría:** todo comando de escritura registra `recordAudit`; los cambios de estado añaden `recordChangeEvent`
  (`STATUS`) y las ediciones de metadatos `recordFieldChanges` (diff campo a campo, F-4). Se ve en el bloque
  «Historial» del panel lateral (`GET /api/v1/history`).
- Verificación antes de commit: **typecheck · lint · unit · (integración si aplica) · build · e2e-journeys**. Un commit por sub-fase.
- **Cerrar lo anotado** (ver «⚑⚑ REGLA DE CIERRE» arriba): antes de commitear, marca en los `.md` lo que acabas de
  resolver — con la fecha y el cómo — y añade la entrada al `BUILD_LOG.md`.
- Documentación en español (como el resto de `docs/`). Mensajes de commit terminan con la línea `Co-Authored-By:` habitual.
