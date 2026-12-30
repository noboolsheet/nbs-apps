# Plan de rediseño UI/UX de Control Tower (2027)

> **⚑ Progreso** (se actualiza al cerrar cada fase o subfase; el detalle, en `BUILD_LOG.md`).
>
> | Fase | Estado |
> |---|---|
> | 0 · Correcciones inmediatas | ✅ 2026-12-27 (F-44, los 13 puntos). Migración M50. Dato pendiente de la owner: zona horaria `Europe/Rome`. El «alondra» duplicado, archivado el 2026-12-28 |
> | 1 · Sistema de diseño | ✅ 2026-12-28. Paleta y `scripts/check-contrast.mjs` · escala tipográfica y radios · Lucide · primitivas (`Badge`, `confirmDialog`, `toast` con Deshacer, `Tooltip`, ruta de navegación en el shell, `Button` con `icon`/`loading`, `EmptyState` con tres variantes). `sync-status` pasa a la fase 9 |
> | 2 · Navegación y búsqueda | ✅ 2026-12-28. Barra en cinco grupos con subpáginas, contadores y modo contraído · Tareas como sección · Favoritos (M51) y Recientes · «＋ Crear» · paleta ⌘K con acciones y filtros · atajos `?` `/` `N` `G H/C/P/T`. Desvíos, abajo |
> | 3 · Tablas, formularios y fichas | ✅ 2026-12-29. Barra común en `DataTable` (filtrar, ordenar, agrupar, columnas, densidad, vistas), etiquetas de lo aplicado, encabezado fijo, alcance de la selección y menú contextual · vistas guardadas (M52) · panel en grupos, 560 px, barra fija y errores por campo. Las pestañas de la ficha, en la fase 5 (como estaba escrito). Desvíos, abajo |
> | 4 · Inicio y Tareas | ✅ 2026-12-29. Saludo y fecha · cuatro indicadores · trabajo de hoy (65 %) y agenda (35 %) en el primer pantallazo · sistema en una línea si va bien · «Sin planificación» y «＋ Definir próxima acción» · Tareas con siete vistas y entrada rápida. los indicadores, confirmados por la owner |
> | 5 · Colaboraciones y Calendario | ✅ 2026-12-29. Colaboraciones en tabla · tablero · tarjetas · cronograma; ficha en ocho pestañas con «＋ Definir / Cambiar la próxima acción»; Calendario con Semana y Día en cuadrícula horaria (solapes, franja de día completo, línea de la hora), Agenda, leyenda que filtra y popover por cosa |
> | 6 · CRM y Negocio | ✅ 2026-12-29. Resumen comercial en `/crm` · Clientes en vistas General/Comercial/Operativa/Financiera · contactos con avatar · Oportunidades en tablero o tabla · Negocio como tablero de objetivos y servicios · tipo de servicio en cuatro valores fijos (M53) y fuera el `slug` |
> | 7 · Conocimiento y Documentos | ✅ 2026-12-29. Portada con buscador, captura y reciente · canales de la Bandeja en Sistema › Integraciones · Biblioteca agrupada por tema · Ruta en columnas con avance por tema · Decisiones en línea temporal con su cadena · Reutilizables en galería · Documentos como explorador de carpetas con vista previa (M54) |
> | 8 · MariFer | ✅ 2026-12-29. Seis cifras (Facturado · Cobrado · Pendiente · Gastos · Por apartar · Disponible, con «Estimado») · gráfico mensual · «Registrar movimiento» empieza por el tipo · calendario fiscal anual con estados · lo estimado frente a lo pagado · facturas pendientes a un clic |
> | 9 · Sistema y Ajustes | ✅ hecho (2026-12-29) |
> | 10 · Portafolio | ✅ hecho (2026-12-29) |
> | 11 · Validación (accesibilidad, responsive, objetivos medibles) | ✅ 2026-12-30. axe sin incidencias en 53 vistas (claro, oscuro, móvil y tablet) · foco en los diálogos · reducción de movimiento global · barra lateral superpuesta y barra inferior por debajo de 1024 px · los diez objetivos del §20 medidos y cumplidos. **Plan completo** |

**Fuente:** `~/Downloads/Analisis UI_UX.docx` (análisis heurístico encargado por la owner, 2026-12-27), contrastado con
el código en `dev` @ `89bc391`. El análisis se hizo **antes** de ese commit: lo que éste ya arregló se marca abajo.
Puntuación del análisis: 5,2/10 → objetivo 9,1/10.

**Diagnóstico del análisis.** CT funciona, pero está organizada alrededor de sus tablas y no de lo que la owner hace
cada día. Lo que señala:
- superficies casi negras que no se distinguen y todo con el mismo peso visual;
- un menú sólo de texto y páginas intermedias que sólo enseñan contadores;
- formularios largos y el trabajo del día por debajo del primer pantallazo;
- acciones destructivas pegadas a las habituales y configuración técnica (JSON) a la vista.

## Decisiones de la owner (2026-12-27)

- **No vuelve la barra superior.** Se mantiene la barra lateral fija de `89bc391` (lupa, notas y avatar). «＋ Crear»
  va junto a la lupa y la ruta de navegación, en el encabezado de cada página (`PageHeader`).
- **❌ Selector de «ámbito profesional» fuera del plan.** ADR-011 dejó claro que no hay espacios ni selector global. El
  ámbito se usa como columna o faceta donde ya existe. Si algún día se separa Management Academy, tiene que ser con
  permisos de verdad (E-11), no con un filtro visual.
- **Se adoptan la paleta propuesta** (escala de superficies en gris azulado e índigo de marca) **y los iconos Lucide**.
- **Alcance: el plan entero**, ejecutado fase a fase, con un commit por subfase.

## Lo que el análisis pide y no se hace (o ya estaba hecho)

| Punto del análisis | Qué pasa con él |
|---|---|
| Arrastrar tarjetas entre columnas del kanban de oportunidades | **No se hace.** La owner lo retiró el 2026-09-02 (B-1): una columna agrupa varios estados y soltar una tarjeta obligaba a adivinar cuál. Se mantiene el desplegable, que además es la vía de teclado |
| «Eliminar» el selector Activo/Inactivo de Clientes por incompatible con Twenty | **No se elimina.** Ese `status` es una columna propia de CT y nunca se escribe en Twenty (ADR-009). Se marca como «propio de CT» (0.4) |
| Skeletons de carga | **No.** Se probaron y la owner los retiró el 2026-09-01 (`AUDIT_UIUX_2026-08-30.md`). Si hace falta algo, sería una barra de progreso fina |
| Títulos de bloque en mayúsculas (DINERO, COLABORACIONES ACTIVAS…) | ✅ Ya resuelto en `89bc391` (jerarquía `Section` → `BLOCK_TITLE`) |
| Notas rápidas en Inicio | ✅ Ya resuelto en `89bc391`: el bloc está en la barra lateral |
| Barra superior con buscador y perfil | ✅ Ya resuelto en `89bc391`: no hay cabecera |
| Selector de ámbito profesional · dashboards por ámbito | ❌ (ver arriba) |
| Responsive / móvil | Era «sólo escritorio» por decisión de alcance (2026-08-30). **Se reabre** en la fase 11, porque la owner aprobó este plan con la fase incluida |

---

## Fase 0: correcciones inmediatas

| # | Problema | Qué se hace | Dónde |
|---|---|---|---|
| 0.1 | «Más usados»: tres «Inicio» que llevan a Integraciones, Automatizaciones y Biblioteca, y una oportunidad que lleva al tablero | La etiqueta sale de una **tabla de rutas estática** (ruta → nombre · sección). El `<h1>` sólo se lee en las fichas con id. Se cambia la clave a `ct.frequentPages.v2` para descartar las etiquetas viejas. Cada acceso muestra icono y «Nombre · Sección» | `lib/frequent.ts`, `components/frequent-links.tsx`, `lib/nav.ts` (nuevo) |
| 0.2 | La tarjeta de oportunidad repite el estado (columna, badge y desplegable) | Se quita el `StatusBadge`; la cabecera de columna dice qué etapas agrupa. La tarjeta lleva nombre, empresa, próximo seguimiento y «Abrir en Twenty ↗» | `app/(app)/crm/opportunities/page.tsx`, `components/crm/opportunity-board.tsx` |
| 0.3 | «Sin cliente» cuando en Twenty la empresa es «To Drink» | Investigar primero: ¿la company existe como cliente o se perdió en la reclasificación de ADR-010? Si no está, mostrar el nombre de la company que trae el pull | `packages/integrations/src/twenty/mapper.ts`, consulta de oportunidades |
| 0.4 | Estado Activo/Inactivo de Clientes | Se verifica que no encola `twenty.push` y se marca como «propio de CT» | `lib/record-registry.ts`, `components/ui/record-panel.tsx` |
| 0.5 | Conviven «Portfolio» y «Portafolio» | Todo pasa a «Portafolio» | `lib/i18n/es.ts` |
| 0.6 | Anglicismos (*learning path*, *check*, *sync*, *Slug*…) | Repaso de `es.ts` | `lib/i18n/es.ts` |
| 0.7 | «Sincronizar ahora» y «Desconectar» juntos y con el mismo peso | «Desconectar» pasa a un menú «•••» con estilo destructivo. En la fase 1 su `confirm()` se cambia por `ConfirmDialog` | `components/integrations/controls.tsx` |
| 0.8 | «Purgar ahora» junto a los ajustes normales | Se crea una sección «Zona de peligro». La confirmación dice qué se borra, cuántos registros (con un recuento *dry-run*), si se puede recuperar y qué consecuencias tiene | `app/(app)/settings/page.tsx`, `components/settings/actions.tsx`, `packages/application/src/maintenance/archive.ts` |
| 0.9 | El aviso de autoguardado está al final del panel | Indicador en la cabecera del panel: Editando… / Guardando… / ✓ Guardado / Error · Reintentar | `components/ui/record-panel.tsx` |
| 0.10 | Un «—» ambiguo en los selectores vacíos | Placeholder por campo, declarado en el `RecordSpec` («Seleccionar cliente…», «Vincular contrato…») | `components/ui/searchable-select.tsx`, `lib/record-registry.ts` |
| 0.11 | «Nuevo» genérico y «Nuevo · Pago» para cualquier movimiento | `createLabel` en cada `RecordSpec` («Nueva colaboración», «Registrar factura», «Registrar movimiento»…) | `lib/record-registry.ts`, `components/ui/new-record-button.tsx` |
| 0.12 | Zona horaria Europe/Madrid (la owner vive en Italia) | Se añade `Europe/Rome` a la lista. El valor de la organización lo cambia la owner (es un dato) | `app/(app)/settings/page.tsx` |
| 0.13 | Dos reutilizables «alondra» que no se distinguen en el buscador | Cada resultado lleva una línea de contexto (tipo · subtipo/estado · origen) | búsqueda en `packages/application`, `components/global-search.tsx` |

Commits: 0.1 · 0.2–0.4 · 0.5–0.6 · 0.7–0.8 · 0.9–0.11 · 0.12–0.13.

## Fase 1: sistema de diseño

1. **Tokens** (`app/globals.css`, `docs/DESIGN_TOKENS.md`). Valores en oscuro / claro:

   | Token | Oscuro | Claro |
   |---|---|---|
   | `--surface-base` | #101114 | #F7F8FA |
   | `--surface-sidebar` | #15161A | #FFFFFF |
   | `--surface-card` | #1B1D22 | #FFFFFF |
   | `--surface-overlay` | #23252C | #FFFFFF |
   | `--surface-hover` | #292C34 | #F0F2F5 |
   | `--line` | #32353D | #E4E7EC |
   | `--fg` | #F4F5F7 | #17191D |
   | `--fg-muted` | #A8AFBD | #596273 |
   | `--brand` | #8B9CF6 | #4F46E5 |

   - Habrá además un token violeta para lo que es automatización.
   - *Hecho (2026-12-27).* Los nombres finales reutilizan las utilidades de siempre: `--surface-base` es `--canvas`,
     `--surface-card` sigue siendo `--surface`, `--surface-hover` sigue siendo `--surface-muted` y `--brand` es
     `--primary`/`--accent`. Así ninguna vista tuvo que cambiar de clase para coger la paleta. `--fg-subtle` quedó en
     #9097A5/#646D7C, algo más claro y más oscuro de lo previsto, para llegar a AA sobre el hover.
   - Las utilidades actuales siguen funcionando para no romper nada, y las páginas pasan a la escala nueva una a una.
   - Un script en `scripts/` comprueba el contraste AA de cada par de texto.
2. **Tipografía y medidas.** Inter (o Geist) con `next/font`. Escala de 26/20/16/14/13/12, con 30–36 para las
   métricas. Radios de 8 (botones) y 12 (tarjetas); filas de 44 px, o de 36 en modo compacto.
   - *Hecho (2026-12-27).* Inter ya estaba servida con `next/font`. La escala son utilidades (`text-title`,
     `text-section`, `text-block`, `text-meta`, `text-metric`) y ya la usan los 36 `h1`, las secciones de Inicio y
     las cifras de las métricas. **La altura de fila (44/36) va con la densidad de `DataTable`, en la fase 3.**
3. **Dependencia:** `lucide-react`. Es la única nueva.
4. **Primitivas.**
   - Se amplían: `button` (primary, secondary, ghost, icon, destructive y link, con estado de carga), `card`,
     `metric-card` y `empty-state` (vacío, sin resultados, error de integración).
   - Se crean: `dropdown-menu`, `confirm-dialog` (sustituye a todos los `confirm()`), `toast` (con Deshacer),
     `tooltip`, `page-header` (con ruta de navegación), `badge` (icono y texto, nunca sólo color) y `sync-status`.
   - *Hecho (2026-12-28).* Lo que cambió respecto a lo previsto:
     - **`page-header` no existe como componente.** La ruta de navegación la pinta **el shell** para todas las
       páginas (`components/ui/breadcrumbs.tsx`, sacada de `breadcrumbs()` en `lib/nav.ts`, con test). Así ninguna
       página la declara. Las 12 listas y las 17 fichas que la tenían escrita a mano la han perdido; antes salía dos
       veces. Una ficha sólo puede añadir un antepasado que sea un dato (`<ParentCrumb>`), como la colaboración de
       una tarea o de un entregable. El encabezado de las listas sigue siendo `ListPage`.
     - **`confirmDialog()`** se usa como `confirm()`, pero con `await`. Sustituye a los 8 que había; un test
       (`confirm-dialog.test.ts`) falla si vuelve a aparecer uno.
     - **Regla de lo reversible:** archivar y restaurar en lote **ya no preguntan**. Lo hacen y el aviso ofrece
       Deshacer, que ejecuta la acción contraria con los mismos ids. Borrar y eliminar definitivamente preguntan
       con `confirmDialog`, con el foco inicial en Cancelar.
     - **`sync-status` pasa a la fase 9**, donde se rehacen las tarjetas de integración, que son quienes lo van a
       usar. Crearlo ahora era dejarlo sin uso.
     - `dropdown-menu` ya existía desde la fase 0.
5. **i18n:** el texto nuevo va en `es.ts`.

## Fase 2: navegación y búsqueda

- **Barra lateral jerárquica** (`lib/nav.ts` + `components/sidebar.tsx`), en cinco grupos:

  | Grupo | Secciones |
  |---|---|
  | Mi espacio | Inicio · Calendario · **Tareas** |
  | Actividad | Negocio · CRM · Colaboraciones · Portafolio |
  | Recursos | Conocimiento |
  | Administración | MariFer |
  | Configuración | Sistema · Ajustes |

  - Las secciones se despliegan y enseñan sus subpáginas, así que cualquier subsección queda a dos clics.
  - La barra se contrae a iconos, con tooltip. Lo que está abierto o contraído se guarda en `localStorage`.
  - Contadores de pendientes donde el dato salga barato.
- **Recientes y Favoritos.**
  - «Más usados» pasa a llamarse **Recientes** y se sigue calculando sola.
  - **Favoritos** los fija la owner desde el `PageHeader` y se pueden reordenar. Van en una tabla nueva `favorites`
    (migración aditiva y `REORDERABLE`).
- **«＋ Crear» global**, junto a la lupa, con las entidades que tienen `createPath`. Para las del CRM, en vez de crear,
  ofrece «Abrir en Twenty».
- **Paleta ⌘K.**
  - Al abrirla enseña lo reciente, y ofrece acciones: crear X, ir a Y.
  - Cada resultado lleva el icono de su tipo y su línea de contexto, con la coincidencia resaltada.
  - Se maneja con flechas, Enter y Escape; tiene filtro por tipo y fuente; ⌘Enter abre en una pestaña nueva.

**Hecho (2026-12-28).** Lo que se apartó de lo escrito arriba, y por qué:
- **Favoritos no entran en `REORDERABLE` ni se auditan.** `REORDERABLE` acota sólo por organización y un favorito es
  de una persona: el orden lo lleva `reorderFavorites`, acotado por organización **y** usuario. Sin `recordAudit`: es
  una preferencia de interfaz, no un dato del negocio. Basta el permiso `read` (un VIEWER también fija los suyos).
- **La estrella va en el shell**, junto a la ruta de navegación, no en un `PageHeader` (no existe uno común). El nombre
  del favorito es el de `lib/nav.ts` o, en una ficha, su `h1`.
- **«＋ Crear» deja fuera los contratos** (`globalCreate: false`): se crean desde la ficha del cliente, siempre de un
  cliente (ADR-011). El enlace a Twenty sale del origen de las URLs que ya guardan las identidades
  (`twentyWebUrl`), porque el contenedor web no recibe los secretos ni la URL del worker.
- **Nombres cortos en los submenús** (`NAV_SHORT`: Biblioteca, Bandeja, Reutilizables, Guía de uso): los títulos de
  página no cabían en 240 px.
- **Los atajos `G`** van a Inicio, Calendario, Colaboraciones (P, de *proyectos*) y Tareas. **No hacen nada** con un
  diálogo abierto, además de con el foco en un campo.
- **Contadores:** sólo los dos baratos, tareas vencidas y capturas sin procesar (`getNavCounts`).
- **Atajos:** `?` (ayuda), `G H/C/P/T`, `N` y `/`. Se desactivan cuando el foco está en un campo.

## Fase 3: tablas, formularios y fichas

- **`DataTable`**:
  - Barra común: buscar · filtrar · ordenar · agrupar · columnas · vista · crear. Los filtros activos se ven como
    etiquetas que se pueden quitar.
  - Encabezado fijo, ocultar y reordenar columnas, agrupar por faceta y densidad.
  - **Vistas guardadas** en una tabla `saved_views`.
  - Barra de selección con el recuento y su alcance; lo delicado pasa por `ConfirmDialog`. Menú contextual por fila.
- **Panel lateral:**
  - Los campos van en grupos desplegables declarados en el `RecordSpec`. Sólo se abren «esencial» y «planificación».
  - Lo avanzado (el `slug`, por ejemplo) va en «Avanzado».
  - Ancho de 520–640 px, barra de acciones fija abajo, obligatorios marcados y la validación junto al campo.
- **Ficha completa con pestañas**, con `components/ui/tabs.tsx`. Empieza por Colaboración, en la fase 5.

**Hecho (2026-12-29).** Lo que se apartó de lo escrito, y por qué:
- **La barra sale desde 6 filas** (`TOOLBAR_MIN_ROWS`) o si hay algo aplicado. Con una fila no aportaba nada, y en
  Tareas se repetía sobre cada bloque. Ordenar por la cabecera sigue en todas las tablas.
- **«Crear» no está en la barra de la tabla:** ya está arriba a la derecha de cada lista (`NewRecordButton`) y en
  «＋ Crear». Repetirlo era otro botón con el mismo nombre.
- **Las vistas guardadas son de la persona** (como los favoritos), no de la organización, y se guardan por nombre de
  columna. Columnas ocultas, orden y densidad se recuerdan además en `localStorage` sin necesidad de vista.
- **Los filtros siguen siendo de un valor por columna** (igual que antes, ahora dentro de «Filtrar»); varios valores
  a la vez quedan para cuando una lista lo pida.
- **Errores junto al campo:** los de Zod llegan en inglés, así que el panel sólo usa *qué* campo falló y pone su
  propio texto («Revisa este valor: no es válido»).
- **Grupos del panel:** sin `group`, las notas van a «Detalles» y `sortOrder` a «Avanzado». El `slug` de Servicios no
  está en el panel: sale de la tabla en la fase 6.
- **Fuera de la fase, por petición de la owner:** se quitó «Recientes» de la barra lateral (los favoritos lo cubren;
  la paleta ⌘K sigue enseñándolos) y el nombre va al lado de la foto con la barra expandida.

## Fase 11 — hecho (2026-12-30) · plan completo

**Cómo se valida:** `node scripts/uiux-validate.mjs '<cookie>' <carpeta> [a11y|objectives|all]`, con la web levantada
y una organización de prueba (nunca la real: crea una tarea). **`bash scripts/uiux-run.sh [carpeta] [modo]`** (F-51)
lo hace todo de una vez: arranca la web construida en el 4290, crea esa organización con datos para los objetivos, lo
pasa y la borra al salir. Hace tres cosas:
- pasa **axe-core** (WCAG 2.0/2.1/2.2 A y AA) por las 22 secciones en claro y en oscuro, por cinco en móvil
  (390 × 844) y por tres en tablet (820 × 1180), más el panel lateral;
- comprueba lo que axe no ve: que el foco entra en cada diálogo, que Esc lo cierra y que el foco vuelve a su sitio,
  y que nada se sale de ancho en móvil;
- mide los diez objetivos del §20 (`scripts/uiux-objectives.mjs`) con clics y teclas reales.

**Resultado de la primera pasada y qué se cambió:**
- **Objetivos táctiles** (2.5.8, 444 casos, todos en la barra lateral): las filas pasan a 32 px y las flechas a 32 × 32.
- **Campos sin nombre** (1.3.1/4.1.2): los del panel lateral (la etiqueta de encima no estaba asociada), la fecha de
  reprogramar y el bloc de notas.
- **Contraste** (1.4.3): cuatro colores de avatar con las iniciales en blanco (cian, verde, ámbar y rosa pasan al tono
  700) y la caja de «Vencidas» de Tareas, que ahora usa el par `danger-soft`/`danger-soft-fg`.
- **ARIA**: la leyenda del Calendario llevaba `aria-pressed` en enlaces (no se admite), y su estado se dice con texto.
  Los eventos tenían un `aria-label` distinto de lo que se ve (2.5.3), y su nombre es ahora su propio texto más el tipo.
  El gráfico de MariFer estaba entero en `aria-hidden` con los meses enfocables dentro, y ahora cada mes se anuncia con
  sus cifras.
- **Movimiento** (2.3.3): con `prefers-reduced-motion`, una regla global en `globals.css` para todas las transiciones.

**Responsive** (§18 del análisis). La owner sigue sin barra superior, así que el menú se abre desde abajo:
- **Desde 1024 px**, como estaba: barra lateral fija, que se puede contraer.
- **Por debajo de 1024 px** (tablet y móvil), la barra lateral pasa a menú superpuesto (`inert` cuando está cerrada,
  Esc, el fondo y la ✕ la cierran, y se cierra al navegar). Abajo, la barra de las cinco prioridades del análisis:
  **Inicio · Agenda · Tareas · Capturar · Buscar**, más **Menú**. «Capturar» abre el menú con el cursor en el bloc de
  notas.
- Los paneles ya ocupaban la pantalla entera en móvil. Las tablas hacen scroll dentro de su caja y la página no se
  sale de ancho en ninguna de las vistas medidas. Las tablas como tarjetas en móvil, que el análisis deja en «podrían»,
  no se hacen: Colaboraciones, Portafolio y Reutilizables ya tienen su vista de tarjetas.

**Objetivos del §20.** Se miden con una máquina y no con una persona: es el tiempo que tarda la interfaz en dejarlo a
la vista, el suelo del tiempo humano. Que «se encuentra sin buscar» se aproxima con «está sin scroll y es lo primero
de su bloque».

| Operación (§20 del análisis) | Objetivo | Medido (2026-12-30) | |
|---|---|---|---|
| Identificar el trabajo de hoy | < 5 s | 0,2 s; la primera tarea, sin scroll a 1512×821 | ✅ |
| Crear una tarea rápida | < 10 s | un campo + Enter en Tareas; 0,1 s de la interfaz | ✅ |
| Acceder a cualquier subsección | ≤ 2 clics desde el menú | 25 de 25 subpáginas a dos clics (flecha + enlace) | ✅ |
| Encontrar un documento conocido | < 10 s | ⌘K + parte del nombre + Enter; 0,3 s | ✅ |
| Consultar una colaboración | 1 clic desde su lista | 1 clic (abre su panel; la ficha, desde él) | ✅ |
| Definir una próxima acción | ≤ 2 interacciones desde la ficha | 2: el enlace deja el cursor en el campo; escribir + Enter guarda | ✅ |
| Identificar una integración con errores | < 5 s | 0,1 s; la que falla es la primera tarjeta | ✅ |
| Consultar facturas pendientes | ≤ 2 clics | 2: MariFer en el menú y «pendientes» | ✅ |
| Distinguir sólo lectura y editable | Inmediata | al abrir el panel: 🔒 y bloqueado lo de Twenty; editable lo de CT | ✅ |
| Eliminación permanente | Confirmación explícita siempre | diálogo de alerta y cancelar no borra; los demás borrados, repasados en el código | ✅ |

- **Encontrar un documento** no se cumplía: la búsqueda ⌘K no miraba los documentos (sólo lo hacía la portada de
  Conocimiento). Ahora entran por nombre (`SEARCH_NAME_ONLY_TYPES`, sin índice de texto, porque de un documento sólo se
  guarda el nombre) y llevan al explorador con el documento abierto.
- **Eliminación permanente**, repaso del código: las tablas, la purga de archivados y las notas confirman con
  `confirmDialog`; la Bandeja y la purga de Ajustes, en dos pasos dentro de la página. No preguntan quitar un favorito,
  desvincular un reutilizable de una colaboración ni descartar una captura, porque se deshacen (regla de la fase 1).

**Lo que queda para la owner:** probarlo en su teléfono y su tablet de verdad (aquí se midió con un navegador
emulado) y repetir el cronómetro de los objetivos a mano, con sus datos.

## Fase 10 — hecho (2026-12-29)

Lo que se apartó de la tabla de abajo, y por qué:
- **Publicable frente a publicado** es una regla, no sólo dos insignias (addendum de ADR-001): no se marca publicable
  sin la comprobación de confidencialidad completa, y no se publica lo que no es publicable. Lo vigila el servidor
  (`portfolioBlocker` en `@ct/domain/portfolio`, con test). Desmarcar un punto lo devuelve a interno o a en preparación
  y avisa de retirarlo de donde esté publicado.
- **La comprobación son cinco casillas** propuestas por CT: el cliente lo autoriza, sin datos personales, sin
  condiciones comerciales, sin secretos, imágenes autorizadas. Cada casilla se guarda al marcarla
  (`updatePortfolioConfidentiality`). La owner puede pedir cambiar la lista: está en `PORTFOLIO_CONFIDENTIALITY_CHECKS`
  y en `portfolio.check.*`.
- **Portada** (M55): se sube desde la ficha, se recorta a 16:9 en el navegador y se guarda como data URL, igual que la
  foto de perfil. Sin portada, la tarjeta enseña el icono de su tipo.
- **Vistas**: Todos · Candidatos · En preparación · Publicables · Publicados (`?stage=`), con «Descartados» sólo si hay
  alguno, y la tabla de antes en `?layout=table`. El orden a mano sólo está en «Todos».
- **Ficha**: portada, «Siguiente paso» con su botón (marcar publicable / publicado), la comprobación, y la
  colaboración y el reutilizable con nombre y enlace (antes salían sus ids). El panel lleva ya a la ficha.

## Fase 9 — hecho (2026-12-29)

Lo que se apartó de la tabla de abajo, y por qué:
- **La integración que falla, en <5 s**: en Integraciones las tarjetas van ordenadas de peor a mejor, la que falla
  sale en rojo y con el motivo en una frase (`integrationHealth`, en `lib/system-health.ts`, con test), y una línea
  arriba dice cuántas fallan. La portada de Sistema lo repite con el nombre de cada una. El color siempre va con su icono
  y su texto.
- **Configuración visual sin selector de carpetas**: un selector de verdad tendría que listar Drive desde la cuenta
  de servicio. En su lugar, Drive tiene **un campo que acepta el enlace** de la carpeta tal cual se copia, y Notion
  **una fila por base de datos** (once, `NOTION_DATABASE_KEYS` en `@ct/domain`). La extracción del id y la validación
  (`checkIntegrationConfiguration`) son puras, con test, y **el servidor las aplica también** (`updateIntegrationConfiguration`
  rechaza con `INVALID_INTEGRATION_CONFIGURATION`): antes cabía cualquier JSON, y una clave mal escrita dejaba esa base
  de datos sin sincronizar sin dar error. Los runners de Notion están tipados con esa lista, así que una base de datos
  nueva no compila hasta estar en las dos. El JSON queda en «Configuración avanzada»; todo guardado se puede **deshacer**
  desde el aviso. Twenty sólo tiene la avanzada (`fields.*`); GitHub y Calendar se configuran por entorno, y lo dicen.
- **Automatizaciones**: la vista por defecto, «Qué hacen», las agrupa por lo que hacen (Trae tus datos · Lleva tus
  cambios fuera · Ordena y limpia), con una frase corta (`automation.does.<clave>`; si falta, la descripción del
  catálogo) y lo que hizo la última vez. La «Vista técnica» (`?view=tech`) es la lista de antes, con el núcleo y el
  panel lateral. La **ficha** `/automation/list/[key]` enseña los botones, el historial (barridos de `automation_runs`,
  syncs de `sync_runs`; `lastAutomationRuns`/`listAutomationRuns`, con test de integración) y el detalle técnico
  plegado. Los botones salieron del panel a `AutomationActions`, que usan los dos.
- **Estado del sistema en dos niveles**: arriba, cinco frases (`systemChecks`): base de datos, proceso de fondo (aviso
  si lleva más de 26 h parado), integraciones, envíos fallidos y trabajos fallidos **de la última semana**
  (`failedJobsLastWeek`), con lo que falla primero. Debajo, plegado, todo lo de antes. Los envíos fallidos salen fuera
  del plegado sólo si hay alguno.
- **Ajustes** en ocho pestañas (`settings/layout.tsx`, que las lee de los `children` de `lib/nav.ts`): Perfil
  (`/settings`) · Apariencia (tema y densidad por defecto de las tablas, en el navegador) · Preferencias (zona horaria,
  moneda y % de reserva) · Organización · Gestión de datos (retenciones) · Archivados · Ayuda (la guía) · Zona de
  peligro. Las etiquetas de retención salen ya del diccionario.

## Fase 8 — hecho (2026-12-29)

Lo que se apartó de la tabla de abajo, y por qué:
- **El % de reserva configurable ya existía** (`settings.taxReservePct`, editable en el Resumen y leído por
  `taxReserveSummary` en Inicio y MariFer): no hubo nada que hacer, sólo comprobarlo.
- **«Reserva» es «Por apartar»**: la cifra que pide hacer algo (reserva − F24/INPS pagados); la reserva bruta va
  debajo. **Disponible** = cobrado − gastos − impuestos pagados − por apartar (`availableEstimate`); puede ser
  negativo. **Gastos** = salidas pagadas que no son F24/INPS. Las dos estimaciones llevan la marca «Estimado».
- **Gráfico**: facturado (por mes de emisión) y cobrado (por mes de pago) de `financeMonthly`, con test de
  integración; colores con la paleta validada (`--series-1/2`) y vista de tabla porque el naranja no llega a 3:1 en
  claro.
- **Alta por tipo**: un menú con Ingreso · Gasto · F24 · INPS · Otro que abre el panel con `&set=category:`; los
  campos ya se adaptaban a la categoría (`hidden` del registro). El bollo se elige en el panel.
- **Calendario anual**: los vencimientos que caen en el año siguiente van en su propio bloque («Vence en 2027»).
- **Facturas pendientes**: `?tab=facturas&pending=1` (de todos los años); Inicio y la cifra «Pendiente» llevan allí.
  La pestaña se ata a la URL (`urlParam` + `key`), si no un enlace interno no la cambiaba.

## Fase 7 — hecho (2026-12-29)

Lo que se apartó de la tabla de abajo, y por qué:
- **Ruta de aprendizaje sin niveles ni % por ítem.** La owner quitó el «Progreso (%)» el 2026-09-27 y el 2026-12-29
  eligió **derivarlo del estado**: el avance de cada tema es completados / total (`learningTopics`). No hay campo nuevo.
- **Documentos (M54, `0038_m54_document_folder.sql`):** `documents.folder_path` (relativa a la carpeta configurada,
  `''` = la raíz) y `modified_at`. Las trae el sync de Drive: la ruta sale del propio recorrido recursivo (sin llamadas
  de más) y la fecha, de `modifiedTime`. La vista previa es **sólo metadatos**; el tipo va como **icono**, no como
  columna (la owner la quitó el 2026-09-27).
- **Buscador de la portada:** la búsqueda global acotada a Conocimiento más los documentos **por nombre** (no tienen
  `search_vector`; ⌘K sigue sin documentos).
- **Vistas:** Ruta, Decisiones y Reutilizables abren en la vista nueva y guardan la tabla en `?view=table`.
- **Canales de captura:** de la Bandeja a **Sistema › Integraciones** (`#canales`); la Bandeja deja una línea que
  lleva allí.

## Fase 6 — hecho (2026-12-29)

Lo que se apartó de la tabla de abajo, y por qué:
- **Tipo de servicio:** la owner eligió **cuatro valores fijos** (Consultoría · Desarrollo · Automatización ·
  Marketing). M53 tradujo los cinco que había: «Consulting» → Consultoría, «Consulting & Building» → Desarrollo,
  «Building» (Presencia digital) → Marketing, «Automatizar Procesos» → Automatización. Lo que llega de Notion se lee
  con `parseServiceType`; lo que no encaja queda vacío en vez de romper la importación.
- **Vistas de Clientes:** predefinidas (`?view=`), no vistas guardadas de `saved_views`: son las cuatro del plan y
  cambian las **columnas**, no los filtros. Las tres no generales se **derivan** de oportunidades, colaboraciones y
  facturas (`lib/crm-summary.ts`); ninguna cifra se guarda, y ningún dato del CRM que sirva para decidir (E-19) entra.
- **Resumen comercial:** el embudo usa las columnas del tablero sin la de cerradas (una abierta nunca está ahí). La
  barra mide el importe; si no hay importes, el número.
- **Negocio:** objetivos abiertos agrupados por área y servicios con sus colaboraciones vivas. Sin áreas, los
  objetivos salen en «Sin área estratégica» (así está hoy la base de la owner).
- **Fuera de la fase:** F-47 (rutas de navegación duplicadas en nueve páginas y dos guardas de test que no corrían).

## Fase 5 — hecho (2026-12-29)

Lo que se apartó de la tabla de abajo, y por qué:
- **Tablero sin arrastrar**, como el de Oportunidades: el estado se cambia con el selector de la tarjeta. Las
  pestañas de estado no filtran el tablero (lo dejarían en una columna); en las otras tres vistas, sí.
- **Cronograma** = una barra de inicio a fecha objetivo. Sin fecha de fin, la barra llega a hoy y se pinta abierta;
  con sólo la fecha objetivo, un hito. Las que no tienen ninguna salen debajo, y pulsarlas abre el panel en «Inicio».
- **Pestañas de la ficha**: las ocho del plan, agrupando lo que había: **Tareas** lleva también fases y entregables,
  **Documentos** también decisiones y reutilizables, y **Finanzas** las horas, el importe y las facturas (antes era
  una tarjeta fija arriba). Arriba quedan tres tarjetas: próxima acción (con su enlace), punto actual y objetivos.
- **Calendario**: el día entero tiene scroll y se abre a las 7:00. Un evento sin hora de fin dura media hora y el que
  cruza la medianoche llega hasta el final del día; los de varios días con hora se ven sólo en el primero. La hora
  actual se mueve cada minuto. La leyenda filtra por URL (`?hide=`), así que un filtro se puede enlazar.
- **Criterios:** una colaboración se abre con un clic desde cualquiera de las cuatro vistas; la próxima acción se
  define con dos gestos (pulsar «＋ Definir próxima acción» y escribir) desde Inicio, las tarjetas, el tablero y la ficha.

## Fase 4 — hecho (2026-12-29)

Lo que se apartó de la tabla de abajo, y por qué:
- **Indicadores y F-39.** Tres de los cuatro (tareas de hoy, eventos, atención) tienen su lista en la página. Son su
  índice (ancla al bloque) y el bloque ya no repite el número: la misma cosa sale dos veces, no tres. **Confirmado
  por la owner el 2026-12-29** (addendum de F-39 en el backlog).
- **Lo que salió de Inicio:** las tres cifras de antes (tareas abiertas, oportunidades abiertas, capturas por
  procesar) y lo pendiente de cobro de la franja de dinero, que ahora es el cuarto indicador. La bandeja ya tenía su
  contador en la barra lateral.
- **Agenda:** en la columna estrecha, una línea por entrada y las 8 primeras; el resto, «N más en el calendario».
- **Estado del sistema contraído** = la base responde. Lo que falla de verdad (un sync, un envío) ya sale en
  «Requiere atención».
- **«＋ Definir próxima acción»** abre el panel con el foco en el campo (`&focus=` en la URL, que ahora entiende
  cualquier `RecordLink`): dos gestos, pulsar y escribir.
- **Tareas:** las bloqueadas salen en Mi día y en Por colaboración (el dominio las saca de su cubo de fecha). La
  entrada rápida crea la tarea **personal**, como el bloc de notas; para colgarla de una colaboración, el panel.

## Fases 4–11

| Fase | Contenido | Criterio |
|---|---|---|
| **4 · Inicio y Tareas** | Saludo y fecha. Cuatro indicadores que se pueden pulsar: tareas de hoy, eventos de hoy, requieren atención y cobros pendientes. El trabajo de hoy (65 %) y la agenda (35 %) dentro del primer pantallazo. Estado del sistema contraído cuando todo va bien. En la tarjeta de colaboración, «Sin planificación» en vez de 0 %, y «＋ Definir próxima acción». **Tareas** como sección propia: Mi día · Semana · Próximas · Vencidas · Sin fecha · Por colaboración · Completadas, con entrada rápida. Se respeta F-39 | El trabajo de hoy se ve sin scroll a 1512×821 |
| **5 · Colaboraciones y Calendario** | Vistas tabla, kanban, tarjetas y cronograma. Ficha con pestañas: Resumen, Tareas, Calendario, Documentos, Recursos, Finanzas, Notas y Actividad. Alta por grupos. En el Calendario, semana en cuadrícula horaria (línea de la hora actual, franja de día completo, solapes), vistas Día y Agenda, la leyenda convertida en filtros y un popover por evento | Colaboración a 1 clic; próxima acción en ≤2 interacciones |
| **6 · CRM y Negocio** | Resumen comercial en `/crm`. Vistas de Clientes: General, Comercial, Operativa y Financiera. Contactos con avatar. Negocio como tablero estratégico. Fuera el `slug` de Servicios, con su taxonomía en español. Oportunidades con vista tabla y filtros, sin arrastrar | — |
| **7 · Conocimiento y Documentos** | Portada con buscador, captura y recientes. Los canales de la Bandeja pasan a Sistema. Biblioteca agrupada por tema y por fuente. Ruta de aprendizaje visual. Decisiones en línea temporal. Galería de Reutilizables. Documentos como explorador (carpeta, tipo, fecha y vista previa), **sólo con metadatos** | Un documento conocido en <10 s |
| **8 · MariFer** | Facturado / Cobrado / Pendiente / Gastos / Reserva / Disponible. Gráfico mensual. El alta de un movimiento empieza por su tipo (Ingreso, Gasto, F24, INPS, Otro). Calendario fiscal anual con estados. El 30 % de reserva pasa a ser una preferencia configurable, que `taxReserveSummary` lee. Lo estimado se distingue de lo confirmado | Facturas pendientes a ≤2 clics |
| **9 · Sistema y Ajustes** | Automatizaciones en vista de negocio (la técnica queda como avanzada), con su ficha e historial de `automation_runs`. Configuración visual de las integraciones; el JSON queda en «Avanzado», con validación y vuelta atrás. Estado del sistema en dos niveles. Ajustes en subpáginas, con «Zona de peligro» | La integración que falla, en <5 s |
| **10 · Portafolio** | Galería con portada. Vistas Candidatos, En preparación, Publicables y Publicados. Comprobación de confidencialidad antes de «publicable». «Publicable» se distingue de «publicado» | — |
| **11 · Validación** | WCAG 2.2 AA: contraste, teclado, foco en los diálogos y `prefers-reduced-motion`. Responsive: tablet y móvil (Inicio, Agenda, Tareas, Captura, Buscar). Medición de los objetivos del §20 del análisis | Cada objetivo medido |

**Diferido (E-21):** dashboard personalizable, notificaciones (dependen de HAB-1), redimensionar columnas y
virtualización.

## Reglas que no cambian

- `lib/record-registry.ts` es la fuente única de los placeholders, `createLabel`, los grupos de campos y la lista de
  «＋ Crear».
- Siguen igual las facetas de `lib/facets.ts`, el orden de `REORDERABLE` y las fechas de `lib/i18n/format.ts`.
- La propiedad del dato no se toca: `FIELD_OWNERSHIP` y `EXTERNALLY_ARCHIVED_ENTITIES`. La marca «se edita en el
  origen» es la base del indicador de sólo lectura frente a editable.
- Las tablas nuevas (`favorites`, `saved_views`) llevan `organization_id` y una migración aditiva `NNNN_mXX_*`.

## Verificación

- **En cada subfase:** typecheck · lint · unit · integración (si toca `application`/`db`) · build · e2e-journeys.
- **Repaso visual:** `pnpm dev` a 1512×821, en oscuro y en claro.
- **Al cerrar:** se actualizan este documento, `BUILD_LOG.md` y `FINDINGS_AND_DEFERRED.md`. Commit en `dev`, merge
  FF a `prod` y subida de las dos ramas.
