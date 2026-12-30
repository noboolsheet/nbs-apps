# Control Tower — Hallazgos y funcionalidad diferida

> Registro **vivo** de todo lo que se encontró durante la construcción y que quedó **reducido,
> diferido o resuelto con una simplificación** respecto a lo que sugieren el dominio o los
> wireframes. Objetivo: que el owner pueda **evaluar después** qué merece implementarse.
>
> Regla aplicada en MVP: no inventar columnas/entidades fuera del modelo físico congelado
> (IMP-002); ante contradicción no cubierta por la errata → parar y señalar. Cada ítem dice
> **qué haría falta** para implementarlo completo.

Leyenda impacto: 🟢 cosmético/menor · 🟡 funcional visible · 🔴 decisión de arquitectura.

> **⚑ Nota (2026-12-27).** Empieza el **plan de transformación 2027** (`TRANSFORMATION_PLAN_2027.md`, ADR-011):
> Colaboraciones → contratos → MariFer → Inicio → Calendario. Lo que ese plan deja fuera a propósito está en **E-20**.
> **Plan completo (2026-12-27):** Fase 1 (Colaboraciones, M47), Fase 2 (contratos en la ficha del cliente, M48),
> Fase 3 (MariFer, M49), Fase 4 (Inicio) y Fase 5 (Calendario), todas cerradas el mismo día. **Lo que sigue
> abierto de verdad:** E-20 (lo que el plan deja fuera) · HAB-1 (Telegram, sin implementar por decisión del owner) ·
> E-9a · E-18 · A-7/E-11.
> Con los datos reales por meter (ver la cabecera de `BUILD_LOG.md`).

> **⚑ Nota (2026-12-27, noche): plan de rediseño UI/UX** (`UIUX_PLAN_2027.md`), sacado del análisis heurístico que
> encargó la owner. Sus correcciones inmediatas están en **F-44**, y lo que deja fuera (con el selector de ámbito ❌), en
> **E-21**. **El plan quedó completo el 2026-12-30** (fase 11: validación WCAG 2.2 AA, responsive y los diez objetivos
> del §20 medidos). **F-44 quedó cerrado el mismo día** (los 12 puntos). Queda un dato para la owner: elegir `Europe/Rome`. El
> «alondra» duplicado se archivó el 2026-12-28.

> **⚑ Nota (2026-12-27): ya no hay servidor.** El servidor casero (vibox) se **apagó el 2026-12-26 y no vuelve**; CT
> corre sólo en local, en el Mac. Puede que haya un **VPS** en el futuro, no por ahora (owner). Lo que estaba
> «pendiente de una acción en el servidor» se queda así:
> - **❌ Descartados** (eran de esa máquina): la parte de Twenty/n8n/Zammad de **F-37** y pasar
>   `cleanup-duplicates.ts` allí (**F-35**): su base se fue con ella, y la local arrancó de cero el 2026-12-26.
> - **⏸ En espera de servidor** (se hacen al desplegar en el próximo, y están en la lista de `DEPLOYMENT.md`): el techo
>   de memoria de **F-31**, la medición de **E-14** y la **contraseña de Postgres** (`SECURITY_CHECKLIST.md`).
> - **⚠ Un VPS no es la red de casa.** Varias decisiones (publicar `prod` en `0.0.0.0`, HTTP en la LAN) se tomaron
>   para una máquina sin IP pública. En un VPS hay que revisarlas antes de desplegar: ver `DEPLOYMENT.md` § «Por
>   dónde se entra».

> **⚑ Nota (2026-12-26).** El owner pasa a trabajar **en local en el Mac** y a usar el CRM de verdad desde cero. En
> esa tanda salió **F-43** (nuevo y cerrado el mismo día): desconectar una integración con historial de syncs daba
> «error interno» porque `sync_runs.integration_id` tiene FK sin `ON DELETE`. Nada más del backlog cambió de estado.

> **⚑ Repaso de estados (2026-09-27).** Segundo repaso ítem por ítem **contra el código** (el anterior es el de
> 2026-09-01, abajo). Lo que cambió con este repaso:
> - **Se cierran, porque ya estaban hechas y seguían anotadas** (auditoría técnica `AUDIT_2026-08-30.md`): el
>   **over-fetch de `projects/[id]`** (las decisiones ya se piden filtradas por proyecto), el **worker sin
>   healthcheck** (lo tiene en los tres compose), el **autoguardado frágil** (`lib/client.ts` convierte un fallo de
>   red en `{ error }` con mensaje) y el **login sin primitivas** (usa `btnPrimary`/`fieldCls`). De la UI/UX: las
>   «5 métricas clónicas» ya son **3** y con significados distintos (F-39).
> - **Se recortaron a lo que quedaba de verdad y luego se cerraron los dos:** **F-28** (el tope existía pero 23
>   consultas no lo aceptaban; ahora lo reciben las de página y las excepciones están listadas con su motivo en un
>   test) y **E-8** (los barridos no dejaban huella; ahora la dejan en `automation_runs`).
> - **Se arregla en el momento:** el copy del estado vacío de Clientes decía «Crea uno con el formulario de arriba»,
>   y ahí ya no hay formulario **ni** botón de crear (los clientes son de Twenty).
> - **F-42 (2026-10-02):** cerrado. Faltaba `CONTACT` en los roles de persona de Twenty —el rol más común, que dejaba
>   cada sync «con advertencias»— y un stage desconocido caía a «Prospecto» sin avisar. Ver el addendum de ADR-010 para
>   qué hace CT con cada etiqueta que no conoce (ignorar, guardar tal cual o avisar), que no es lo mismo en los tres.
> - **Nuevos, y ya cerrados el mismo día:** **F-40** (había texto de interfaz en español **fuera del diccionario**,
>   incluida la capa de aplicación; ahora la aplicación manda códigos y datos, y dos guardas lo vigilan) y **F-41**
>   (un test de integración dependía del orden de los ficheros).
> - **Cerrado también:** **E-8** — los barridos dejan huella en `automation_runs` y el panel muestra qué hicieron.
>
> **⚑ Repaso de estados (2026-09-01).** Se revisó ítem por ítem contra el código y se marcaron los que ya estaban
> hechos pero seguían abiertos en el registro (B-4, C-2, C-4, C-5, B-6, E-5, E-7, F-17, y los residuos de E-4/E-8/E-9/F-1).
> **Lo que sigue REALMENTE abierto**, agrupado:
> - **Necesitan una decisión o un habilitador:** A-7 y E-11 (multi-usuario) · alertas por evento (dependen de HAB-1, el
>   canal de notificación: ya elegido —bot de Telegram— pero sin implementar por decisión del owner).
> - **Seguridad de la cuenta:** E-9a — cambiar **email y contraseña** con verificación por correo (hoy el email es solo
>   lectura a propósito).
> - **E-19 (2026-10-04): CERRADO.** De clientes y contactos sólo se trae lo que sirve para **identificarlos y
>   diferenciarlos**; las decisiones (facturar, contactar, idioma) se toman en Twenty, donde el dato está fresco.
>   `billing-rules.ts` y `contactability.ts` se quedan como reglas puras sin consumidor, a propósito y anotado. La
>   única pregunta que quedaba —los **roles de la empresa**— la resolvió el owner: **columna «Relación» con filtro** en
>   Clientes (M46), así un proveedor ya no se ve igual que un cliente.
> - **Decisión de producto pendiente:** **E-18** — `primary_contact_id`, `source` y `notes` de las oportunidades no
>   viajan a Twenty y están vacías; hay que decidir si se mapean, se quedan como datos propios de CT o se retiran.
>   *(Con **ADR-009** el marco ya está: nada de CT viaja a Twenty salvo el `stage`, así que la pregunta se reduce a
>   quedárselos como datos propios de CT o retirarlos.)*
> - **Inicio (F-39, 2026-09-27):** cerrado. Sin datos repetidos, con bloque de dinero, tareas en tres cubos y bloc de
>   notas rápidas con destino final o descarte.
> - **Archivado (F-38, 2026-09-27):** cerrado. Un solo mecanismo (`archived_at`), autoarchivado de lo cerrado a los 7
>   días, cascada padre→hijos y «Eliminar definitivamente» en Ajustes › Archivados. El CRM no se archiva desde CT.
> - ~~Pendiente de una acción en el servidor: F-37 · F-31~~ → ver la nota del 2026-12-27 arriba (ya no hay servidor).
> - **Trabajo pendiente acotado:** varias carpetas/DBs por proveedor (E-4) · editar las **cadencias** de los barridos
>   desde el panel (lo que queda de E-8: la huella ya está) · **invitaciones** (E-11; la edición de perfil —nombre y foto— ya está, comprobado en el repaso del
>   2026-09-27, así que de E-9 sólo queda el email y la contraseña: E-9a) · `Initiatives`/sub-goals (E-3) · tareas por
>   asignado (E-2).
> - **Menores de UI/UX** (`AUDIT_UIUX_2026-08-30.md`): micro-confirmación al guardar · aviso si falla el GET del panel ·
>   `EmptyState` que enseñe el siguiente paso · el enlace «Regístrate» del login, que ya no sirve (el alta es
>   bootstrap-only) · jerarquía de encabezados en mayúsculas (P2). *(El copy de Clientes y el login sin primitivas:
>   resueltos, ver el repaso del 2026-09-27 arriba.)*
> - **Seguridad** (`SECURITY_CHECKLIST.md`): ✅ guarda de `BETTER_AUTH_SECRET` · ✅ UUID en los params de ruta ·
>   **queda**: redacción de claves sensibles en el logger · `folderId` de Drive · contraseña de Postgres (⏸ al
>   desplegar en el próximo servidor; el deploy ya avisa).
> - **Rendimiento:** E-14 ⏸ — medir consultas por página e índices (el owner reportó varios segundos por página **en la
>   Pi**; hay que medir en el próximo servidor, que será otra máquina: 47/47 páginas `force-dynamic` y sólo 18 paralelizan
>   sus consultas). **F-28 ya está cerrado** (addendum del 2026-09-27: el tope lo reciben todas las listas de página y
>   las excepciones están listadas con su motivo en `list-limit.test.ts`).
>
> **⚑ Añadido por la revisión de producto (2026-09-01, sesión 27 — sección G).** Lo que salió **nuevo** al evaluar la
> app como producto, cotejado antes contra este registro y las dos auditorías:
> - ✅ **F-26 HECHO (2026-09-01)** — cuatro pantallas de error/404 sobre `MessageScreen`, en español y con salidas.
> - ✅ **F-29 HECHO (2026-09-01)** — `RecordTable` + `ListPage` + `FilterTabs`; 19 vistas unificadas, 0 mapeos
>   duplicados. **Esto desbloquea F-28.**
> - ✅ **F-32 HECHO (2026-09-01)** — el e2e por journeys llevaba tiempo roto en silencio (server que no moría +
>   alta bootstrap-only + aserciones caducadas). **59/59 en verde.**
> - ✅ **F-33 HECHO (2026-09-02)** — «Por revisar»: REVISADO es terminal (no se edita ni se deshace) y la purga
>   sólo borra un revisado **si ya está en la biblioteca**. Antes se perdía información.
> - ✅ **F-34 HECHO (2026-09-02)** — el buscador ignoraba 4 de las 15 entidades indexadas (Por revisar,
>   Aprendizaje, Recursos, Pagos). Añadidas, más exclusión de lo archivado y un test que ata ambas listas.
> - ✅ **F-35 HECHO (2026-09-24, M40)** — los syncs no reconciliaban borrados y la idempotencia no sobrevivía a
>   una base de CT vacía: eso duplicó los reutilizables al migrar de servidor. Ahora lo que desaparece del origen se
>   **archiva** (y se restaura si vuelve), la purga limpia los punteros de sync y GitHub adopta el asset que ya
>   existe con su URL. ~~Queda pasar `cleanup-duplicates.ts` en el servidor~~ (❌ 2026-12-27: aquel servidor y su base ya no existen), y **A-7
>   queda ampliado**: falta la unicidad `(provider, internal_type, internal_id)`.
> - ✅ **F-28 HECHO (2026-09-02)** — ordenación por columna (con `aria-sort`), filtro rápido y tope de 500 con
>   aviso en pantalla. Implementado **una vez** sobre `RecordTable`, como estaba previsto al hacer F-29 antes.
> - 🟡 **F-31 PARCIAL (reabierto 2026-09-02)** — imagen del worker **1,35 GB → 413 MB** ✅ (y de paso salió que
>   `tsx` estaba mal declarado como devDependency: con `--prod` el deploy se quedaba sin poder migrar). Pero el
>   **techo de memoria NO estaba en efecto en la Pi**: aquel kernel traía el cgroup de memoria desactivado y Docker
>   **descartaba** los límites con un aviso. Pendiente: que el owner active `cgroup_enable=memory` y reiniciar.
> - ✅ **F-27 HECHO (2026-09-02)** — barrido amortizado dentro de `rateLimit()` (nada de temporizadores que
>   alguien deba arrancar) y `channelId` del webhook validado como UUID antes de tocar el limitador.
> - ✅ **Lote de seguridad HECHO (2026-09-02)** — la web **no arranca** sin `BETTER_AUTH_SECRET` (antes arrancaba
>   y sólo fallaba al iniciar sesión, con un 500 opaco) · `parseId()` en **53 rutas**: un id mal formado ya no da
>   `500 Error interno` sino `400` · el deploy avisa si la contraseña de Postgres sigue siendo la de por defecto.
>   Detalle en `SECURITY_CHECKLIST.md`.
> - ✅ **F-30 HECHO (2026-09-26)** — 261 claves de i18n pasan a nombres semánticos en su namespace correcto
>   (`ui.*` desaparece; lo compartido va a `common.*`/`meta.*`/`filter.*`), los literales sueltos entran al
>   diccionario y un test nuevo falla si alguien vuelve a nombrar una clave con la frase española.
> - **Huecos de producto:** ✅ **E-15 HECHO (2026-09-26)** — notas por registro, en el panel lateral, sin espejo a
>   Notion; de paso, el borrado duro ya limpia las notas y los punteros de sync en un único sitio
>   (`deleteRecordTraces`) · ❌ **E-16 DESCARTADO (2026-09-26)** — los ficheros siguen viviendo en Drive y CT guarda
>   el enlace · **E-17** exportar datos de negocio e informes de evolución.
> - **NO son deuda, comprobado:** el atajo **⌘K ya existe**. El diseño **responsive** era decisión de alcance (sólo
>   escritorio, 2026-08-30), y se hizo el 2026-12-30 en la fase 11 del plan UI/UX.

---

## Índice por tipo
- [A. Gaps modelo físico ↔ dominio/wireframes](#a-gaps-modelo-físico--dominiowireframes)
- [B. Simplificaciones de UI/UX](#b-simplificaciones-de-uiux)
- [C. Diferido a un milestone concreto](#c-diferido-a-un-milestone-concreto)
- [D. Convenciones elegidas donde el modelo no enumeraba](#d-convenciones-elegidas-donde-el-modelo-no-enumeraba)
- [E. Roadmap de producto (dudas del owner tras el primer uso)](#e-roadmap-de-producto-dudas-del-owner-tras-el-primer-uso)
- [G. Revisión de producto (2026-09-01, sesión 27)](#g-revisión-de-producto-2026-09-01-sesión-27) — F-26…F-34, E-15…E-17

---

## A. Gaps modelo físico ↔ dominio/wireframes

### A-1 · `project.type` no existe → invariante "CLIENT project requiere client" ✅ RESUELTO (2026-09-01, ADR-005)
- **Hallado en:** M06.
- **Qué dice el dominio:** Project tiene tipo INTERNAL/CLIENT/LAB; invariante "un CLIENT project debe tener client".
- **Modelo físico (doc 5 §16):** `projects` **no tiene columna `type`**. `client_id` es opcional.
- **Estado original:** no había tipo de proyecto; `client_id` opcional; el invariante no se aplicaba.
- **Resuelto (2026-09-01):** migración aditiva **0014/m30** añade `projects.type` (INTERNAL/CLIENT/LAB) con CHECK y
  backfill (los que ya tenían cliente → CLIENT). El invariante es **DURO** (decisión del owner): crear o dejar un
  proyecto CLIENT sin cliente devuelve `PROJECT_CLIENT_REQUIRED`, validado sobre el estado RESULTANTE del PATCH.
  Un proyecto personal se fuerza a INTERNAL; el que nace de una oportunidad ganada hereda CLIENT si ella trae cliente.
  UI: campo en el panel, columna en la lista y línea en el Resumen. Ver [ADR-005](./adr/ADR-005-project-type.md).

### A-2 · `decisions` sin columna de enlace supersede ✅ RESUELTO (2026-09-01, ADR-006)
- **Hallado en:** M07.
- **Wireframe (Decision Detail):** muestra "supersedes / superseded by" (vínculo entre decisiones).
- **Modelo físico (doc 5 §20):** `decisions` no tiene `supersedes_id`/`superseded_by_id`.
- **Estado original:** una decisión pasaba a `SUPERSEDED` sin registrar **qué decisión la reemplaza**.
- **Resuelto (2026-09-01):** migración **0014/m30** añade `decisions.supersedes_decision_id` (la NUEVA apunta a la
  ANTIGUA; el inverso se resuelve por query con `getDecisionLinks`, sin duplicar columna). `supersedeDecision(old, by)`
  marca estado + escribe el enlace en una transacción, rechaza el auto-reemplazo (`DECISION_SELF_SUPERSEDE`) y el
  segundo reemplazo de la misma decisión (`DECISION_ALREADY_SUPERSEDED`). En el panel hay campo «Reemplaza a» y en la
  lista una columna «Cadena» con los dos sentidos. Ver [ADR-006](./adr/ADR-006-decision-supersede-link.md).

### A-3 · `assets` sin `project_id` → sin enlace directo proyecto→asset ✅ RESUELTO (2026-09-01, ADR-007)
- **Hallado en:** M06/M07.
- **Dominio:** Project → Asset (reutilización); wireframe "Project Assets".
- **Modelo físico (doc 5 §24):** `assets` es de organización, **sin `project_id`** ni tabla puente.
- **Estado original:** assets a nivel org; la pestaña "Assets" del proyecto remitía a Knowledge → Assets.
- **Resuelto (2026-09-01):** **N:M** con tabla puente `project_assets` (migración 0014/m30) — la razón de ser de un
  asset es reutilizarlo en varios proyectos, así que 1:N habría obligado a duplicar catálogo. Enlazar es idempotente y
  desenlazar NO borra el activo. UI: pestaña **«Reutilizables»** en la ficha del proyecto (enlazar del catálogo,
  desenlazar, y crear+enlazar en un paso). Ver [ADR-007](./adr/ADR-007-project-assets.md).

### A-4 · `portfolio_items` no estaba en el modelo físico congelado ✅ RESUELTO (ADR-001)
- **Hallado en:** análisis inicial (C-2). La errata ordenaba crearla pero el doc 5 no la tenía.
- **Resuelto:** [ADR-001](./adr/ADR-001-portfolio-items-schema.md) fija el esquema. Se implementa en **M08**.

### A-5 · `opportunities.stage` sin enum en el modelo físico ✅ RESUELTO (ADR-002)
- **Hallado en:** análisis inicial (C-1). Wireframe Kanban 4 columnas vs dominio 8 estados.
- **Resuelto:** [ADR-002](./adr/ADR-002-opportunity-stages.md) → 8 estados de dominio; la UI agrupa en columnas.

### A-7 · `external_identities` UNIQUE sin `organization_id` → colisión multi-org 🔴
- **Hallado en:** M12.
- **Modelo físico (doc 5 §25):** `UNIQUE(provider, external_type, external_id)` — **global**, no incluye `organization_id`.
- **Consecuencia:** dos organizaciones que sincronicen el MISMO sistema externo no podrían mapear el mismo
  `external_id` (colisión de la constraint). En **MVP single-org no afecta** (ERRATA-012).
- **Para multi-org real:** cambiar la unique a `(organization_id, provider, external_type, external_id)` — ADR + migración.
  Es un cambio de esquema congelado; no se toca en MVP (IMP-002), sólo se registra.
- **Ampliado (2026-09-24, M40):** falta además unicidad por el OTRO lado, `(provider, internal_type, internal_id)`.
  Sin ella un mismo registro de CT puede acumular varias páginas de Notion y `getExternalIdentityFor`
  (`integrations/identity.ts`) devuelve **una arbitraria** (el `select` no lleva `ORDER BY`), así que los updates
  pueden ir a la página equivocada. Es justo lo que pasó con los reutilizables duplicados tras la migración de
  servidor (2026-09-24). M40 ataca la **causa** (adopción por URL + reconciliación) y el script de limpieza deshace el estado
  actual, pero la constraint que lo haría imposible sigue sin existir: añadirla exige decidir antes qué hacer
  con los duplicados que ya haya en la base.

### A-6 · Enums dominio ↔ físico divergentes (knowledge/assets/decision) ✅ RESUELTO por precedencia
- **Hallado en:** M02/M07. P. ej. dominio KnowledgeItem `DRAFT→REVIEW→VALIDATED→ACTIVE→OBSOLETE` vs físico `INBOX/DRAFT/REVIEW/APPROVED/ARCHIVED`.
- **Resuelto:** gana el modelo físico (precedencia #4). Documentado en `DECISIONS_FROZEN.md`.

---

## B. Simplificaciones de UI/UX

### B-1 · Opportunities Kanban sin drag & drop ❌ REVERTIDO (2026-09-02, decisión del owner)
- **Hallado en:** M05.
- **Wireframe:** Kanban con tarjetas arrastrables entre columnas.
- **Estado original:** columnas server-rendered; el stage sólo se cambiaba con el `<select>` de cada tarjeta.
- **Hecho (2026-09-01):** arrastrar y soltar con los **eventos nativos de HTML5** (sin añadir dnd-kit ni ninguna
  dependencia). Como una columna agrupa varios stages (ADR-002), al soltar se elige el primer stage de la columna al
  que la oportunidad PUEDE moverse (`canChangeOpportunityStage` en `@ct/domain`): una ganada arrastrada a «Cerradas»
  pasa a CLOSED; una ya cerrada avisa sin llamar al servidor. El `<select>` de cada card se conserva como ruta
  accesible por teclado. Mismo endpoint `PATCH /opportunities/[id]/stage`.
- **❌ Retirado (2026-09-02, [ADR-008](./adr/ADR-008-opportunity-state-machine.md)):** el owner lo quitó por el motivo
  que ya se ve en el párrafo de arriba — **una columna agrupa varios estados**, así que soltar una tarjeta obligaba a
  *adivinar* a cuál («el primer stage alcanzable») y el gesto no decía lo que el usuario quería decir. El estado se
  cambia siempre en el desplegable de la tarjeta y el tablero vuelve a ser un componente de **servidor**. El hallazgo
  queda cerrado como descartado, no como pendiente: no hay nada que rehacer aquí.

### B-2 · Task board (To Do/In Progress/Blocked/Done) como lista, no Kanban ❌ DESCARTADO (2026-09-26, decisión del owner)
- **Hallado en:** M06.
- **Wireframe:** opción Kanban de tareas.
- **Hoy:** tareas en tabla con control de estado y **agrupadas por vencimiento** (Vencidas/Hoy/Esta semana/Próximas/
  Bloqueadas/Sin fecha), que en la práctica cubre el "¿qué hago ahora?". El Kanban por estado sigue sin hacerse.
- **Si se aborda:** el componente del tablero de oportunidades sigue sirviendo (columnas + tarjetas), pero **ya no
  lleva arrastrar y soltar** (retirado en B-1). Aquí sí tendría sentido: cada columna sería **un solo** `TASK_STATUS`,
  que es justo lo que le faltaba al de oportunidades para que el gesto fuera inequívoco. Endpoint
  `PATCH /tasks/[id]/status`.
- **❌ DESCARTADO (2026-09-26, owner): «no hace falta hacer un kanban para las tareas».** La lista agrupada por
  vencimiento (Vencidas/Hoy/Esta semana/Próximas/Bloqueadas/Sin fecha) ya responde a «¿qué hago ahora?», que es para
  lo que se usa la vista; un tablero por estado añadiría una segunda forma de ver lo mismo. **No es deuda: es una
  opción del wireframe que no se quiere.** Si alguna vez se retoma, lo escrito arriba sigue valiendo como punto de
  partida.

### B-3 · Client Detail: tab "Projects" sin listado inverso 🟢 hecho (Fase 5)
- ✅ `listProjects(db, ctx, { clientId })` + render en la tab Projects del cliente (con estado y progreso, enlace al proyecto).
  El contador aparece en la etiqueta de la pestaña ("Projects (N)").

### B-4 · "Open in CRM" (Twenty) es placeholder ✅ RESUELTO (Bloque 2 · Fase 0A)
- **Hallado en:** M05. El Client Detail mostraba una nota "disponible en M12".
- **Resuelto:** el enlace es real y condicional: sale del `metadata.url` guardado en `external_identities` durante el
  sync, con el formato de detalle de Twenty (`/object/<singular>/<id>`, corregido en F-14). Si el registro es nativo de
  CT, no aparece. Ver **F-1** y **F-14**, que ya lo documentaban; este ítem se quedó sin marcar.

### B-5 · Portfolio no es módulo top-level de nav ✅ RESUELTO (2026-09-01, decisión del owner)
- **Hallado en:** M08.
- **Tensión:** ERRATA-003 (precedencia #2) mete Portfolio en MVP con pantallas List/Detail; la IA (doc 6, precedencia #5) congela la nav en 7 ítems y dice "no añadir módulos independientes de … Portfolio".
- **MVP actual (resolución):** Portfolio tiene sus pantallas en `/portfolio` y `/portfolio/[id]`, accesibles desde la tarjeta **Portfolio** en la overview de Knowledge (es un catálogo, afín a Assets). **No** aparece como ítem del sidebar → respeta ambas fuentes.
- **Resuelto (2026-09-01):** el owner decide subirlo a **primer nivel**: «Portafolio» es ya un ítem propio de la
  barra lateral y se retira su tarjeta de la overview de Conocimiento (con sus migas de pan). Es la **única desviación**
  de la nav congelada del doc 6 y queda anotada aquí y en el propio `components/sidebar.tsx`.

---

## C. Diferido a un milestone concreto (ya en el roadmap)

### C-1 · Audit log + Change events — cobertura COMPLETA ✅ (2026-09-01)
- **Hecho en M16:** `recordAudit`/`recordChangeEvent` cableados en las acciones clave del doc 5 §30:
  createProject/changeProjectStatus, createTask/updateTaskStatus (COMPLETE), createClient, changeOpportunityStage,
  captureKnowledge, createDecision/updateDecisionStatus (APPROVE), connectIntegration. Timeline por entidad
  (`listEntityActivity`) + Home Recent Activity + System Health.
- **Cobertura parcial (para revaluar):** Bloque 2 · Fase 0B añadió audit CREATE a los destinos de sync
  (createContact/Opportunity/KnowledgeItem/Document/Asset) para que las entidades traídas por integraciones aparezcan en la
  actividad. **Aún faltan:** createService/Capability/StrategicArea/Goal, createDeliverable, portfolio, y los
  updateServiceStatus/CapabilityStatus/DeliverableStatus/KnowledgeItemStatus.
- **✅ Cerrado (2026-09-01):** ya registran `createDeliverable`, `updateDeliverableStatus`, `updateCapabilityStatus`,
  `updateServiceStatus`, `link/unlinkServiceCapability`, `updateKnowledgeItemStatus`, `updateAssetStatus`,
  `promoteInboxToItem`, `discardInboxItem` y **todo el módulo portfolio** (que no auditaba nada). Los cambios de estado
  emiten además `change_event` STATUS, y los que reflejan a Notion pasan a hacerlo dentro de la transacción.
- **Actor SYSTEM:** las acciones de sync (jobs, `ctx.userId='system'`) se registran con `actorType=SYSTEM` (userId null).

### C-2 · Home / dashboard operativo (loop IMP-009 completo) ✅ RESUELTO (M09)
- **Hallado en:** M06. El loop "Home→atención→entidad→update→Home" no se puede cerrar sin Home.
- **Resuelto en M09** (y ampliado después): Executive Snapshot (5 métricas enlazadas), Requiere atención, Proyectos
  activos, Vencidas (con completar y reprogramar **desde la propia tarjeta**), Trabajo de hoy, Eventos de hoy
  (Calendar), Decisiones recientes, Actividad reciente y Estado del sistema. Todo derivado, sin datos propios.

### C-3 · Búsqueda global (⌘K) 🟡 — **M10** ✅. · Automatización/outbox/worker 🔴 — **M11** ✅. · Integraciones (Twenty/Notion/Git/Drive) 🔴 — **M12–M15**. · System Health 🟡 — **M16**.

### C-4 · Outbox cableado sólo en `changeProjectStatus` ✅ RESUELTO EN LA PRÁCTICA
- **Hallado en:** M11. El Outbox estaba implementado pero sólo se emitía en `changeProjectStatus`, como demostración.
- **Hoy:** el Outbox mueve **todos los efectos externos reales**. `recordAudit` encola `notion.push`/`twenty.push` en la
  MISMA transacción del cambio, y eso cubre los **26 comandos** que reflejan a Notion/Twenty (Fase 5 + sesión 9).
  Aparte hay un evento de dominio explícito: `project.status_changed` (emitido, aún sin handler — es el enganche de
  AUT-06/07/09/10/17). *(`opportunity.won`, con su handler que creaba el proyecto, se eliminó el 2026-12-27.)*
- **Lo que queda no es este ítem, sino HAB-2** del `AUTOMATION_BACKLOG`: *generalizar* la emisión a cada transición de
  estado para tener un punto de enganche uniforme. Se hará cuando haya automatizaciones que lo consuman.

### C-5 · Automations: sólo lectura de estado, sin authoring 🟢 mayormente resuelto (Fase 6)
- **Hallado en:** M11. `/automation` sólo mostraba estado de jobs/outbox.
- **Hoy sí hay gestión:** **Sistema › Automatizaciones** (`/automation/list`) es el inventario de todo lo que la
  app hace sola, con panel de detalle (qué hace, disparo, frecuencia) y acciones **Activar/Desactivar** (`toggleable`) y
  **Ejecutar ahora** (`runnable`). El estado vive en `automations/state`; el núcleo del motor aparece como solo lectura.
- **Lo único que sigue sin hacerse, y por diseño** (doc 5 §27 / ERRATA-009): un **constructor visual genérico** de
  automatizaciones. Las automatizaciones son handlers de código; el catálogo de las que faltan está en
  [`AUTOMATION_BACKLOG.md`](./AUTOMATION_BACKLOG.md).

---

## D. Convenciones elegidas donde el modelo no enumeraba

### D-1 · `priority` (LOW/MEDIUM/HIGH/URGENT) 🟢
- Ni doc 5 ni el dominio enumeran prioridad. Se eligió LOW/MEDIUM/HIGH/URGENT en `@ct/domain` (con CHECK). Cambiable por ADR si se quiere otra escala.

### D-2 · Estados no enumerados dejados como VARCHAR sin CHECK 🟢
- `organizations.status`, `strategic_areas.status`, `goals.status`, `documents.status`, `contacts.status` no están enumerados en doc 5 → se validan en la app (a menudo con `LIFECYCLE_STATUS` ACTIVE/ARCHIVED) pero **sin CHECK en DB** para no inventar el conjunto. Si se quiere endurecer, definir el set y añadir CHECK vía migración.

### D-3 · `project.status` con CHECK usando el set del dominio 🟢
- doc 5 no enumera `projects.status`; se usó el set del Domain Model §5.15 (PLANNED/ACTIVE/BLOCKED/WAITING/REVIEW/DELIVERED/CLOSED/ARCHIVED) con CHECK. Coherente con precedencia (dominio manda donde el físico calla).

### D-4 · Better Auth: verificación de email desactivada 🟢
- MVP de una sola usuaria: `requireEmailVerification: false`. Activar cuando haya colaboradores/multi-usuario real.

### D-5 · TASK_TRANSITIONS: TODO→DONE permitido 🟢
- Se añadió (checkbox de "marcar hecha" directamente). Decisión de UX, no del modelo.

### B-6 · Registro abierto → auto-provisión de organización (OWNER) ✅ RESUELTO (2026-08-31)
- **Hallado en:** primer arranque en Docker (post-M18). El registro fallaba por falta de `BETTER_AUTH_SECRET`
  (arreglado: se setea en el compose dev y en `.env` de prod), y un usuario nuevo no tenía organización.
- **MVP actual:** al registrarse, un hook (`ensureUserOrganization`) une al usuario a la **primera organización
  existente como OWNER** (o crea "Mi organización" si no hay ninguna). `getCurrentContext` también auto-provisiona
  (auto-heal). Cookies `Secure` sólo sobre HTTPS (antes rompían el login por http://localhost).
- **Consecuencia de seguridad:** el **registro es abierto** y todo nuevo usuario se vuelve OWNER de la org por
  defecto → aceptable en self-hosted single-user tras Tailscale/LAN, **peligroso si se expone públicamente**.
- **Para revaluar (Fase 2):** cerrar el registro tras el primer usuario / invitaciones por org / que usuarios
  nuevos obtengan su propia org aislada en vez de unirse a la existente. Ver `docs/SECURITY.md`.

### D-7 · E2E Playwright: verificación equivalente por HTTP 🟢
- **Hallado en:** M17. El stack fija Playwright para e2e de UI; existe `tests/e2e/critical-journeys.spec.ts` +
  `playwright.config.ts`. En este entorno **no se pudieron descargar los navegadores** (`playwright install chromium`
  requiere red), así que la verificación de los 5 journeys se hace con `scripts/e2e-journeys.sh` (HTTP contra la app real).
- **Para correr el Playwright de UI:** `pnpm exec playwright install chromium` en un entorno con red y `pnpm test:e2e`.
  El spec y el script HTTP cubren los mismos journeys (old_9 §25).

### D-6 · Búsqueda FTS con config `'simple'` (sin stemming) 🟢
- **Hallado en:** M10. Las columnas `search_vector` usan `to_tsvector('simple', …)` para ser inmutables y
  language-agnostic (contenido mixto ES/EN). Consecuencia: **no hay stemming** → "proyecto" no matchea
  "proyectos". Se mitiga con el fallback ILIKE (subcadena) en el título.
- **Para mejorar:** usar config `'spanish'`/`'english'` (o `unaccent` + diccionario) si se quiere stemming y
  acentos-insensible en el cuerpo del texto. Requiere migración (regenerar columnas) y decidir idioma por campo.

---

## E. Roadmap de producto (dudas del owner tras el primer uso)

Prioridades que surgieron al usar la app por primera vez. No son bugs: son el siguiente nivel de producto.

### E-1 · Write-back / push a sistemas externos (bidireccional controlado) 🟢 hecho — **recortado a Twenty=`stage` el 2026-09-26 (ADR-009)**
- ✅ **Notion:** push en tiempo real por entidad reflejada (propiedad por campo). Ver Fase 5 (BUILD_LOG).
- ⚑ **ADR-009 (2026-09-26): del write-back de Twenty sólo queda el `stage` de la oportunidad.** Se retiraron los
  de cliente, contacto y task (`companyPatch`/`personPatch`/`taskPatch` borrados, `TWENTY_MIRRORED` = `{opportunity}`)
  y los campos que rellena el pull pasaron a `FIELD_OWNERSHIP`: en CT salen bloqueados «se edita en el origen», y el
  comando los rechaza además de la UI. Lo de abajo es el estado ANTERIOR, que queda como historia de por qué existía.
- ✅ **Twenty (write-back):** editar en CT un **cliente/contacto** ya sincronizado —o mover el **stage** de una
  oportunidad— empuja sus **campos gestionados** vía Outbox (`twenty.push` → `runTwentyEntityPush` → `PATCH /rest/{objeto}/{id}`), resolviendo el id de
  Twenty por `external_identities`. Alcance v1: **solo actualizar existentes** (los nuevos se crean en Twenty).
  - Campos: company `name`/`domainName`/`industry`; person `name`/`emails`/`phones`/`jobTitle`; opportunity **sólo
    `stage`** (recortado el 2026-09-02 por ADR-008: CT es su máquina de estados y nada más; antes empujaba también
    `name`/`amount`/`closeDate`, que son de Twenty). CT y Twenty mantienen el **mismo enum de stage** → mapeo directo (entonces 8;
    hoy **13**, realineados en la sesión 33 / migración `0023_m39` porque el owner los cambió en Twenty); industry
    TEXT; los compuestos (name/emails/phones/domainName/amount) se arman con su forma exacta.
    **Ojo al mantenerlo:** el mapeo es por identidad y no valida nada, así que si los dos enums se separan no salta
    ningún error — el pull cae a `LEAD` y el push devuelve `400`.
  - Sin ciclos: solo se empuja en ediciones de **USER** (el sync es SYSTEM y no re-emite). PATCH parcial → no pisa los
    campos que CT no gestiona.
  - Verificado: unit (reverse mappers) + integración (emite en UPDATE, no en CREATE, skip sin identidad, SYSTEM no
    emite) + **smoke en vivo** contra Twenty real (industry '' → TEST-WRITEBACK → restaurado; name/domain intactos).
- 🟡 **Pendiente (fase posterior):** crear **clientes/contactos** en Twenty desde CT (POST).
- ❌ **Descartado (2026-09-26, decisión del owner):** crear tareas en Twenty desde CT. Las tareas son CT-nativas; el
  único write-back de tarea que queda es la **fecha** (`taskPatch`, CT es su dueño) de una tarea que ya exista allí.

### E-2 · Today's Work: priorización y vistas de tareas 🟢 hecho (Fase 4)
- ✅ **Home** muestra sólo tareas activas con fecha == **hoy** (sin vencidas ni completadas), en la zona horaria de la org;
  las **vencidas** salen de la lista y aparecen como **aviso** (severidad alta) con enlace a `/tasks` para reprogramar.
- ✅ **Vista global `/tasks`** con buckets **Vencidas / Hoy / Esta semana / Próximas / Bloqueadas / Sin fecha** (helper de
  dominio `taskBoardBucket`, ordenado por prioridad→fecha), con **reprogramación rápida de fecha** por tarea (`TaskDueDateControl`)
  y estado editable. Enlazada desde Projects ("Ver todas las tareas").
- ✅ **Retención de completadas** (Settings): conservar siempre o borrar tras N días (el registro queda en `audit_logs`);
  barrido automático en el worker + botón "Purgar ahora". `dueDate` en el form de creación de tarea ya se añadió en Fase 1.
- 🟡 **Pendiente:** vista/creación de tareas por asignado (multiusuario) y "esperando terceros" — cuando haya más usuarios.

### E-3 · Módulo Business con más profundidad 🟢 hecho (Fase 1 + Fase 5)
- ✅ Detalle + edición de Strategic Area / Goal / Capability / Service (Fase 1). **Área↔Goal** navegable en ambos sentidos
  (Fase 5): el detalle de Área lista sus Goals; el form de crear Goal y su detalle tienen **selector de Área** (nombre→id); la
  lista de Goals muestra su Área.
- 🟡 **Pendiente (fase posterior):** Initiatives (jerarquía Área→Goals→Iniciativas) y sub-goals (`parent_goal_id` existe pero
  sin UI).

### E-4 · Scoping de las fuentes externas 🟢 resuelto en la práctica
- **Notion:** el sync por *search* se retiró; ahora el motor **tipado** apunta a **DBs concretas** (`configuration.databases.*`),
  así que solo trae lo configurado. **Drive:** scoping por **carpeta** (`configuration.folderId`, F-21). **GitHub:** acotado por
  `GITHUB_OWNER` (**con paginación**, F-17 ✅). Cada ámbito vive en `integrations.configuration`. Idempotencia resuelta.
- 🟡 **Menor pendiente:** permitir **varias** carpetas/DB por proveedor (hoy es una carpeta de Drive y un conjunto fijo de
  DBs de Notion). La paginación de GitHub ya está hecha (F-17).

### E-5 · Activos por cliente/proyecto ✅ hecho CT-nativo + espejo a Notion (Fase 8)
- **Hoy:** `assets` no enlaza a cliente ni proyecto (A-3); accesos/apps/infra son el dominio Application/Environment/
  InfrastructureResource = **Fase 2** (ERRATA-009).
- **Objetivo:** por cada cliente, ver todos sus activos entre sus proyectos: accesos a cuentas/canales, programas activos/
  en construcción/hosteados (en tu infra o la del cliente), con **referencia a la fuente** — **NUNCA el secreto** (regla dura #2;
  solo "existe este acceso, está en el gestor X"). Requiere: enlace asset↔client/project + tipos de asset (ACCESS/HOSTED_APP/
  INFRA) o traer Application/Environment/InfrastructureResource de Fase 2. ADR + migración.

### E-6 · Canales de captura del Inbox 🟢 hecho (Fase 7) — PROBADO
- ✅ **Canales con nombre** (tabla `inbox_channels`, migración 0004): cada canal = conexión con **token** (SHA-256 hasheado,
  mostrado una sola vez). Webhook `POST /api/v1/inbox/webhook/[channelId]` autenticado por token (sin sesión, rate-limited) →
  crea entrada en el Inbox con `source_type` = nombre del canal. Gestión en Knowledge → Inbox → "Canales de captura"
  (crear/activar/desactivar/regenerar/eliminar; sólo OWNER). Es el **conector universal**: n8n/email/extensión/ChatGPT apuntan
  al webhook. e2e J13 (captura con token válido; 401 con token inválido o canal desactivado).
- 🟡 **Futuro:** canales con nombre específico (email dedicado, extensión) como envoltorios finos sobre este webhook.

### E-7 · Vistas de detalle + "Open source" consistente (Knowledge, Decisions, todo) ✅ COMPLETO (Fase 1 + Fase 5)
- ✅ **Detalle + edición inline** construido para TODAS las entidades de lista (Knowledge Item/Decision/Asset, Contact/
  Opportunity, Capability/Goal/Strategic Area, Task/Deliverable). Ficha `DescriptionList` + `InlineEditSection` (PATCH →
  refresh) + "Fuente de verdad" + timeline. Título de cada lista enlaza a su detalle. Form de Decision capta context/rationale;
  form de Task capta descripción/dueDate. Verificado con J6 del e2e. Ver `BUILD_LOG.md` (Fase 1).
- ✅ **Hecho (Fase 2):** `SourceBadge` uniforme (nativo vs Twenty/Notion/GitHub/Drive + "Open external") en las listas de
  Knowledge Library, Assets, Portfolio y Clients, y en los detalles (Client con "Open in CRM" real/condicional vía
  `external_identities`, sin pull). Ver `BUILD_LOG.md` (Fase 2).
- ✅ **Cerrado (Fase 5, ver F-6):** editar **relaciones por nombre** (selector nombre→id) está hecho y hoy es el patrón
  estándar de los campos `relation` del panel lateral. No queda nada pendiente de este ítem.

### E-8 · Automatizaciones reales + scheduler 🟢 hecho (Fase 6)
- ✅ **Scheduler:** `enqueueScheduledSyncs` en el tick del worker encola un sync por integración conectada **una vez
  al día** a `SYNC_DAILY_HOUR` (default 7 = 7am) en la zona horaria de la org, dedup en PENDING. (Antes: cada 15 min.)
- ✅ **Automatización por evento (1ª):** **Opportunity WON → crear Project**. `changeOpportunityStage` emite
  `opportunity.won` en el Outbox **atómicamente** al pasar a WON (sólo en la transición, no si ya estaba WON); el handler
  del worker llama `createProjectFromWonOpportunity` (hereda cliente, enlaza `opportunityId`, **idempotente**: no duplica).
  Sin constructor visual (ERRATA-009). Verificado: integración (emite + crea + idempotente + no-emite en stage no ganador) +
  smoke live (evento → proyecto; re-emit → 1 solo proyecto).
- 🟡 **Futuro (más automatizaciones, a demanda):** Project CLOSED → postmortem; error de integración → **alerta**
  (necesita HAB-1, el canal de notificación: ya está elegido —bot de Telegram— pero sin implementar). El error de
  integración **sí es visible en la app** desde F-16, lo que falta es que te avise sin mirar.
- ✅ **Inventario + control (Sesión 5, 2026-08-17):** pestaña **Automatizaciones** (`/automation/list`) que lista las 14
  automatizaciones (catálogo en código `packages/application/src/automations/catalog.ts`) con título/estado/frecuencia y
  un **panel lateral** (`?auto=<key>`) con todos los detalles + **activar/desactivar** (enforcement real por org en
  `organizations.settings.automations`, guardas `isAutomationEnabled` en worker/barridos; núcleo = solo lectura) +
  **«Ejecutar ahora»** (sync → encola job; sweep → inline). API en `app/api/v1/automations`.
- 🟡 **Diferido (ideas para el panel, el owner sólo pidió "Ejecutar ahora"):** (1) ~~ver ejecuciones recientes~~ →
  **hecho para los syncs** (F-16: `sync_runs` con contadores y fallos en la página de Integraciones); faltaría lo mismo
  para los **barridos** y los eventos de outbox; (2) **editar cadencia/config inline** (hora del sync diario, días de
  retención, ventana de autoarchivado); (3) **enlace directo a la integración/origen** desde cada sync/evento.

### E-9 · Settings 🟢 hecho (Fase 3)
- ✅ **Construido:** `/settings` con **organización editable** (nombre, zona horaria, moneda por defecto — persistidos en
  `organizations.settings` jsonb, migración aditiva 0003; sólo OWNER vía `manage_org`), **perfil** de usuario (nombre/email/rol,
  lectura), acceso a **Integraciones**, y aviso de seguridad sobre el **registro abierto** (B-6). Sidebar "Settings" habilitado.
- ✅ **Edición del nombre (2026-09-01):** se edita en línea en Ajustes › Tu perfil (`updateProfile`).
- 🟡 **E-9a · Cambiar email y contraseña con verificación — PENDIENTE (decisión del owner, 2026-09-01).** El email se
  llegó a hacer editable y **se revirtió el mismo día**: es la credencial de acceso y cambiarlo escribiendo otro, sin
  comprobar que el buzón existe ni que es tuyo, convierte una sesión robada en una cuenta robada. Hoy es **solo
  lectura** (esquema `.strict()`: mandarlo en el cuerpo da error de validación, no se ignora en silencio).
  **Cuando se aborde, con su propio flujo:** (1) pedir la **contraseña actual** para confirmar identidad; (2) enviar un
  correo de **verificación al email nuevo** y no aplicar el cambio hasta que se confirme (token de un solo uso y
  caducidad corta); (3) **avisar al email anterior** de que se ha solicitado el cambio; (4) invalidar/rotar sesiones
  tras el cambio; (5) lo mismo para la **contraseña** (actual + nueva, y cierre del resto de sesiones).
  Better Auth trae piezas para esto (`changeEmail`, `changePassword`, verificación por correo, hoy desactivada) →
  conviene apoyarse en ellas en vez de escribir en `users` a mano. Encaja con **HAB-1** (hace falta un canal de correo).
- 🟡 **Pendiente (fase posterior):** gestión de usuarios/roles con **invitaciones** (E-11). El **registro abierto ya
  está cerrado** (B-6, bootstrap-only). *(Nota menor de UI: el login sigue mostrando el enlace «Regístrate» aunque el
  alta ya falle; conviene ocultarlo.)*

### E-10 · Internacionalización (i18n / multiidioma) ✅ HECHO (2026-09-01) — un idioma, estructura lista
- **Ahora:** toda la UI de la app (títulos, etiquetas, navegación) se alinea a **español** (se van traduciendo por vista;
  Home + navegación + componentes compartidos ya en español). Los valores de enum mostrados (ACTIVE, WON…) siguen en inglés
  (son datos de dominio) — decidir si se muestran traducidos vía un mapa de etiquetas.
- **Hecho (2026-09-01), con el alcance que pidió el owner:** un solo idioma (español) pero **todo el texto de la app
  externalizado** y la estructura lista para añadir otro. `apps/web/lib/i18n/`: diccionario `es.ts` (≈580 claves) +
  `t(key, vars)` con interpolación, `tPlural` (claves `.one`/`.other`) y `tOptional` para claves dinámicas.
  `enumLabel` lee ahora `enum.<CODIGO>` del diccionario. **Los datos del usuario y lo importado de terceros NO se
  traducen** (siguen mostrándose tal cual). Tests: paridad de claves entre diccionarios, sin valores vacíos y
  **cobertura de todos los códigos de enum del dominio** (se resuelven en runtime, TypeScript no los protege).
- **Para añadir un idioma:** copiar `es.ts`, traducir los VALORES (las claves no se tocan), registrarlo en
  `dictionaries`/`LOCALES` y hacer que `resolveLocale()` devuelva la preferencia real. No hay que tocar ninguna vista.

### E-11 · Espacios de trabajo + colaboradores con jerarquía de permisos 🔴 futuro (petición del owner)
- **Idea:** pasar de single-user a **multi-workspace**: crear espacios de trabajo e **invitar colaboradores** con una
  **jerarquía de permisos** (roles OWNER/ADMIN/MEMBER/VIEWER ya existen en el dominio, pero el registro es single-user y
  abierto — ver B-6). Requiere: invitaciones, gestión de miembros/roles por workspace, aislamiento por workspace
  (hoy el aislamiento es por `organization_id`), y cerrar el registro abierto.
- **Para implementarlo:** modelo de invitaciones + UI de miembros/roles + auth con selección de workspace + endurecimiento
  de seguridad multiusuario (ver `SECURITY_CHECKLIST.md` Parte II). Cambio de arquitectura grande; abordar cuando se
  quiera colaborar en equipo.

### E-12 · Filas de lista: reordenar ✅ HECHO (2026-09-26) · ver archivados ✅ hecho
Del trabajo "fila de lista como componente" (`DataTable`, columnas alineadas + selección + **archivar**).
- **Drag & drop en el Kanban de oportunidades** ✅ HECHO (2026-09-01, ver B-1): eventos nativos de HTML5, sin
  dependencias nuevas.
- **Drag-reorder** (arrastrar FILAS de lista) ✅ **HECHO (2026-09-26)**, en las **seis listas que el owner eligió**:
  áreas estratégicas · portafolio · fases de un proyecto · entregables de un proyecto · subtareas de una tarea ·
  objetivos de un área. Cómo:
  - **Migración `0026_m42_sort_order.sql`**: `sort_order` (NOT NULL DEFAULT 0) en `portfolio_items`, `goals`,
    `deliverables` y `tasks` (ya estaba en `strategic_areas` y `project_phases`). **Con relleno inicial** por
    `row_number()` respetando el orden que hoy se ve en pantalla: si se hubiera dejado todo a 0, la primera fila
    arrastrada habría dejado el resto en un orden arbitrario.
  - **Un solo endpoint**, `POST /api/v1/reorder` con `{ entityType, ids }`, y una allowlist **`REORDERABLE`**
    (`packages/application/src/ordering/`) con el mismo papel que `ARCHIVABLE`. Se manda **la lista completa en su
    orden nuevo**, no el movimiento: así dos pestañas no se dejan un orden a medias.
  - **Lo que protege el comando:** ids repetidos, ids que no existen o no son de la organización, y **mezclar hijos
    de padres distintos** (un payload con entregables de dos proyectos revolvería los dos órdenes). Si algo no
    cuadra **no escribe nada**. Ojo al caso que casi se colaba: `project_phases` **no tiene `organization_id`** (se
    acota por su proyecto), así que su filtro de organización habría sido un `undefined` silencioso —ninguna
    barrera—; ahora el aislamiento de esa entidad se comprueba contra el proyecto padre, y un test lo ata.
  - **UI:** asa por fila en `DataTable` (⠿) → lo heredan las seis listas por `RecordTable`. Arrastrar es de ratón,
    así que el asa es un **botón que responde a ↑/↓**: sin eso, reordenar no existiría sin ratón. El movimiento se
    aplica **optimista** y vuelve al orden del servidor si la escritura falla.
  - **El asa se desactiva** —diciendo por qué— si hay orden por columna, filtro rápido o la lista está recortada por
    el tope: en esos tres casos la posición en pantalla no es la posición real y se guardaría un orden que renumera
    sólo lo visible.
  - **Auditoría:** una entrada `REORDER` por gesto (no una por fila), sin `entityId` a propósito: lo que cambió es la
    lista, y pasar el id del padre haría que el push a Notion apuntara a la entidad equivocada.
  - **Fuera a propósito:** las tareas de un proyecto y la vista global de tareas (se ordenan por vencimiento, que es
    lo que responde a «¿qué hago ahora?»), la lista global de objetivos (`sort_order` es una posición *dentro de un
    área*: usarla ahí interleavaría áreas) y el resto de listas, cuyo orden es un criterio y no una decisión.
  - De paso, la sección de objetivos de un área pasó de un `<ul>` a `RecordTable` (heredando filtro y estado vacío)
    y se llevó al diccionario el literal «Objetivos» que tenía en duro.
- **Ver archivados / restaurar** ✅ HECHO: página central **Ajustes › Archivados** (`/settings/archived`) que agrupa lo
  archivado por entidad y permite **restaurar en lote** (`restoreRecords` + `POST /api/v1/restore`, pone `archived_at =
  null`). `DataTable` admite modo `restore`. Se optó por una vista central (una query genérica `listArchived`) en vez de
  un toggle por lista (habría requerido parametrizar ~15 queries).

### E-13 · Sistema de tema: tokens semánticos + primitivas 🟢 hecho (queda opcional)
Se centralizó el tema: tokens semánticos en `globals.css` + primitivas `Button`/`Input`/`Card`/`TextLink` + refactor de
`status-tone`/`health-badge`/`source-badge`. **Migración del color inline COMPLETA**: todo el `neutral-*`/`dark:` y los
rojos/ámbar sueltos de páginas y componentes pasaron a tokens (de ~592 usos crudos a 0, salvo el bloque de código de
markdown y los overlays `bg-black/*`). Luz idéntica; oscuro unificado. Guía y estado en **`docs/DESIGN_TOKENS.md`**.
**Opcional pendiente:** adoptar `<Card>` donde aún hay `rounded border border-line` a mano (cosmético). Selector de
tema claro/oscuro: ✅ hecho (está en el menú de usuario). Tipografía por `next/font`: ✅ hecha (Inter auto-hospedada).
**Añadido (2026-09-01):** tokens `--ring` (foco de teclado) y `--row-selected` (fila seleccionada) → los últimos 4
colores crudos (`accent-neutral-*`, `bg-blue-50/60`) desaparecen; 0 colores crudos fuera de `markdown`/overlays.

### E-14 · Rendimiento: consultas por página e índices ⏸ EN ESPERA DE SERVIDOR — instrumentación ✅ hecha (2026-09-02), falta MEDIR

- **⚑ 2026-12-27:** el servidor casero se apagó (2026-12-26) y hoy CT corre sólo en el Mac, donde una página tarda
  12–27 ms. La medición queda para el **próximo servidor** (posible VPS); si el owner nota lentitud en local, se mide
  allí con el mismo script. Lo de abajo que dice «vibox» es el servidor de entonces.
- **Origen:** al retirar el esqueleto de carga (sesión 26) el owner dijo que las páginas tardan **varios segundos**
  en la **Raspberry Pi**. Eso es más de lo que debería tardar aunque el hardware sea modesto, así que **hay que
  medirlo**, no suponerlo. Ojo: el esqueleto no era la causa, sólo lo hizo visible.
- **⚑ Ojo al cambiar de máquina (2026-09-24):** CT ya no corre en la Pi, corre en **vibox (Fedora)**. La medición
  original nunca se hizo, así que **el síntoma está sin confirmar en el hardware actual**: puede haber desaparecido
  con la máquina. Lo primero es medir en vibox y decidir si este ítem sigue existiendo.
- **Lo que ya se sabe (recogido el 2026-09-01, sin optimizar nada todavía):**
  - Las **47 páginas** de `(app)` son `force-dynamic` ⇒ cada navegación es un render en servidor con sus consultas.
    No hay ni una estática ni cacheada.
  - Sólo **18 de 47** agrupan sus consultas en `Promise.all`; las demás las encadenan con `await` secuenciales, así
    que suman latencias de ida y vuelta en vez de solaparlas. Las más cargadas: ficha de proyecto (~20 llamadas),
    Conocimiento (~19), ficha de cliente (~14), Estado del sistema (~12).
  - **Índices:** el inventario NO muestra un agujero evidente. `change_events` y `deliverables` no tienen índice que
    empiece por `organization_id`, pero se consultan por `(entity_type, entity_id)` y por `project_id`
    respectivamente, y ambos existen; `jobs`/`outbox_events` van por `(status, available_at)`, que es como los lee el
    worker. Es decir: **no dar por hecho que el problema son los índices** hasta medir.
  - `change_events` es **append-only y no rota nunca** (a diferencia de `jobs`/`outbox_events`, F-24). Con el tiempo
    es la candidata a crecer sin freno; el bloque «Historial» del panel la consulta en cada apertura.
  - **Añadido en la sesión 27 (ver F-28):** ninguna consulta de lista lleva `LIMIT`, y además `listProjects`
    (`projects/queries.ts:88`) carga en memoria **todos los clientes y todos los contactos** de la organización en
    cada petición sólo para resolver dos nombres para mostrar (debería ser un `leftJoin`). Mismo patrón en el resto
    de listas. Hoy no se nota con datos de un usuario, pero es techo cero: cuando se note, se notará de golpe.
- **✅ Paso 1 HECHO (2026-09-02) — ya hay con qué medir.** No existía **ninguna** instrumentación en el proyecto,
  así que «medir primero» no se podía ni intentar. Ahora:
  - `packages/db/src/instrument.ts` mide **toda** consulta (web y worker) envolviendo `unsafe()` del cliente de
    postgres.js, que es por donde Drizzle ejecuta todo. Mide de **emisión a resultado**, con la espera por una
    conexión libre del pool dentro — a propósito: si el pool se queda corto, se ve aquí en vez de quedar invisible.
  - **`Server-Timing`** en todas las rutas `/api/v1/*` (`db;dur` + `total;dur`), visible en la pestaña Red del
    navegador sin instalar nada.
  - **Aviso de consulta lenta** en el log por encima de `DB_SLOW_QUERY_MS` (200 ms por defecto), y
    `DB_LOG_QUERIES=true` para registrar todas en una sesión de diagnóstico.
  - **`scripts/measure-perf.sh`**: se corre **en el servidor** (hoy no hay ninguno), inicia sesión y saca una tabla de tiempo de pared por
    página (fría / mejor / media) más el reparto `db`/`total` de las rutas de API. Cómo interpretarlo, en
    `DEPLOYMENT.md § Medir el rendimiento`.
- **⚑ Dato que cambia la hipótesis de este ítem.** Medido en el portátil con el build standalone y la app
  caliente: **12–27 ms por página**. El código no hace nada patológico, así que **contar consultas e índices
  probablemente NO es la causa** de los «varios segundos» de la Pi. Sí salieron dos números altos que conviene
  mirar cuando toque optimizar: `/api/v1/context/home` hace **28 consultas** y la búsqueda global **18** (una por
  entidad). La sospecha principal de entonces era **presión de memoria / swap contra la tarjeta SD** de la Pi —
  enlazaba con **F-31**—, y es justo lo que la mudanza a vibox puede haberse llevado por delante.
- **Qué queda (en este orden):**
  1. **Correr `measure-perf.sh` en el próximo servidor** y mirar `free -h` / `docker stats` a la vez. Sin ese dato, cualquier
     optimización es a ciegas — y puede que no haya nada que optimizar.
  2. Con el dato, atacar lo que salga: paralelizar los `await` encadenados de las páginas gordas, `EXPLAIN ANALYZE`
     de las consultas lentas, e índices sólo donde el plan los pida.
  3. Revisar si algo se puede sacar de `force-dynamic` (o cachear por poco tiempo) sin romper el aislamiento por
     organización.
  4. Decidir qué hacer con `change_events` a largo plazo (¿rotación como en F-24, o retención propia?).
- **Contexto que importa:** el owner **descartó** los esqueletos de carga (ver `AUDIT_UIUX_2026-08-30.md`), así que el
  arreglo tiene que ser rendimiento de verdad, no maquillaje mientras se espera.

---

## Cómo se mantiene este documento
Cada milestone añade aquí lo que encuentre (misma tabla: hallado en / MVP actual / para implementarlo).
El detalle cronológico está en [`BUILD_LOG.md`](./BUILD_LOG.md); las decisiones firmes en
[`DECISIONS_FROZEN.md`](./DECISIONS_FROZEN.md) y los ADRs.

---

## Hallazgos durante Fase 1/2 (a tener en cuenta / mejoras futuras)

### F-1 · "Open in CRM" — URL del registro externo 🟢 hecho (Bloque 2 · Fase 0A)
- ✅ Los `sync-*` ahora guardan `metadata.url` en `external_identities` (refrescada en `upsertIdentity` on-conflict). Para
  Twenty se deriva el deep-link de un **`TWENTY_CRM_URL`** (URL del navegador/Tailscale) → `.../objects/<plural>/<id>`; sin él,
  `metadata.url` queda null (el detalle ya lo maneja). Para Notion/GitHub/Drive se guarda la URL del propio registro.
- ✅ **Verificado al conectar Twenty:** el formato real es `/object/<singular>/<id>` (el de lista daba 404); corregido y
  re-sincronizado — ver **F-14**.

### F-10 · Salud de integración ahora se actualiza 🟢 hecho (Bloque 2 · Fase 0A)
- ✅ El worker envuelve cada sync (`withIntegrationHealth`): al terminar marca `ACTIVE`, si falla `ERROR`, y setea
  `lastHealthCheckAt` (antes `setIntegrationHealth` era código muerto → la página mostraba siempre "sin check").

### F-2 · SourceBadge en Contacts y Opportunities 🟢 hecho (Bloque 2 · Fase 0B)
- ✅ Listas de Contacts (columna Fuente) y Opportunities (badge por tarjeta) y sus detalles (badge en cabecera + fila "Fuente de
  verdad" + "Open in CRM" cuando hay identidad Twenty), reusando `listIdentitiesByInternalType` / `getIdentityForInternal`.

### F-11 · `created_by_user_id = ctx.userId` rompía en sync (SYSTEM) 🔴 hecho (Bloque 2 · Fase 0B)
- **Bug latente:** `createKnowledgeItem`/`promoteInbox` ponían `created_by_user_id: ctx.userId`; el worker corre los syncs con
  `ctx.userId='system'` (no es UUID) → el INSERT en la columna uuid habría **roto el sync de Notion** en producción (los tests
  usaban un UUID real y no lo detectaban).
- ✅ **Fix:** helper `creatorId(ctx)` → null si `ctx.userId` no es UUID. Regresión cubierta en `notion-sync.test.ts` (sync como
  SYSTEM crea items con `created_by_user_id` null + audit `actorType=SYSTEM`).

### F-3 · Documents: lista + detalle (solo lectura) 🟢 hecho (Fase 4)
- ✅ `/knowledge/documents` (lista con SourceBadge + "Abrir en Drive") y `/knowledge/documents/[id]` (detalle **solo lectura**
  que redirige al archivo real en su origen; CT no exporta ni guarda el contenido). Card en la overview de Knowledge.

### F-21 · Drive: auth por cuenta de servicio + scoping por carpeta 🟢 PROBADO EN VIVO (Fase 4)
- ✅ `makeGoogleTokenProvider` (JWT-bearer de service account, cachea el token; test unitario RS256); `HttpDriveDataSource` con
  `getToken` + `folderId` (scoping E-4) + paginación; worker arma el proveedor desde `GOOGLE_SA_KEY_B64` y lee `folderId` de
  `integrations.configuration`. **Verificado en vivo:** token OK, carpeta compartida con la SA → 1 archivo → `documents`
  (provider GDRIVE + enlace), job COMPLETED, GDRIVE ACTIVE, re-sync idempotente.
- **Gotcha de setup (para futuros secretos):** el `.env` del owner tenía la línea **duplicada**
  (`GOOGLE_SA_KEY_B64=GOOGLE_SA_KEY_B64=<b64>`) por copiar a mano → JSON inválido. Validar siempre el base64 decodifica a JSON
  antes del sync.

### F-4 · `updateX` (edición inline) no emitía change_events por campo ✅ RESUELTO (2026-09-01)
- **Estado original:** las ediciones registraban `audit_log` (UPDATE) pero no el diff; sólo status/stage emitían eventos.
- **Resuelto:** helper `recordFieldChanges(before, changed)` en `audit/index.ts` — compara lo que el UPDATE va a escribir
  con la fila previa y emite **un** `change_event` `FIELDS` con **sólo los campos que cambian**; si no cambia nada, no
  escribe (el panel autoguarda por campo y llenar la tabla de eventos vacíos la haría inútil). Cableado en los `update*`
  de project, task, deliverable, client, contact, opportunity, strategic_area, goal, capability, service,
  knowledge_item, decision, asset, resource, learning_item, portfolio_item y knowledge_inbox.
- **Superficie:** `listEntityChanges` + `GET /api/v1/history` + bloque **«Historial»** plegable al pie del panel lateral
  (carga bajo demanda y traduce el nombre técnico del campo a su etiqueta del formulario).

### F-5 · `source_type` es varchar libre (sin enum) 🟢 nota
- `knowledge_items/inbox.source_type` no tiene enum. `SourceBadge` mapea etiquetas conocidas (MANUAL/NOTION/GITHUB/GDRIVE/TWENTY)
  y cae al literal crudo para desconocidos. Si se estandariza el conjunto, crear un enum en `@ct/domain`.

### F-6 · Edición de relaciones por nombre 🟢 hecho (Fase 5)
- ✅ `InlineEditSection` ahora acepta opciones etiquetadas `{ value, label }` (además de `string[]`), lo que permite selects
  **nombre→id**. Aplicado a: **Goal→Área**, **Contact→Cliente**, **Opportunity→Cliente/Contacto** (los commands ya validaban
  pertenencia a la org). El patrón queda disponible para cualquier relación futura (p. ej. Task→Proyecto, F-8).

### F-7 · `organizations` no tenía columnas de ajustes → migración aditiva en Fase 3 🟢 resuelto
- El modelo físico congelado no incluía timezone ni defaults. Fase 3 añade `settings jsonb` (migración **0003**, aditiva, no rompe
  nada) para guardar `{ timezone, defaultCurrency }`. Timezone se usará en Fase 4 (Today's Work) para ordenar/mostrar fechas.

### F-8 · Tarea↔proyecto es opcional (project_id nullable) ✅ RESUELTO (2026-09-01)
- **Estado:** `tasks.project_id` existe pero es **opcional**; una tarea puede no tener proyecto. En la vista global `/tasks`
  se muestra "Sin proyecto" cuando falta. La creación hoy es siempre contextual (dentro de un proyecto), así que en la práctica
  las tareas creadas por UI sí tienen proyecto; pero el modelo permite huérfanas (p. ej. vía API).
- **Resuelto (2026-09-01):** (a) HECHO — el campo **Proyecto** del panel de tarea es seleccionable: al crear desde la
  vista global `/tasks` se elige proyecto (ya no nace huérfana) y en edición se puede reasignar (el comando aplica la
  exclusión proyecto/oportunidad/personal). Sigue oculto cuando es heredado (subtarea o tarea de preventa).
  (b) **NO se hace** (decisión del owner): obligar `project_id` rompería las tareas personales y las de oportunidad,
  que existen por diseño.

### F-9 · Barrido de retención sin scheduler formal 🟢 nota
- El borrado automático de tareas completadas lo ejecuta el **worker** en su tick (~cada hora, guardado por timestamp en
  memoria), no un scheduler real (E-8 sigue diferido). Es suficiente para retención; si se añade el scheduler, mover allí.
- La purga **no borra tareas que sean padre** de otra (evita romper la self-FK `parent_task_id`); esas se conservan y se
  informa en el resultado (`skippedParents`).

### F-12 · Twenty `domainName` sin esquema rompía `createClient` 🔴 hecho (Bloque 2 · Fase 1, bug real)
- **Detectado en el primer pull real:** Twenty guarda el dominio como `"alondrama.com"` (sin `http(s)://`); `createClientSchema.websiteUrl`
  exige `url()` → el sync fallaba y la integración quedaba `ERROR` (la salud sí se marcó, verificando 0A-2).
- ✅ **Fix:** helper `toUrl()` en `twenty/mapper.ts` normaliza a URL absoluta (o `undefined` si no es parseable). Test de regresión.

### F-13 · Resiliencia por-registro en los syncs 🟢 hecho (Bloque 2 · Fase 1B)
- ✅ Los 4 syncs envuelven cada registro en try/catch: un registro inválido **no aborta el pull**; se acumula en `summary.skipped`
  (`{ entity, externalId, error }`) y el worker lo loguea. Helper común en `integrations/sync-common.ts`. Test de regresión en
  `twenty-sync.test.ts` (industry demasiado largo → sólo ese se salta).

### F-14 · Formato de URL de "Open in CRM" 🟢 corregido (Bloque 2 · Fase 1A)
- El deep-link era `/objects/<plural>/<id>` (lista) → **404**. Corregido a la ruta de detalle de Twenty
  `${TWENTY_CRM_URL}/object/<singular>/<id>` (company/person/opportunity). Re-sync actualizó los `metadata.url` existentes.

### F-16 · Gestión real de errores por-registro (superficie + persistencia) ✅ RESUELTO (2026-09-01)
- **Estado hoy:** la resiliencia por-registro (F-13) **genera** la info (`summary.skipped` = `{entity, externalId, error}`) y **no
  aborta** el sync; hoy sólo se puede consultar por los **logs del worker**. Falta "verlo/gestionarlo cómodamente desde la app".
- **Para tenerlo completo (encaja en el módulo Automation):**
  1. **Persistir los skips** — guardar `summary.skipped` (y created/updated) en una tabla propia (p. ej. `sync_runs`) o en
     `jobs`/`change_events`, para tener **historial consultable** por integración.
  2. **Superficarlo en la UI** — en `/automation` o en el detalle de la integración: "última sync: N creados, M actualizados,
     K saltados" + la **lista de fallidos con su motivo**.
  3. **Salud más fina** — hoy la integración es `ACTIVE`/`ERROR` global; añadir un estado intermedio **"ACTIVE con advertencias"**
     cuando el sync termina bien pero con `skipped > 0`.
- **✅ Resuelto (2026-09-01), los tres puntos:** tabla **`sync_runs`** (migración 0015/m31) con una fila por ejecución
  (provider, jobType, creados/actualizados/borrados, `skipped_count`, el detalle de los saltados en jsonb —recortado a
  50— y el error si falló el sync entero); estado `COMPLETED` · `COMPLETED_WITH_WARNINGS` · `FAILED`. `toSyncOutcome`
  normaliza el summary de cualquier sync. En **/automation/integraciones**: "última sync: N creados · M actualizados",
  chip ámbar con los saltados y «Ver detalle» con el motivo de cada uno, más el badge **«Con advertencias»** junto al
  estado (sin inventar un estado nuevo en el CHECK de `integrations`). Retención: barrido diario que conserva los 50
  runs más recientes por proveedor.

### F-15 · compose.yml local ahora carga `apps/control-tower/.env` (opcional) 🟢
- El `compose.yml` self-contained no inyectaba los secretos de integración al worker. Añadido `env_file: [{ path: ./.env,
  required: false }]` (no rompe si no existe). `environment` sigue ganando (DATABASE_URL → servicio `db`).

### F-17 · GitHub: sin paginación (tope 100 repos) + scoping por `GITHUB_OWNER` ✅ RESUELTO (2026-08-31)
- **Era:** el cliente pedía `?per_page=100` **sin paginar** → con >100 repos sólo traía los primeros 100.
- **Resuelto:** `git/client.ts` sigue el header `Link: rel="next"` hasta agotar las páginas (helper `nextLink`), con test
  unitario. Twenty pagina por cursor y Notion respeta `Retry-After` (misma tanda). Scoping: `GITHUB_OWNER` acota a un
  usuario/org (`/users/<owner>/repos`); sin él usa `/user/repos`.

### F-18 · Tareas con doble origen: CT-propias + importadas de Twenty ✅ CERRADO (código hecho) · ❌ la verificación en vivo se descarta (2026-09-26)
- **Contexto:** Twenty tiene su propio objeto **Task** (relacionado con records/oportunidades) — es la única de las apps
  conectadas con ese objeto. Las tareas de CT deben poder **coexistir**: unas creadas en CT (propiedad de CT) y otras
  importadas de Twenty (marcadas como origen Twenty), **todas juntas en la misma sección** `/tasks` para una visión
  completa, y **creables en ambos sitios sin conflictos** (cada tarea tiene un único dueño = su origen → sin peleas de
  campo).
- **Estado al anotarlo:** el sync de Twenty (`sync-twenty.ts`) traía company/person/opportunity, **NO** tasks. Todas
  las tareas de CT eran CT-propias.
- **Lo que hacía falta (ya hecho en el Bloque 2):**
  1. Añadir **Task** al pull de Twenty (`twenty/client.ts` + `mapper` + `sync-twenty.ts`): task de Twenty → `tasks` de CT,
     con identidad en `external_identities` (provider=TWENTY, internalType='task') → así el origen se sabe sin columna
     nueva (mismo patrón que el SourceBadge de clients/contacts).
  2. Mapear las **relaciones** de la task de Twenty (targets: company/person/opportunity) → `client_id`/`opportunity_id`
     de CT (verificar; Twenty no tiene "project" nativo salvo objeto custom).
  3. En `/tasks`, mostrar el **badge de fuente** (CT vs Twenty) reusando `listIdentitiesByInternalType(ctx,'task')`.
  4. (Opcional, E-1) **push** de tareas CT→Twenty si se quiere crear en CT y que aparezca en Twenty; si no, cada una vive
     en su origen y solo se **leen** juntas.
- **Notion:** ninguna tarea se refleja a Notion por ahora (ver §4.8 del contrato).
- ✅ **Hecho (Bloque 2):** pull de Twenty **tasks** → `tasks` de CT (identidad TWENTY/task; sin proyecto), badge de
  fuente CT/Twenty en la vista global `/tasks`.
- ❌ **Verificación en vivo descartada (2026-09-26, decisión del owner): no se van a crear tareas en Twenty.** Las
  tareas viven en CT. No hay nada que verificar porque el origen nunca tendrá tareas que traer. **El código del pull
  se queda** (`mapTask` + la rama de tasks de `sync-twenty.ts`): es inerte —un pull sin tareas no crea nada y la
  reconciliación de M40 no archiva con pull vacío— y si algún día se quisiera usar, ya está construido y probado por
  unit/integración. Cae con ello el **push** del punto 4 y el write-back de tareas (ver E-1).

### F-25 · La purga de archivados dejaba fuera media aplicación, y en silencio 🔴 RESUELTO (2026-09-01, bug real)
- **Aviso del owner (2026-09-01):** «controla que los botones de purga están funcionando bien y no tienen errores,
  porque ahorita activé uno y dio error de servidor».
- **Reproducido** con un grafo completo de una fila por entidad archivable contra Postgres real: de 19 entidades
  archivadas y vencidas, `purgeArchivedRecords` borraba **14** y devolvía `skipped: 2` sin decir qué ni por qué.
- **Tres defectos encadenados:**
  1. `payment` y `review_item` estaban en `ARCHIVABLE` pero **no en `PURGE_ORDER`** → se podían archivar y no se
     purgaban nunca. Ni error ni aviso.
  2. El orden hijo→padre estaba **mal**: `document` y `review_item` iban después de sus padres, así que la FK
     bloqueaba `project`, `client` y `knowledge_item` **en todos los barridos**, no sólo en uno. El comentario decía
     «se reintenta en el siguiente barrido», pero el bloqueo era estructural: no se resolvía nunca.
  3. No se borraban las **hijas no archivables** que cuelgan del registro (`project_phases` —con
     `projects.current_phase_id` apuntándolas—, `project_assets`, `service_capabilities`), así que un proyecto o un
     servicio archivado era imborrable por definición.
- **Arreglado:** orden rehecho desde las FKs reales (`pg_constraint`), `deleteDependents` para las hijas, y **varias
  pasadas** para las auto-referencias (subtarea→tarea, decisión superseded, objetivo padre), parando en cuanto una
  pasada no avanza. Resultado: 19/19, `blocked: {}`.
- **Y que se note:** lo que un registro **vivo** aún referencia se sigue conservando a propósito, pero ahora se
  devuelve en `blocked` por entidad, se dice en el botón y se escribe con `logger.warn` + el error real. El
  `catch {}` mudo era lo que hacía el problema invisible.
- **Blindaje del resto:** `purgeCompletedTasks` protege cada borrado por separado (un fallo en una tarea ya no tumba
  el barrido entero con un «Error interno»), `purgeReviewedItems` deja rastro en `audit_logs` y
  `updateReviewItemStatus` pasa por `mapDbError`.
- **Faltaba además el botón** de «Purgar ahora» en la política de «Por revisar» → añadido con su ruta
  `POST /api/v1/maintenance/purge-reviewed`.
- **Regresión:** `packages/application/src/maintenance/archive.test.ts` obliga a que toda entidad archivable tenga su
  sitio en el orden de purga; `tests/integration/retention.test.ts` cubre los cuatro casos contra Postgres real.
- **Nota honesta:** el **error de servidor** concreto que vio el owner **no se ha reproducido**. Ninguno de los dos
  botones lanza excepción ni con el grafo completo ni con FKs bloqueadas. Si vuelve a aparecer, ahora el log del
  servidor dirá exactamente qué registro y qué error.

### F-24 · Rotación del histórico de procesos (el log ya no crece sin límite) ✅ RESUELTO (2026-09-01)
- **Punto de partida:** ni `jobs` ni `outbox_events` se purgaban nunca. Eso permitía descargar el histórico completo,
  pero a la larga crece sin freno.
- **Decisión del owner (2026-09-01):** rotar como un log — **por tamaño** (al superar N procesos terminados se cierra
  un lote y el activo vuelve a empezar) y guardando los lotes **en la propia base de datos, comprimidos**, para que el
  `pg_dump` de `backup.sh` los respalde sin gestionar ficheros ni permisos en la Pi.
- **Implementado:** tabla `job_log_archives` (migración 0016/m32) con `seq` incremental por organización, rango de
  fechas, nº de filas, tamaño y el **CSV en gzip**. `rotateJobLog` archiva **sólo lo TERMINADO**
  (COMPLETED/FAILED/CANCELLED) — un job PENDING/PROCESSING es trabajo vivo del worker y nunca se toca — y borra esas
  filas de `jobs`. Umbral `JOB_LOG_ROTATE_ROWS` = 5.000, en el barrido diario del worker.
- **UI:** en Estado del sistema, «Descargar CSV» baja el log **activo** y, cuando existe algún lote, aparece
  **«Archivos de log anteriores»** con su rango, nº de procesos y tamaño, cada uno descargable (se descomprime al vuelo).
- **Aparte, log de Docker:** el compose **no configuraba `logging`**, así que el json-file de web/worker/db crecía sin
  límite en la Pi. Ahora los tres llevan `max-size: 10m` + `max-file: 3` (30 MB máximo por servicio).
- **`outbox_events` rota igual (2026-09-01):** misma mecánica con sus estados terminales, `PROCESSED` y `FAILED`
  (PENDING/PROCESSING = envío vivo, nunca se archiva). Los dos logs comparten **una sola tabla** `log_archives` con un
  discriminador `kind` (JOBS/OUTBOX) y numeración de lote independiente por tipo: una tabla, un endpoint de descarga y
  una sección de UI en vez de duplicarlo todo. Migración 0017/m33 (renombra la tabla del lote anterior conservando su
  contenido).

### F-23 · Resumen vacío en conocimientos procesados · la bandeja NO conserva las capturas ✅ CERRADO (2026-09-01)
- **Aviso del owner:** «los knowledge items que procesé tienen el Resumen vacío».
- **Verificado:** el flujo actual **sí** copia el texto capturado al Resumen (`promoteInboxToItem`:
  `summary = data.summary ?? inbox.rawContent`), en la misma transacción del promote. Dos tests de integración lo fijan
  (captura → promover, y captura → editar la descripción en el panel → promover). Ese comportamiento entró el
  **2026-08-17** (`c1a3185`): lo promovido ANTES quedó con el resumen vacío y no se rellena solo → esos elementos se
  arreglan a mano (el campo Resumen es editable en el panel).
- **⚑ DECISIÓN DEL OWNER (2026-09-01): la purga inmediata de la bandeja es INTENCIONADA. NO se le pone retención.**
  Al procesar una captura, su texto pasa a la biblioteca; conservar además la captura sería una **segunda copia de la
  misma información** y llenaría la bandeja. Las descartadas tampoco se guardan.
  Se llegó a implementar una retención configurable (`settings.inboxRetentionDays`) creyendo que la purga sin ventana
  era un descuido: **se revirtió entera** al aclararlo el owner. El comando lleva el comentario correspondiente para que
  no se vuelva a "arreglar".

### F-22 · El pull de Twenty revertía en silencio un cambio local cuyo write-back había fallado 🔴 RESUELTO (2026-09-01, bug real)
- **Síntoma (owner):** «cambio el estado de una oportunidad en CT y me lo sigue reportando con el estado anterior hasta
  que lo cambio también en Twenty» (dos veces).
- **Causa:** el cambio SÍ se propaga —`changeOpportunityStage` → `recordAudit` → outbox `twenty.push` → `PATCH
  /rest/opportunities/{id}` con `stage`— pero si ese PATCH falla (p. ej. Twenty rechaza el valor: ya pasó con
  CLOSED/CANCELLED antes de que el owner los añadiera allí), **el evento moría en `FAILED` sin ninguna señal en la app**
  y el siguiente pull reescribía la fila con el valor viejo de Twenty. El usuario veía "no se ha guardado".
- **Resuelto, en dos frentes:**
  1. **El pull ya no pisa un cambio local en vuelo:** `syncTwenty` consulta los `twenty.push` en estado
     PENDING/PROCESSING/**FAILED** (`pendingPushTargets`) y **salta** esos client/contact/opportunity, contándolos en
     `summary.skipped` con el motivo (visible en el historial de syncs, F-16). Las **tasks no llevan el guard**: su push
     sólo empuja `dueDate`, campo que el pull nunca reescribe (propiedad por campo), así que no hay conflicto.
  2. **El fallo es visible y reintentable:** `listFailedOutbox` + sección **«Envíos fallidos a sistemas externos»** en
     Sistema › Estado del sistema, con el motivo, el registro afectado y un botón **Reintentar**
     (`POST /api/v1/outbox/failed/[id]/retry`). Antes sólo existía el contador "FAILED: N" sin el porqué.
- **Nota de propiedad:** Twenty sigue siendo el dueño del `stage`; lo que cambia es que **un cambio hecho en CT ya no se
  pierde**: o llega a Twenty, o se queda visible como envío fallido hasta que se resuelve.
- **Cerrar un fallido (2026-09-01):** un envío en `FAILED` **no está resuelto** — agotó sus 5 intentos y nadie lo
  reintenta solo. Dos salidas desde la app: **«Reintentar»** (re-encola y manda el valor que CT tiene AHORA, no el que
  falló) o **«Descartar»**, para cuando el dato ya se corrigió a mano en el sistema externo: pasa a `DISCARDED`
  (migración 0018/m34), deja de avisar y **deja de bloquear el pull** de ese registro, pero se conserva con su motivo.
  Antes sólo se podía reintentar, así que un fallo ya irrelevante se quedaba avisando para siempre y congelando esa
  entidad frente al origen.

### F-19 · Push a Notion en tiempo real (Outbox/E-1) 🟢 hecho (Fase 5) — PROBADO EN VIVO
- ✅ Al crear/actualizar una entidad reflejada en CT, `recordAudit` (sólo actor USER, no el sync SYSTEM → sin bucles) emite un
  evento outbox `notion.push`; el worker lo despacha → `runNotionEntityPush` empuja **esa** entidad a su DB de Notion (~2s).
  Cubre las 8 entidades reflejadas. Verificado en vivo (evento → worker → `res: updated`). El sync programado sigue como red de
  seguridad. **Nota:** algunos `updateXStatus` sin audit (p. ej. de service/KI) propagan por el sync programado, no al instante.
- Config: los `database_id` viven en `integrations.configuration.databases` (no secretos). En prod se setean una vez.

### F-20 · Notion: relaciones "solo en Notion" + Client de Projects diferido 🟢 nota (decisión del owner)
- **Decisión:** las relaciones entre DBs de Notion (KI→Area/Project/Client/Service/Capability, Goal→Area, Project→Service,
  Services↔Capabilities) se **gestionan en Notion a mano**; CT no las trae ni las empuja (el sync es de **campos escalares**).
- **Projects `Client`** (texto en Notion) queda sin rellenar por ahora (habría que resolver `client_id`→nombre). Mejora futura
  fácil (push-only del nombre del cliente).
- Si en el futuro se quisieran esas relaciones en CT, sería migración + 2ª pasada de sync que resuelve `notion_page_id`
  cruzados en el orden de §3 del contrato.

---

## G. Revisión de producto (2026-09-01, sesión 27)

> Origen: el owner pidió **evaluar la aplicación como producto en el estado actual** —calidad de código, UI/UX,
> seguridad (contexto: un usuario, red privada, sin exposición a internet) y qué le falta— explícitamente **sin
> guiarse por lo ya anotado**. Lo que sigue es sólo lo que resultó **nuevo** tras cotejarlo con este registro, con
> `AUDIT_2026-08-30.md`, `AUDIT_UIUX_2026-08-30.md` y `SECURITY_CHECKLIST.md`. Verificado en ejecución:
> `typecheck` ✓ · `lint` ✓ · **76 unit + 157 integración en verde** · 0 `any` / 0 `@ts-ignore` / 0 `eslint-disable`
> en 26.700 líneas propias.
>
> **Dos cosas que la revisión dio por malas y NO lo son** (corregido tras comprobarlas contra el código):
> - **Responsive/móvil**: no era deuda, era **decisión de alcance del owner (2026-08-30)**. ✅ Se reabrió con el plan
>   UI/UX y se hizo el 2026-12-30 (fase 11: menú superpuesto y barra inferior por debajo de 1024 px).
> - **Atajo ⌘K**: **ya existe** (`global-search.tsx:33`, ⌘/Ctrl+K con `preventDefault`). No hay nada que hacer.

### F-26 · No existen pantallas propias de error ni de 404 ✅ RESUELTO (2026-09-01)
- **Hallado en:** sesión 27 (revisión de producto).
- **Qué pasa:** no hay **ni un** `error.tsx`, `not-found.tsx` ni `global-error.tsx` en toda la app. Doce fichas
  llaman correctamente a `notFound()` cuando el registro no existe (`projects/[id]`, `tasks/[id]`, `crm/*`,
  `business/*`…), pero al no haber página propia el usuario recibe **el 404 por defecto de Next**: en inglés, sin
  barra lateral y sin forma de volver. Y si un Server Component lanza, en producción la pantalla dice
  *«Application error: a server-side exception has occurred»*.
- **Por qué importa:** es el único punto donde la app se rompe visiblemente delante del usuario, y ocurre
  justo cuando más necesita orientación. Toda la disciplina de i18n y de tokens se evapora ahí.
- **Resuelto (2026-09-01)** con **cuatro** pantallas sobre una primitiva común, `components/ui/message-screen.tsx`
  (misma forma para las cuatro, para que un fallo no parezca de otra aplicación; filete superior en rojo sólo
  cuando es error, para no confundirlo con un 404):
  - `app/(app)/not-found.tsx` — el `notFound()` de las 12 fichas. Lleva **dos salidas**: «Ir al inicio» y
    **«Ver archivados»**, porque la causa más probable de llegar ahí desde un enlace que antes funcionaba es que
    el registro se archivó.
  - `app/not-found.tsx` — URL que no casa con ninguna ruta (fuera del grupo, sin sección donde situarla).
  - `app/(app)/error.tsx` — Server Component que lanza. Con `reset()` para reintentar el segmento sin recargar, y
    mostrando el `digest`: en producción Next oculta el mensaje real y ese hash es lo ÚNICO que permite cruzar
    «lo que vi» con el fallo en `docker logs`.
  - `app/global-error.tsx` — falla el layout raíz. Trae sus propios `<html>/<body>` y su CSS porque nada del layout
    está disponible; única acción posible: recargar.
- **Lo que NO se pudo hacer, y por qué (comprobado, no supuesto):** el 404 de las fichas **se pinta sin la barra
  lateral**. Next no aplica el layout del grupo `(app)` a un `not-found.tsx` aunque el fichero viva dentro. Se
  intentó montar el `AppShell` a mano leyendo la sesión, pero dentro de ese boundary `getCurrentContext()`
  devuelve null (Next no expone las cookies ahí) — quedaba igual y con una consulta de más, así que se retiró.
  Por eso la pantalla lleva sus propias salidas: con ellas el usuario no se queda atrapado.
- **Verificado en vivo** contra el build standalone: ficha inexistente → **404** con «Esta página no existe» en
  español; URL inexistente → **404**; lista real → 200; **cero** rastro del «This page could not be found» de Next.
- Textos nuevos en `lib/i18n/es.ts` bajo `error.*` (claves semánticas, no auto-extraídas — ver F-30).

### F-27 · El limpiador del rate limiter existe y no lo llama nadie ✅ RESUELTO (2026-09-02)
- **Hallado en:** sesión 27.
- **Qué pasa:** `sweepRateLimiter()` (`apps/web/lib/rate-limit.ts:33`) está escrito, exportado y documentado como
  «limpieza perezosa para evitar crecimiento ilimitado del Map»… y **no se invoca desde ningún sitio** (grep: sólo
  su definición). El `Map` de cubetas no se vacía nunca.
- **Lo que lo agrava:** el webhook del inbox usa como clave `inbox:${channelId}`
  (`app/api/v1/inbox/webhook/[channelId]/route.ts:25`) y ese `channelId` **lo elige quien llama**, sin autenticar
  todavía. Cualquiera con acceso a la red puede crear entradas nuevas sin límite. En un servidor con memoria contada,
  importa; el resto de claves (`api:<ip>`) sí son de cardinalidad acotada.
- **Resuelto (2026-09-02):**
  - **Barrido amortizado dentro de `rateLimit()`**: una de cada 500 llamadas limpia las cubetas caducadas. Se
    eligió esto y no un `setInterval` justamente por el fallo original — un barrido que hay que acordarse de
    arrancar es un barrido que no se arranca. Así no hay temporizador vivo y funciona tras cualquier reinicio.
  - **`channelId` validado como UUID antes de tocar el limitador** (`parseId`), con lo que la cardinalidad de la
    clave queda acotada a canales que pueden existir. Un `channelId` libre daba **400** sin crear cubeta.
  - Tests en `apps/web/lib/rate-limit.test.ts`: que el barrido elimina lo caducado **y conserva lo vivo** (un
    barrido demasiado agresivo sería peor que la fuga), y que el limitador sigue limitando.
- **Verificado en vivo:** `POST /api/v1/inbox/webhook/basura` → **400**.

### F-28 · Ninguna lista tiene límite, ordenación ni filtro ✅ RESUELTO (2026-09-02)

> **⚑ Addendum (2026-09-27) — el techo, terminado.** El repaso de estados encontró que el mecanismo estaba puesto
> (`LIST_LIMIT` + `rowCap` + el aviso `truncatedAt` en la tabla) pero **sólo 8 vistas lo pasaban**: 23 consultas `list*`
> no aceptaban tope siquiera, así que no había forma de ponérselo. Ahora lo reciben —y lo pasan sus páginas— las de
> **proyectos, oportunidades (activas y archivadas), objetivos, áreas, capacidades, servicios y la bandeja**;
> «Archivados» lleva el suyo **por grupo** dentro de la consulta (son 19 en paralelo y no hay una página que pueda
> pasarlo). Lo que sigue sin tope está **listado con su motivo** en `list-limit.test.ts`, que es la guarda nueva: o es
> una consulta de **apoyo** (identidades, sectores: un tope ahí no recorta una pantalla, la **rompe**), o está acotada
> por su **padre** (las tareas de un proyecto), o es **configuración** (cinco integraciones), o la usa el **push a
> Notion**, donde recortar en silencio dejaría de sincronizar a partir de la fila N. Si aparece una `list*` nueva sin
> tope y sin motivo escrito, el test falla — que es justo el momento de decidir cuál de las dos cosas es.
- **Hallado en:** sesión 27. Complementa a **E-14** (rendimiento) por el lado del producto.
- **Qué pasa, en dos planos:**
  - **Sin techo:** ninguna consulta de lista lleva `LIMIT`. `listProjects`
    (`packages/application/src/projects/queries.ts:88`) carga todos los proyectos **y además todos los clientes y
    todos los contactos** de la organización en memoria en cada petición, sólo para resolver dos nombres para
    mostrar. El patrón se repite en el resto de listas.
  - **Sin manejo:** `DataTable` resuelve muy bien la selección y las acciones en lote, pero **no ordena por
    columna ni filtra**. Sólo 5 de 48 páginas tienen algún filtro, y siempre como pestañas de estado fijas.
- **Por qué importa:** hoy, con datos de un usuario, no se nota nada — el problema es que **no hay ningún techo**,
  así que el día que se note será de golpe. Y con 200 tareas la única forma de encontrar algo será ⌘K.
- **Resuelto (2026-09-02) sobre `RecordTable`**, que es exactamente por lo que F-29 se hizo antes: se implementó
  **una vez** y lo heredaron las 19 vistas.
  - **`Column.value`** (nuevo, opcional): el valor **plano** de la celda. Hacía falta porque `cell` devuelve un
    `ReactNode` que se prerenderiza en el servidor — el cliente recibe JSX ya pintado y no puede mirar dentro.
    Con `value`, el servidor manda también el dato en crudo. Sirve a la vez para **ordenar** y para **filtrar**.
  - **Ordenación por columna**: clic en la cabecera (asc → desc → sin orden), con `aria-sort` para que un lector
    de pantalla anuncie el estado. Las columnas sin `value` (acciones, controles) no son ordenables, que es lo
    correcto. Números como números y **fechas como instantes** (ordenar «10/03» y «9/03» por texto está mal).
  - **Filtro rápido** por texto sobre los valores planos de la fila.
  - Ambos **en cliente, a propósito**: no hay paginación, así que el servidor ya mandó todas las filas; hacerlo
    por URL costaría un viaje de ida y vuelta por clic, y en un servidor modesto eso se nota.
- **El `LIMIT` es opt-in, y esa decisión importa.** `LIST_LIMIT = 500` lo pasa **quien pinta la página**, nunca
  la consulta por su cuenta: `listReviewItems`, `listLearningItems` y `listAssets` **las usa también el push a
  Notion** (`notion-specs.ts`) para saber qué empujar, y un tope ciego ahí habría dejado de sincronizar en
  silencio a partir de la fila 500 — mucho peor que una lista larga. Cuando una lista alcanza el tope,
  `RecordTable` **lo dice en pantalla**: recortar sin avisar sería mentir sobre lo que hay.
- **Detalle de implementación:** `.limit(undefined)` omite la cláusula en runtime (comprobado con `toSQL()`) pero
  su tipo no lo admite, así que el helper `rowCap()` documenta el porqué en un solo sitio en vez de repartir
  `as` por las consultas.
- **Verificado en vivo** contra el build standalone, lista por lista: Tareas 20 columnas ordenables, Proyectos 6,
  Pagos 6, Contactos 5, Objetivos 5, Por revisar 5, Portafolio 4… y filtro en todas. *(Ojo al medir: una lista
  vacía no pinta tabla, así que sale 0 hasta que tiene una fila — comprobado creando un pago y un recurso.)*
- **Lo que NO incluye:** paginación real. Con un tope de 500 y el aviso en pantalla, paginar sería resolver un
  problema que hoy no existe; si algún día se alcanza el tope de verdad, ese es el momento.

### F-29 · Las 25 páginas de lista son la misma página copiada ✅ RESUELTO (2026-09-01)
- **Hallado en:** sesión 27. Ya estaba señalado de pasada en `AUDIT_2026-08-30.md` («duplicación de boilerplate
  lista/detalle», en la lista de pendientes de bajo impacto); aquí se concreta y **sube de prioridad**, porque es
  el bloqueo práctico de F-28.
- **Qué pasa:** cada lista repite literalmente el mismo esqueleto —migas de pan, título con contador, botón
  `NewRecordButton`, `EmptyState`, y el mismo mapeo `columns → rows` para alimentar `DataTable`—. Sólo cambian las
  columnas. Comparar `business/goals/page.tsx` con `knowledge/decisions/page.tsx`: son el mismo fichero.
- **Resuelto (2026-09-01)** con **tres** componentes en vez del `<ListPage>` monolítico que se había esbozado.
  Partirlo así fue deliberado: un solo componente no encajaba en las pestañas de Pagos/Revisión ni en las secciones
  de las fichas, y habría obligado a contorsionarlas.
  - **`components/ui/record-table.tsx`** — la pieza que faltaba entre `Column<T>` y `DataTable`. Hace el mapeo
    `columns→rows` (que existía porque `DataTable` es de cliente y no puede recibir funciones `cell`) y absorbe el
    `length === 0 ? <EmptyState/> : <DataTable/>`. **Era el trozo más copiado: 19 veces.** Ahora queda 1.
  - **`components/ui/list-page.tsx`** — migas de pan, título con contador, acción y fila de filtros. El contenido
    entra como `children`, así que la misma cáscara sirve para una tabla, para `Tabs` o para lo que venga.
  - **`components/ui/filter-tabs.tsx`** — las pestañas por enlace (`?tab=`, `?status=`, `?view=`), que estaban
    duplicadas literalmente en 4 vistas. De paso ganan `aria-current="page"`, que ninguna tenía.
- **Alcance real:** 19 vistas tocadas — 14 listas completas + las 4 fichas con secciones de tabla
  (`projects/[id]`, `crm/clients/[id]`, `crm/opportunities/[id]`, `tasks/[id]`) + `resources/resource-list.tsx`.
  **No queda ni un mapeo `columns.map(({ header, className }) => …)` fuera de `record-table.tsx`** (verificado con
  `grep`); el docstring de `DataTable`, que enseñaba a hacerlo a mano, ahora remite a `RecordTable`.
- **De paso** (estaba en el camino, no es scope creep): salieron al diccionario los literales de la cabecera de
  Tareas —contador y «zona horaria»— y el aviso de retención, y el breadcrumb de Contactos dejó de tener `CRM`
  a pelo. Cuenta contra **F-30**, que sigue abierto para el resto.
- **Lo que esto desbloquea:** **F-28** (ordenación, filtro y `LIMIT`) ya se puede hacer **en un sitio**. Ese era
  el motivo de hacer esto primero.
- **Verificado:** typecheck · lint · 76 unit · 157 integración · build · **59/59 journeys e2e**, y humo manual
  sobre las 19 rutas contrastando el número de filas renderizadas contra la BD (contactos 6+cabecera=7,
  objetivos 1+1=2, pagos 0 → estado vacío, Tareas conserva sus 4 tablas apiladas con `fixedLayout`).

### F-30 · i18n: claves auto-extraídas del castellano y literales sueltos ✅ RESUELTO (2026-09-26)
- **Hallado en:** sesión 27. Cierra el flanco que dejó **E-10** (i18n), que sí está hecho y bien: `t()` está tipado
  con `MessageKey`, así que una clave inexistente **no compila**, y un test comprueba que los diccionarios cuadran.
- **Lo que quedó mal, en dos frentes:**
  1. **61 claves** son el texto español convertido a camelCase y **cortado a lo bruto**:
     `knowledge.anadeRecursosReutilizablesConElBotonNuev` (truncada a mitad de palabra),
     `crm.creaElPrimeroConElBotonNuevo`. Y los espacios de nombres no corresponden: `crm.creada`,
     `crm.creado` y `crm.fuenteDeVerdad` se usan en **Negocio** (`business/goals/[id]`, `capabilities/[id]`,
     `strategic-areas/[id]`).
  2. **Literales que nunca llegaron al diccionario**: `Reemplaza a` / `Reemplazada por`
     (`knowledge/decisions/page.tsx:48,56`), el texto en español metido a mano en tres `confirm()`
     (`projects/forms.tsx:179`, `integrations/controls.tsx:119`, `knowledge/inbox-channels.tsx:97`) y
     `'El archivo debe ser una imagen.'` (`settings/profile-photo.tsx`, encontrado el 2026-09-26).
     ~~`Última sync`~~ ✅ ya está en el diccionario (`sync.ultimaSync`); el resto **sigue igual** (comprobado el
     2026-09-26: las claves truncadas de `crm.*`/`knowledge.*` siguen ahí y los tres `confirm()` también).
- **Por qué importa:** la promesa de E-10 era «copia `es.ts`, traduce los valores y no toques las claves». Con
  claves que son frases españolas truncadas, quien traduzca no sabrá a qué pantalla pertenece cada una. No rompe
  nada hoy; encarece el día que se añada idioma.
- **Qué haría falta:** renombrar esas 61 claves a algo semántico (`empty.goals.hint`) y en su namespace correcto, y
  mover los literales sueltos al diccionario. El renombrado es seguro: al estar tipado, cualquier olvido **falla en
  el typecheck**, no en producción.

**✅ RESUELTO (2026-09-26).** Cómo:

- **261 claves renombradas** (de 824) a `<area>.<cosa><Rol>` en inglés, describiendo **dónde** se usan y no qué dicen:
  `knowledge.anadeRecursosReutilizablesConElBotonNuev` → `knowledge.assetsEmptyHint`,
  `crm.creaElPrimeroConElBotonNuevo` → `common.createFirstHint`. Roles fijos: `Title` · `Empty`/`EmptyHint` ·
  `Label` · `Link` · `Hint` · `Confirm*`. La convención queda escrita en la cabecera de `es.ts`.
- **Namespaces corregidos.** Lo que se usaba en varias secciones sale de `crm.*`/`knowledge.*`: el bloque de
  contexto de las fichas pasa a **`meta.*`** (`meta.sourceOfTruth`, `meta.createdAt`, `meta.createdAtFem`,
  `meta.updatedAt`), las etiquetas y acciones compartidas a **`common.*`** y los filtros de lista a **`filter.*`**.
  **`ui.*` desaparece entero** (era un cajón de sastre de 60 claves): sus entradas se reparten por dominio
  (`automation.panel*`, `knowledge.channel*`, `projects.*`, `resources.*`, `settings.photo*`, `panel.*`, `login.*`).
- **Literales llevados al diccionario:** `Reemplaza a`/`Reemplazada por` y el «otra decisión» de la cadena de
  supersede · los **tres `confirm()`** (borrar fase, desconectar integración, eliminar canal) · las cuatro
  alertas de la foto de perfil · el estado y el «usado/sin usar» de los canales del Inbox · el `check:`/`sin check`
  de la salud de integración · los mensajes de ejecución del panel de automatización (`Hecho ✓ · N borrado(s)`…) ·
  el ámbito (`Por organización`/`Global`) y la clasificación (`Núcleo del motor`…) · las tres políticas de
  retención (`Borrar tras {n} días`) · los títulos de la insignia de procedencia (`source.native`,
  `source.syncedFrom`). Dos sitios que repetían a mano «Lo gestiona X; se edita en el origen» ahora **reusan**
  `panel.ownedByProvider`.
- **Guarda para que no vuelva a pasar:** `i18n.test.ts` falla si una clave nueva se nombra con la frase española
  (busca palabras funcionales del castellano como segmento camel, o nombres de más de 32 caracteres). De paso se
  completaron las familias de plural que el test no cubría (`table.filterMatches`, `tasks.countActive`,
  `tasks.countCompleted`) y se borró `ui.abrirEnElOrigen`, que no usaba nadie.
- **Lo que queda fuera a propósito:** los mensajes de **error de la API y del dominio**
  (`app/api/v1/**/route.ts`, `lib/api.ts`, `lib/auth.ts`, los `AppError` de `packages/*`) siguen siendo literales
  en español. No son texto de interfaz: viven fuera de `apps/web` en parte, y traerlos al diccionario del cliente
  exige un catálogo aparte compartido con los paquetes. Si algún día se añade idioma, ese es un ítem nuevo, no
  este. Tampoco se toca el `confirm()` nativo como control (eso es **P2 de la auditoría de UI/UX**, no F-30).
- Verificado: `pnpm -r typecheck` (el renombrado está protegido por el tipo `MessageKey`) · `pnpm lint` ·
  `pnpm test` (134, uno nuevo) · `pnpm build`.

### F-31 · Despliegue: la imagen del worker lleva el proyecto entero y no hay límites de recursos ⏸ EN ESPERA DE SERVIDOR — imagen ✅ · techo de memoria sin comprobar

- **⚑ 2026-12-27:** el servidor en el que había que comprobarlo (vibox) se apagó el 2026-12-26 y no vuelve. La
  comprobación (`grep memory /sys/fs/cgroup/cgroup.controllers` + `docker stats` con cifras reales) pasa a la lista
  de **`DEPLOYMENT.md`** para el próximo servidor. Lo de abajo es el historial.
- **Hallado en:** sesión 27. **Nuevo** respecto a `SECURITY_CHECKLIST.md`, que ya cubre lo de los contenedores
  **no-root** (§ tabla de prioridades, ítem 3) pero no esto.
- **Dos cosas distintas:**
  1. **La imagen del worker es la etapa `deps`**: código fuente completo, `devDependencies` incluidas, y ejecuta
     TypeScript con `tsx` en producción. La web sí es `standalone` y mínima. Más peso y más superficie justo en el
     servicio que habla con **todas** las APIs externas (Twenty, Notion, GitHub, Drive, Calendar).
  2. **Ningún servicio tiene límites de memoria ni de CPU** en `control-tower.docker-compose.prod.yml` (ni
     `deploy.resources.limits`, ni `mem_limit`). En una Raspberry Pi eso significa que un proceso con una fuga se
     lleva por delante la máquina entera, no sólo su contenedor. Los logs sí están acotados (`max-size 10m`).
- **Resuelto (2026-09-02), las dos partes:**
  - **Techo de memoria** en los tres servicios de los dos compose de la Pi (prod y dev): `mem_limit` +
    `memswap_limit`, configurables por `.env` (`CONTROL_TOWER_MEM_{WEB,WORKER,DB}`). Valores por defecto
    **medidos, no inventados**: web 768m (observado 247→289 MB navegando), worker 512m (~50 MB en reposo + los
    lotes de sync), db 512m (72 MB en reposo). ~2x de holgura, porque **un límite corto convierte «va lento» en
    «lo mata el OOM»**, que es peor que no tener límite.
  - ~~**`memswap_limit` = `mem_limit` ⇒ sin swap**, a propósito: en la Pi el swap va a la tarjeta SD~~ →
    **retirado el 2026-09-02, la premisa era falsa** (ver «Reabierto» abajo).
  - **Imagen del worker: 1,35 GB → 413 MB** (la web son 469 MB, para comparar). Etapa `worker-deps` nueva con
    `pnpm install --prod --filter "@ct/worker..."`, y la etapa final copia sólo eso más `packages/` y
    `apps/worker/`. Se **mantiene `tsx`** y el código como TypeScript: los paquetes exportan `./src/index.ts`
    sin paso de compilación, es la convención del repo y cambiarla afectaría también al `transpilePackages` de
    Next. Lo que se recortó son las devDependencies (next, react, vitest, playwright, eslint, drizzle-kit…).
- **Trampa que casi rompe el deploy, y que sólo salió por probarlo:** con `--prod`, `pnpm --filter @ct/db migrate`
  fallaba con `tsx: not found` — **el deploy corre las migraciones dentro del worker**, y `tsx` estaba declarado
  como **devDependency** de `@ct/db` y de `@ct/worker`. Era una declaración falsa: producción ejecuta `migrate` y
  el propio worker con tsx en cada despliegue. Movido a `dependencies` en ambos paquetes (`drizzle-kit` sí se
  queda en dev: sólo genera migraciones, en local).
- **Verificado construyendo y ejecutando la imagen**, no sólo mirando el Dockerfile: el worker arranca, conecta,
  procesa jobs, corre los barridos y escribe su heartbeat; `pnpm --filter @ct/db migrate` sale con **código 0**
  dentro del contenedor; y la etapa `web` sigue construyendo igual (469 MB).

#### 🟡 REABIERTO (2026-09-02, sesión 36) — el techo de memoria se estaba **descartando** en la Pi *(histórico: esa máquina ya no es el servidor)*

El owner reportó que al levantar los contenedores en la Pi, web y worker avisan:
*«Your kernel does not support memory limit capabilities or the cgroup is not mounted. Limitation discarded.»*
Comprobado **en la máquina** (no deducido):

```
/proc/cmdline                     → … pci=pcie_bus_safe cgroup_disable=memory numa_policy=interleave …
/sys/fs/cgroup/cgroup.controllers → cpuset cpu io pids          (falta "memory")
docker stats                      → 0B / 0B en los 18 contenedores
CONFIG_MEMCG                      → =y  (el kernel lo soporta; sólo está apagado al arrancar)
```

- **Qué significa:** Docker pide el techo, el kernel no puede, Docker **descarta el límite** y arranca igual. Nada
  se rompe, pero **la protección de este hallazgo no existía**: una fuga en el worker se lleva la Pi entera, que era
  justo lo que se quería evitar. Y **tampoco había medición**: sin cgroup de memoria, `docker stats` no da datos por
  contenedor — así que el consejo que dejamos escrito («mira `docker stats` antes de apretar el límite») no se podía
  seguir en la Pi, y las cifras medidas de arriba salieron de **local**, no de la máquina real.
- **Origen:** no está en `cmdline.txt`; lo inyectan los **device tree blobs** de `/boot/firmware` (Raspberry Pi OS lo
  desactiva por defecto). Los parámetros de `cmdline.txt` se procesan **después**, así que se contrarresta desde ahí.
- **Acción que quedó escrita para la Pi (ya NO aplica, ver el apartado de vibox más abajo):** añadir
  `cgroup_enable=memory cgroup_memory=1` a `/boot/firmware/cmdline.txt` y reiniciar. `/boot/firmware/` es de
  Raspberry Pi OS; en Fedora ese fichero no existe.
- **Hecho en el repo (2026-09-02):** documentado el requisito del kernel en los dos compose y en `.env.example`, y
  **retirado `memswap_limit` de los tres servicios** (prod y dev). Su razón de ser era falsa: se comprobó que la raíz
  de esta Pi está en un **SSD** (`/dev/sda2`, 477 GB) y que el swap es **zram** — comprimido y **en RAM**, no en la
  tarjeta SD. Ahí swapear sale barato y hace de colchón ante un pico; prohibirlo sólo adelantaba el OOM. Sin
  `memswap_limit`, Docker admite hasta 2× `mem_limit` contando ese zram.
- **Observado de paso (en la Pi):** corría un **`control-tower-worker-dev`** junto al stack de prod, sin su web ni su
  base de dev, levantado desde hacía ~17 h, en una máquina que ya usaba 1 GB de swap (4,3 GB de 7,9 en uso).

#### ⚑ Qué queda de verdad tras la mudanza a vibox (2026-09-24)

El diagnóstico de arriba es de la **Raspberry Pi**, que ya no es el servidor: CT corre en **vibox (Fedora)**.
Eso cambia el ítem en tres sitios y **nada de esto está comprobado en la máquina nueva**:

1. **El cgroup de memoria probablemente ya no es un problema.** Fedora arranca con **cgroup v2** y el controlador
   `memory` activo; lo de la Pi era una peculiaridad de Raspberry Pi OS. Comprobación de un comando en vibox:
   ```sh
   grep memory /sys/fs/cgroup/cgroup.controllers && docker stats --no-stream control-tower-web.prod control-tower-worker.prod
   ```
   Si sale `memory` y `docker stats` da cifras (no `0B`), **esta mitad del ítem se cierra**.
2. **Los valores por defecto están sin medir en vibox**: 768m/512m se midieron en el portátil y se pensaron para una
   Pi de 8 GB. Con la medición del punto 1 se confirman o se ajustan.
3. **Ya no son tres servicios, son dos.** La base de datos salió del compose (vive en `nbs-db`, repo `nbs-infra`), así
   que `CONTROL_TOWER_MEM_DB` sólo tiene sentido en el compose **local**. El techo de memoria del Postgres del
   servidor es cosa de `nbs-infra`.

Enlaza con **E-14**: la sospecha de que la lentitud era presión de memoria era una sospecha **sobre la Pi**; en vibox
hay que volver a medir antes de dar por bueno el síntoma.

### F-32 · El e2e por journeys llevaba tiempo roto, y en silencio ✅ RESUELTO (2026-09-01, bug real del tooling)
- **Hallado en:** sesión 27, al correr `scripts/e2e-journeys.sh` como verificación previa a commit de F-26/F-29.
- **Síntoma:** **59 de 62 checks fallando** con 307/308/401 por todas partes. Parecía una regresión gorda de la app.
  No lo era: `git stash` y ejecutarlo contra el árbol limpio daba **exactamente los mismos fallos**. Llevaba roto
  desde antes, y como nadie lo miraba, no constaba en ningún sitio.
- **Dos causas, ambas del propio script:**
  1. **La limpieza no mataba nada.** `pkill -f "standalone/apps/web/server.js"` no encuentra el proceso porque el
     server standalone de Next **se renombra** a `next-server (v15.5.23)` nada más arrancar. Resultado: un server de
     una ejecución anterior seguía ocupando el puerto, el nuevo no llegaba a levantar, y los `curl` hablaban con el
     VIEJO — que tenía otras variables de entorno. De ahí la cascada de 307/308.
  2. **El alta devolvía 403.** El registro es **bootstrap-only** (sólo el primer usuario; es la protección contra
     takeover). Contra la BD de dev, que ya tiene 14 usuarios, el `sign-up` del provisioning fallaba, el script se
     quedaba sin sesión y todo lo demás caía detrás. La guarda se añadió por seguridad y **nadie actualizó el script**.
- **Resuelto:** matar **por puerto** (`lsof -tiTCP:$PORT | xargs kill -9`, también al terminar) y arrancar el server
  de pruebas con `ALLOW_OPEN_REGISTRATION=true`, que es la vía de escape que el propio `lib/auth.ts` documenta y aquí
  se aplica a un servidor efímero.
- **Además, dos aserciones caducadas** que comprobaban texto que la app ya no dice: esperaban `Projects (1)` (la UI
  se tradujo, E-10 → `Proyectos`) y `Activos (1)` en la ficha de proyecto (el vocabulario se renombró el 2026-09-01:
  esa pestaña es **`Recursos`**). Actualizadas.
- **Estado: 59/59 en verde.** Lección para el backlog: la verificación que nadie mira acaba mintiendo. Si se toca
  auth, vocabulario visible o el arranque, hay que correr este script — está en la lista de verificación de
  `CLAUDE.md` precisamente por esto.

### F-33 · «Por revisar»: un revisado se podía deshacer y la purga se lo llevaba sin estar en la biblioteca ✅ RESUELTO (2026-09-02)
- **Reportado por el owner (2026-09-02)**, dos reglas de integridad sobre la cola «Por revisar».
- **Lo que pasaba:**
  1. Un recurso marcado como **REVISADO se podía editar y devolver a la cola**. `updateReviewItemStatus` no
     validaba nada, así que volver a `TO_REVIEW` **borraba el `reviewed_at`** y dejaba en la cola algo que quizá
     ya estaba en la biblioteca, como si nunca se hubiera mirado.
  2. La purga de retención borraba **cualquier** revisado fuera de plazo, estuviera o no en la biblioteca. Un
     revisado **sin procesar** es la única copia que queda —título, enlace y notas viven ahí y en ningún otro
     sitio—, así que era **pérdida de información**. El comentario del código daba por hecho que todo lo revisado
     estaba ya en la biblioteca; no es cierto, procesar es un paso manual.
- **Resuelto:**
  - **Regla de dominio** `isReviewItemFrozen` (`packages/domain/src/transitions.ts`): **REVISADO es terminal**.
    `updateReviewItem` y `updateReviewItemStatus` lanzan `REVIEW_ITEM_REVIEWED` (409). El no-op
    REVIEWED→REVIEWED se permite, para que reenviar el mismo estado no reviente.
  - **Cerrar también REVIEWED → DISCARDED** no es celo de más: sin eso la regla de la purga tenía puerta trasera
    (bastaba descartar un revisado sin procesar para que el barrido se lo llevara). Las dos reglas se sostienen
    juntas. Los demás estados siguen siendo libres: la cola es una bandeja de trabajo, no un flujo rígido.
  - **Purga acotada** (`purgeReviewedItems`): `DISCARDED` siempre; `REVIEWED` **sólo con `knowledge_item_id`**.
    Consecuencia buscada: un revisado sin procesar **se queda para siempre** hasta que decidas — la retención
    está para tirar lo resuelto, no para decidir por ti. El motivo del borrado queda en `audit_logs` con su estado.
  - **UI:** el `GET` devuelve `meta.readOnly` con el motivo (el panel lo pinta bloqueado con 🔒 en vez de fallar
    campo a campo al autoguardar), y la lista muestra **insignia en vez de desplegable** cuando está revisado —
    ofrecer un selector que el servidor va a rechazar es peor que no ofrecerlo. **Procesar sigue disponible**:
    no modifica el recurso, sólo lo enlaza.
- **Verificado en vivo** contra el build standalone: editar pendiente 200 · marcar revisado 200 · volver a la
  cola **409** · descartar **409** · editar **409** · reenviar REVISADO 200 · `readOnly=true` con motivo. Y la
  purga con política real de 30 días borró los dos revisados **ya procesados** y **conservó** el que no lo estaba,
  que sigue en la cola con su botón «Procesar».
- Tests: `knowledge.test.ts` (inmutabilidad + purga condicionada) y `retention.test.ts` (4 casos: sin procesar
  nunca · procesado sí · descartado sí · pendiente nunca). **Dos tests existentes codificaban el comportamiento
  viejo** (uno devolvía un revisado a la cola, otro esperaba que la purga se llevara uno sin procesar): reescritos.

### F-34 · El buscador «universal» ignoraba en silencio 4 de las 15 entidades indexadas ✅ RESUELTO (2026-09-02)
- **Reportado por el owner (2026-09-02):** «busqué por nombre un ítem de Por revisar y no lo listó en ningún
  momento».
- **Causa:** `review_items` **sí tiene** su `search_vector` y su índice GIN desde el principio —el coste ya se
  pagaba en cada escritura— pero **nadie la añadió a `TARGETS`** en `packages/application/src/search/index.ts`.
  Al revisarlo aparecieron **cuatro** en la misma situación: `review_items`, `learning_items`, `resources` y
  `payments`. 15 tablas indexadas, 11 buscables.
- **Por qué no lo detectó nadie:** el índice se crea solo con el esquema y una búsqueda sin resultados no parece
  un fallo, parece que no hay nada. No había ningún test que atara las dos listas.
- **Resuelto:**
  - Las **cuatro** entidades añadidas a `TARGETS`, cada una con su `href` (Por revisar → `/knowledge/review`,
    Aprendizaje → `/knowledge/learning`, Recursos → `/resources/{id}`, Pagos → `/payments`).
  - **Se excluye lo archivado** (`isNull(archivedCol)`): archivar oculta un registro de su lista, así que un
    resultado de búsqueda llevaría a una vista donde no está. Las 15 entidades tienen `archived_at`.
  - **Test de cobertura** en `search.test.ts` que compara las tablas con `search_vector` del esquema contra
    `SEARCH_TYPES`. **Comprobado que muerde:** quitando `review_item` de `TARGETS`, falla.
  - **De paso (i18n, cuenta contra F-30):** los encabezados de grupo estaban **en inglés y hardcodeados en la capa
    de aplicación** («Clients», «Knowledge»…), que no es sitio para texto de interfaz. Ahora la UI los traduce por
    tipo desde `search.type.*`; el `label` del API queda sólo como red de seguridad.
- **Verificado en vivo:** creado un recurso «Charla sobre Zentauro y colas» en Por revisar, buscar «Zentauro»
  lo devuelve en el grupo `review_item` con `href=/knowledge/review`.


### F-35 · Los syncs no reconciliaban borrados y la idempotencia no sobrevivía a un CT vacío ✅ RESUELTO (2026-09-24, M40)
- **Hallado en:** migración de la Raspberry Pi a vibox. El owner ve cada repo de GitHub **dos veces** en
  Reutilizables, más repos que había borrado de GitHub, y la base «Assets» de Notion igual de duplicada.
- **Cuatro defectos reales, no uno:**
  1. **Idempotencia 100% local.** El único dedup era `external_identities`, tabla de CT. Con la base vacía en el
     servidor nuevo (se repobló desde Notion en vez de restaurar el `pg_dump`), el import de Notion creó un asset
     por página y el sync de GitHub creó **otro** por repo, sin cruzarlos; el push posterior creó páginas nuevas
     en Notion. Cada arranque de CT desde cero añadía una copia de todo.
  2. **Sólo Drive y Calendar reconciliaban borrados.** GitHub, Twenty y Notion sólo creaban/actualizaban → un
     repo borrado, la oportunidad que el owner borró en Twenty o una página borrada en Notion se quedaban aquí
     para siempre.
  3. **La purga por retención no limpiaba `external_identities`** → puntero a fila muerta; el sync hacía
     `UPDATE … WHERE id = <muerto>`, tocaba 0 filas, contaba «actualizado» y el registro **no volvía nunca**.
  4. **Sin unicidad por `(provider, internal_type, internal_id)`** → un registro con varias páginas de Notion.
- ✅ **Resuelto (M40):** `integrations/reconcile.ts` (`reconcileMissing`, llamado **antes** del bucle de cada
  sync: purga identidades huérfanas → archiva lo desaparecido → restaura lo que vuelve), guardia del pull vacío,
  pull truncado convertido en error (`twenty/client.ts`, `git/client.ts`), `onlyIfSoleIdentity` para que Notion no
  archive lo que tiene origen en otro proveedor, Drive pasa de **borrar** a **archivar**, adopción de assets por
  URL en `syncGit` (corta la raíz del duplicado), `deleteExternalTraces` en la purga, migración
  `0024_m40_sync_reconciliation` (`missing_since` + `sync_runs.archived`) y contador visible en Integraciones.
  Script puntual `packages/db/src/scripts/cleanup-duplicates.ts` para el estado ya duplicado (seco por defecto).
- **Sigue abierto, a propósito:** el punto 4 (la constraint) → ver **A-7 ampliado**. Calendar sigue borrando su
  caché diaria (`calendar_events` no tiene `archived_at` y un día sin eventos es legítimo).
- **Regla operativa que sale de aquí:** migrar CT entre servidores es `pg_dump` + restore **completo**,
  `external_identities` incluida. Repoblar desde los orígenes duplica por diseño. En `DEPLOYMENT.md`.

### F-36 · Componentes comunes: el 95% estaba reutilizado, pero había cinco copias del mismo hook y dos listas fuera de `RecordTable` ✅ RESUELTO (2026-09-26)
- **Hallado en:** repaso pedido por el owner («¿los componentes comunes existen uno por instancia o son uno
  reutilizable?») antes de abordar E-12.
- **Lo que estaba bien (y conviene no tocar):** las piezas compartidas son **únicas y reutilizadas** —`RecordTable`
  en 23 ficheros, `StatusBadge` en 38, `RecordLink` en 29, `EmptyState` en 19, `DescriptionList` y
  `NewRecordButton` en 16, `InlineEditSection` en 14— y el panel lateral es **uno solo**, montado en `app-shell`.
  Las tres «tablas» (`EntityTable` → `DataTable` → `RecordTable`) son **capas**, no copias: tipos de columna →
  cliente con selección/orden/filtro → composición con estado vacío. Eso es el resultado de F-29 y aguanta.
- **Las cuatro grietas encontradas, todas cerradas el mismo día:**
  1. **El hook de formulario estaba copiado CINCO veces**: `useSubmit()` byte a byte en los `forms.tsx` de
     projects/business/portfolio/knowledge, más `useAction()` en `integrations/controls.tsx` (igual + mensaje de
     éxito). Un arreglo ahí había que acordarse de hacerlo cinco veces. → **`lib/use-form-action.ts`**, una sola
     implementación con `okMsg` opcional.
  2. **Dos listas pintaban su propio `<table>`**: `learning-list` y `library-list`. Al haberse escrito antes de
     F-28, **se habían quedado sin ordenación por columna, sin filtro rápido y sin aviso de tope**, y nadie lo
     había notado. → Las dos pasan a `RecordTable`; los desplegables de sector/tipo/estado se conservan porque
     acotan por valor exacto, que es otra cosa que buscar texto.
  3. **18 botones con clases a mano** frente a 14 ficheros con primitivas. Casi todos eran botones-enlace, y
     **no existía esa variante**. → Añadidas `btnLink`/`btnLinkDanger` a `button.tsx` y cableados; los que
     reproducían `btnSecondary` a mano (incluido el `const btn` local de `controls.tsx`) ahora lo usan.
  4. **Siete ficheros con campos fuera de `fieldCls`.** → Arreglados login (tenía **dos** variantes distintas de
     input, una sin `bg-field`), el textarea de configuración de integraciones y el de notas (que había escrito
     yo esa misma mañana). Quedan a propósito: `status-select` y `searchable-select` (son primitivas propias), el
     input oculto de la foto de perfil y la **barra del buscador** del diálogo, que no es un campo de formulario
     —eso sí, se le quitó el `outline-none`, que se saltaba la regla de no matar el foco sin alternativa—.
- **De paso:** `learning-list` pintaba su enlace externo con `text-blue-600 dark:text-blue-400`, saltándose los
  tokens del tema (DESIGN_TOKENS prohíbe `dark:` a mano); ahora usa `ExternalSourceLink`.

### F-40 · La interfaz no se puede traducir: hay texto en español fuera del diccionario (y dentro de la capa de aplicación) ✅ RESUELTO (2026-09-27)

- **Hallado en:** el repaso de estados del 2026-09-27, cotejando la regla E-10 («TODO el texto de la interfaz va en
  `apps/web/lib/i18n/es.ts`… para añadir un idioma: copiar `es.ts`, traducir los valores y **ninguna vista cambia**»)
  contra el código. Esa última promesa **hoy es falsa**.
- **Dónde está el texto que se escapa:**
  1. **En la capa de aplicación**, que genera etiquetas de interfaz en español: las **alertas de «Requiere atención»**
     de Home (`context/home.ts`: «Proyecto en riesgo: …», «Oportunidad ganada sin proyecto: …», «N entregable(s) en
     revisión») y las **23 etiquetas de `ARCHIVABLE`** (`maintenance/archive.ts`: 'Tareas', 'Proyectos', 'Clientes'…),
     que son las cabeceras de grupo de «Archivados». También los rellenos `'(sin título)'` (home, búsqueda,
     `notion-specs`) y `'Todo el día'` de los eventos.
  2. **En vistas**, sueltos: `login/page.tsx` («Entrar», «Registrarse», «¿No tienes cuenta? Regístrate») y el
     `'(sin nombre)'` de Archivados y de las dos vistas de contactos.
- **Por qué importa aunque hoy sólo haya español:** no es cosmético, es una **fuga de capa**. La capa de aplicación no
  debería decidir cómo se lee algo en pantalla; hoy decide, y por eso el diccionario no es la fuente única que dice
  serlo. El test de i18n no lo ve: comprueba que las **claves** existen y cómo se nombran, no si alguien se saltó el
  diccionario.
- **Cómo se resolvió:**
  - **Las alertas de Home** viajan como `kind` + `params` (`project_at_risk` + `{ name }`); la vista compone el texto
    con el diccionario (`attention.<kind>`, con plural donde hay un número). Un `kind` sin clave se muestra como su
    propio código: feo pero **visible**, en vez de un aviso en blanco.
  - **`ARCHIVABLE` pierde sus 19 etiquetas**: la pantalla de Archivados traduce por tipo (`entity.<tipo>`, añadidas
    las dos que faltaban: `document` y `learning_item`). El error «se archiva en el origen» ya no nombra la entidad —
    quien lo lee acaba de pulsar sobre esos registros—, así que la etiqueta dejó de hacer falta también ahí.
  - **Los rellenos**: los eventos devuelven `title: null` e `isAllDay`, y la vista pone «(sin título)» y «Todo el
    día»; la búsqueda devuelve `title: null` igual; los «(sin nombre)» de contactos y archivados usan
    `common.unnamed`. Y los literales del login («Entrar», «Registrarse», «¿No tienes cuenta? Regístrate») al
    diccionario — de paso, ahí se dice ya que **el alta está cerrada**, que era la otra mitad de un hallazgo de la
    auditoría de UI/UX: el toggle llevaba a un formulario que devuelve 403 sin avisar.
  - Lo encontró además una frase entera con `<strong>` dentro en la ficha de documentos, que nadie había visto.
- **Dos guardas nuevas, porque esto no da error nunca:** un test recorre **todos** los `.tsx` de `app/` y
  `components/` buscando frases en castellano pintadas a pelo, y otro vigila que `home.ts` y `archive.ts` no vuelvan a
  mandar frases hechas. El resto del test de i18n comprueba las **claves**, no si alguien se salta el diccionario.
- **Lo que se queda en español a propósito:** los **mensajes de error** de dominio y aplicación (decisión ya tomada y
  anotada en la auditoría técnica) y el `'(sin título)'` de `notion-specs.ts`, que **no es interfaz**: es el valor que
  se **guarda** como nombre del registro cuando la página de Notion no tiene título.

### E-19 · Lo que Twenty ya tiene y el pull no trae ✅ CERRADO (2026-10-04) — descartado en su mayor parte (owner, 2026-10-03) + roles de empresa traídos (M46)

- **Hallado al verificar los selects del CRM contra el Twenty real** (F-42). Al pedirle a Twenty un puñado de
  registros, la lista de campos de `people` y `companies` enseñó **más de lo que se buscaba**: están ahí, con datos, los
  campos del contrato del handoff que la capa de dominio ya sabe usar y el pull **no pide**.
- **Verificado el 2026-10-03** (4 personas y 4 empresas reales, oportunidades todavía 0):
  - `people` trae `relationshipRoles` ✅(se lee) · `preferredLanguage` (ES·IT) · `preferredContactChannel` ·
    **`doNotContact`** · `taxCountry` · `billingAddress` · `personalTaxId` · `linkedinLink` · `position`.
  - `companies` trae `organizationType` ✅(se lee) · `domainName` ✅ · **`relationshipRoles`** (COMMERCIAL_ACCOUNT ·
    SUPPLIER · COLLABORATOR) · `legalName` · `vatNumber` · `fiscalCode` · `billingEmail` · `pec` · `sdiCode` ·
    `taxCountry` · `preferredLanguage` · `annualRevenue` · `address` · `accountOwnerId`.
  - Todos los valores vistos **están en el contrato**: ningún enum se queda corto. Lo que falta es el cable.
- **Las tres reglas que esperan por esos datos** (puras, con test, y hoy sin nada que evaluar porque CT no guarda sus
  insumos — ni columnas tiene):
  1. **`billing-rules.ts` — Completitud Administrativa (§7.1).** Necesita `legalName`, `vatNumber`/`fiscalCode`,
     `billingEmail`, `taxCountry` y, en Italia, `pec`/`sdiCode`; para un particular, `personalTaxId`. Es la regla que
     diría «esta oportunidad no se puede facturar todavía, y falta esto en este registro de Twenty».
  2. **`contactability.ts` — `Do Not Contact` (§10).** Supresión dura antes de cualquier outreach. El campo existe en
     Twenty; CT no lo trae, así que la primera automatización de contacto no podría respetarlo.
  3. **Clasificación de la EMPRESA por sus roles.** `COMPANY_RELATIONSHIP_ROLE` se usa en Twenty (proveedor,
     colaborador, cuenta comercial) y CT no lo mira: en la lista de clientes, un proveedor y un cliente son iguales.
- **Por qué está así, y no es un olvido:** la entrega del 2026-09-25 fue **a propósito sólo la capa de dominio**
  (ver su entrada en `BUILD_LOG.md`), porque lo demás dependía de dos cosas que faltaban: **acceso al Twenty real** y
  los documentos del **SOP CLI 001**. La primera ya no falta — de ahí este ítem.
- **Qué haría falta** (y es lo que hay que decidir, no sólo hacer): columnas nuevas en `clients`/`contacts`
  (migración aditiva), mapearlas en el pull, declararlas **propiedad de Twenty** (`FIELD_OWNERSHIP` → inmutables en el
  panel, como `name` o `email`) y decidir **dónde se ven**. Mi recomendación: traer el **bloque de facturación** (es lo
  que desbloquea una regla ya escrita y probada), más `doNotContact` y `preferredLanguage`; **dejar fuera**
  `annualRevenue` —el handoff lo desactiva explícitamente—, `address`, `linkedinLink` y `accountOwnerId`, que hoy no
  alimentan ninguna decisión de CT.
- **El motor del SOP** (puertas y matriz) se **borró** el 2026-12-30 a petición de la owner (F-48 #18): llevaba desde
  septiembre sin consumidor, esperando unos documentos que no han llegado. Está en el historial de git (`8c18032`) si
  algún día llegan.

**Decisión del owner (2026-10-03), que cierra casi todo el ítem:**

> «No es necesario traer información de los clientes y los contactos que no sirva **exclusivamente a identificarlos y
> diferenciarlos** en Control Tower, porque todas las decisiones y tareas importantes para hacer con ellos se harán
> directamente desde Twenty.»

Es un criterio, no un «no» suelto, y recorta el ítem entero: **el bloque de facturación, `doNotContact`,
`preferredContactChannel`, `preferredLanguage`, `taxCountry` y `personalTaxId` NO se traen.** Todos sirven a una
**decisión** (¿puedo facturar?, ¿puedo escribirle?, ¿en qué idioma?) y esas decisiones se toman en Twenty, que es donde
el dato vive y está fresco. Traer una copia sería además arrastrar el peor defecto posible en un dato de este tipo:
quedarse viejo entre dos syncs justo cuando se usa para decidir.

**Consecuencia asumida:** `billing-rules.ts` (Completitud Administrativa §7.1) y `contactability.ts` (`Do Not Contact`
§10) se quedan como **reglas puras sin consumidor** en CT. No se retiran: son el contrato escrito y con test de cómo se
decide eso, y el día que una automatización de CT tenga que decidirlo —o que haya que enseñarlo— lo que hará es **leer
Twenty en ese momento**, no mirar una copia. Queda dicho aquí para que nadie las lea dentro de seis meses como un
trabajo a medias.

**La única pregunta que quedaba abierta —los roles de la empresa— la cerró el owner el 2026-10-04:**

> «Puedes traer el rol de las empresas con la propuesta 1 de crear una columna Relación.»

Entra en «identificar y diferenciar» y no en «decidir»: `companies.relationshipRoles` (`COMMERCIAL_ACCOUNT` ·
`SUPPLIER` · `COLLABORATOR`, en uso en el Twenty del owner) es lo que distingue, dentro de la MISMA lista de Clientes,
a un cliente de verdad de una empresa que está en el CRM por ser proveedora o colaboradora — el mismo problema que ya
se había resuelto para las personas con `INDIVIDUAL_CLIENT`, pero en el otro objeto.

**Cómo quedó (M46):** columna `clients.relationship_roles` (`varchar[]`, aditiva y NULLable) · nombre del campo de
Twenty configurable (`configuration.fields.companyRelationshipRoles`, por defecto `relationshipRoles`) porque no se
adivina · lector compartido con las personas (`parseRelationshipRoles` en `@ct/domain`) pero **vocabulario propio**, así
que un rol de persona en una empresa se avisa en vez de guardarse · campo **propiedad de Twenty**
(`FIELD_OWNERSHIP.client.TWENTY`), de sólo lectura en CT · **columna «Relación» con faceta** en `/crm/clients`.
**Tres guardas:** si el campo no viene en el pull **no se pisa** lo guardado (y el run queda «con advertencias»), un
`[]` declarado por Twenty **sí** se escribe (vacío ≠ ausente), y las etiquetas desconocidas se avisan **aparte** de las
de personas. Las demás propuestas (una lista separada de proveedores; un filtro que escondiera lo que no es cliente) se
descartaron: moverían gobierno del CRM a CT, que es justo lo que ADR-009 evita.

### E-20 · Lo que el plan de transformación 2027 deja fuera a propósito 🟡 DIFERIDO (2026-12-27)

- **De dónde sale:** el plan único de transformación (`docs/TRANSFORMATION_PLAN_2027.md`, ADR-011) cruzó dos
  documentos de la owner con el código. La owner priorizó **Colaboraciones, contratos, MariFer (finanzas y
  calendario fiscal) e Inicio**. Esto otro se comprobó en el código y queda **anotado, no hecho**:
  1. **Twenty: releer el stage antes de escribirlo.** `push-twenty.ts` hace el `PATCH` del `stage` sin mirar antes qué
     valor tiene en Twenty. Si alguien lo cambió allí entre medias, CT lo pisa. Lo que haría falta: un `GET` previo,
     comparar con el `stage` del momento de encolar y, si no coincide, abortar y abrir una discrepancia.
  2. **Evidencia para `PROPOSAL_SENT` y `ONBOARDED`.** Los documentos piden exigir una prueba (envío real o
     incorporación confirmada) antes de esas dos transiciones. Hoy cualquier transición permitida pasa sin más.
  3. **Calendario de Management Academy en modo «solo ocupado».** `calendar_events.raw` guarda el evento **entero**
     (título, asistentes, descripción). Antes de conectar un calendario con datos de un tercero, hace falta un
     `busyOnly` por calendario que descarte todo salvo inicio y fin.
  4. **Sesiones y saldos de horas** (horas impartidas por clase, paquetes de alumnos privados). El bloque de horas de
     la ficha enseña de momento solo las **contratadas**.
  5. **Integraciones en cinco pestañas, Learning completo, agentes, Gmail y Sheets.**
- **Descartado (owner, 2026-12-27):** los **seis espacios** con selector global (MariFer/Learning/Academy/Schools/
  Private/Software). Todos los encargos van en una sola lista (ADR-011). Y **IET** no existe: se coló en la
  documentación.

### F-42 · El rol más común de Twenty no estaba en el contrato, y un stage desconocido caía a «Prospecto» en silencio ✅ RESUELTO (2026-10-02)

- **Hallado por el owner** integrando Twenty: el sync avisaba *«config CONTACT: Roles de relación que Twenty trae y
  Control Tower no conoce: se han ignorado al clasificar»*.
- **Lo que el aviso decía de verdad:** la etiqueta ignorada era **`CONTACT`** (el aviso la pone en el campo del id del
  saltado, así que el dato estaba ahí). `PERSON_RELATIONSHIP_ROLE` tenía cinco roles y ése no, **aunque es el más
  común** y el owner lo había descrito desde el primer día. Consecuencia práctica: la clasificación era correcta
  —quien sólo es contacto se queda como contacto— pero **cada sync quedaba «con advertencias»** por el caso normal, y
  ese ruido es exactamente lo que hace que un aviso de verdad pase inadvertido. → `CONTACT` añadido al enum, con su
  etiqueta y tres tests (incluido que con `CONTACT` + `INDIVIDUAL_CLIENT` manda el segundo).
- **Lo que salió al revisar los otros selects:** un **stage** que CT no conoce caía a `LEAD` **sin avisar**. Es el
  peor sitio para un fallback silencioso: el stage es lo **único** que CT escribe de vuelta a Twenty, así que una
  etapa nueva allí se vería aquí como «Prospecto» y nadie se enteraría. → El mapper devuelve ahora
  `{ stage, unknown? }` (`mapStage`), la oportunidad arrastra `unknownStage` y el sync lo informa una vez por
  ejecución, por el mismo canal que los roles. Los estados *legacy* (`CUSTOMER`→WON, `NEW`→LEAD…) **no** cuentan como
  desconocidos: ahí sabemos a qué equivalen. Y se normalizan espacios y guiones antes de rendirse («proposal sent» es
  `PROPOSAL_SENT`, no un valor nuevo).
- **Lo que se deja como está, a propósito:** un **Organization Type** que no esté en el contrato se **guarda tal cual**
  y no genera aviso — es una etiqueta descriptiva y verla sin traducir en la pantalla ya informa; descartarla sería
  perder dato.
- **Lo que CT no lee** (y por tanto no puede reconocer): los roles de relación de la **empresa**
  (`COMPANY_RELATIONSHIP_ROLE`) y los campos del handoff que aún no se tiran del pull —idioma y canal preferidos, tipo
  de servicio, origen del lead, motivo de pérdida—. Tienen enum y traducción porque se usarán; decidir cuáles viajan
  es parte de **E-18**.
- **Cómo alinear sin adivinar**, que es lo que falló aquí: pedirle a Twenty los valores que de verdad usa
  (`/rest/people?limit=…` y mirar los valores distintos del campo, o la API de metadatos) antes de dar una lista por
  completa. Queda escrito en el addendum de **ADR-010**.

### F-43 · Desconectar una integración con historial de syncs daba «error interno» 🟡 RESUELTO (2026-12-26, bug real)

- **Aviso del owner (2026-12-26):** «estoy tratando de desconectar la integración con Notion para que regrese a
  disponible y me está diciendo que ocurre un error interno».
- **Causa:** **`sync_runs.integration_id` tiene FK a `integrations` y NO lleva `ON DELETE`.** `disconnectIntegration`
  borra la fila de la integración, así que con un solo run en el historial Postgres devolvía `23503` y, como el
  comando no pasaba por `mapDbError`, salía un **500 sin texto**.
- **Por qué costó verlo:** de las cinco integraciones, **cuatro se desconectaban perfectamente** porque no tenían ni
  un `sync_run`; **Notion tenía 50**. El síntoma —«una integración concreta no se deja desconectar»— no apunta a la
  causa por ningún lado. Reproducido con un `DELETE` a mano antes de tocar código.
- **Cómo se resolvió:** antes del borrado se **suelta el puntero** (`sync_runs.integration_id = NULL`) en vez de
  borrar el historial. La columna es nullable y **nada la lee**: `listSyncRuns`, `latestSyncRunByProvider` y
  `purgeOldSyncRuns` van todas por `provider`, así que al reconectar se sigue viendo «última sync» del proveedor. Se
  descartó tocar la FK con una migración: el patrón del repo es resolver las dependientes en la capa de aplicación
  (`deleteDependents`), y aquí además conviene conservar el historial. De paso, el comando se envuelve en
  `mapDbError` para que la próxima FK que aparezca no vuelva a salir como un 500 mudo.
- **Test:** `tests/integration/integration-disconnect.test.ts`, con los dos casos (con historial y sin él).
  **Comprobado que falla sin el arreglo**, con el mismo `23503` de producción — si no, no valdría como regresión.

### F-41 · Un test de integración depende del orden de los ficheros y falla de forma intermitente ✅ RESUELTO (2026-09-27)

- **Hallado en:** una pasada completa de `pnpm test:integration` durante la sesión del 2026-09-27. El test
  «el histórico de procesos incluye los de la org y los globales, con el error de los fallidos»
  (`automation.test.ts`) falló una vez y pasó sola en la siguiente pasada y en solitario.
- **Causa:** `processNextJob` reclama **el job PENDING más antiguo de TODA la base**, no el de la organización del
  test. Si otro fichero de tests deja un job pendiente cuando ese test corre, procesa el ajeno y el suyo se queda sin
  `last_error`, así que la aserción falla. No es un fallo de la app: el worker real hace bien en coger cualquier job.
- **Cómo se resolvió:** el test le pone a **su** job un `created_at` del año 2000, así que es el más antiguo de la
  base y `processNextJob` reclama ése y no el de otro fichero. No se toca la función de producción: el worker hace
  bien en coger cualquier job pendiente; el fallo era del test. De paso se documentó en el nuevo test de E-8 la regla
  que este caso enseña: **en un test, nunca asertar los totales globales de un barrido** —recorre todas las
  organizaciones de la base, incluidas las de otros ficheros— sino lo de su propia organización.

### F-39 · El Inicio repetía la misma información hasta tres veces, y no tenía ni dinero ni dónde apuntar una idea ✅ RESUELTO (2026-09-27)

- **Hallado en:** revisión pedida por el owner («revisa el dashboard del inicio… me resulta innecesario tener una ficha
  que diga 4 proyectos abiertos y luego una lista de cada proyecto»).
- **El patrón, que era general y no un caso suelto:** el mismo dato aparecía como **contador**, como **alerta** de
  «Requiere atención» y como **lista completa**, con tareas vencidas, tareas de hoy, decisiones y proyectos. De las
  siete alertas de atención, **cuatro** eran el recuento de una lista que estaba en la misma página.
- **Regla con la que se reordenó:** un dato está en Inicio si pide una acción o es señal de salud, y **si tiene lista
  aquí, no tiene además contador ni alerta**. Está escrita en la cabecera de `context/home.ts` y sostenida por los
  tests (comprueban que la bandeja y los pagos ya **no** generan alerta).
- **Qué cambió:** bloque de **Dinero** arriba (te deben · debes · neto · retrasado, por moneda y con importes — antes
  el dinero sólo existía como «2 pagos retrasados», que no dice si son 40 € o 4.000 €) · **tres** contadores en vez de
  cinco (fuera Clientes, Decisiones y Proyectos activos) · «Requiere atención» sólo con lo que no sale en otro bloque ·
  decisiones **en revisión** en vez de «recientes» · tareas en **vencidas · hoy · próximos 7 días** más «N sin fecha» ·
  estado del sistema en una línea · actividad reciente a 5.
- **Agujero real que se tapó de paso:** Home mostraba `dueDate = hoy` **exacto**, así que una tarea para mañana —o sin
  fecha— no se veía desde aquí hasta que ya era tarde.
- **Bloc de notas rápidas (M44):** tabla `quick_notes` y dos salidas, convertir (tarea/decisión/conocimiento/por
  revisar) o descartar; en los dos casos la nota se borra y queda el rastro en auditoría. El owner lo quiso **aparte**
  de la bandeja de conocimiento, sabiendo que ésta ya hacía capturar → promover. Ver el detalle en el BUILD_LOG.
- **Lo que queda fuera a propósito:** el bloc no se espeja a Notion, no tiene búsqueda ni paginación (tope de 50: si
  crece tanto, lo que hay que hacer es vaciarlo) y no admite más destinos que esos cuatro — añadir uno es una línea en
  `QUICK_NOTE_DESTINATIONS` y su caso en `fileQuickNote`.

- **Addendum 2026-12-29 (fase 4 del plan UI/UX) — ✅ confirmado por la owner el 2026-12-29** («me valen los cuatro»). El plan pedía «cuatro
  indicadores que se pueden pulsar: tareas de hoy, eventos de hoy, requieren atención y cobros pendientes» y a la vez
  «se respeta F-39». Las dos cosas no caben enteras: tres de esos indicadores tienen su lista en la página. Se hizo
  así: los indicadores son el **índice** de sus bloques (el número lleva al bloque con un ancla) y el bloque **ya no
  repite el número** en su título, de modo que la misma cosa sale **dos** veces (resumen + lista), no tres como antes
  de F-39. «Cobros pendientes» no tiene lista en Inicio (va a MariFer) y por eso salió de la franja de dinero. La regla
  queda así: **un resumen arriba que lleva a su lista sí; un segundo contador o una alerta de lo mismo, no.**

### F-38 · Las políticas de archivado: dos «archivados» que no se hablaban, sin cascada y sin forma de borrar ✅ RESUELTO (2026-09-27)

- **Hallado en:** repaso pedido por el owner («controla todas las políticas de archivar… y encuentra posibles fallas»).
  Lo que él esperaba: que lo cerrado o marcado para archivar pase solo a una lista dedicada, salga de las vistas, y que
  ahí se pueda **eliminar para siempre**.
- **Lo que YA funcionaba (y no se ha tocado):** las 17 consultas de lista, la búsqueda global y las secciones de las
  fichas filtran `archived_at`; el barrido corre **a diario** (no semanal: más a menudo que lo pedido); la purga por
  retención recorre las 19 entidades en orden hijo→padre y reporta lo que una FK bloquea; la reconciliación del sync
  archiva lo que desaparece del origen y lo restaura si vuelve.
- **Las ocho fallas encontradas y qué se hizo con cada una:**
  1. **🔴 `ARCHIVED` era un VALOR DE ESTADO en ocho entidades y no archivaba nada** (proyecto, entregable, decisión,
     conocimiento, reutilizable, portafolio, objetivo, área). El registro seguía en su lista, no llegaba a Archivados y
     la purga no lo veía. → El valor **se retira de los selectores** (`selectableStatus`, test que lo vigila) y pasa a
     ser un **estado terminal** que el barrido archiva de verdad, incluidas las filas que ya lo tenían. `goal` y
     `strategic_area` pierden el campo de estado: sus dos únicos valores eran ACTIVE/ARCHIVED, o sea el archivado.
  2. **🟡 Sólo las oportunidades se archivaban solas.** → Barrido nuevo `sweep.terminal_archive` (ACT-16): 7 días en un
     estado de cierre (proyecto CLOSED, servicio/capacidad/recurso RETIRED, decisión SUPERSEDED, reutilizable
     DEPRECATED, y `ARCHIVED`). La edad se mide con `updated_at`, así que editar reinicia el reloj. **Las tareas no
     entran**: tienen su propia retención (se borran, no se archivan) y meterlas sería doble circuito.
  3. **🔴 En Archivados sólo se podía RESTAURAR.** El borrado definitivo existía únicamente como política global por
     antigüedad, que por defecto es «conservar siempre». → `purgeArchivedByIds` + `POST /api/v1/purge` + acción
     **«Eliminar definitivamente»** en la barra de selección (la barra ahora admite dos acciones a la vez).
  4. **🟡 Archivar un padre no archivaba a sus hijos, y eso bloqueaba la purga para siempre** (la FK de una tarea viva
     impide borrar su proyecto; el barrido lo contaba en `blocked` y lo reintentaba a diario sin avanzar nunca). →
     `ARCHIVE_CASCADE`/`cascadeArchive`: proyecto → tareas y entregables, tarea → subtareas, oportunidad → tareas de
     preventa (esta última ya existía inline y ahora comparte el mismo punto). Documentos, recursos, decisiones y
     portafolio **no** se arrastran a propósito: existen por su cuenta. Al restaurar vuelven sólo los hijos con la
     misma marca de tiempo que el padre, así que un hijo archivado aparte no revive.
  5. **🟡 Dos fugas de archivados a la vista:** `listProjectAssets` (los reutilizables archivados seguían saliendo en la
     ficha del proyecto — la más visible) y `listProjectTasks` (el endpoint devolvía tareas archivadas; el comentario de
     `listOpportunityTasks` decía «mismo criterio que las de proyecto», que era falso). También `listSectors` contaba
     sectores de archivados, `listAssetProjects` no filtraba proyectos archivados y **`taskCountsByProject` contaba
     tareas archivadas**, así que la lista de proyectos y su ficha daban progresos distintos. → Los cinco filtrados.
  6. **🟡 Tres entidades archivables sin forma de archivarlas:** Biblioteca/Procesos (`knowledge_item`), Aprendizaje
     (`learning_item`) y `task`. → Botón «Archivar» en las dos primeras; en tareas convive con «Borrar» (que es
     definitivo y sigue siendo el atajo de siempre).
  7. **🟢 Lo que viene de fuera vuelve:** purgar un registro que sigue existiendo en Twenty/Notion/GitHub se lleva su
     `external_identity` —toda la idempotencia— y el siguiente sync lo recrea. → No se puede evitar (CT no manda en el
     origen), así que **se avisa en la confirmación** del borrado.
  8. **🟢 Detalles de la pantalla:** los contactos se listaban por **email** (sin email, «(sin nombre)» aunque tuvieran
     nombre) → `nameCol` pasa a ser una expresión nombre→email; no se decía **por qué** estaba archivado → columna
     **Motivo** (del `metadata.reason` del audit, con faceta); y un archivado **seguía siendo editable por URL**
     (`?rec=`, que es como enlaza la Actividad reciente) → el panel se abre congelado con un aviso.
- **Decisión de producto que lo enmarca (owner):** clientes, contactos y oportunidades **no se archivan desde CT** en
  ningún caso: aparecen o desaparecen según lo que viva en Twenty. Se retiran sus botones (dos listas, dos secciones de
  la ficha de cliente y la pestaña de archivadas), `setArchived` rechaza al actor USER y lo deja pasar al SYSTEM (el
  sync sigue archivando lo que desaparece del pull y moviendo una Person que cambia de rol), y en Archivados esos
  grupos salen **sin «Restaurar»**, sólo con «Eliminar definitivamente».
- **Lo que encontró el e2e nuevo (J17), ya arreglado:** el borrado por selección **no borraba** un proyecto con hijos
  archivados —la FK del hijo bloqueaba al padre, el mismo fallo del punto 4 repetido en el camino nuevo—, así que
  `purgeArchivedByIds` arrastra ahora a los hijos archivados (recursivo por las subtareas) con un registro de lo ya
  procesado: una subtarea cuelga de **dos** padres (su tarea madre y el proyecto) y se contaba dos veces, porque
  borrar una fila que ya no existe no da error.
- **Lo que queda fuera a propósito:** editar por API un registro archivado sigue siendo posible (el bloqueo es de
  panel; sólo `opportunity` lo rechaza en el comando desde antes) y `listArchived` sigue sin `LIMIT` — dos cosas que
  sólo importan cuando el volumen crezca, anotadas aquí para no descubrirlas dos veces.

### F-37 · Entrar por la red local: el login rechazaba el origen (y las apps del servidor sólo se alcanzaban por el tailnet) ✅ RESUELTO (2026-09-27) · ❌ el interruptor de Twenty/n8n/Zammad (2026-12-27)

- **⚑ Cierre (2026-12-27):** lo que quedaba era una acción en el servidor casero, que se apagó el 2026-12-26. Se
  descarta: en un VPS con IP pública el acceso «por la LAN» no existe y la pregunta es otra (qué se expone y cómo).
  El código (`BETTER_AUTH_ALLOWED_HOSTS`) sigue y sirve para cualquier máquina.

- **Hallado en:** el owner («el otro día intenté entrar en Control Tower desde la IP de la red local y me dijo que el
  origen no era permitido, que sólo puedo entrar desde la tailnet. Lo mismo para Twenty y todas las apps que tenga
  hosteadas en mi vibox»).
- **Lo que NO era:** un problema de red ni de puertos. `CONTROL_TOWER_APP_IFACE="${DOCKER_IFACE}"` = `0.0.0.0` en
  `nbs-apps/envs/.env.prod`, así que el 4272 ya escuchaba en la LAN. Lo que rechazaba era **el login**: Better Auth
  valida el `Origin` de las peticiones de auth contra su `baseURL`, que es UNA, y devuelve 403 para cualquier otra.
  El chequeo CSRF propio de CT (`lib/api.ts`) no tenía nada que ver: compara `Origin` contra `Host`, que por la LAN
  coinciden.
- **Cómo se resolvió (CT):** `BETTER_AUTH_ALLOWED_HOSTS` — lista de hosts admitidos (con comodines) que hace que
  Better Auth derive su `baseURL` de cada petición y la valide contra esa **allowlist**. Lógica pura en
  `apps/web/lib/auth-access.ts`; el test `auth-access.test.ts` monta Better Auth de verdad (adaptador en memoria) y
  comprueba el 403 de antes, los tres accesos de ahora y que un `Origin` ajeno con `Host` permitido sigue rechazado.
  Añadido `BETTER_AUTH_SECURE_COOKIES` porque una cookie `Secure` no viaja por http: sin él, entrar por
  `http://<IP>:4272` con `BETTER_AUTH_URL` https inicia sesión y no la guarda.
- **Cómo se resolvió (Twenty, n8n, Zammad):** caso contrario — sus puertos están atados a la IP de Tailscale y **cada
  app admite una sola URL propia**, así que la única vía que sirve para LAN y tailnet a la vez es Caddy (ya escucha en
  todas las interfaces y las alcanza por `noboolsheet_network`). Añadidos los bloques
  `twenty|n8n|zammad.noboolsheet.local` con `tls internal`, y las tres aprenden su URL por variable
  (`TWENTY_PUBLIC_URL`, `N8N_PUBLIC_*`, `ZAMMAD_PUBLIC_FQDN`) **con el comportamiento actual por defecto**.
- **Lo que queda (acción del owner, no código):** esas variables están **comentadas** en `nbs-infra/envs/.env.prod`.
  Activarlas cambia la URL canónica de cada app y depende de dos cosas que no se pueden comprobar desde el Mac: que
  `*.noboolsheet.local` **resuelva a la IP de vibox desde la LAN** (router/Pi-hole o `/etc/hosts`) y que el
  dispositivo acepte la **CA interna** de Caddy. Al activar Twenty hay que actualizar también `TWENTY_CRM_URL` en
  `apps/control-tower/.env.prod` (es la URL del enlace «Abrir en el CRM»). En CT hay que poner
  `BETTER_AUTH_ALLOWED_HOSTS` en su `.env.prod` del servidor y redesplegar.
- **De paso, documentación que se contradecía:** el `CLAUDE.md` raíz y `nbs-infra/docs/CONVENTIONS.md` prohibían
  publicar un `prod` en `0.0.0.0` mientras los `envs` lo hacían desde siempre. Ahora dicen lo que es (en vibox
  `0.0.0.0` = LAN + tailnet, sin IP pública ni puertos abiertos) y el punto 5 del `SECURITY_CHECKLIST` («forzar Caddy
  o aceptar HTTP en la LAN») queda **decidido** por el owner.

### E-15 · Notas y comentarios por registro ✅ RESUELTO (2026-09-26)
- **Hallado en:** sesión 27.
- **Qué falta:** no hay tabla de comentarios ni sitio donde escribir texto libre asociado a un registro. Hay
  **historial de auditoría** (qué campo cambió, cuándo y quién, F-4) pero eso responde a «qué pasó», no a «qué
  hablamos». Hoy no hay dónde apuntar *«hablado con el cliente, mueve la entrega a marzo»* salvo el campo
  `description` de la propia entidad, que se sobrescribe.
- **Valoración:** de todos los huecos de producto de la sesión, **es el único que consideraría una ausencia real**
  y no un «estaría bien». En un CRM propio es lo primero que se echa de menos.
- **Qué haría falta:** una tabla `notes` (organización + `entity_type`/`entity_id` + autor + cuerpo + fechas,
  como `change_events`), su endpoint y un bloque en el panel lateral junto a «Historial». Ojo con la retención:
  entidad nueva ⇒ sitio en `PURGE_ORDER` (ver convenciones de `CLAUDE.md`).

**✅ RESUELTO (2026-09-26).** Cómo, y las decisiones que se tomaron por el camino:

- **Tabla `notes`** (migración `0025_m41_notes.sql`): `organization_id` + `entity_type`/`entity_id` + `body` +
  `created_by_user_id` + fechas, **polimórfica como `change_events`** (sin FK al registro), con índice por
  `(entity_type, entity_id)` y un CHECK que rechaza el cuerpo vacío. El autor es **nullable**: si algún día se
  borra un usuario, la nota sobrevive sin autor en vez de bloquear el borrado.
- **Decisiones del owner:** lista **plana** (sin hilos ni respuestas; una sola usuaria) · **NO se espeja a
  Notion** (`note` fuera de `NOTION_MIRRORED`: es trabajo interno y el cuerpo de la página de Notion ya lo
  escribe ella) · vale para **todas las entidades con panel**, no una por una.
- **`NOTE_TARGETS`** (`packages/application/src/notes/index.ts`) es la allowlist, con el mismo papel que
  `ARCHIVABLE` en el archivado: sin ella, un `entityType` mal escrito crearía notas que **no se ven desde
  ninguna pantalla** y sin error. Un test nuevo (`apps/web/lib/record-registry.test.ts`) ata las dos listas.
- **Una nota NO es archivable a propósito** (no entra en `ARCHIVABLE` ni en `PURGE_ORDER`): no es un registro de
  la aplicación. Se borra, y sólo su autor (o un ADMIN+) puede editarla o borrarla.
- **El borrado, que era el riesgo real:** al ser polimórfica no hay FK que arrastre las notas, así que los
  **tres** caminos de borrado duro tenían que limpiarlas. En vez de repetir la limpieza en tres sitios,
  `deleteExternalTraces` pasa a ser **`deleteRecordTraces`** (exportado desde `maintenance/archive.ts`) y ahora
  se lleva `external_identities` + `outbox_events` + **`notes`**; lo llaman la purga de archivados, `deleteTasks`
  y la purga de tareas completadas. **Hallazgo de paso:** la purga de tareas completadas **no limpiaba nada** —
  la misma trampa que M40 arregló en la purga de archivados: dejaba la identidad de sync huérfana y, con ella, un
  registro que no volvía nunca desde su origen. Arreglado con el mismo helper.
- **UI:** bloque «Notas» en el panel lateral (`components/ui/record-notes.tsx`), **encima** del historial y
  **desplegado**, no colapsado: una nota que hay que descubrir pulsando no cumple su función. Se escribe en un
  textarea, se listan la más reciente arriba con autor y fecha (marca «editada» si cambió), y las propias se
  editan o se borran en línea. El texto conserva los saltos de línea.
- **Bug encontrado al hacerlo:** el registro del panel llama `learning` a lo que la auditoría llama
  `learning_item`, así que el bloque **«Historial» de un aprendizaje salía siempre vacío** (F-4 preguntaba por un
  tipo que nadie escribe). Resuelto con `auditEntity` en el `RecordSpec` —el nombre canónico— que usan ahora
  historial y notas; el test nuevo impide que vuelva a divergir.
- **Endpoints:** `GET`/`POST /api/v1/notes` (`?entity=&id=`) y `PATCH`/`DELETE /api/v1/notes/[id]`, con
  `parseId` y la auditoría guardando a qué registro pertenece la nota (`metadata.targetType`/`targetId`).
- Verificado: `pnpm -r typecheck` · `pnpm lint` · `pnpm test` · `pnpm build` · **`pnpm test:integration` (186/186,
  con `notes.test.ts` incluido: los 4 casos, los dos de notas huérfanas entre ellos)** · **e2e por journeys (69/69,
  con el **J16** nuevo que prueba las notas por HTTP)**.

### E-16 · Adjuntos ❌ DESCARTADO (2026-09-26, decisión del owner)
- **Hallado en:** sesión 27.
- **Qué falta:** no hay forma de adjuntar un fichero a un registro. Todo fichero vive fuera (Drive/Notion) y en CT
  sólo queda la referencia.
- **Corrección del enunciado (2026-09-26):** decía «no hay **ni un** `input type="file"` en toda la aplicación» y eso
  ya no es cierto: hay **uno**, la **foto de perfil** (`components/settings/profile-photo.tsx`), que redimensiona la
  imagen en cliente a 256 px y la guarda como **data URL** en `users.image` vía Better Auth. No es almacenamiento de
  ficheros ni contradice la decisión congelada —no hay disco, ni rutas, ni servir archivos—, pero es el precedente a
  tener en cuenta si algún día se abre el caso acotado.
- **Matiz importante:** esto es **coherente con la decisión congelada** de que CT guarda referencias y nunca
  contenido de ficheros. La consecuencia práctica es que un contrato firmado o el logo de un cliente no tienen
  sitio propio. **Decisión del owner pendiente:** o se acepta (y entonces esto se cierra como ❌ descartado), o se
  admite un caso acotado (p. ej. sólo en Pagos, con el fichero en disco del servidor y la ruta en la DB).
- **❌ DESCARTADO (2026-09-26, owner): se acepta el modelo actual.** Todo fichero vive en **Drive** y Control Tower
  guarda el enlace. Motivo: es la decisión congelada («sólo referencias, nunca contenido») y el hueco de producto que
  de verdad dolía —no tener dónde apuntar lo que se habla— era **E-15**, ya resuelto. El precio aceptado es un paso
  manual: subir a Drive y pegar el enlace.
- **Si algún día se retoma, el orden recomendado es C antes que B:** (C) ampliar el precedente que ya existe —la foto
  de perfil guarda un **data URL en la propia DB** (`users.image`)— a imágenes pequeñas con un tope duro, sin disco ni
  rutas nuevas y con el `pg_dump` siguiendo siendo el backup completo; (B) fichero en disco del servidor, que es la
  opción con consecuencias ocultas: ruta autenticada para servirlo, tope de tamaño, borrado al purgar el registro y,
  sobre todo, **estado fuera de Postgres** — el backup deja de ser sólo `pg_dump`.

### E-17 · Sacar datos: exportación de negocio e informes de evolución 🟢 futuro
- **Hallado en:** sesión 27.
- **Qué falta, dos cosas relacionadas:**
  - **Exportar:** se exporta a CSV lo que menos falta hace —procesos, envíos y lotes de log (F-24)— y no se puede
    sacar la lista de clientes, los proyectos ni los pagos. Tampoco hay importación masiva: los datos sólo entran a
    mano o por integración.
  - **Informes:** el snapshot de Inicio está bien pero es una foto fija. No hay nada de **evolución**: ingresos por
    mes, tasa de conversión del pipeline, tiempo medio de cierre. Con Pagos (0019/m35) y Oportunidades ya
    modelados, **los datos ya están**; falta la lectura.
- **Qué haría falta:** para exportar, reutilizar el patrón de `jobs/export` (ya existe y funciona) sobre las
  queries de lista. Para informes, consultas de agregación por mes + una vista; nada de esquema nuevo.

### E-18 · Oportunidades: tres campos de CT que no viajan a Twenty 🔴 ABIERTO — necesita decisión del owner
- **Hallado en:** sesión 34, al aplicar [ADR-008](./adr/ADR-008-opportunity-state-machine.md) (CT como máquina de
  estados). El owner pidió explícitamente *«determinar si habrá algún dato que viva en CT pero que no vaya a ser
  reflejado en Twenty»*.
- **Lo que hay:** tres columnas de `opportunities` sin contrapartida en el sync, hoy **siempre vacías** en las
  oportunidades importadas (que a partir de ahora son todas):

  | Campo CT | ¿Existe en Twenty? | Por qué está vacío |
  |---|---|---|
  | `primary_contact_id` | Sí, `pointOfContact` | El mapper **no lo mapea** ni en el pull ni en el push |
  | `source` | No | El pull no lo rellena; sólo lo llenaba la creación manual, que ya no existe |
  | `notes` | No como campo (Twenty usa registros *Note* relacionados) | Ídem |

- **Cómo está mientras tanto:** los tres quedan **de solo lectura** en el panel y en la ficha (`readOnly: true` en
  `record-registry.ts`) y siguen en la tabla. No se ha borrado nada: retirar columnas es irreversible y la decisión es
  del owner.
- **Las tres salidas posibles:** (a) **mapearlos al sync** —`pointOfContact` es el único que Twenty puede dar, y
  exigiría resolver el contacto por `external_identities` en el pull—; (b) **conservarlos como datos propios de CT**,
  lo que obliga a reabrir un endpoint de edición **acotado a esos campos** (no el `updateOpportunity` general, que se
  retiró a propósito); (c) **retirarlos del modelo** con una migración.
- **Nota:** lo que sí es CT-only y NO está en duda: `closed_at`/`archived_at` (contabilidad de la máquina de estados)
  y las **tareas de preventa** (`tasks.opportunity_id`), que nunca han ido a Twenty.

### F-44 · Correcciones inmediatas del análisis UI/UX de 2026-12-27 ✅ RESUELTO (2026-12-27, fase 0 de `UIUX_PLAN_2027.md`)

- **De dónde sale:** el análisis heurístico de la interfaz que encargó la owner (`~/Downloads/Analisis UI_UX.docx`),
  contrastado con el código en `89bc391`. El detalle de cada punto y dónde se arregla está en la tabla de la fase 0
  de `docs/UIUX_PLAN_2027.md`.
- **Lo que queda abierto** (se tacha cada punto al cerrarlo):
  1. ~~«Más usados» muestra nombres que no son su destino (tres «Inicio», una oportunidad que lleva al tablero).~~
     ✅ 2026-12-27. El nombre de las páginas fijas sale ahora de `apps/web/lib/nav.ts` (`NAV_SECTIONS` + `PAGE_TITLES`)
     y se calcula al pintar, sin leer el DOM; el `<h1>` sólo se lee en las fichas con id. Cada acceso lleva su sección
     («Integraciones · Sistema»). La clave de `localStorage` pasó a `v2`, para olvidar lo mal guardado. `nav.test.ts`
     falla si se añade una página fija sin nombre o si queda un nombre de una ruta que ya no existe.
  2. ~~La tarjeta de oportunidad repite el estado tres veces.~~ ✅ 2026-12-27. Fuera el `StatusBadge`: la etapa
     exacta se ve sólo en el desplegable, y la cabecera de la columna dice en su tooltip qué etapas agrupa. La tarjeta
     lleva nombre, empresa, cierre estimado, desplegable y «Abrir en Twenty ↗» (con la URL de `external_identities`).
     El «Próximo seguimiento» del análisis no se pone: CT no tiene ese dato.
  3. ~~Una oportunidad sale «Sin cliente» aunque en Twenty tiene empresa («To Drink»).~~ ✅ 2026-12-27.
     - **Causa:** en Twenty esa oportunidad **no tiene `companyId`**. «To Drink» y «Avocatissimo» están en dos campos
       de texto de la oportunidad (`companyName`, `contactName`), pensados para el prospecto que aún no es empresa
       del CRM, y el pull no los traía.
     - **Arreglo:** migración **M50** (`0034_m50_opportunity_prospect_names.sql`, `opportunities.company_name`/
       `contact_name`). El mapper los lee, el sync los escribe (`null` si en Twenty se vacían) y quedan bloqueados como
       de Twenty en `FIELD_OWNERSHIP`. Se ven en la tarjeta, la ficha y el panel cuando no hay cliente.
     - **Nombres de campo:** fijos, no configurables como los roles; en un Twenty sin esos campos no llega nada.
     - **Probado:** con un sync real contra el Twenty local.
  4. ~~El estado Activo/Inactivo de Clientes no dice que es propio de CT.~~ ✅ 2026-12-27.
     - **Verificado:** `TWENTY_MIRRORED` sólo contiene `opportunity`, así que el estado del cliente nunca se envía.
     - **Cambio:** el campo lleva `localOnly` en el registro y el panel dice «Propio de Control Tower: no se envía a
       Twenty».
  5. ~~Conviven «Portfolio» y «Portafolio», y hay anglicismos en la interfaz (*learning path*, *check*, *sync*).~~
     ✅ 2026-12-27. Repaso de `es.ts` con un grep de anglicismos. Cambios: «Portafolio», bandeja, ruta de
     aprendizaje, sincronización, «conexión comprobada: {fecha}» (antes «check:», que se confundía con la hora del
     sync) e «Identificador» en lugar de «Slug». También se corrigió la guía, que decía «Sync now» y que los campos
     de un cliente se podían editar en CT (no es así desde ADR-009).
     Se quedan a propósito: Twenty/Notion/Drive (nombres propios), «token» y «webhook» en la configuración técnica
     de canales (pasan a Sistema en la fase 7) y «SOP», que es como la owner llama a sus procesos.
  6. ~~«Desconectar» está junto a «Sincronizar ahora» y con el mismo peso.~~ ✅ 2026-12-27. Ahora va dentro de un
     menú «•••» (`components/ui/dropdown-menu.tsx`, primitiva nueva y accesible: Escape, flechas, foco), en rojo.
     Sigue confirmando con `confirm()` hasta que exista `ConfirmDialog` (fase 1).
  7. ~~«Purgar ahora» está junto a los ajustes normales y no dice cuánto va a borrar.~~ ✅ 2026-12-27.
     - **Era peor de lo que decía el análisis:** el botón borraba **al primer clic, sin ninguna confirmación**.
     - **Ahora:** los tres botones están en una sección **«Zona de peligro»** al final de Ajustes, sólo para la
       propietaria. El primer clic pide el recuento (`GET` de cada `/api/v1/maintenance/purge-*`, que no borra) y
       enseña cuántos registros se van, qué son, que no se puede deshacer y qué pasa después. Sólo el segundo botón,
       «Borrar N definitivamente», borra. Sin política o sin nada que borrar, se dice y no se ofrece seguir.
     - **Recuentos:** `countPurgeableArchived`, `countPurgeableCompletedTasks` y `countPurgeableReviewed` comparten
       la condición con su purga, para que no puedan desalinearse. Lo vigila `retention.test.ts`.
  8. ~~El aviso de autoguardado está al final del panel.~~ ✅ 2026-12-27.
     - **Dónde está ahora:** en la cabecera del panel, al lado del título, con `role="status"`.
     - **Estados:** Autoguardado · Editando… · Guardando… · ✓ Cambios guardados · No se pudo guardar · Reintentar.
       «Reintentar» repite el último envío fallido.
     - **Fuera a propósito:** el estado «conflicto (cambió en origen)» que propone el análisis. Hoy no hay forma de
       detectarlo, porque el PATCH no compara versiones.
  9. ~~Los selectores vacíos muestran un «—».~~ ✅ 2026-12-27.
     - **Texto nuevo:** «Seleccionar {campo}…» (`select.choose`); un campo puede fijar el suyo con `placeholder` en
       el `RecordSpec`.
     - **Vaciar:** la opción se llama «Quitar selección» y sólo sale si hay algo elegido (`clearLabel` nuevo en
       `SearchableSelect`).
     - **Desplegables de enum:** su opción vacía usa el mismo texto.
  10. ~~Los botones dicen «Nuevo» para todo, y aparece «Nuevo · Pago» también para los ingresos.~~ ✅ 2026-12-27.
      - **Textos:** `create.<entidad>` en el diccionario («Nueva colaboración», «Registrar factura», «Registrar
        movimiento», «Crear objetivo», «Añadir recurso»…). Los lee `createLabel()` (`record-registry.ts`), y lo usan
        `NewRecordButton` y el título del panel en creación.
      - **Guarda:** un test exige uno por cada entidad creable.
      - **Lo que ya estaba:** los botones contextuales ya tenían su texto. Procesos dice «Nuevo proceso».
  11. ~~Falta `Europe/Rome` en la lista de zonas horarias.~~ ✅ 2026-12-27 (código). Ya está en la lista de Ajustes.
      **Pendiente de la owner (dato):** la organización sigue en `Europe/Madrid`. Es el mismo huso que Roma, así que no
      cambia ninguna hora, pero conviene elegir Roma en Ajustes › Organización.
  12. ~~El buscador no distingue registros con el mismo nombre.~~ ✅ 2026-12-27.
      - **Qué trae cada resultado:** `meta` con códigos (subtipo, estado, versión y proveedor de origen, este último
        sacado de `external_identities`). La vista compone una segunda línea, por ejemplo «Repositorio · Activo ·
        GitHub». Lo prueba `search.test.ts`.
      - **⚠ Hallazgo:** los dos «alondra» reales son **el mismo repositorio duplicado**: uno entró por Notion y otro
        por GitHub, con la misma `repository_url`. El buscador ya los distingue, pero lo que hay que hacer es que la
        owner archive uno de los dos. No se borró nada.
        **✅ 2026-12-28, archivado a petición de la owner.** El bueno es `60cc2c30…`, que tiene identidad de GitHub y
        de Notion. El duplicado, `55e2d427…`, venía de una **segunda página de Notion** (`3e7becf2…`). Se archivó con
        `archiveRecords` en nombre de la owner (queda en `audit_logs`) y no se envió nada a Notion. Como lo archivó
        una persona y no el sync, la reconciliación no lo restaura. **La página sigue en Notion**: si la owner la
        borra allí, no pasa nada más.

### E-21 · Lo que el plan de rediseño UI/UX deja fuera 🟢 DIFERIDO (2026-12-27)

- **Diferido:**
  - dashboard personalizable (reordenar, ocultar y redimensionar widgets);
  - notificaciones al usuario, que dependen de HAB-1;
  - redimensionar columnas y virtualización de tablas, que con `LIST_LIMIT` no hacen falta todavía.
- **❌ Descartado (owner, 2026-12-27):**
  - el **selector de «ámbito profesional»** y los dashboards por ámbito, por lo mismo que los seis espacios de E-20
    (ADR-011). Si se separa Management Academy, será con permisos (E-11), no con un filtro visual;
  - **volver a la barra superior**, porque se queda la barra lateral de `89bc391`;
  - **arrastrar en el kanban de oportunidades**, que sigue igual que en B-1;
  - **los skeletons**, retirados el 2026-09-01.

### F-45 · Tres fallos menores vistos en la fase 2 del plan UI/UX ✅ RESUELTO (2026-12-28)

- **El contador de tareas vencidas de Inicio contaba las archivadas.** Su consulta no filtraba `archived_at`. Ahora la
  condición vive una sola vez (`overdueTaskWhere` en `context/home.ts`) y la usan Inicio y el contador de la barra
  lateral (`getNavCounts`), así que no pueden volver a discrepar.
- **Inicio pintaba la fecha de las tareas en crudo** (`2026-12-20`) en «Vencidas» y «Trabajo de hoy». Pasa por
  `formatDate`.
- **El anillo de foco global no se podía sobreescribir**: estaba fuera de `@layer` y ganaba a cualquier utilidad de
  Tailwind. Se movió a `@layer base` (`globals.css`; anotado en `DESIGN_TOKENS.md`).

### F-48 · Revisión del proyecto (ponytail-audit): diecinueve arreglos de dinero, sync, seguridad y limpieza ✅ RESUELTO (2026-12-30)

- **Hallado en:** una revisión completa que pidió la owner (dinero y fechas, sync y worker, seguridad y API). Se
  arreglaron los diecinueve puntos del informe, en dos tandas (del 1 al 11 y del 12 al 19).
- **Cómo se resolvió, uno por uno:**
  1. **Fecha de pago.** Antes era siempre la del clic: un cobro del 20/12 apuntado el 5/1 contaba en el año siguiente.
     `paidAt` es opcional en `createPaymentSchema`, `updatePaymentSchema` (sólo se aplica a un movimiento ya pagado),
     `updatePaymentStatusSchema` y `updateFiscalObligationStatusSchema`. En el panel es el campo «Fecha de pago», que
     sale sólo si está pagado. El panel recorta a día los campos `date` que llegan como marca de tiempo (`fieldStr`).
  2. **La rotación del outbox borraba los FAILED**, y con ellos el guard de F-22 y la fila de «Envíos fallidos».
     `FINISHED_OUTBOX` = PROCESSED + DISCARDED (`jobs/log-rotation.ts`). El test pasa a exigirlo.
  3. **`hardDelete` sin transacción.** Una purga bloqueada por la FK ya había borrado las fases y los reutilizables
     del proyecto. Ahora todo va en una transacción y, si falla, el registro se queda entero.
  4. **La pausa daba por hecho lo que no se hacía.** Un push en pausa lanza `OutboxDeferred` (`outbox/index.ts`): el
     evento vuelve a PENDING al cabo de 60 s, sin gastar intento, y mientras tanto protege el registro del pull. Los
     syncs lanzados a mano llevan `payload.manual` y se saltan la pausa, como ya decía `runAutomationNow`.
  5. **Un cobro en otra moneda saldaba la factura.** `assertInvoiceCollectable` exige la misma moneda
     (`INVOICE_CURRENCY_MISMATCH`, también al cambiar sólo la moneda del cobro). `updateInvoice` rechaza cambiar la
     moneda de una factura con cobros y bajar el total por debajo de lo cobrado.
  6. **Un vencimiento seguía pagado con su movimiento archivado.** `cascadeArchive` llama a `followPaymentArchive`:
     archivar el movimiento devuelve el vencimiento a PENDING y restaurarlo, a PAID. Volver a pagarlo desarchiva el
     movimiento.
  7. **El archivado por sync no arrastraba a los hijos.** `reconcileMissing` llama a `cascadeArchive` al archivar y al
     restaurar (con la marca previa, como `setArchived`).
  8. **Quitar la empresa en Twenty no desenlazaba.** En el UPDATE de contactos y oportunidades, sin empresa ⇒ `null`.
     Si la empresa existe pero aún no está en CT, el enlace se deja como está.
  9. **El watchdog medía el tick entero** y podía matar el worker en el sync de las 7:00. `tickStartedAt` y el
     heartbeat se reinician antes de cada job.
  10. **Integración contra dev con el worker levantado.** El worker se comía los eventos del outbox de los tests y los
      mandaba al Twenty de dev. Ahora CLAUDE.md dice que hay que parar el worker antes.
  11. **Redirección abierta en el login.** `?next=` sólo acepta rutas propias (empieza por `/`, ni `//` ni `/\`).
- **Tests nuevos:** `finance.test.ts` (fecha de pago, moneda, vencimiento ↔ archivado, purga bloqueada),
  `sync-reconcile.test.ts` (cascada del sync y desenlace de la empresa) y `automation.test.ts` (`OutboxDeferred` y
  rotación sin FAILED).
- **Segunda tanda, del 12 al 19 (2026-12-30, mismo día):**
  12. **Año y mes en la zona de la organización.** `financeSummary`/`financeMonthly` cortan el año con
      `zonedWallToUtc` (ahora exportado de `sync-calendar.ts`) y agrupan el mes `at time zone '<tz>'`. La zona va
      literal y validada (`orgTimezoneOf`): un parámetro no sirve, porque Postgres ve distintos el del SELECT y el del
      GROUP BY. Sin zona configurada, UTC.
  13. **Una base de Notion rota ya no corta las demás.** `runNotionSync` la apunta como saltada y sigue. Si fallan
      **todas**, lanza el error, porque entonces es el token y el job tiene que reintentarse.
  14. **Fuerza bruta con un `X-Forwarded-For` inventado.** No se arregla con `trustedProxies`: Next.js sólo rellena
      esa cabecera si no viene, y no expone la IP del socket, así que con el puerto accesible la IP la pone el
      cliente igual. Se añadió un **tope global** de login sin mirar la IP (20 cada 5 min, ver `SECURITY_CHECKLIST.md`).
      Para un VPS, lo que manda es atar el puerto (ya estaba en `DEPLOYMENT.md`).
  15. **Webhook del Inbox:** cuerpo acotado a 128 KB, leído en streaming, y una cubeta de rate-limit común.
  16. **Push a Notion por id.** Las specs llevan `get` (`byId` para las que son un `select` a pelo de su tabla, y
      `listProjects({ id })` para las colaboraciones). Recursos y Aprendizaje siguen con la lista: son cortas y su
      fila lleva joins.
  17. **Tests:** año en la zona (`finance.test.ts`) y una base de Notion rota (`notion-entity-sync.test.ts`). Los del
      2, 3, 4 y 7 ya entraron en la primera tanda.
  18. **Motor de SOP borrado** (`packages/domain/src/sop/`, 653 líneas, junto con sus claves de i18n). Ver la nota de
      E-19 más arriba.
  19. **Exports sin uso borrados:** `MetricCard`, `currencyOptions` (+ el tipo `CurrencyCode`), `getQueryStats` y
      `reviewItemNotPromoted`. **Se conservan a propósito** `unlinkServiceCapability` (el owner lo dejó como
      andamiaje el 2026-09-01) y `formatTime` (CLAUDE.md lo nombra como la forma de pintar horas).

### F-49 · Segunda revisión (ponytail-audit): veinte arreglos ✅ RESUELTO (2026-12-30)

- **Hallado en:** la segunda pasada que pidió la owner tras F-48 (UI de MariFer, mappers y adapters de Drive/Git/
  Calendar, esquemas Zod uno a uno y las funciones de aplicación de los handlers). Informe numerado del 1 al 20; la
  owner pidió arreglar del 1 al 11 y luego del 12 al 20. Tests: `tests/integration/review-f49.test.ts` (uno por arreglo que toca la base),
  `notion/props.test.ts`, `context/calendar-days.test.ts` y uno nuevo en `drive/client.test.ts`.
- **Cómo se resolvió, uno por uno:**
  1. **Un campo obligatorio vaciado se guardaba como 1970 o como 0.** `z.coerce.date()` convierte `null` en 1970 y
     `z.coerce.number()` convierte `null` y `""` en 0, así que vaciar el importe de un cobro lo sacaba de los totales
     sin error. Lo empeoró `paidAt` de F-48 #1. Ahora todos los esquemas usan `dateInput()` y `numberInput(...)`
     (`packages/validation/src/coerce.ts`), que rechazan el vacío antes de convertir (los campos `.nullish()` siguen
     aceptando `null` = vaciar). Y el panel no manda un campo `required` vacío: avisa en el propio campo.
  2. **Volver un movimiento a pendiente dejaba su vencimiento fiscal pagado.** `updatePaymentStatus` cambia también, en
     la misma transacción, el vencimiento que apunta a ese movimiento (`fiscal_obligations.payment_id`).
  3. **Lo que se vaciaba en Twenty se quedaba en CT.** Drizzle omite los `undefined` del UPDATE; el sync de Twenty pasa
     `?? null` en web de la empresa, nombre/email/teléfono/cargo del contacto e importe/moneda/fecha de cierre de la
     oportunidad (`sync-twenty.ts`).
  4. **Un texto de más de 2.000 caracteres rompía la página entera en Notion** (400 en cada sync). `textChunks` en
     `notion/props.ts` lo parte en trozos de 2.000 (por puntos de código, para no cortar un emoji; tope de 100 trozos).
  5. **Los eventos de día completo de varios días sólo salían el primero.** Columna `calendar_events.end_date`
     (**M56**, `0040`; exclusiva, como la da Google), y Calendario e Inicio buscan por **solape**. Calendario pinta el
     evento en cada día que cubre (`allDayDays`, puro). Una fila de antes de M56 (sin fin) dura un día, hasta el
     siguiente sync.
  6. **Los indicadores de Inicio contaban las listas**, que van topadas (10 de hoy, 25 vencidas). Ahora usan
     `overdueTasks` (ya era exacto) y un nuevo `todaysWorkTotal`, que sólo cuenta en la base si la lista llega al tope.
  7. **Desconectar una integración no paraba su sync en cola:** corría igual (en Calendar volvía a llenar la caché que
     se acababa de vaciar) y fallaba al final. `disconnectIntegration` cancela los jobs PENDING de ese proveedor y el
     worker no sincroniza si la integración del job ya no existe.
  8. **Pausar una automatización se podía perder**: se leían los ajustes enteros y se escribían de vuelta, pisando lo que
     otra petición cambiara entre medias. `setAutomationStatus` escribe sólo su clave con `jsonb_set` y
     `updateOrganization` fusiona en la base (`settings || patch`).
  9. **La cadena de decisiones podía quedarse sin ninguna vigente.** Desenlazar o re-apuntar «reemplaza a» devuelve la
     antigua a **APROBADA** si ya nadie la reemplaza (`releaseSuperseded`), un ciclo se rechaza
     (`DECISION_SUPERSEDE_CYCLE`) y todo va en la misma transacción que la edición. El enlace sale ahora en el Historial.
  10. **Las subtareas no seguían a su tarea:** al moverla de colaboración se quedaban en la antigua, que ya no se podía
      cerrar. `updateTask` mueve también las hijas, y `createTask` con `parentTaskId` comprueba que el padre sea de la
      organización y de nivel superior (`TASK_NESTING_TOO_DEEP`) y hereda su sitio, diga lo que diga el cuerpo.
  11. **Drive ignoraba las unidades compartidas y, sin carpeta, la papelera.** `supportsAllDrives` e
      `includeItemsFromAllDrives` siempre, `corpora=allDrives` sin carpeta y `trashed = false` en los dos casos
      (`drive/client.ts`).
  12. **Las tareas de preventa de una oportunidad cerrada salían en Inicio** (y completarlas fallaba) los 7 días antes de
      archivarse. El filtro común de Inicio (`notInClosedWork`, antes `notInClosedProject`) excluye también las de
      oportunidades LOST/ONBOARDED o archivadas, con una subconsulta para no añadir un join a cada bloque.
  13. **Se contaba lo archivado:** entregables «en revisión» y tareas activas de Inicio, oportunidades abiertas, los
      cuatro contadores de Negocio (`getBusinessOverview`) y las capacidades de la ficha de un servicio. Ahora todos
      llevan `isNull(archivedAt)`.
  14. **Dos colaboraciones no podían llamarse igual.** `uniqueSlug` (`packages/application/src/slug.ts`) añade `-2`,
      `-3`… cuando el slug ya existe en la organización (lo archivado incluido, porque el UNIQUE también lo cuenta).
      Vale para colaboraciones, clientes y servicios. Un slug escrito a mano sigue fallando si choca.
  15. **Lo creado ya terminado no llevaba fecha:** una tarea creada hecha recibe `completedAt` (si no, la purga no la
      borraba nunca) y una decisión creada aprobada, `decidedAt` y quien decide.
  16. **Quitarle el proyecto a un recurso le quitaba el cliente.** Ahora conserva el que tenía, salvo que la misma
      edición diga otro (`updateResource`).
  17. **Los topes de MariFer cortaban por el lado malo.** `listPayments` pide los N más nuevos y les da la vuelta (el
      orden que ves no cambia), y acepta `ids`: el importe confirmado de los vencimientos se lee de los movimientos
      enlazados, no de la lista topada. Las facturas pendientes se filtran en la base (`listInvoices({ outstanding })`).
  18. **Las piezas del portafolio de antes de M55 no se podían despublicar ni descartar.** `portfolioBlocker` sólo
      exige la comprobación de confidencialidad al ir hacia publicar (marcar publicable o publicar). Crear se valida
      como un cambio hacia su estado inicial.
  19. **«Ejecutar ahora» no marcaba las advertencias.** El resultado trae `warnings` (`skipped`/`blocked`/
      `skippedParents`, los mismos nombres que el barrido diario) y entran en la huella, así que una purga a mano que
      se dejó filas sale «con advertencias».
  20. **Sueltos:**
      - la zona horaria se valida con `Intl` en `updateOrganizationSchema` (una mal escrita rompía las páginas);
      - el panel lee la fecha de pago en el día **local** (recortar el ISO en UTC daba el día anterior pasada la
        medianoche en Roma);
      - los slugs escritos a mano tienen un largo máximo de 80, como `slugify`;
      - `contactLabel` devuelve `null` en vez de escribir «(contacto)» (F-40): la vista pone su raya;
      - los enlaces de año de MariFer conservan la pestaña;
      - una moneda con sólo gastos sale en el resumen (con sus gastos; la gráfica mensual sigue sin ella, porque
        sólo dibuja lo facturado y lo cobrado);
      - doble envío: `useFormAction` ignora un segundo `run` mientras el primero está en vuelo (un ref, no el estado
        de React, que tarda un render), y en el servidor archivar una nota rápida y promover una captura bloquean la
        fila (`FOR UPDATE`), así que la segunda petición ya no crea un duplicado;
      - GitHub: con `GITHUB_OWNER` se piden los repos del token (`/user/repos`, privados incluidos) y se filtran por
        dueño; `/users/{owner}/repos` sólo daba los públicos;
      - Twenty: **confirmado** en el Twenty local que `closeDate` es una marca de tiempo (`2027-01-02 12:20+01`). El
        sync lee el día en la zona de la organización (`closeDay`), no recortando el ISO en UTC.
- **Un test mío que no probaba nada:** el del #1 para facturas pasaba porque faltaba `taxableAmount`, no por la fecha.
  Ahora los rechazos de F-49 comprueban la ruta exacta del error (`issues[].path`).

### F-59 · Decisiones pasa a Negocio y fuera las áreas estratégicas: los objetivos cuelgan de un servicio ✅ RESUELTO (2026-12-30)

- **Hallado en:** petición de la owner (2026-12-30): «el servicio puede cumplir la misma función».
- **Cómo se resolvió:**
  1. **Decisiones** se mudó a `/business/decisions` (lista y ficha, `git mv`); `/knowledge/decisions` y su `[id]`
     redirigen. Sale de la portada de Conocimiento (acceso, recientes y buscador) y entra en los accesos de Negocio.
  2. **Áreas estratégicas, fuera del todo** (migración **M58**, `0042_m58_goals_by_service.sql`): la tabla
     `strategic_areas` y `goals.strategic_area_id` se borran —la owner no tenía ninguna área ni objetivo con área—, y
     con ellas sus notas, identidades y favoritos. Es la primera migración **no aditiva** desde el modelo base, a
     propósito. Fuera también páginas, API, `RecordSpec`, comandos, consultas, esquemas, spec de Notion
     (`NOTION_DATABASE_KEYS`), `REORDERABLE`, `ARCHIVABLE`/`PURGE_ORDER`, `NOTE_TARGETS`, `NOTION_MIRRORED` y textos.
  3. **Lo que hacían las áreas lo hace el servicio:** `goals.service_id` (`ON DELETE SET NULL`). Un objetivo se elige
     su servicio en el panel; la ficha del servicio lista sus objetivos (orden manual, `listGoalsByService`) con
     creación contextual; Negocio agrupa los objetivos por servicio y la lista de Objetivos tiene columna Servicio.
- **Queda fuera:** la base «Strategic Areas» de Notion sigue existiendo allí; CT ya no la toca (se puede borrar).
- **Pruebas:** typecheck · lint · unit 320 · integración 328 · build · e2e (J10 reescrito con servicios) · `uiux-run.sh`
  (axe 0 en 53 vistas). Migración aplicada en la base local.

### F-58 · Archivar decisiones desde el panel, fuera «URLs relacionadas» y las notas de contactos, Colaboraciones y Clientes en una sola tabla, Documentos sin vista previa ✅ RESUELTO (2026-12-30)

- **Hallado en:** peticiones de la owner (2026-12-30), tres de ellas respuesta a sugerencias de F-57.
- **Cómo se resolvió:**
  1. **Decisiones:** botón «Archivar» en el pie del panel (`archivable: true` en el `RecordSpec`, `record-panel.tsx`):
     reversible, sin confirmar y con «Deshacer». Cierra el hueco que dejó F-56.
  2. **«URLs relacionadas»** (`knowledge_items.source_url`): fuera de la Biblioteca, de la página del ítem, del panel
     y del `update` del esquema; el espejo a Notion deja de escribir y leer `Canonical URL`. La columna sigue en la
     tabla (no se borra nada) y la promoción desde Bandeja/Por revisar todavía la rellena, sin enseñarla.
  3. **Contactos sin notas:** fuera el campo `notes` del panel y el bloque «Notas» (`notes: false`); `contact` sale
     de `NOTE_TARGETS`. Las notas viejas siguen en la base, sin pantalla.
  4. **Colaboraciones:** sólo la tabla (fuera tablero, tarjetas, cronograma y `lib/project-views.ts`) y fuera el
     enlace «Ver todas las tareas».
  5. **Clientes:** una sola vista; fuera «Tipo» (empresa/particular) y «Relación»; nueva columna «Colaboraciones
     activas» (estado `ACTIVE`, como la pestaña de Colaboraciones). `clientFigures` se retiró de `crm-summary.ts`.
  6. **Documentos:** sin vista previa ni columna de carpeta; columna «Abrir» con el enlace a Drive. `?doc=` (⌘K) abre
     la carpeta del documento y lo resalta.
- **Pruebas:** typecheck · lint · unit 320 · integración 328 · build · e2e · `uiux-run.sh` (axe 0 en 53 vistas).

### F-57 · Índice en la Guía, guía revisada contra el código y fuera el enlace a Integraciones de Organización ✅ RESUELTO (2026-12-30)

- **Hallado en:** petición de la owner (2026-12-30).
- **Cómo se resolvió:**
  1. **Ajustes › Organización** ya no enlaza a Integraciones (fuera `settings.goToIntegrationsLink`).
  2. **Índice de la Guía:** `lib/markdown-outline.ts` (puro, con test) saca los `##`/`###` con un `id` estable; el
     renderer (`components/markdown.tsx`) pone ese mismo `id` a cada encabezado y `settings/guide/page.tsx` pinta el
     índice fijo a la izquierda (encima del texto en pantalla estrecha). Un test exige que la guía real no repita ids.
  3. **Guía revisada contra el código** (un agente, frase a frase): nombres de sección en inglés → los del menú;
     el FAQ decía que CT empuja a Twenty los campos del cliente (sólo empuja la etapa); que WON crea el proyecto solo
     (lo propone); que una oportunidad archivada se restaura (no desde CT); fases y reutilizables en pestañas que ya
     no existen; las notas del contacto (sin panel desde F-54); «Gestión de datos» → «Datos»; y lo nuevo de hoy (ruta
     con «volver», estado del servicio en su tarjeta, pestañas de la ficha del cliente).
  4. **Dos fallos de código que salieron de esa revisión:** un contacto encontrado con ⌘K llevaba a
     `/crm/contacts/<id>`, que ya no existe (404); ahora abre su panel sobre Clientes
     (`search/index.ts`). Y el error/aviso de oportunidad archivada decía «Restáurala», imposible desde ADR-009.
- **Pruebas:** typecheck · lint · unit 324 · build · e2e · `uiux-run.sh` (axe 0 en 53 vistas).

### F-56 · Decisiones sólo en línea temporal, menú lateral que se recoge, Reutilizables en tabla y árbol de Documentos desplegable ✅ RESUELTO (2026-12-30)

- **Hallado en:** cuatro peticiones de la owner (2026-12-30).
- **Cómo se resolvió:**
  1. **Decisiones:** fuera la vista de tabla y el selector (`knowledge/decisions/page.tsx`); `?view=table` ya no hace
     nada. El estado se cambia en el panel. **Ojo:** el archivado a mano iba por la selección de la tabla; ahora una
     decisión sólo sale de la lista con el autoarchivado de los estados terminales (7 días), porque el panel no tiene
     botón de archivar: si hace falta archivar a mano, habrá que añadirlo al panel.
  2. **Menú lateral:** la sección activa no tenía flecha y siempre estaba abierta. Ahora la lleva, y recogerla se
     recuerda en `prefs.closed` (`sidebar.tsx`, localStorage), aparte de `prefs.open` para las no activas.
  3. **Reutilizables:** fuera la galería; sólo la tabla.
  4. **Documentos:** las carpetas con subcarpetas son desplegables (`components/knowledge/folder-tree.tsx`; la lógica
     pura `visibleFolders`/`folderAncestors` en `lib/knowledge-views.ts`, con test). Nacen recogidas salvo el camino
     hasta la carpeta abierta. Fuera las columnas «Modificado» y «Fuente» (la fecha y el enlace a Drive siguen en la
     vista previa) y el árbol pasa de 16 a 20 rem.
- **Pruebas:** typecheck · lint · unit 321 · build · e2e J1–J21 · `uiux-run.sh` (axe 0 en 53 vistas, objetivos 10/10).

### F-55 · Biblioteca como lista, búsqueda centrada otra vez y notas rápidas a la Bandeja ✅ RESUELTO (2026-12-30)

- **Hallado en:** tres peticiones de la owner (2026-12-30).
- **Cómo se resolvió:**
  1. **Biblioteca (y Negocio › Procesos)** sin panel ni barra (`library-list.tsx`): ninguna columna declara `value`,
     así que no hay buscar/filtrar/agrupar/vistas; el título abre la página de Notion (o es texto si no está
     espejada) y **tipo** y **sector** son desplegables que guardan al elegir (`components/ui/cell-select.tsx`). El
     sector ofrece `SECTOR_SUGGESTIONS` más los usados (`listSectors`). Se quedan el estado, el enlace a la url
     relacionada y archivar por selección. El panel de `knowledge_item` sigue existiendo para crear y para ⌘K.
  2. **La búsqueda salía en el lateral** desde la fase 11: la barra lateral lleva un `translate` (menú móvil) y eso
     hace que un `position: fixed` de dentro se coloque respecto a la barra. El diálogo va ahora al `body` con
     `createPortal` (`global-search.tsx`) y vuelve a salir centrado arriba, como Spotlight.
  3. **Captura:** fuera el campo de fuente («MANUAL») del formulario de Conocimiento y de la Bandeja; se envía siempre
     `MANUAL`. **Las notas rápidas de la barra lateral escriben en la Bandeja** (`POST /api/v1/knowledge-inbox`) y
     enseñan debajo las cinco capturas sin procesar más recientes con el total (`listPendingInbox`), que abren su
     panel. Se retiran del bloc los destinos (tarea/decisión/…) y el descarte: eso se hace en la Bandeja. La tabla
     `quick_notes` y su API quedan sin uso desde la interfaz (estaba vacía); no se borran.
- **Pruebas:** typecheck · lint · unit 318 · build · e2e J1–J21 · `uiux-run.sh` (axe 0 en 53 vistas, objetivos 10/10).

### F-54 · Contexto plegado, interruptor para los estados de dos valores y fuera la sección de Contactos ✅ RESUELTO (2026-12-30)

- **Hallado en:** tres peticiones de la owner (2026-12-30).
- **Cómo se resolvió:**
  1. **«Contexto» del panel lateral** (procedencia, creado, actualizado, campos heredados) es ahora un `<details>`
     cerrado por defecto (`record-panel.tsx`), como los grupos de campos.
  2. **Estados de dos valores → interruptor deslizante** (`components/ui/switch.tsx`, `role="switch"` con el estado
     escrito al lado). Lo decide `binaryStatus` (`status-tone.ts`, con test): dos opciones elegibles (sin `ARCHIVED`) y
     una de ellas «encendida» (`ACTIVE`, `PAID`, `ISSUED`). Hoy son el cliente (activo/inactivo), los cobros y
     vencimientos fiscales (pendiente/pagado) y las facturas (emitida/anulada), tanto en `StatusSelect` (listas y fichas)
     como en el panel. Un enum nuevo de dos valores entra solo si su lado encendido está en esa lista.
  3. **Sin sección de Contactos:** fuera `/crm/contacts` y su ficha (la ruta redirige a Clientes, para no romper
     favoritos), del menú (`lib/nav.ts`) y el indicador del resumen del CRM. En la ficha del cliente la tabla lleva sólo
     nombre, cargo y «Abrir en el CRM ↗» a la ficha de Twenty (`external_identities.metadata.url`); el contacto
     principal de una oportunidad también enlaza a Twenty. **Se queda** lo de debajo: el sync de personas, la tabla
     `contacts`, su API y su panel (lo usan la búsqueda ⌘K y los selectores de contacto de cobros y recursos).
- **Pruebas:** typecheck · lint · unit 318 · build · e2e J1–J21 · `uiux-run.sh` (axe 0 en 53 vistas, objetivos 10/10:
  el 9 mira ahora el interruptor de estado).

### F-53 · Interfaz más limpia: ruta de navegación, colores de estado, textos y etiquetas junto al nombre ✅ RESUELTO (2026-12-30)

- **Hallado en:** seis peticiones de la owner (2026-12-30).
- **Cómo se resolvió:**
  1. **Ruta de navegación** (`components/ui/breadcrumbs.tsx`): más grande (`text-sm`), con un botón ← delante que
     lleva a la página de arriba («Volver a …», `nav.backTo`) y el padre directo resaltado. Con un solo nivel el texto
     suelto no se entendía como enlace.
  2. **Servicios:** el estado se cambia desde la tarjeta de Negocio y desde la lista de Servicios (`StatusControl`).
     En la ficha se quitó la píldora de solo lectura junto al nombre y el selector va al lado de «Estado».
  3. **Colores de estado:** catorce tonos por fase del ciclo de vida (`--tone-*` en `globals.css`, jerarquía en
     `status-tone.ts`, ver `DESIGN_TOKENS.md`), con icono propio por tono, también en `StatusSelect`. Dentro de un enum
     no se repite color; `status-tone.test.ts` lo vigila y falla si un estado nuevo no tiene tono. Cambian de sentido
     `NEW` (rojo → naranja: pide atención, no es un error), `DISCARDED` (ámbar → piedra) y «En riesgo» (ámbar → naranja).
  4. **Textos explicativos:** fuera ~70 claves de `es.ts`: subtítulos y explicaciones de página (Sistema, Integraciones,
     Automatizaciones, Procesos, Ajustes, MariFer, Portafolio, tableros), las pistas obvias de los estados vacíos
     («Crea el primero con el botón Nuevo»), la zona horaria de Tareas, el aviso de retención de completadas y el aviso
     de canales en la Bandeja. **Se dejan a propósito** las que evitan un error o explican por qué algo no se puede:
     zona de peligro, «sólo el OWNER», lo que llega de Twenty, la configuración de Notion/Drive, el aviso fiscal de
     MariFer, la comprobación de confidencialidad y los atajos. Las descripciones de las tarjetas de Sistema se acortaron.
  5. **Notas dos veces en el panel:** el campo `notes` (columna) se solapaba con el bloque «Notas» (E-15). El panel ya
     no pinta el campo salvo que guarde algo (en local estaban todas vacías), para no esconder lo escrito antes
     (`record-panel.tsx`). Vale para las doce entidades que lo tenían, no sólo el cliente.
  6. **Ficha de cliente:** la web es un enlace (`websiteHref`, pone `https://` si falta, con test); junto al nombre sólo
     queda «Abrir en el CRM ↗»; el estado se cambia en el Resumen; fuera la línea «Fuente · id externo» y el contador
     de contactos/oportunidades (ya están en las pestañas). Las pestañas «Activos» y «Documentos» salían en literal
     y la primera con el nombre viejo: ahora `Recursos`/`Documentos` desde `es.ts`. **Mismo criterio en las demás
     fichas:** fuera la píldora de estado junto al título donde el estado ya se edita en la página (tarea, recurso,
     contacto, capacidad, objetivo, área, entregable, aprendizaje, biblioteca, decisión, documento, reutilizable) y el
     tipo repetido (recurso, aprendizaje, biblioteca, reutilizable); en contacto y oportunidad la `SourceBadge` pasa a
     ser sólo el enlace. Se quedan las que avisan: colaboración (sólo si no está activa o no va bien, decisión previa
     de la owner), portafolio, oportunidad archivada y automatización (ahora sólo si no está activa).
- **Pruebas:** typecheck · lint · unit 316 · build · e2e J1–J21 (dos comprobaciones de la ficha de cliente actualizadas)
  · `uiux-run.sh`: axe 0 en 53 vistas y objetivos 10/10 (el 9 mira ahora el estado, no las notas, y espera al bloqueo).

### F-52 · Pasada de limpieza (ponytail): diecinueve arreglos y ~140 líneas menos ✅ RESUELTO (2026-12-30)

- **Hallado en:** la petición de la owner «utiliza ponytail para hacer una pasada por el código buscando errores y
  bugs; haz una limpieza general». Cuatro auditores en paralelo (dinero, integraciones y worker, comandos y API,
  interfaz y código muerto); cada hallazgo se comprobó leyendo el código antes de tocarlo.
- **Cómo se resolvió:**
  1. **Una decisión «Aprobada» que llegaba de Notion no entraba nunca.** El sync corre como `userId 'system'` y
     `createDecision` lo escribía en `decided_by_user_id` (uuid): Postgres lo rechazaba y la página se saltaba en cada
     sync. Ahora usa `creatorId(ctx)` (nulo para el sistema), también en `updateDecisionStatus`.
  2. **Purga bloqueada para siempre** de una decisión sustituida y archivada (la que la reemplaza seguía apuntándole)
     y de un ítem de conocimiento con un «Por revisar» que se promovió a él: `deleteDependents` suelta esos dos enlaces
     (`archive.ts`). Y las **notas de las fases** de una colaboración purgada ya no se quedan huérfanas.
  3. **Autoarchivado en una transacción por entidad** (`archiveTerminalRecords`): si la cascada fallaba, el padre
     quedaba archivado con los hijos vivos y nunca se reintentaba.
  4. **Panel lateral:** volver al valor anterior (A → B → A) no se guardaba, porque el dirty-check comparaba con lo
     cargado al abrir. Ahora lo guardado pasa a ser la referencia (`record-panel.tsx`).
  5. **Tablas:** al ordenar de forma descendente, los vacíos salían arriba; ahora van al final en los dos sentidos.
  6. **⌘K:** una respuesta lenta de una búsqueda vieja (o llegada tras cerrar) ya no pisa la actual.
  7. **Reordenar con ↑/↓ mantenido:** una sola escritura en vuelo; lo que se mueve mientras tanto se manda al acabar.
  8. **Horas en UTC** en lo que pinta el servidor (actividad de Inicio, Sistema, fichas): `TZ=Europe/Rome` en el
     contenedor web de los cuatro compose.
  9. **«Hoy» en una zona:** la misma línea estaba copiada en una docena de sitios y no todas sobrevivían a una zona
     inválida. Ahora es `dayIn(tz, at?)` en `@ct/domain` (`scheduling.ts`).
  10. **El día de cambio de hora** duraba 24 h en `zonedDayRange`: el fin es ahora la medianoche de mañana (test con
      el 25 de octubre en Roma).
  11. **Facturas:** editar las notas de una factura ya no falla porque su colaboración o contrato cambiara de cliente
      después; sólo se comprueban los enlaces que el PATCH toca.
  12. **F24 vuelto a pagar** tras archivar su movimiento conserva la fecha de pago (antes pasaba a contar en el año
      en que se reactivaba). Y cambiar la moneda de un vencimiento pagado cambia también la de su movimiento.
  13. **Recursos:** `createResource` comprueba que el cliente elegido sea de la organización también cuando viene con
      una colaboración sin cliente.
  14. **No se crea una decisión ya sustituida o archivada**: el alta sólo admite `DRAFT`/`REVIEW`/`APPROVED`.
  15. **Fechas con año de cinco cifras** (`20255-01-01`) son un 400 (`dateInput` acota 1900–9999) y los errores de
      dato de Postgres (clase 22) salen como `INVALID_VALUE`, no como «Error interno».
  16. **Worker:** el outbox se despacha de uno en uno con el vigilante a cero antes de cada evento (con Notion colgado,
      veinte envíos seguidos mataban al worker), y el sync diario sólo se da por hecho después de encolarse. El pull
      de Twenty falla si dice «hay más» sin cursor (antes devolvía media lista y la reconciliación archivaba el resto).
  17. **Código muerto fuera:** `healthCheck`/`ping` de los cinco adaptadores y sus fakes (nadie los llamaba: la salud
      sale del resultado del sync), `listOverduePayments`, `Input`/`Textarea`/`Select`, tres `*_SUGGESTIONS` sin uso,
      el `KINDS` duplicado del calendario y dos dependencias de workspace que no se importaban.
  18. **Twenty ya no pisa un cambio de etapa hecho durante el propio sync.** La lista de envíos pendientes se leía al
      empezar; ahora el `UPDATE` de cada oportunidad lleva además `NOT EXISTS` sobre el outbox
      (`pendingPushExists`, `outbox/index.ts`) y, si no escribe nada, la cuenta como saltada con el mismo motivo.
  19. **Cobros y facturas archivadas:** un cobro enlazado a una factura que se archivó después se sigue pudiendo
      editar (antes daba 404; la comprobación de «archivada» sólo se aplica al enlazar una factura nueva). Y
      **restaurar un cobro** comprueba el tope de su factura en la misma transacción (`assertRestoredPaymentsFit`):
      con uno de 1.000 € archivado y otro nuevo de 1.000 €, restaurar el primero dejaba la factura con 2.000
      cobrados. Archivar una factura con cobros **no** se bloquea: el cobro conserva su enlace.
- **Tests:** `tests/integration/review-f52.test.ts` (decisión aprobada por el sistema, decisión sustituida que se
  purga, alta sustituida rechazada, factura editable, cobro de factura archivada, restauración que no cabe, guarda
  del outbox en el `UPDATE`), `dateInput` y el día de 25 horas.
- **Fuera, a propósito (menor):**
  - Restos que sólo usan los tests (`assertSameOrg`, `completeTask`, `syncNotionDecisions`, `mapTwentyStage`), las
    decisiones agrupadas por mes en UTC en `knowledge-views.ts` y la consulta de pendientes repetida en `home.ts`.

### F-51 · Lo que F-50 dejó sin probar ni leer: Notion de verdad, tests propios, la interfaz, ~60 rutas y la purga de «Por revisar» ✅ RESUELTO (2026-12-30)

- **Hallado en:** la pregunta de la owner «¿se te quedó algo por revisar?» tras F-50, y los cinco puntos que salieron
  («revisa y arregla los 5 puntos»). Para el 4, dos agentes: las rutas pequeñas una a una y los tests por dentro.
- **Cómo se resolvió, punto por punto:**
  1. **Notion de verdad.** Probado contra la API real con un id de página inventado (404 `object_not_found` con
     `archived` y con `in_trash`; un campo inventado da 400). `archivePage` manda ahora **`in_trash: true`**, el
     nombre vigente. «Decided at» con hora: Notion no se importa de vuelta y el push no compara, así que no causa
     envíos de más. Test nuevo en `notion-decisions-sync.test.ts`.
  2. **Tests propios de lo arreglado en F-50.** `tests/integration/review-f50.test.ts` (25 tests): tarea contextual,
     descartar una captura ya resuelta, colaboración desde oportunidad (404 y restaurar la archivada), tipos de
     entidad que no existen, reutilizable desde colaboración en una transacción, permisos en envíos/syncs/borrados,
     proveedor único (M57, mirando el nombre de la restricción en `e.cause.constraint_name`) y desconectar.
     `parseYearParam` con test unitario (`coerce.test.ts`).
  3. **La interfaz.** `scripts/uiux-run.sh` (nuevo, en el repo): arranca la web standalone en el 4290, crea una
     organización de prueba con datos para los objetivos, pasa `uiux-validate.mjs` y lo borra todo al salir. Resultado:
     axe 53 vistas sin incidencias, foco de los diálogos bien, **los diez objetivos ✅**, y los candados nuevos
     (`panel.lock.*`) se leen bien en el panel.
  4. **Lo no leído.** Arreglado lo que encontraron los agentes:
     - **Recursos:** al pasar a una colaboración sin cliente se quedaba sin el suyo; ahora lo conserva, el de la
       colaboración manda si la hay (`RESOURCE_CLIENT_MISMATCH` si se pide otro) y no se puede quedar sin cliente ni
       colaboración (`RESOURCE_NEEDS_OWNER`, como en el alta).
     - **Subtareas:** no se mueven solas a otra colaboración, oportunidad o a personal (`SUBTASK_FOLLOWS_PARENT`);
       se mueve la madre. Reenviar su mismo sitio sí vale.
     - **Objetivos:** el padre tiene que ser de la organización.
     - **`getAutomationSpec`** con `Object.hasOwn` («constructor» ya no es una automatización).
     - **Vencimiento añadido a mano:** cambiar su fecha cambia su año fiscal (los de plantilla no: son del año que
       liquidan).
     - **Notas:** sólo en un registro que existe en la organización (la tabla sale de `ARCHIVABLE`; fases por su
       colaboración, capturas aparte); un ADMIN que edita la de otra ya no la ve como «suya».
     - **Canales de la Bandeja:** regenerar el token y pausar/activar dejan auditoría (sin el token).
     - **`mapDbError`** deja pasar un `ZodError`: archivar una nota rápida con un destino inválido era un 500.
     - **Nace terminado, nace con fecha:** colaboración entregada/cerrada y entregable entregado con `completedAt`;
       conocimiento en revisión/aprobado con `reviewedAt`/`approvedAt`.
     - **Vencimiento pagado/despagado:** el cambio de estado de su movimiento entra en el Historial del movimiento.
     - **Colaboración desde oportunidad:** restaurar la archivada ya no pide permiso de borrar (lo hace a mano, con
       la misma cascada y la huella `RESTORE`).
     - **«Por revisar» → Biblioteca** en una transacción con la fila bloqueada (dos clics daban dos elementos) y
       `sourceType` de las capturas hasta 80.
     - **Desconectar una integración** y **lanzar un sync** (`requestIntegrationSync`) en la capa de aplicación, con
       permiso y organización; reintentar/descartar envíos también (`retryFailedOutbox(db, ctx, id)`).
     - **Sueltos:** la ruta de un favorito no admite `\` (el navegador lee `/\x` como `//x`) · contacto que se
       queda sin nombre, apellido ni email (`CONTACT_NEEDS_IDENTITY`) · quitar un reutilizable que no estaba no deja
       huella · reconectar una integración sí · los 400 de notas/historial llevan `code`.
     - **Salud de una colaboración en la zona de la organización** (`deriveProjectHealthDetail` recibe el día
       `YYYY-MM-DD`): en Roma salía «en riesgo» una hora tarde.
     - **Calendar:** los eventos de «ubicación de trabajo» (`workingLocation`) se dejan fuera; no son citas y salían
       cada día en la agenda y en «eventos de hoy». Ausencias y concentración se quedan.
     - **Tests que pasaban por casualidad:** filtros por organización en `quick-notes` y `twenty-sync`, fecha vieja
       antes de comprobar que `statusSummaryAt` avanza, rechazos que aceptaban cualquier error (piden `ZodError` o
       su código), el fixture de Notion declara sus propiedades y se comprueba lo que se manda, y tests nuevos de la
       reconciliación de Notion (archiva, restaura y no re-archiva lo restaurado a mano), carpeta/fecha de Drive y
       GitHub adoptando un reutilizable archivado (lo deja archivado).
  5. **`purgeReviewedItems` en una transacción**, como el resto de borrados.
- **Revisión de las automatizaciones y el sync diario (mismo día, a petición de la owner):** ninguna automatización
  en pausa, los cuatro barridos corriendo sin errores, outbox al día (7 procesados) y los cinco syncs de hoy
  completados. Pero el sync diario **se saltaba días**: el programador no encolaba si había un sync creado en las
  últimas 20 h, así que uno que corría tarde (Mac dormido o worker parado a las 7; hoy, a las 12:55) tapaba el de las 7
  del día siguiente, que quedaba a sólo 18 h. Se ve en `sync_runs`: el 28 sólo corrió Calendar y el 29 nada por la
  mañana. Ahora el worker pasa a `enqueueScheduledSyncs` el inicio de la franja de hoy (`dailySlotStart`, las 7 en la
  zona de la organización): «ya hecho hoy» es «creado desde las 7 de hoy». Los reinicios del mismo día siguen sin
  repetirlo. Test en `scheduler.test.ts` (falla con la ventana fija).
- **Lo que queda fuera a propósito:** crear con varios pasos fuera de una transacción en comandos que no lo
  necesitan, y el texto «imagen (N KB)» del historial del portafolio, que se guarda así (es dato, no interfaz).
- **Verificado:** typecheck · lint · unit **309** · integración **320** (la base, igual antes y después) · build ·
  e2e · `uiux-run.sh` (axe 0, objetivos 10/10).

### F-50 · Lo que quedó sin revisar en F-49 (rutas API, tests por dentro, `system-health`, `identity`, i18n): veinte arreglos ✅ RESUELTO (2026-12-30)

- **Hallado en:** la revisión de lo que el informe de F-49 dejó como «no revisado», que pidió la owner. Dos agentes
  (las 119 rutas API una a una; los tests de integración por dentro) y a mano `system-health.ts`, `identity.ts` y
  las claves de `es.ts` (todas existen: fijas, plurales y las 26 dinámicas). Tests nuevos en `review-f49.test.ts`.
- **Daño real visto al revisar:** el historial de trabajos terminados de la organización de la owner anterior al
  2026-12-30 06:00 **desapareció**; casi seguro lo borró el test de rotación (#2) en las pasadas de tests del mismo
  día. Era sólo el log de jobs: `sync_runs`, los datos y el outbox real (7 eventos, todos procesados) siguen enteros.
- **Cómo se resolvió:**
  1. **Los tests se comían envíos reales a Notion/Twenty.** `automation.test.ts` y `twenty-push.test.ts` despachaban
     el outbox de TODA la base confirmando filas. Ahora cada test corre en `isolated(...)`: una transacción que
     aparta todos los trabajos y eventos ajenos (los borra dentro de ella), crea su organización y se deshace. En
     `twenty-push` el parámetro se llama `db` y es la transacción, así que el cuerpo no cambió; sus `toThrow()` piden
     ya `FIELD_OWNED_EXTERNALLY`. El test de atomicidad del outbox prueba ahora el rollback de verdad.
  2. **El test de rotación borraba el historial real de jobs** (la rotación es global). Va en el mismo aislamiento y
     exige `rowCount === 3` exacto.
  3. **`retention.test.ts` purgaba de verdad lo archivado de todas las organizaciones.** Todo el fichero corre dentro
     de una transacción (`db` apunta a ella mientras dura el test; fuera `dropOrg`). Para eso
     `purgeCompletedTasks` borra cada tarea en su propia transacción, como `hardDelete`: dentro de otra es un
     savepoint, y fuera el borrado y la limpieza de rastros ya no pueden quedar a medias.
     Comprobado: antes y después de la suite completa la base tiene las mismas filas en `jobs`, `outbox_events`,
     `log_archives`, `organizations`, `automation_runs` y `audit_logs`.
  4. **Un registro con origen y espejo se trataba como del espejo.** `getIdentityForInternal` prefiere el origen a
     Notion, y `assertNotEditingOwnedFields` mira TODAS las identidades (`listIdentitiesForRecord`). Caso real: uno de
     los 4 reutilizables con GitHub + Notion salía como «Notion» y dejaba editar nombre, descripción y URL del repo.
  5. **Borrados sin rastros:** `deleteResource`, `deleteLearningItem`, `deleteProjectPhase`, `deleteInboxItem`,
     `purgeProcessedInbox` y `purgeReviewedItems` llaman ya a `deleteRecordTraces` (notas, identidades, envíos
     pendientes), en la misma transacción que el borrado. **«Por revisar» con página en Notion: su página se archiva
     también allí** (decisión de la owner, 2026-12-30). Antes el sync la volvía a importar como fila nueva y la
     retención la volvía a borrar, sin fin. `deleteRecordTraces` encola `notion.archive` (con el `pageId`) para las
     entidades de `NOTION_ARCHIVE_ON_DELETE` —sólo `review_item`—, así que vale para los tres caminos de borrado
     (retención de «Por revisar», purga de archivados y eliminar a mano); el worker hace `PATCH /pages/:id
     { archived: true }` (papelera de Notion, recuperable; un 404 cuenta como hecho) y respeta la pausa de
     `event.notion_push`. Primero se probó a conservarlos y avisar; se quitó al decidir la owner.
  6. **Los 500 no se escribían en ningún log.** `errorResponse` (`apps/web/lib/api.ts`) escribe `logger.error` con el
     mensaje, la pila y la causa para lo que va al cliente como «Error interno» (y los `AppError` de tipo INTERNAL).
  7. **El cuerpo decidía dónde iba una tarea creada desde un contexto.** `POST /projects/:id/tasks` y
     `POST /opportunities/:id/tasks` fijan proyecto, oportunidad, `personal` y `parentTaskId` después del cuerpo.
- **Del 8 al 20 (misma fecha):**
  8. **«Outbox pendiente» decía siempre «Sí».** `getSystemHealth` cuenta sólo PENDING/PROCESSING.
  9. **Descartar una captura ya procesada** la pasaba a DISCARDED (y la purga se llevaba la fila de la que la
     Biblioteca enlaza su origen). `discardInboxItem` sólo toca lo no resuelto; si no, `INBOX_ALREADY_RESOLVED`.
  10. **Crear la colaboración de una oportunidad:** 404 si no existe (antes 409 «no ganada»); en una transacción con
      la oportunidad bloqueada (`FOR UPDATE`), así dos pestañas no crean dos; y si la que había está archivada, se
      **restaura** (con su cascada) en vez de llevar a una ficha que no sale en ninguna lista.
  11. **400 en vez de 500:** `parseId` en favoritos, vistas guardadas, historial y documentos; `parseYear`
      (`lib/api.ts`, 2000–2100) en facturas y calendario fiscal; `ARCHIVABLE` y `REORDERABLE` **sin prototipo**
      (`Object.create(null)`), así que `"constructor"` es un tipo desconocido y no un 500.
  12. **Reutilizable desde colaboración** en una sola transacción (crear + enlazar) y `assetId` validado.
  13. **Handlers del outbox del worker con test:** salieron a `apps/worker/src/outbox-handlers.ts`
      (`makeOutboxRegistry(env, log, notion?)`); `automation.test.ts` comprueba que con la pausa los tres aplazan.
      Probado poniendo el `return` de F-48: el test se pone en rojo.
  14. **Tests que no probaban lo que decían:** `reorder` (clientes reales y `NOT_REORDERABLE`), barrido de bandeja
      (borra 1 de 2), `getSystemHealth` (pendiente sí/no y señal de vida por barrido) y la subtarea purgada.
  15. **«Hoy» de los tests de Inicio** en la zona de la organización: `home` y `review-f49` crean la organización
      con `Europe/Rome` y calculan el día con ella.
  16. **Permisos:** reintentar/descartar envíos y lanzar un sync piden `write`; borrar una captura, `delete`.
      Borrar una nota sigue en `write` a propósito: sólo puede borrarla quien la escribió.
  17. **Proveedor de integración cerrado** (`INTEGRATION_PROVIDER`, migración **M57** `0041`): CHECK + índice único
      (organización, proveedor); la API valida con el enum y dos altas a la vez se quedan en una.
  18. **Señal de vida del worker:** lo más reciente de jobs, `automation_runs` y envíos del outbox.
  19. **«Decided at» a Notion** con el instante completo (antes el día en UTC: una aprobación a las 00:30 de Roma
      salía del día anterior).
  20. **Altas con 201** (notas rápidas, archivarlas, favoritos); `readOnlyReason` viaja como **código** y el panel lo
      traduce (`panel.lock.<código>` en `es.ts`); los `rejects.toThrow()` listados piden ya su código.
      Se dejan a 200 a propósito: guardar una vista (crea o actualiza) y generar el calendario fiscal (idempotente).
- **Sin comprobar:** el tipo de evento de Calendar («ubicación de trabajo»), porque la caché no lo guarda; unas 60
  rutas finas de PATCH/POST revisadas por muestreo.

### F-47 · Nueve páginas pintaban la ruta de navegación dos veces, y dos guardas de test no corrían nunca ✅ RESUELTO (2026-12-29)

- **Hallado en:** las capturas de la fase 6 del plan UI/UX (Negocio › Procesos salía con «Negocio» arriba y
  «Negocio / Procesos (SOP)» debajo).
- **Qué pasaba:** desde la fase 1 la ruta la pinta el shell desde `lib/nav.ts`, pero nueve páginas (Procesos,
  Biblioteca, Aprendizaje, Bandeja, Integraciones, Automatizaciones, Estado del sistema, Archivados y Guía) y
  Oportunidades seguían con su `<nav>` escrito a mano. Y la guarda de `confirm()` de la fase 1 no se ejecutaba:
  `vitest.config.ts` sólo recogía `components/**/*.test.tsx` y ella es `.test.ts`.
- **Cómo se resolvió:** fuera las diez rutas a mano; `vitest.config.ts` recoge también `components/**/*.test.ts` (la
  guarda de `confirm()` corre y pasa); y una guarda nueva, `components/ui/breadcrumbs.test.ts`, falla si una página
  pinta un `<nav>` sin `aria-label` (los legítimos —indicadores de Inicio, resumen del CRM— lo llevan).

### F-46 · Los tests de la cola de trabajos se llevaban los syncs reales de la base de dev ✅ RESUELTO (2026-12-29)

- **Qué pasaba:** `processNextJob` reclama el primer PENDING **de toda la tabla** (es lo correcto para el worker), y
  cinco tests de `automation.test.ts` lo llamaban sobre la base compartida. Con syncs reales en la cola, el test se los
  llevaba, los procesaba con su registro de prueba y los dejaba con un intento gastado y el error «No hay handler para
  el job type "integration.*.sync"». Hasta ahora pasaba sin verse porque la cola real solía estar vacía.
- **El arreglo de F-41 no lo cubría:** envejecía `created_at`, pero la cola ordena por `priority` y luego por
  `available_at`.
- **Cómo se resolvió:** los cuatro tests de «job queue» corren en `inIsolatedQueue`, una transacción que aparta los
  trabajos ajenos (los borra dentro de ella) y se deshace al terminar; el de errores recientes da a su job prioridad
  máxima y `available_at` en 1970. Los tres syncs que se estropearon en local se devolvieron a 0 intentos y sin error.
- **Visto de paso, sin tocar:** en la base local, el sync de Drive lleva en PROCESSING desde el 2026-12-28 06:11 y el
  worker no escribe nada desde entonces, así que la cola no avanza. Lo arregla recrear el worker (el reaper reencola lo
  colgado al arrancar). **Hecho el 2026-12-29 a petición de la owner:** recreado, el reaper reencoló el sync de Drive y
  la cola se vació (Twenty, Notion, GitHub y Drive completados).

