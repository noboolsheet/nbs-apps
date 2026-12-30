# Sistema de tema — tokens semánticos + primitivas UI

Fuente única del color y la forma de la UI. **Para cambiar un color en toda la app, se edita en un solo sitio.**

## Paleta 2027 (plan UI/UX, fase 1)
Desde el 2026-12-27 la paleta es la del análisis de UI/UX: una **escala de superficies** para que los niveles se
distingan, un **índigo de marca** y un **violeta de automatización**.

| Nivel | Token · utilidad | Oscuro | Claro | Dónde |
|---|---|---|---|---|
| Lienzo | `--canvas` · `bg-canvas` | #101114 | #F7F8FA | fondo de página (`body`) |
| Barra lateral | `--surface-sidebar` | #15161A | #FFFFFF | `sidebar.tsx` |
| Tarjeta | `--surface` · `bg-surface` | #1B1D22 | #FFFFFF | tarjetas, tablas, filas |
| Lo que flota | `--surface-overlay` | #23252C | #FFFFFF | panel lateral, menús, desplegables, ⌘K |
| Hover | `--surface-muted` | #292C34 | #F0F2F5 | hover y superficie sutil dentro de una tarjeta |
| Marca | `--primary` = `--accent` = `--ring` | #8B9CF6 | #4F46E5 | botón primario, foco, acento |
| Sección activa | `bg-accent-soft text-accent-soft-fg` | | | barra lateral |
| Automatización | `--automation(-soft)(-fg)` | #C4B5FD | #7C3AED | lo que hace el sistema solo |

**Contraste:** `node scripts/check-contrast.mjs` comprueba que cada par texto/fondo llegue a 4,5:1 (AA) en los dos
temas y que el oscuro por sistema y el forzado no se separen (están escritos dos veces en el CSS). Sale con error si
algo falla. **Pásalo cada vez que toques un color.**

**Tipografía y medidas** (fase 1.2): utilidades `text-title` (26 px, el `h1` de cada página), `text-section` (20,
el `h2` de `Section`), `text-block` (16, los títulos de bloque), `text-meta` (13) y `text-metric` (32, las cifras de
las métricas, con `tabular-nums`). Los controles (botones e inputs) llevan **radio de 8 px** (`rounded-lg`) y las
tarjetas **12 px** (`rounded-xl`, en `cardCls`).

**Iconos** (fase 1.3): **Lucide** (`lucide-react`), a 16 px y con `aria-hidden` cuando acompañan a un texto. Las
secciones del menú declaran el suyo en `lib/nav.ts` (`icon`, obligatorio por tipo). No vuelvas a dibujar un SVG a
mano: el buscador, el menú de usuario, la foto de perfil y el `Spinner` ya usan Lucide.

**Dónde poner qué:** en una vista nueva, el contenedor que se apoya en la página va en `bg-surface` (o `Card`), lo que
flota encima en `bg-surface-overlay` y nada pinta `bg-canvas` salvo el `body`.

## Cómo cambiar un color (lo importante)
Edita el token en **`apps/web/app/globals.css`** (bloque `:root` para claro; `@media (prefers-color-scheme: dark)` y
`:root[data-theme="dark"]` para oscuro, **con los mismos valores en los dos**). Se propaga a todo lo que use su
utilidad. Ejemplos:
- Color de acción primaria (botones): `--primary` / `--primary-fg`.
- Enlaces: `--link`. Peligro: `--danger`. Aviso: `--warning`. Éxito: `--success`. Acento: `--accent`.
- Superficies: `--surface`, `--surface-muted`, `--field` (inputs). Bordes: `--line`, `--line-strong`. Texto: `--fg`,
  `--fg-muted`, `--fg-subtle`.
- Avisos y píldoras que no son estados (pares fondo+texto): `--success-soft(-fg)`, `--warning-soft(-fg)`,
  `--danger-soft(-fg)`, `--neutral-soft(-fg)`, `--info-soft(-fg)`, `--accent-soft(-fg)` (`source-badge.tsx`, avisos).
- **Estados (owner 2026-12-30): catorce tonos `--tone-<nombre>(-fg)`**, uno por fase del ciclo de vida, que usan
  `StatusBadge`, `StatusSelect` y `HealthBadge` vía `components/ui/status-tone.ts`. De frío a cálido según avanza:
  `slate` (sin empezar) · `sky` (listo / en cola) · `cyan`·`blue`·`indigo` (en curso) · `violet` (en revisión) ·
  `fuchsia` (enviado) · `orange` (pide atención) · `amber` (en pausa) · `lime` (a punto de cerrarse) · `green` (vivo) ·
  `teal` (terminado con éxito) · `red` (bloqueado / error) · `stone` (se acabó sin más). Cada tono lleva además su
  icono (`TONE_ICON` en `badge.tsx`), también dentro del `StatusSelect`. Un código tiene el mismo color en todas las
  entidades y **dentro de un enum no se repite color** (salvo `ARCHIVED`): lo vigila `status-tone.test.ts`, que
  además falla si un estado nuevo no tiene tono. El contraste de los catorce pares lo comprueba `check-contrast.mjs`.
- **Foco de teclado**: `--ring` (color del anillo de `:focus-visible`). **Fila seleccionada** en tablas: `--row-selected`.

Los tokens se exponen como utilidades Tailwind vía `@theme inline` → `bg-surface`, `text-fg`, `text-muted`(=`text-fg-muted`),
`border-line`, `bg-primary`, `text-primary-fg`, `text-link`, `text-danger`, `bg-success-soft`, etc. **La misma clase vale
claro y oscuro** (el token se voltea solo), así que en clases nuevas **no hace falta escribir `dark:`**.

## Primitivas (forma) — `apps/web/components/ui/`
- **`button.tsx`**: `<Button variant="primary|secondary|surface|ghost|danger" size="sm|md">` (`surface` = fondo propio
  + borde + sombra, para botones **dentro de una Card** del mismo color, donde el borde solo no basta) y las cadenas `btnPrimary`/
  `btnSecondary`/`btnGhost`/`btnDanger` + `buttonCls(variant,size)` (para `<button>`/`<RecordLink>` existentes).
- **`input.tsx`**: `fieldCls` (estilo de campo, sin ancho; añade `w-full` donde toque).
- **`card.tsx`**: `<Card>` (contenedor con borde/superficie por token).
- **`text-link.tsx`**: `<TextLink>` + `linkCls`.
- **`button.tsx`** además (fase 1): variante **`icon`** (cuadrado, para cerrar, «•••» o la lupa; con `aria-label`
  siempre) y prop **`loading`** (spinner, deshabilitado y `aria-busy`).
- **`badge.tsx`**: `<Badge tone icon?>`, la píldora con icono Lucide y texto. La usan `StatusBadge` y `HealthBadge`.
  `StatusSelect` pinta el mismo icono en su píldora (el `<select>` nativo va invisible encima).
- **`empty-state.tsx`**: `variant="empty|noResults|error"`. Cada una con su icono; la de error lleva borde de
  peligro y `role="alert"`.
- **`confirm-dialog.tsx`**: `await confirmDialog({ title, body?, confirmLabel?, danger? })`. **No uses `confirm()`**
  (hay un test). En lo peligroso, el foco inicial va a Cancelar.
- **`toast.tsx`**: `toast({ message, tone?, action? })`. **Lo reversible no pregunta: avisa y ofrece Deshacer.**
- **`tooltip.tsx`**: `<Tooltip label side?>` alrededor de un control. Aparece con el ratón y con el teclado.
- **`breadcrumbs.tsx`**: la ruta de navegación, montada en el shell. Una página sólo añade `<ParentCrumb>` si su
  antepasado es un dato.
- **`popover.tsx`** (fase 3): `<Popover label icon count? align?>{(close) => …}</Popover>`, un botón de 32 px con
  borde que abre un panel con **controles** (no acciones: para eso `DropdownMenu`). Con `count` > 0 el botón se pinta
  en índigo suave y lleva el número: se ve qué está aplicado sin abrirlo. Escape lo cierra aunque el foco se pierda.
  Desde la fase 5 admite `trigger` (contenido propio del botón, con `label` como nombre accesible), `className`/`style`
  para colocarlo (los eventos de la cuadrícula horaria van `absolute`) y `panelClassName` para el ancho.
- **Series de gráficos** (fase 8): `--series-1` (azul) y `--series-2` (naranja) —utilidades `bg-series-1/2`—, los
  slots 1–2 de la paleta validada del skill dataviz, con su paso propio en oscuro; **en ese orden, nunca cambiados**.
  Validados con `validate_palette.js` sobre `--surface` (claro `#ffffff`, oscuro `#1b1d22`): pasan CVD y visión
  normal; en claro el naranja queda en 2,88:1, así que todo gráfico que los use lleva **vista de tabla**. El primero es
  `components/finance/monthly-chart.tsx` (barras agrupadas, un eje, tooltip por mes con hover y foco).
- **`view-switch.tsx`** (fase 6): `<ViewSwitch label active views />`, los botones unidos que cambian de vista una
  lista (`?view=`): Colaboraciones, Clientes y Oportunidades. Cada botón es un enlace; el activo, `aria-current`.
- **Calendario** (fase 5): colores por tipo en `lib/calendar-kinds.ts` (borde `KIND_CLS` + relleno suave `KIND_FILL`
  en la cuadrícula), siempre con su etiqueta en la leyenda y en el popover. Hoy va en `primary`; la hora actual, en
  `danger`. Ojo: un módulo `'use client'` no puede exportar constantes al servidor, por eso viven fuera del componente.
- **Tablas** (fase 3): barra de 32 px de alto (buscar + `Popover`s + densidad), etiquetas de lo aplicado como
  píldoras con ✕ (`rounded-full`, `bg-surface`), filas de grupo con `bg-surface-muted`, encabezado `sticky` con la
  línea inferior hecha con `shadow-[inset_0_-1px_0_var(--line)]` (un `border` no se pega con `border-collapse`).
  Densidad: `py-2` cómoda, `py-1` compacta.
- **Panel lateral** (fase 3): 560 px (`sm:max-w-[560px]`), grupos con `<details>` y chevron, asterisco de obligatorio
  en `text-danger`, error de campo `text-xs text-danger` con `role="alert"`, y barra de acciones fija abajo.

Para un botón/campo nuevo: usa la primitiva o su cadena. **No** vuelvas a copiar `rounded bg-neutral-900 …`.

## Secciones plegables
`components/ui/collapsible-section.tsx` (`<details>/<summary>` nativos, sin JavaScript ni estado en React) para las
listas largas: contador junto al título y `defaultOpen` cuando hay algo que atender. Se usa en Automatización.

## Foco de teclado (accesibilidad)
`globals.css` define una **red de seguridad** con especificidad 0:
`:where(a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex='-1'])):focus-visible` pinta
`outline: 2px solid var(--ring)` con `outline-offset: 2px`. Cubre **todo** lo interactivo (incluido lo que se escriba
en el futuro) y cualquier componente puede sobreescribirlo con una utilidad Tailwind. **Vive en `@layer base`**
(desde 2026-12-28): fuera de capa ganaba siempre a las utilidades, que están en `@layer utilities`, y lo de
«sobreescribirlo» no era cierto. Ejemplo de alternativa válida: el campo de la paleta ⌘K quita el anillo y su foco es
la línea índigo de debajo (`focus-within:border-primary` en el contenedor). Se excluye `tabindex="-1"`
porque son los contenedores de diálogo (panel lateral, drawer, ⌘K) que reciben foco por programa al abrirse: no deben
pintar anillo. Las primitivas `Button` y `fieldCls` declaran además su
`focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring` explícito.

**Regla:** en un control nuevo no hace falta añadir nada; si le pones un fondo que tape el anillo, usa la utilidad
`focus-visible:outline-ring` con el offset que corresponda, nunca `outline-none` a secas.

## Accesibilidad y responsive (fase 11 del plan UI/UX, 2026-12-30)
- **La validación es un script**: `node scripts/uiux-validate.mjs '<cookie>' <carpeta>` pasa axe (WCAG 2.2 AA) por
  todas las secciones en claro, oscuro, móvil y tablet, comprueba el foco de los diálogos y mide los objetivos del §20.
  **Pásalo al tocar el shell, una primitiva o un color**: a cero incidencias es como se dejó. Con
  `bash scripts/uiux-run.sh` corre contra una organización de prueba que se crea y se borra sola.
- **Reducción de movimiento**: una regla global en `globals.css` deja a ~0 toda transición y animación cuando el
  sistema lo pide. Un `motion-reduce:` en un componente ya no hace falta, aunque no estorba.
- **Objetivos táctiles**: ≥ 24 × 24 o con espacio alrededor (2.5.8). En la barra lateral, filas de 32 px.
- **Un control necesita nombre propio.** Una etiqueta visual que no es `<label>` no cuenta, así que lleva `aria-label`.
  Al revés, si el botón ya tiene texto, no le pongas un `aria-label` distinto (2.5.3): añade lo que falte con
  `sr-only`.
- **`aria-hidden` nunca envuelve algo enfocable.** Para ocultar el adorno de un gráfico, oculta el eje y las
  etiquetas, no los objetivos de foco.
- **Avatares**: los fondos son tonos 600–700 para que las iniciales en blanco lleguen a 4,5:1.
- **Responsive**:
  - Desde `lg` (1024 px), barra lateral fija.
  - Por debajo, menú superpuesto (`inert` cerrado) y `MobileNav` abajo. No hay barra superior en ningún tamaño.
  - El `main` deja `pb-24` para esa barra.
  - Un componente del shell no debe usar `useSearchParams`: obliga a un `Suspense` y parte el HTML en dos trozos (ver
    `BUILD_LOG.md`, 2026-12-30).

## Modo oscuro
Automático por `prefers-color-scheme` (como el SO). Los tokens ya son **toggle-ready**: para añadir un selector manual,
basta poner `data-theme="dark"|"light"` en `<html>` (gana al del sistema); los overrides ya están en el CSS.

## Estado de la migración
- [x] **Fundación + primitivas** (`Button`/`Input`/`Card`/`TextLink`) + refactor de badges.
- [x] **Páginas `app/(app)/**` + chrome de componentes**: color crudo `neutral-*`/`dark:` migrado a tokens (de ~592 a 0
  usos crudos, salvo el bloque de código de `markdown` —fondo oscuro intencional— y los overlays `bg-black/*`).
  *(2026-12-27: el bloque de código de `markdown` también pasó a tokens, y con él cinco azules/verdes que se habían
  vuelto a colar en enlaces y en el chip de canal activo.)*
- [x] **Rojos/ámbar sueltos** unificados a `text-danger`/`text-warning` y a callouts con `border-danger-border`/
  `border-warning-border` + `bg-*-soft` (0 rojos/ámbar crudos).
- [x] **Últimos 4 colores crudos eliminados (2026-09-01)**: los checkboxes (`data-table.tsx`, `record-panel.tsx`) usan
  `accent-primary` y la fila seleccionada `bg-row-selected` (antes `accent-neutral-900 dark:accent-neutral-100` y
  `bg-blue-50/60 dark:bg-blue-950/20`). Ahora sí: **0 colores crudos** fuera de `markdown` y los overlays `bg-black/*`.

- [x] **Tipografía**: `next/font` (Inter, auto-hospedada) expone el token `--font-sans`, que consume `body` en
  `globals.css` (con el system stack de fallback). Cambiar de fuente = editar `app/layout.tsx`.
- [x] **`<Card>`** adoptado en las tarjetas/tiles genuinas (metric-card, tiles de automation/health). Los `<li>` de
  fila y los wrappers de tabla/modales se dejan (Card es un `<div>`; no son "cards"). `cardCls` disponible para `<Link>`/`<li>`.

- [x] **Selector de tema** claro/oscuro/sistema: en el menú de usuario (`user-menu.tsx`, `lib/theme.ts`).
- [x] **Paleta 2027** (2026-12-27): escala de superficies, índigo, violeta y script de contraste (ver arriba).

## Regla al añadir UI nueva
1) Colores → utilidades de token (`bg-surface`/`text-fg`/`text-primary-fg`/`text-danger`…), sin `dark:`.
2) Botones/campos → primitivas de `components/ui/{button,input,card,text-link}`.
3) Estado/salud/fuente → `StatusBadge`/`HealthBadge`/`SourceBadge` (ya centralizados en `status-tone.ts`).
