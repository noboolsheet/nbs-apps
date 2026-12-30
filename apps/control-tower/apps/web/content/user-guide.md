# Guía de uso de Control Tower

Control Tower (CT) es tu **puesto de mando self-hosted**: unifica en un solo sitio tu CRM, tus proyectos, tu
conocimiento y tus recursos, integrando la información de sistemas externos (Twenty, Notion, GitHub, Google Drive)
**sin duplicar la autoridad** de cada dato. Esta guía explica qué hace cada parte, **quién es el dueño de cada
dato** y **qué hacer para añadir información nueva**.

## Principio clave: cada dato tiene un solo dueño

CT no es una copia de tus otros sistemas: es un panel que los integra respetando una regla de oro — **cada tipo de
información tiene UNA fuente de verdad**. Según el dato, la relación es una de estas tres:

- **Referencia (pull):** el dueño es un sistema externo; CT **importa** y muestra una copia. Los repos (GitHub) y
  documentos (Drive) son solo-lectura en CT. **CRM (Twenty)** también: Twenty es el dueño de clientes, contactos,
  oportunidades y tareas, y ahí es donde se crean **y se editan**. Lo único que Control Tower escribe en Twenty es la
  **etapa** de una oportunidad, que es el trozo del proceso que gobierna CT. Todo lo demás sale con 🔒 y se edita en
  Twenty.
- **Propiedad por campo (bidireccional con Notion):** CT es dueño de las **propiedades estructuradas** (las empuja a
  Notion) y Notion es dueño del **cuerpo de la página** (texto libre). Nunca se editan los mismos campos en los dos
  lados, así que no hay bucles.
- **Nativo de CT:** CT es el único dueño (proyectos, tareas, recursos, etc.). Puede espejarse a Notion para consultarlo
  allí, pero se crea y edita **en CT**.

> Regla de seguridad innegociable: en CT viven **SÓLO referencias, NUNCA secretos**. El campo "credential location"
> es un **puntero** al gestor de contraseñas (p. ej. "1Password → Clientes"), jamás la contraseña. Las credenciales
> no van en CT ni en Notion.

## Las secciones de la app

- **Inicio** — lo que hay que mirar hoy, en este orden (rehecho en la fase 4 del plan UI/UX, 2026-12-29):
  - un **saludo** con la fecha de hoy;
  - **cuatro indicadores** que se pulsan: **tareas de hoy** (y cuántas vencidas), **eventos de hoy** (y el primero),
    **requieren atención** y **cobros pendientes** (lo que te deben de tus facturas, con las vencidas). Los tres primeros
    te bajan a su bloque; el último te lleva a MariFer;
  - **Trabajo de hoy** (lo vencido y lo de hoy, con «Completar») a la izquierda y la **Agenda** a la derecha (eventos
    de hoy y los próximos 30 días: tareas, vencimientos fiscales, fines de contrato y cobros), todo en la primera
    pantalla;
  - **Colaboraciones activas**: una tarjeta por encargo vivo con cliente · servicio, el **punto actual** con su fecha y
    la **próxima acción** (en rojo si ya pasó). Si no tiene, **«＋ Definir próxima acción»** abre el panel con el
    cursor ya en ese campo: escribes y Enter. Un encargo sin tareas dice «Sin planificación» en vez de 0 %;
  - **Seguimiento**: lo que requiere atención, decisiones en revisión, el **dinero del año** (lo facturado, lo que
    queda **por apartar** para impuestos —la misma cifra que en MariFer— y lo que **debes**), el estado del sistema
    (una línea si todo va bien) y la actividad reciente.

  Inicio es sólo lectura salvo «Completar» y reprogramar una tarea vencida.
- **Calendario** — todo lo que tiene fecha en un solo sitio:
  - los **eventos de Google Calendar**, de un mes atrás a tres meses adelante (sin las marcas de «ubicación de trabajo»: Oficina, Casa…, que no son citas);
  - y de Control Tower: **tareas**, **vencimientos fiscales**, **fines de contrato** y **cobros de facturas**.

  Cuatro vistas: **Mes**, **Semana** y **Día** (por horas, con lo que no tiene hora en una franja arriba, los
  eventos que coinciden uno al lado del otro y una línea roja en la hora actual) y **Agenda** (los próximos 30 días
  en lista). La leyenda de arriba es también un **filtro**: pulsa un tipo para esconderlo o volver a verlo. Al pulsar
  cualquier cosa se abre una tarjeta con lo que es, de dónde viene, cuándo, y el enlace para abrirla (su panel, o
  Google Calendar si es un evento). Lo hecho o pagado se ve tachado. Un clic en un día abre ese día.
- **Negocio** — gobernanza: áreas estratégicas, capacidades, servicios, objetivos y **Procesos (SOP)**. Su portada es
  un **tablero**: los **objetivos** abiertos por área (los urgentes y con la fecha más cercana primero; en rojo si la
  fecha ya pasó) y los **servicios** con su tipo, su **estado** (se cambia desde la propia tarjeta) y cuántas colaboraciones vivas tiene cada uno. Arriba, accesos a
  áreas, capacidades y procesos con su número. El **tipo de servicio** es uno de cuatro: Consultoría, Desarrollo,
  Automatización o Marketing.
- **CRM** — clientes y oportunidades (pipeline de ventas). Se alimenta de Twenty. Su portada es el
  **resumen comercial**: lo que hay **en juego** (oportunidades abiertas y su importe), lo que debería **cerrarse en
  30 días** (en rojo si la fecha ya pasó), el **embudo** por fase del tablero y cuántos clientes tienes.
  **Clientes** tiene cuatro vistas: **General** (quiénes son), **Comercial** (oportunidades abiertas, importe y
  próximo cierre), **Operativa** (colaboraciones vivas y la próxima acción más cercana) y **Financiera** (facturado
  este año, cobrado, pendiente y vencido). Los **contactos** no tienen sección propia (2026-12-30): salen en la
  pestaña «Contactos» de su cliente, con nombre, cargo y el enlace a su ficha en Twenty. Las
  **oportunidades** se ven en el tablero de siempre o en **tabla**, con filtros por cliente, fase y etapa. **La ficha de cada
  cliente** es donde se gestiona tu relación con él, en pestañas: Resumen (con su **estado**, que se cambia con un
  interruptor) · Contratos · Facturación · Contactos · Oportunidades · Colaboraciones · Recursos · Documentos.
- **Colaboraciones** — **todos tus encargos en una sola lista**, sea cual sea el trabajo o el cliente (antes se
  llamaba «Proyectos»). Cada fila dice para quién es, qué **servicio** es (el tipo del encargo), su estado y la
  **próxima acción** con su fecha; se ordena por esa fecha y se filtra por cliente, servicio o estado. Dentro de la
  lista se ve como **Tabla**, **Tablero** (una columna por estado; el estado se cambia en cada tarjeta),
  **Tarjetas** o **Cronograma** (una barra de inicio a fecha objetivo, con hoy marcado). En la ficha, arriba, la
  **próxima acción** (con «Definir» o «Cambiar», que abre el panel ya en ese campo), el **punto actual** y los
  **objetivos**; debajo, pestañas: Resumen · Tareas (con fases y entregables) · Calendario (todo lo que tiene fecha
  en esa colaboración) · Documentos (con decisiones y reutilizables) · Recursos · Finanzas (horas, importe acordado
  y facturas) · Notas · Actividad. Se edita con «Editar». **Tareas** es
  sección propia del menú (en «Mi espacio»), y su número rojo son las **vencidas**. Tiene vistas: **Mi día** (lo
  vencido, lo de hoy y lo bloqueado; es la que se abre) · **Semana** · **Próximas** · **Vencidas** · **Sin fecha** ·
  **Por colaboración** (todas, agrupadas) · **Completadas**. Arriba, una **entrada rápida**: escribes y Enter. La tarea
  nace personal (y, en Mi día, para hoy); para colgarla de una colaboración, ábrela y cámbialo en el panel. Dentro de una tarea
  puedes añadir **subtareas** (solo de CT). Dos colaboraciones pueden llamarse igual (por ejemplo, la misma «Web
  corporativa» para dos clientes). Las subtareas van siempre con su tarea: si la mueves de colaboración, se
  mueven con ella. Una subtarea no tiene subtareas propias.
- **Conocimiento** — su portada tiene un **buscador** que mira sólo aquí (biblioteca, decisiones, reutilizables,
  aprendizaje, por revisar y los **documentos de Drive por su nombre**), la **captura** rápida a la Bandeja y lo
  **reciente**, con accesos a cada sección y su número. Dentro: **Por revisar** (artículos, vídeos y libros que quieres
  leer/ver, con su enlace); la **Biblioteca** (notas de conocimiento), una lista sencilla: el título abre la página en **Notion**, que es
  donde se lee, y el **tipo**, el **sector** y el **estado** se cambian con su desplegable en la propia fila (sin panel
  ni filtros, 2026-12-30); la **Ruta de aprendizaje**
  (cursos/habilidades/temas/roadmaps), en columnas Planificado → En progreso → Completado → Pausado y con el **avance
  de cada tema** —cuántos llevas completados de cuántos—; las **Decisiones**, sólo en **línea temporal** por mes y con su
  **cadena** («Cadena: la antigua → … → la vigente»); los **Reutilizables** (repos/plantillas) en **tabla**; los
  **Documentos** como un **explorador** (las carpetas de Drive a la izquierda, **desplegables** las que tienen
  subcarpetas; los ficheros de la carpeta en el centro y, al pulsar uno, una **vista previa** con sus datos, su fecha
  y el enlace para abrirlo en Drive) y la **Bandeja** (captura rápida). La Ruta conserva su **tabla** en el selector de
  vista.
- **Portafolio** — elementos de portfolio (trabajo mostrable). Es una sección propia de la barra lateral.
- **MariFer** — tu actividad como autónoma (sustituye a la antigua sección Pagos; `/payments` lleva aquí). Un año a
  la vista, con cuatro pestañas:
  - **Resumen**: seis cifras —**Facturado**, **Cobrado**, **Pendiente** de cobro (púlsala y ves las facturas que te
    deben), **Gastos** (lo que salió y no son impuestos), **Por apartar** (la reserva del 30 % sobre lo facturado menos
    lo ya pagado en F24/INPS) y **Disponible** (lo cobrado menos gastos, impuestos pagados y lo que queda por apartar)—.
    Las dos últimas llevan la marca **«Estimado»**: el 30 % es una cifra prudente, no un cálculo fiscal; el porcentaje
    se cambia en el Resumen. Debajo, el **gráfico de facturado y cobrado mes a mes** (pasa el ratón por un mes para ver
    las cifras, o «Ver en tabla»), los próximos vencimientos y las facturas por cobrar.
  - **Facturas**: las del año o, con «Pendientes de cobro», todas las que te deben sean del año que sean (a un clic
    desde Inicio).
  - **Movimientos**: «＋ Registrar movimiento» pregunta primero **el tipo** —Ingreso, Gasto, Impuesto (F24), INPS u
    Otro— y el panel enseña sólo lo que ese tipo necesita (a quién cobras y qué factura, o a quién pagas).
  - **Calendario fiscal**: los **doce meses** con sus vencimientos y su estado (**pagado**, **pendiente** o
    **vencido**); lo que vence ya en el año siguiente (el bollo del 4.º trimestre) va aparte. El importe dice si es
    **estimado** o lo **pagado** de verdad (el movimiento enlazado). La tabla de siempre está en «Tabla».
- **Sistema** — **Integraciones** (conectar, configurar y sincronizar Twenty/Notion/GitHub/Drive/Google Calendar; lo que falla sale primero y en rojo), **Automatizaciones** (lo que la app hace sola, agrupado por lo que hace por ti, cada una con su ficha e historial) y **Estado del sistema** (cinco frases que dicen si todo va bien; el detalle técnico, plegado).
- **Ajustes** — en pestañas: **Perfil** · **Apariencia** (tema y densidad de las tablas, en este navegador) · **Preferencias** (zona horaria, moneda, % de reserva) · **Organización** · **Datos** (retenciones) · **Archivados** · **Ayuda** (esta guía) · **Zona de peligro** (borrados definitivos).

Los **Recursos** (resources) no tienen sección propia en el menú: se ven y se crean desde la pestaña **"Recursos"** de
cada **Cliente** o **Proyecto**.

> **Las notas rápidas (barra lateral, debajo de las secciones).** Están en todas las páginas. Para una idea que se te
> ocurre y **no sabes todavía dónde va**: la escribes ahí y sigues con lo tuyo (⌘/Ctrl + Enter para anotar). **Se
> guarda en la Bandeja de Conocimiento**, igual que la captura de la portada de Conocimiento (2026-12-30): debajo del
> campo salen las capturas que aún no has procesado, y al pulsar una se abre su panel para pasarla a la Biblioteca o
> descartarla.

> **La barra lateral.** Las secciones van en cinco grupos: **Mi espacio** (Inicio, Calendario, Tareas) · **Actividad**
> (Negocio, CRM, Colaboraciones, Portafolio) · **Recursos** (Conocimiento) · **Administración** (MariFer) ·
> **Configuración** (Sistema, Ajustes). Las que tienen páginas dentro llevan una flecha que las **despliega**; la sección
> en la que estás se abre sola, y también puedes recogerla. Un número rojo es algo que pide atención: tareas vencidas o capturas de la Bandeja sin
> procesar. Abajo, junto a tu foto, el botón de **contraer** la deja sólo con iconos (al pasar por encima dicen su
> nombre). Lo que despliegas y contraes se recuerda en este navegador. La barra se queda **fija** al hacer scroll.
>
> **Tu perfil** es tu foto con tu nombre, abajo del todo (con la barra contraída, sólo la foto): ahí están el tema
> (claro, oscuro o el del sistema), Ajustes y cerrar sesión.
>
> **＋ Crear**, junto a la lupa, crea cualquier cosa desde cualquier página: abre el mismo panel que el botón de cada
> lista, **sin moverte de donde estás**. Lo del CRM no se crea aquí (es de Twenty): el menú ofrece abrir Twenty.

> **Buscar en todo (⌘K / Ctrl+K, o `/`).** La **lupa** junto al nombre de la app (o el atajo) abre una búsqueda que mira **todas** las secciones a la vez:
> clientes, contactos, oportunidades, proyectos, tareas, decisiones, biblioteca, reutilizables, servicios,
> capacidades, portafolio, **Por revisar**, **aprendizaje**, **recursos**, **pagos** y **documentos** (éstos, por su
> nombre: de un documento sólo se guarda el nombre, nunca el contenido; el resultado abre el explorador con él a la
> vista). Los resultados salen agrupados por tipo y te llevan directamente a la ficha. Busca por palabras completas o por trozos de palabra; también mira
> dentro de las notas y descripciones, no sólo del título. **No devuelve lo archivado** (está oculto de sus listas,
> y el resultado te llevaría a una vista donde ya no aparece): para eso, *Ajustes › Archivados*.
>
> Además de buscar, **hace cosas**: vacía, enseña tus páginas recientes y lo que más se crea; escribiendo, ofrece
> también acciones («Ir a Clientes», «Registrar factura»). Cada resultado lleva el icono de su tipo y una segunda línea
> (tipo · estado · origen) para distinguir dos cosas que se llaman igual. Puedes filtrar por tipo y por origen. Se
> maneja con el teclado: **↑↓** para moverte, **Enter** para abrir, **⌘Enter** para abrirlo en otra pestaña y **Esc**
> para cerrar.

> **La ruta de navegación.** Arriba de cada subpágina sale dónde estás (p. ej. «Conocimiento › Decisiones») con un
> botón para **volver** a la página de la que vienes.

> **Atajos de teclado.** **`?`** los enseña todos. **`/`** busca, **`N`** abre «＋ Crear» y **`G`** seguida de **`H`**,
> **`C`**, **`P`** o **`T`** va a Inicio, Calendario, Colaboraciones o Tareas. No hacen nada mientras escribes en un
> campo ni con un panel abierto.

> **En el teléfono o la tablet** (pantallas de menos de 1024 px de ancho). La barra lateral no ocupa sitio: se abre
> con **Menú**, en la barra de abajo, y se cierra con la ✕, tocando fuera o al elegir una página. La barra de abajo
> lleva lo que más se usa fuera del escritorio: **Inicio**, **Agenda**, **Tareas**, **Capturar** (abre las notas rápidas,
> que van a la Bandeja, con el cursor dentro) y **Buscar**. Los paneles ocupan la pantalla entera y las tablas anchas se desplazan de
> lado dentro de su caja.

> **Accesibilidad.** Todo se maneja con el teclado (Tab, Enter, Esc y los atajos), el foco se ve siempre y, si tienes
> activada en el sistema la opción de **reducir el movimiento**, la app no anima nada.

> **Favoritos.** La **estrella** de arriba a la derecha de cada página la fija en *Favoritos*, en la barra lateral; otra
> vez la estrella, y sale. En la barra, al pasar por encima de un favorito, puedes subirlo, bajarlo o quitarlo. Los
> favoritos son **tuyos** y se guardan en Control Tower, así que te siguen a cualquier navegador.

> **Recientes.** Ya no salen en la barra lateral (desde el 2026-12-29): lo que quieras tener a mano, fíjalo en
> Favoritos. Siguen en la búsqueda (⌘K): al abrirla vacía, enseña las páginas que más visitas. Se aprenden solos y se
> guardan en **este navegador**.

> **Las listas.** Todas comparten la misma barra encima de la tabla (sale cuando la lista tiene seis filas o más):
> **buscar** en lo que se ve, **Filtrar** por los valores de una columna (estado, prioridad…), **Ordenar**,
> **Agrupar** por una de esas columnas, **Columnas** para ocultar o mover columnas, la **densidad** (cómoda o
> compacta) y **Vistas**. Lo que tengas aplicado sale debajo como etiquetas, y cada una se quita con su ✕. Las columnas
> y la densidad se recuerdan en este navegador. Una **vista** guarda todo eso con un nombre para volver a ello con un
> clic («Bloqueadas por cliente»); son tuyas y se guardan en Control Tower. Guardar con un nombre que ya existe la
> sustituye. Al hacer scroll en una lista larga, los nombres de las columnas se quedan fijos arriba.
>
> **Clic derecho en una fila** (o la tecla de menú): abrir, abrir en otra pestaña, seleccionar y lo que se pueda hacer
> con ella (archivar…). Con varias filas seleccionadas, la barra de arriba dice **sobre cuántas** vas a actuar y, si
> hay un filtro puesto, que las que no se ven no entran.

> **El panel lateral** (crear o editar un registro) agrupa los campos: **Esencial** y **Planificación** salen abiertos,
> **Detalles** y **Avanzado** plegados (se abren con un clic). Los obligatorios llevan un asterisco rojo; si falta
> alguno al pulsar «Crear», el aviso sale **debajo de ese campo**. «Crear», «Cancelar», «Cerrar» y «Abrir ficha
> completa» están en una barra fija abajo, así que se ven por largo que sea el formulario.

> **Idioma.** La interfaz está en español. Todo su texto vive en un único diccionario, así que añadir otro idioma en el
> futuro no exige rehacer pantallas. **Lo que tú escribes no se traduce nunca**: nombres, títulos y notas se muestran
> tal y como los guardaste, igual que lo que llega de Twenty, Notion, GitHub o Drive.

## Matriz de la información

Qué información maneja CT, quién es su dueño, de dónde viene y qué hacer para añadirla o editarla.

| Información | Dónde en CT | Dueño (fuente de verdad) | De dónde viene y dirección | Cómo añadir o editar |
| --- | --- | --- | --- | --- |
| **Clientes** | CRM › Clientes | **Twenty CRM** | company de Twenty → **sólo pull** | Créalo y **edítalo en Twenty** —en CT no hay botón para crear clientes—: nombre, web y **tipo de organización** son suyos y salen con 🔒 («se edita en el origen»). El «Tipo de organización» es la etiqueta *Organization Type* de Twenty; la lista trae además un enlace directo para **abrir el cliente en el CRM**. La columna **«Relación»** dice qué es cada empresa para ti —*cuenta comercial*, *entidad contratante*, *proveedor*, *colaborador*, *socio*, *prescriptor*— con los roles que le pones en Twenty, y se puede filtrar: así, en una lista donde conviven clientes y proveedores, ves de un golpe quién es qué. También es de Twenty (en CT sale bloqueada) y, si en tu Twenty ese campo se llama de otra forma, se indica en la configuración de la integración; cuando no lo encuentra **no borra** lo que ya sabía y te lo dice en el historial de syncs. En CT sí gobiernas su **estado** y sus **notas**, que son datos propios de Control Tower. Un cliente que crees **en CT** no viaja a Twenty y se edita entero aquí. |
| **Clientes particulares** | CRM › Clientes (con la etiqueta «Particular») | **Twenty CRM** | person con rol `INDIVIDUAL_CLIENT` → **sólo pull** | Una persona a la que marcas en Twenty como **cliente individual** aparece en CT **como cliente**, no como contacto: así puede tener colaboraciones, facturas y recursos. Su nombre es el de la persona; **su email y teléfono se consultan en Twenty** (el enlace está en la ficha). En las columnas **«Tipo de organización»** y **«Relación»** sale como **«Cliente individual»** y **«Cuenta comercial»** —lo que le corresponde por ser cliente—, aunque esos dos campos de Twenty sean de las empresas: así no parece una ficha a medias y se puede filtrar junto al resto de tus clientes. Si le quitas ese rol en Twenty, en el siguiente sync vuelve a ser contacto y su ficha de cliente se archiva. Para que esto funcione, CT necesita saber cómo se llama en tu Twenty el campo de roles: por defecto `relationshipRoles`, y si es otro se pone en la configuración de la integración. Cuando no lo encuentra, **no reclasifica a nadie** y te lo dice en el historial de syncs. Los roles que entiende son **cliente individual, contacto de empresa, dueño de la empresa, referencia, socio, proveedor, colaborador, prescriptor** y «otro» (da igual cómo estén escritos: «Individual Client» o `INDIVIDUAL_CLIENT` son lo mismo); si en Twenty aparece una etiqueta nueva, **ese rol se ignora al clasificar y el sync te dice cuál es**, para poder añadirla. |
| **Contactos** | Ficha del cliente › Contactos (sin sección propia) | **Twenty CRM** | person de Twenty (sin el rol de cliente individual) → **sólo pull** | **En Twenty** (en CT no hay botón para crear contactos): nombre, email, teléfono, cargo y la empresa a la que pertenece son suyos. En CT se ven en la pestaña Contactos de su cliente (nombre, cargo y enlace a Twenty); todo se edita en Twenty. |
| **Oportunidades** | CRM › Oportunidades | **Twenty CRM** | opportunity de Twenty → **pull + write-back de la etapa** | **Se crean y se editan SIEMPRE en Twenty.** En Control Tower lo único que se toca es la **etapa** (ADR-008): CT es la máquina de estados del embudo, nada más. Los 13 stages son los mismos que en Twenty. Al pasar a **WON**, CT **te propone** crear su proyecto (aviso en Inicio y botón «Crear su colaboración» en la ficha) y lo crea cuando lo confirmas: crear un proyecto es una decisión. Si la oportunidad no está vinculada a una empresa de Twenty, la tarjeta muestra la **empresa y el contacto escritos en la propia oportunidad** (los campos de texto *companyName* y *contactName*); también se editan en Twenty. El tablero **Activas** (Kanban de 4 columnas: *Calificación de leads · Propuesta · Negociación · Cerradas*) muestra las abiertas, las ganadas y las recién cerradas; se cambia de etapa con el **desplegable de cada tarjeta** (no se arrastra). Las de la columna **Cerradas** (`LOST`/`ONBOARDED`) pasan solas a la pestaña **Archivadas** ~1 semana después — eso ocurre **solo en CT, no cambia nada en Twenty**. Las **ganadas (WON) NO se archivan solas**: siguen en Negociación hasta que las mueves a `ONBOARDED`. |
| **Tareas importadas** | Tareas | **Twenty** (las de origen Twenty) | task de Twenty → pull (marcadas como origen Twenty) | **No se usa: no se crean tareas en Twenty** (decisión del 2026-09-26). Las tareas son de CT. El camino de importación existe y funciona, pero mientras no haya tareas en Twenty no trae nada. Si alguna vez las hubiera: conviven con las de CT sin mezclarse, y **título y fecha** los manda Twenty (se editan allí). |
| **Colaboraciones** (antes «Proyectos») | Colaboraciones | **Control Tower** (la ficha) + **Notion** (la página, en la base «Colaboraciones») | nativo, importado de Notion o creado desde una oportunidad WON → espejo a Notion (push) | Créala **en CT** o en la base de Notion. **El cliente y el servicio se ponen en CT** y viajan a Notion: el cliente como texto (`Client`) y el servicio como **relación** a su página de la base Services (`Service`). El cliente sale de Twenty. El **servicio** es el **tipo** del encargo. El **ámbito** dice si es *Interno*, *Cliente* o *Laboratorio*: el de ámbito **Cliente exige tener cliente asignado** (si no, no deja guardar), y uno **personal** es siempre Interno. **Objetivos, punto actual, próxima acción, horas contratadas e importe acordado** son solo de CT: no viajan a Notion. Dos cursos para el mismo cliente son **dos colaboraciones**: cerrar una no toca la otra. |
| **Contratos** | CRM › ficha del cliente › pestaña **Contratos** | **Control Tower** | nativo → no viaja a Twenty ni a Notion | Créalo **desde la ficha de su cliente** con «Nuevo contrato»: título, tipo (contrato marco, orden de servicio, incarico…), estado (*Borrador · Firmado · En vigor · Vencido · Rescindido*), fechas de firma, inicio y fin, importe, horas y el **enlace al documento** en Drive (solo el enlace, el fichero se queda en Drive). Un contrato puede **cubrir varias colaboraciones**: se elige en el panel de cada colaboración, campo «Contrato», y solo ofrece los de su cliente. Si la colaboración no tenía cliente, coge el del contrato. El resumen del cliente enseña los contratos **en vigor** y sus **colaboraciones activas**. Un contrato vencido **no desaparece solo**: sigue en la ficha hasta que lo archives. Si lo borras para siempre, sus colaboraciones siguen ahí, sin el enlace. |
| **Fases de una colaboración** | Colaboraciones › ficha › pestaña **Tareas** (bloque Fases) | **Control Tower** | nativo (lista libre que defines) → NO se sincroniza | Divide el proyecto en etapas propias y ordénalas arrastrando. Una fase nace **Planificada**; la pones **Activa** cuando empieza y **Completada** al terminarla. Las **Fases en curso** del Resumen son las que estén Activas — pueden ser varias a la vez (diseño y desarrollo en paralelo). Ya no hay que marcar una «fase actual» aparte. Solo en CT. |
| **Tareas de CT y subtareas** | Tareas, y la ficha de cada tarea | **Control Tower** | nativo → NO se envían a Twenty | Créalas **en CT**. Las subtareas se añaden dentro de una tarea. |
| **Tareas de oportunidad** | CRM › Oportunidades › ficha › Tareas (y vista «Tareas» en Oportunidades) | **Control Tower** | nativo → NO se envían a Twenty | Trabajo de **preventa** (antes de ganar). Créalas dentro de la ficha de la oportunidad; admiten subtareas. «Ver tareas ↗» muestra todas juntas en una lista. No se mezclan con las tareas de proyectos. Si la oportunidad se archiva, sus tareas quedan de solo lectura. |
| **Procesos (SOP)** | Negocio › Procesos (SOP) | **Notion** (el documento) + **Control Tower** (el registro) | `knowledge_item` con tipo *Proceso* ↔ Notion (bidireccional) | Un SOP **no es una entidad aparte**: es un ítem de la biblioteca de tipo **Proceso**. El **documento** se escribe en la base *Knowledge Items* de **Notion**; en CT gobiernas su **estado** (Borrador → En revisión → Aprobado) y su **sector**. Los **anexos** (checklists, formularios, plantillas) viven en **Drive**, y el enlace a su carpeta se pone en **«URLs relacionadas»** — **edítalo siempre en CT** (desde la página del proceso, a la que llegas con ⌘K), porque el sync empuja ese campo a Notion y sobreescribiría lo que escribas allí. |
| **Áreas estratégicas, Capacidades, Servicios, Objetivos** | Negocio | **Control Tower** | nativo ↔ Notion (propiedad por campo) | Créalos/edítalos **en CT**; se espejan a Notion (el cuerpo de la página lo gestionas en Notion). |
| **Decisiones** | Conocimiento › Decisiones | **Control Tower** ↔ Notion | nativo, o importado de la DB de Notion → bidireccional (por campo) | Créala en CT, o créala en Notion y se importa. Para **reemplazar** una decisión aprobada: crea la nueva y rellena su campo «Reemplaza a» → la antigua pasa sola a *Sustituida* y la lista muestra la cadena en los dos sentidos. El enlace vive solo en CT (no viaja a Notion). |
| **Ítems de conocimiento (Biblioteca)** | Conocimiento › Biblioteca | **Control Tower** ↔ Notion | nativo, o page de Notion → bidireccional (por campo) | Créalo en CT (con **sector** para clasificar; tipo, sector y estado se cambian en la propia fila), o en Notion y se importa. |
| **Por revisar** | Conocimiento › Por revisar | **Control Tower** ↔ Notion | nativo, o página de Notion → bidireccional (por campo) | Guarda ahí lo que quieras leer o ver luego: título, enlace, tipo (artículo/vídeo/libro…) y sector. El **sector** es un desplegable que se rellena solo con los que ya usas en Conocimiento; si escribes uno nuevo, queda disponible para la próxima. Marca **Por revisar → Revisando → Revisado** desde la propia lista. **Ojo: «Revisado» no tiene marcha atrás** — es una afirmación sobre lo que ya hiciste, así que deshacerla borraría la fecha de revisión y devolvería a la cola algo que quizá ya está en la biblioteca. Una vez revisado, el recurso queda de **solo lectura** (ni se edita ni se descarta); lo que sí puedes seguir haciendo es **procesarlo**. Cuando algo está **revisado**, su panel ofrece **«Pasar a la biblioteca»**: lo guarda como conocimiento **aprobado** (con su enlace, su sector y tus notas como resumen) y deja el enlace a lo creado, para que no lo guardes dos veces. Lo revisado y **no** procesado se conserva siempre; lo procesado se puede limpiar con la retención de **Ajustes › Retención de «Por revisar»**. Lo que tiene **página en Notion** se archiva también allí (va a la papelera de Notion, de donde se puede recuperar): si no, el sync lo volvería a traer. Vale para cualquier forma de borrarlo desde Control Tower. Si conectas su base de datos de Notion, puedes añadir enlaces desde el móvil y aparecen aquí. |
| **Ruta de aprendizaje** | Conocimiento › Ruta de aprendizaje | **Control Tower** | nativo → espejo a Notion (solo push) | Créalo **en CT**: título, tipo (curso/habilidad/tema/roadmap), estado, sector y link directo. El avance de cada tema se calcula con los estados (completados sobre el total): no hay un porcentaje que rellenar. |
| **Reutilizables (repos/plantillas)** | Conocimiento › Reutilizables, y pestaña **Documentos** de cada colaboración | **GitHub** (los repos) / CT (plantillas) | repo de GitHub → pull; además espejo a Notion | Los repos se importan de GitHub (referencia + enlace, nunca el código). Un mismo reutilizable puede **enlazarse a varios proyectos** desde la pestaña «Documentos» de la colaboración: es una referencia al catálogo, así que **desenlazarlo no lo borra**. No confundir con la pestaña «Recursos», que son los accesos/apps del proyecto (*resources*). |
| **Documentos** | Conocimiento › Documentos | **Google Drive** | file de Drive → pull (recursivo) | Sube el fichero a la carpeta de Drive configurada **o a cualquier subcarpeta**; se importa (las carpetas no, solo los ficheros). CT guarda referencia + enlace, la **carpeta** donde está y su **fecha de modificación** (para el explorador); "Abrir" siempre redirige a Drive y el contenido no entra nunca en CT. |
| **Eventos de calendario** | Inicio › Agenda · **Calendario** | **Google Calendar** | eventos de **un mes atrás a tres meses adelante** → pull (referencia read-only) | Créalos y edítalos **en Google Calendar**. Inicio muestra los de **hoy** (con hora o «Todo el día»). El **Calendario** los muestra en vista de Mes, Semana, Día o Agenda, junto a tus tareas, vencimientos fiscales, fines de contrato y cobros. Siempre llevan enlace al evento y **juntan todos los calendarios configurados**. La ventana avanza sola cada día. Fuera de ella no se cargan eventos de Google, y el Calendario lo avisa. Un evento de día completo que dura varios días (unas vacaciones) sale **en cada uno de sus días**, también en Inicio. |
| **Recursos (resources)** | pestaña Recursos de Cliente/Proyecto | **Control Tower** | nativo → espejo a Notion (solo push) | Créalo **en CT** desde la pestaña Recursos: al crearlo ahí **hereda el proyecto (o el cliente)** y no hay que elegirlo a mano. Si es de un proyecto, el **cliente no se pide** en ningún momento: se copia del cliente del proyecto (y si el proyecto es personal, no hay cliente). El proyecto se ve en «Contexto», de solo lectura. SÓLO referencias; «credential location» es un puntero, nunca el secreto. |
| **Facturas** | MariFer › Facturas · ficha del cliente › **Facturación** · ficha de la colaboración › **Facturas** | **Control Tower** (referencia manual; la factura de verdad está en tu programa de facturación) | nativo → no se sincroniza | Regístrala con «Nuevo»: **número** (no se puede repetir en el mismo año), fecha de emisión, cliente, colaboración y contrato si los tiene, **base imponible**, **bollo** (los 2 € que repercutes) y el enlace a la factura. El **total** (base + bollo) lo calcula CT. Creada desde la ficha de una colaboración, coge su cliente. **Lo cobrado no se escribe**: sale de los cobros que le enlaces, así que la factura pasa sola a *Cobrada en parte* o *Pagado*. Una factura con cobros no se anula ni cambia de cliente (desenlaza antes los cobros). Su **base imponible** es lo que cuenta para la reserva del 30 %, y una anulada no cuenta. |
| **Movimientos** (antes «Pagos») | MariFer › Movimientos | **Control Tower** | nativo (no se sincroniza) | Cada movimiento tiene **categoría**, y la categoría decide si entra o sale: *Ingreso* entra; *Gasto*, *Impuesto (F24)*, *INPS* y *Bollo* salen; con *Otro* eliges tú. Un **cobro** se enlaza a su **factura** (solo ofrece las de su cliente, y si no pusiste cliente, coge el de la factura). Lo cobrado nunca puede pasar del total de la factura, y el cobro tiene que ir **en la misma moneda** que la factura. Importe y moneda (**euros por defecto**), fecha prevista y estado **pendiente/pagado**, que cambias desde la propia lista. Un movimiento pagado tiene **fecha de pago**: es hoy si no dices otra, y si lo apuntas días después, corrígela en el panel (es la que decide en qué mes y en qué año cuenta). Los F24 e INPS **pagados** en el año se restan de la reserva. |
| **Calendario fiscal** | MariFer › Calendario fiscal | **Control Tower** | nativo (no se sincroniza) | «Generar calendario» crea los vencimientos habituales del forfettario para el año que estás viendo: impuesto e INPS (saldo y 1.er anticipo, 2.º anticipo), bollo de cada trimestre y la declaración. Las fechas pasan al siguiente día hábil si caen en fin de semana o en un festivo nacional. Generarlo dos veces no duplica nada ni pisa lo que hayas cambiado. Pon el **importe** cuando te lo pase tu commercialista. Al marcar un vencimiento **pagado**, CT crea su movimiento (F24, INPS o bollo), que es el que descuenta de la reserva. Si vuelves a dejarlo pendiente, el movimiento vuelve a pendiente: no se borra. Si archivas su movimiento, el vencimiento vuelve a pendiente (ya no descuenta), y si lo restauras, a pagado. Puedes añadir vencimientos propios con «Nuevo». Son **recordatorios**: las prórrogas y los importes los confirma tu commercialista. |
| **Portfolio items** | **Portafolio** (barra lateral) | **Control Tower** | nativo | Créalos en CT. Es una **galería** con vistas por etapa (Candidatos · En preparación · Publicables · Publicados) y una tabla. En su **ficha**: la **portada** (se sube desde tu ordenador y se recorta a 16:9), el **siguiente paso** con su botón y la **comprobación de confidencialidad**, que es lo que permite marcarlo publicable. |
| **Inbox (capturas)** | Conocimiento › Bandeja | **Control Tower** | captura manual o **canal webhook** con token → entrada a CT | Captura manual, o envía a un canal (p. ej. desde n8n). Luego se promueve a conocimiento. |
| **Canales de Inbox** | **Sistema › Integraciones** (desde 2026-12-29; antes en la Bandeja) | **Control Tower** | nativo (token hasheado) | Crea un canal para recibir capturas externas; el token se muestra una sola vez. |
| **Capturas ya procesadas** | — (se borran) | **Control Tower** | nativo | Al procesar una captura, su texto pasa al **Resumen** del elemento de la biblioteca y la captura **se borra** en el barrido diario: la información vive en un solo sitio y la bandeja no se llena. Las descartadas, igual. |
| **Filtros de una lista** | Cualquier lista | **Control Tower** | preferencia de pantalla, no se guarda | Toda lista trae un **buscador** (texto libre sobre lo que se ve) y, en las columnas de valores cerrados —Estado, Prioridad, Tipo, Origen, Cliente, Sector…—, un **desplegable** con las opciones que existen de verdad en la lista y cuántas filas tiene cada una. Los desplegables se combinan entre sí y con el buscador; «Quitar todo» los quita todos. Las **pestañas** de arriba (Activas/Archivadas, Pendientes/Completadas…) son otra cosa: cambian lo que se pide al servidor, no filtran lo cargado. Los filtros no se guardan al salir —salvo que los guardes en una **Vista**—, a propósito: un filtro invisible es cómo se pierde media lista sin darse cuenta. |
| **Orden de una lista** | Áreas estratégicas · Portafolio · Fases y Entregables de un proyecto · Subtareas de una tarea · Objetivos de un área | **Control Tower** | nativo → NO se sincroniza | Estas seis listas se ordenan **a mano**: arrastra una fila por el asa (⠿) de su izquierda, o muévela con **↑/↓** teniendo el asa enfocada. El orden se guarda solo. Si has ordenado por una columna o has puesto un filtro, el asa se desactiva: lo que ves no está en su orden real y guardarlo mentiría. El resto de listas se ordenan por su criterio (vencimiento, fecha, nombre) y no se reordenan a mano. |
| **Notas** | Panel lateral de cualquier registro › **Notas** | **Control Tower** | nativo → NO se sincroniza | Texto libre sobre ese registro: lo que hablaste, lo que decidiste o lo que hay que recordar («hablado con el cliente, mueve la entrega a marzo»). Se escribe **en CT** y **no viaja a Notion ni a Twenty**: es trabajo interno. Cada nota guarda quién y cuándo, y puedes editarla o borrarla; si borras el registro definitivamente, sus notas se van con él. No confundir con el **Historial**, que es automático. |
| **Historial de cambios** | Panel lateral de cualquier registro › **Historial** | **Control Tower** | derivado (se escribe solo al editar) | No se rellena a mano: cada edición guarda qué campo cambió y desde qué valor. Despliega «Historial» al pie del panel para verlo. |
| **Envíos fallidos** | Sistema › Estado del sistema | **Control Tower** | derivado | Cambios hechos en CT que no llegaron a Twenty/Notion. **No se resuelven solos**: o **«Reintentar»** (manda el valor que CT tiene ahora) o **«Descartar»** (lo cierras sin enviar, p. ej. si ya lo corregiste a mano allí). Mientras estén ahí, el sync no sobrescribe ese registro. |
| **Resultado de los syncs** | Sistema › Integraciones | **Control Tower** | derivado (lo escribe el worker en cada sync) | No se toca: cada sincronización deja "N creados · M actualizados" y, si algún registro no se pudo traer, un aviso **«Con advertencias»** con el motivo de cada fallo. |
| **Histórico de procesos** | Sistema › Estado del sistema | **Control Tower** | derivado (lo escribe el worker) | No se toca. La pantalla enseña los 20 últimos y **«Descargar CSV»** baja el log activo entero. Cuando el activo llega a 5.000 filas terminadas se **cierra un lote** y empieza uno nuevo: los anteriores quedan en **«Archivos de log anteriores»**, comprimidos y descargables. Lo que aún está pendiente nunca se archiva. Lo mismo vale para la **bandeja de salida** (envíos a Notion/Twenty), que tiene su propia descarga y sus propios lotes. |

Direcciones: **pull** = el sistema externo manda y CT importa · **push** = CT manda y refleja en Notion ·
**bidireccional (por campo)** = CT dueño de las propiedades, Notion dueño del cuerpo.

## Cómo añadir información nueva (playbook)

- **Cliente o contacto** → **créalo en Twenty** (es el dueño de los registros nuevos); aparecerá en CT tras el sync
  (o pulsa «Sincronizar ahora»). Sus datos se editan **en Twenty** (ADR-009): en CT sólo son tuyos el **estado** y
  las **notas** del cliente, que no viajan a Twenty.
- **Oportunidad** → **créala y edítala en Twenty**. En CT no hay botón para crearlas y sus datos son de solo lectura:
  lo único que se cambia aquí es **la etapa** del Kanban (y eso sí se empuja a Twenty). Ver ADR-008.
- **Colaboración** → en CT, sección **Colaboraciones**. Si viene de una venta, al pasar la oportunidad a **WON** CT te **propone** crearla (aviso en Inicio y botón «Crear su colaboración» en su ficha).
- **Tarea o subtarea** → en CT, dentro de la colaboración o desde la sección **Tareas**. Son de CT; no van a Twenty.
- **Decisión o nota de conocimiento** → en CT (Conocimiento › Decisiones / Biblioteca), o créala en su DB de Notion y se importa.
- **Proceso / SOP** → escribe el documento en la base *Knowledge Items* de **Notion** (tipo *Proceso*) y llegará a **Negocio › Procesos (SOP)** con el sync; o créalo en CT desde ahí con «Nuevo» —nace ya como Proceso— y el sync crea la página en Notion. Los checklists y formularios, en su carpeta de **Drive**, enlazada desde «URLs relacionadas».
- **Recurso** (acceso, app hosteada, infraestructura, dominio…) → en la pestaña **Recursos** del cliente o proyecto.
  Guarda **el puntero** a la credencial, nunca la credencial.
- **Documento** → súbelo a la **carpeta de Google Drive** configurada (o a cualquier **subcarpeta** dentro de ella; el
  sync es recursivo); se importa como referencia en el próximo sync. Ver la estructura de carpetas sugerida en
  `docs/INFORMATION_ORGANIZATION.md`.
- **Repositorio** → créalo en **GitHub**; se importa como asset (referencia + enlace).
- **Evento / reunión** → créalo en **Google Calendar**; los de **hoy** aparecen en Inicio, en el bloque **Agenda**, tras el
  sync. Es solo lectura: para cambiarlos, edítalos en Google Calendar.
- **Elemento de gobernanza** (área estratégica, capacidad, servicio, objetivo) → en CT, sección **Negocio**.
- **Conectar o revisar una integración** → Sistema › **Integraciones** (Conectar / «Sincronizar ahora») y **Estado del sistema** para ver cómo va.
  Para **Drive** y **Notion**, abre **«Configuración»** en su tarjeta y **pega el enlace** de la carpeta de Drive o de
  cada base de datos de Notion, tal cual lo copias del navegador (vale también el id). Si no es un enlace válido te lo
  dice y no guarda. Al guardar sale un aviso con **Deshacer**, que vuelve a dejar lo que había. El JSON sigue en
  **«Configuración avanzada»** para lo que la pantalla no edita (p. ej. los `fields` de Twenty), y se comprueba igual.
  Los secretos (API keys, tokens) van en el `.env`, nunca en esa configuración.
- **Ver o controlar las automatizaciones** → Sistema › **Automatizaciones**: la vista **«Qué hacen»** las agrupa en
  *Trae tus datos* · *Lleva tus cambios fuera* · *Ordena y limpia*, con una frase y lo que hizo la última vez. Pulsa
  una para abrir su **ficha**: botones, **historial de ejecuciones** (las 50 últimas) y el detalle técnico plegado. La
  **«Vista técnica»** es la lista completa, con el motor y la frecuencia de cada una. Desde la ficha puedes
  **activarla/desactivarla** (efecto real: pausada no se ejecuta sola) o **Ejecutarla ahora**, que funciona también en pausa. Un envío a Notion o a Twenty hecho con su automatización en pausa **espera** y sale cuando la reactivas; mientras espera, el sync no pisa ese cambio. El motor central
  (cola de eventos y de trabajos) siempre está activo. El estado se guarda por organización.
  El detalle dice **cuándo corrió por última vez y qué hizo** («archivados: 3»), y avisa **«con advertencias»** cuando
  una purga conservó algo porque otro registro vivo lo seguía usando. Si nunca ha corrido, lo dice también — que es lo
  que hay que mirar cuando algo que debería pasar solo no está pasando.
- **Nueva automatización por evento** → hoy se implementan como **código** (no hay constructor visual). Pídelo y se añade.
- **Un tipo de recurso que no existe** → el campo "tipo" de los recursos es de **etiqueta libre**: escribe una nueva y queda disponible.

## Cómo funciona la sincronización

Cada integración se conecta en **Sistema › Integraciones**. Desde ahí, **«Sincronizar ahora»** lanza una importación; además
el sistema sincroniza **periódicamente** por su cuenta. Todo sync es **idempotente**: volver a sincronizar no duplica
nada (CT recuerda la correspondencia entre cada registro externo y el suyo). El estado de cada integración y de los
trabajos se ve en **Sistema › Estado del sistema**.

Los cambios que haces en CT se **empujan al instante** a su sistema dueño (a **Notion** las entidades reflejadas; a
**Twenty** sólo la **etapa** de una oportunidad), sin esperar al sync. Los cambios que hace la
propia sincronización no se re-empujan (así se evitan los bucles).

### Archivar: cómo se retira algo sin perderlo

**Archivar** saca un registro de sus listas y lo deja en **Ajustes › Archivados**. No se borra: sigue en la base, con
sus notas y su historial, y desde esa pantalla puedes **devolverlo a su lista** o **eliminarlo definitivamente**.

Hay tres formas de que algo acabe ahí, y la pantalla te dice cuál fue en la columna **Motivo**:

1. **Lo archivas tú**, seleccionando filas en cualquier lista y pulsando «Archivar». No pregunta: se archiva al
   momento y abajo a la derecha aparece un aviso con **Deshacer** durante unos segundos. Restaurar funciona igual.
   Lo que **no** se puede deshacer (borrar, eliminar definitivamente) sí pregunta antes.
2. **Lleva una semana cerrado.** Una vez al día, CT archiva lo que lleve **7 días** en un estado de cierre: proyecto
   *Cerrado*, servicio, capacidad o recurso *Retirado*, decisión *Sustituida*, reutilizable *Obsoleto*. Las
   oportunidades de la columna «Cerradas» tienen su propio barrido, con la misma ventana. Cualquier edición reinicia
   ese reloj, así que algo que sigues tocando no se archiva a tu espalda.
3. **Ha desaparecido de su origen** (ver el apartado siguiente).

Dos cosas que conviene saber:

- **Los hijos van con el padre.** Archivar un proyecto archiva sus **tareas** y sus **entregables**, porque fuera de él
  no significan nada. Al restaurarlo vuelven con él — pero sólo los que se archivaron en ese momento: una tarea que
  archivaste tú aparte se queda archivada. Documentos, recursos, decisiones y elementos de portafolio **no** se
  arrastran: apuntan a un proyecto pero existen por su cuenta.
- **Un archivado no se edita.** Su panel se abre en solo lectura: lo que está retirado no cambia.

**Eliminar definitivamente** es exactamente eso: no hay vuelta atrás y sólo queda el rastro en la auditoría. Dos
salvedades: si algo **vivo** sigue usando ese registro (una tarea dentro de un proyecto archivado), CT lo **conserva** y
te lo dice —archiva primero lo de dentro—; y si el registro venía de **Twenty, Notion o GitHub** y allí sigue
existiendo, el siguiente sync lo traerá otra vez, porque su existencia no la decide CT. También puedes dejar que se
borre solo: la política **«retención de archivados»** de Ajustes borra lo que lleve N días archivado (por defecto,
*conservar siempre*).

**El CRM es la excepción: clientes, contactos y oportunidades no se archivan desde aquí.** Aparecen y desaparecen
según lo que exista en Twenty, así que no tienen botón de archivar ni de restaurar. Lo que el sync archive por haber
desaparecido del CRM sí se ve en Archivados, y ahí sólo se puede eliminar.

### Qué pasa cuando borras algo en el sistema de origen

Las listas de Control Tower **siguen** a sus orígenes en las dos direcciones. Si borras un repositorio en GitHub, una
oportunidad en Twenty, un fichero de la carpeta de Drive o una página en Notion, en la siguiente sincronización ese
registro **se archiva** en CT: desaparece de las listas y se queda en **Ajustes › Archivados**, por si lo necesitas.

Se archiva y no se borra a propósito: puede tener trabajo tuyo colgando (tareas, entregables, enlaces a proyectos) y
esa información no debe evaporarse porque alguien borrara la ficha en el otro sistema. Si lo quieres fuera del todo,
archivado + la política de retención de Ajustes acaba borrándolo definitivamente.

**Y si vuelve a aparecer en el origen, se restaura solo.** Un repo que recuperas en GitHub o un fichero que devuelves
a la carpeta de Drive vuelven a su sitio en la siguiente sincronización, sin que tengas que tocar nada. Lo que hayas
archivado **tú** a mano se respeta: el sync no te lo vuelve a archivar aunque siga sin estar en el origen.

Dos salvaguardas que conviene conocer, porque explican por qué a veces *no* se archiva nada:

- Si una sincronización no devuelve **ningún** registro (token caducado, permiso retirado), CT **no archiva nada**.
  Una lista vacía casi siempre significa «no he podido mirar», no «ya no queda nada».
- En **Notion**, CT sólo archiva registros cuyo único origen es Notion. Un reutilizable que viene de GitHub no
  desaparece porque se borre su página espejo: de ese registro responde GitHub.

Cada ejecución te dice lo que hizo en **Sistema › Integraciones**: creados, actualizados y **archivados**.

## Integridad de los datos: qué se puede y qué no

Control Tower protege la coherencia de tus datos con **reglas duras** que se aplican **en el servidor** (no sólo en la
pantalla): aunque alguien intente forzar un cambio saltándose la interfaz, el sistema lo rechaza. Estas reglas viven en
capas independientes que se refuerzan entre sí:

1. **Permisos por rol** — quién puede hacer qué.
2. **Máquinas de estado** — de qué estado se puede pasar a cuál (y cuáles son finales).
3. **Congelado de objetos cerrados/archivados** — lo terminado deja de ser modificable.
4. **Reglas de cierre y de pertenencia** — invariantes entre objetos relacionados.
5. **Propiedad del dato** — lo que gestiona un sistema externo no se edita aquí.
6. **Aislamiento, auditoría, retención y seguridad del borde** — cada dato en su organización, todo cambio registrado.

Cuando una acción se rechaza, la app devuelve un mensaje claro con su causa (p. ej. *"La oportunidad está archivada y no
admite cambios"* o *"Transición no permitida"*). No es un error tuyo: es la barrera que impide dejar los datos en un
estado incoherente.

### 1. Permisos por rol (quién puede hacer qué)

Cada persona tiene un rol dentro de la organización, con permisos **acumulativos** (cada rol incluye lo del inferior):

| Rol | Puede | No puede |
| --- | --- | --- |
| **VIEWER** | Leer / consultar todo | Crear, editar ni borrar nada |
| **MEMBER** | Leer + **crear y editar** (tareas, proyectos, conocimiento…) | Borrar registros; administrar la organización |
| **ADMIN** | Lo anterior + **borrar** registros | Administrar la organización |
| **OWNER** | Todo, incluida la **administración de la organización** (ajustes, retención, miembros) | — |

Si tu rol no alcanza para una acción, el servidor la rechaza con **FORBIDDEN** (*"El rol X no permite la acción Y"*).
Leer requiere VIEWER; crear/editar requiere MEMBER; borrar requiere ADMIN; administrar la organización, OWNER.

### 2. Máquinas de estado: transiciones permitidas

Cada tipo de objeto tiene un **ciclo de vida**: sólo se permite pasar de un estado a otro si la flecha existe. Un salto
no contemplado se rechaza con **"Transición no permitida"** (`INVALID_TRANSITION`). **Quedarse en el mismo estado siempre
vale** (no es un cambio). Los estados marcados **(final)** no tienen salida: desde ellos no se puede volver atrás.

- **Proyecto:**
  - `PLANNED` (planificado) → `ACTIVE`
  - `ACTIVE` (activo) → `BLOCKED`, `WAITING`, `REVIEW`, `CLOSED`
  - `BLOCKED` (bloqueado) → `ACTIVE`, `WAITING`, `CLOSED`
  - `WAITING` (en espera) → `ACTIVE`, `BLOCKED`, `CLOSED`
  - `REVIEW` (en revisión) → `ACTIVE`, `DELIVERED`, `CLOSED`
  - `DELIVERED` (entregado) → `CLOSED`
  - `CLOSED` (cerrado) **(final)**; una semana después se archiva solo
  - No existe el salto directo `PLANNED → DELIVERED` (hay que pasar por el flujo). Un proyecto cerrado **no** vuelve a
    abrirse: si necesitas retomar el trabajo, se crea un proyecto nuevo.
> **«Archivado» ya no es un estado** (2026-09-27). Lo era en ocho entidades y no hacía nada: el registro seguía en su
> lista igual que antes. Ahora retirar algo de la vista es **archivarlo** —botón de la lista, o solo una semana después
> de cerrarse— y se ve en *Ajustes › Archivados*. El valor sigue existiendo en la base por compatibilidad, pero ya no se
> ofrece; lo que tuvieras marcado así se archiva de verdad en el primer barrido.

- **Tarea:**
  - `TODO` (por hacer) → `IN_PROGRESS`, `BLOCKED`, `DONE`, `CANCELLED`
  - `IN_PROGRESS` (en curso) → `TODO`, `BLOCKED`, `DONE`, `CANCELLED`
  - `BLOCKED` (bloqueada) → `TODO`, `IN_PROGRESS`, `CANCELLED`
  - `DONE` (hecha) → `IN_PROGRESS` (única salida: **reabrir**)
  - `CANCELLED` (cancelada) → `TODO` (única salida: **retomar**)
  - Una tarea hecha o cancelada no salta a cualquier estado: sólo puede **reabrirse/retomarse** por el camino indicado.
- **Oportunidad (pipeline de ventas):** 13 estados repartidos en las 4 columnas del tablero, **los mismos que Twenty**:
  - *Calificación de leads:* `LEAD` (prospecto), `QUALIFIED` (cualificado)
  - *Propuesta:* `RESEARCHING` (investigando), `MEETING` (reunión), `EVALUATING` (evaluando), `PREPARING_PROP`
    (preparando propuesta), `PROPOSAL_SENT` (propuesta enviada)
  - *Negociación:* `NEGOTIATION` (negociación), `CONTRACTING` (contratación), `ON_HOLD` (en pausa), `WON` (ganada)
  - *Cerradas:* `LOST` (perdida), `ONBOARDED` (incorporado)

  Entre todos los estados **abiertos** puedes moverte **libremente** (tablero tipo Kanban), y desde cualquiera de ellos
  **cerrar** a `LOST` u `ONBOARDED`. **Sólo esos dos son finales: una oportunidad cerrada NO se puede reabrir**
  (*"La oportunidad ya está cerrada; no se puede mover a…"*). `WON` **no** es final: una ganada sigue en el tablero (en
  la columna *Negociación*) y puede avanzar a `ONBOARDED` cuando termina la incorporación del cliente, o volver atrás si
  el trato se cae. Al pasar a `WON`, CT **te propone** crear su colaboración (aviso en Inicio y botón en la ficha); no se crea nunca sola.
- **Entregable (deliverable):** `PLANNED` → `IN_PROGRESS` → `REVIEW` → `APPROVED` → `DELIVERED`; antes de entregarlo se
  puede retroceder un paso (p. ej. `REVIEW → IN_PROGRESS`); `DELIVERED` es el final. Para retirarlo de la vista se **archiva** (no es un estado).
- **Servicio:** `IDEA` → `DESIGNING` → `READY` → `ACTIVE` ⇄ `PAUSED`, con retrocesos de un paso antes de activarlo; **retirar** (`RETIRED`) desde cualquiera. `RETIRED`
  puede **reactivarse** volviendo a `IDEA` (si no, a la semana se archiva solo). No hay saltos (`IDEA → ACTIVE` se rechaza).
- **Capacidad (capability):** `PLANNED` → `DEVELOPING` → `AVAILABLE`, con retrocesos; **retirar** (`RETIRED`) desde
  cualquiera y `RETIRED` reactivable a `DEVELOPING`.
- **Ítem de conocimiento (Library):** `INBOX` → `DRAFT` → `REVIEW` → `APPROVED`, con retroceso `REVIEW → DRAFT` y
  `APPROVED → REVIEW`. Para retirarlo de la vista se **archiva** (no es un estado).
- **Decisión:** editorial `DRAFT` → `REVIEW` → `APPROVED`; histórico `APPROVED` → `SUPERSEDED` (sustituida), que una
  semana después **se archiva sola**. Una decisión aprobada no se "edita para atrás": se **sustituye** (queda el
  histórico).
- **Asset (reutilizable):** `DRAFT` → `ACTIVE` → `DEPRECATED` (y `DEPRECATED` puede volver a `ACTIVE`). Un obsoleto
  se **archiva solo** una semana después.
- **Ítem de portfolio:** `NOT_ELIGIBLE` → `CANDIDATE` → `IN_PREPARATION` → `PUBLISHED`, con retrocesos. Para retirarlo
  de la vista se **archiva** (no es un estado). **Publicable no es publicado:** *publicable* (la visibilidad) quiere
  decir que ya se puede enseñar fuera; *publicado* (el estado), que ya está fuera. Sólo se puede marcar **publicable**
  con la **comprobación de confidencialidad** completa (cinco casillas en su ficha), y sólo **publicado** lo que ya es
  publicable. Si desmarcas una casilla, deja de ser publicable (y, si estaba publicado, vuelve a «en preparación»):
  la app te avisa para que lo retires de donde lo hayas publicado.
- **Bandeja de conocimiento (Inbox):** una captura sólo se puede **editar mientras está en `NEW`**; en cuanto se
  **resuelve** (se promueve a la Library → `PROCESSED`, o se **descarta** → `DISCARDED`) queda de **solo lectura**
  (`INBOX_NOT_EDITABLE`), y no se puede promover dos veces la misma captura (`INBOX_ALREADY_RESOLVED`).

> Además, el **valor** de estado se valida en la base de datos: sólo se aceptan los códigos de cada lista. Los campos de
> **etiqueta libre** (el *tipo* de un recurso, el *sector* de conocimiento, el *tipo* de ítem de aprendizaje) sí admiten
> texto nuevo a propósito: no son estados, son clasificaciones abiertas.

### 3. Objetos cerrados o archivados = congelados (solo lectura)

Lo que se da por terminado deja de ser modificable, para que el historial no cambie bajo tus pies:

- **Proyecto `CLOSED`:** no cambia de estado **ni admite editar sus tareas**. Al intentar tocar una tarea de un proyecto
  cerrado se rechaza con **PROJECT_CLOSED** (*"El proyecto está cerrado y no admite cambios. Crea un proyecto nuevo si
  necesitas modificar algo"*).
- **Oportunidad:** en CT sólo se cambia su **etapa**; el resto de sus datos se editan en Twenty (los que Twenty posee
  salen con un 🔒 y la nota "se edita en el origen"). Crearlas desde CT tampoco es posible: se rechaza con
  **OPPORTUNITY_EXTERNAL_ONLY** (*"Las oportunidades se crean en Twenty…"*).
- **Oportunidad archivada:** queda **congelada** por completo — ni siquiera se le cambia la etapa, ni se le añaden o
  modifican tareas de preventa. Se rechaza con **OPPORTUNITY_ARCHIVED**. Desde CT **no se restaura**: vuelve sola si sigue abierta en Twenty. Las oportunidades de la columna *Cerradas* (`LOST` u
  `ONBOARDED`) se archivan solas ~1 semana después; las **ganadas (`WON`) no** se archivan solas.
- **Subtarea:** una subtarea es **solo panel** y **no puede tener sub-subtareas** (la jerarquía se corta en dos niveles:
  Tarea → Subtarea).

### 4. Reglas de cierre y de pertenencia (invariantes entre objetos)

- **Un proyecto no se puede cerrar si tiene tareas activas.** Antes de pasar a `CLOSED`, CT cuenta las tareas en
  `TODO`, `IN_PROGRESS` o `BLOCKED`; si hay alguna, rechaza con **PROJECT_HAS_ACTIVE_TASKS** (*"No se puede cerrar: el
  proyecto tiene N tarea(s) activa(s)"*). Primero termina o cancela esas tareas.
- **Una tarea pertenece a UN solo contexto.** O es de un **proyecto**, o es de una **oportunidad** (trabajo de preventa),
  o es **personal** — **nunca a varios a la vez**. El sistema fuerza la exclusión: si la asignas a un proyecto o a una
  oportunidad, deja de ser personal automáticamente.
- **No se crean tareas dentro de padres congelados.** No puedes añadir una tarea a un **proyecto cerrado** ni a una
  **oportunidad archivada** (mismos rechazos `PROJECT_CLOSED` / `OPPORTUNITY_ARCHIVED`).
- **Referencias válidas y dentro de tu organización.** Al enlazar un objeto con otro (tarea↔proyecto, recurso↔cliente…),
  el destino debe existir y pertenecer a tu organización; si no, se rechaza (`NOT_FOUND` / `FK_VIOLATION`).

### 5. Propiedad del dato: lo que gestiona un sistema externo no se edita aquí

Cada dato tiene **un solo dueño** (ver "Matriz de la información"). Los campos que posee un sistema externo están
**bloqueados por procedencia**: si un registro se importó de ese proveedor, sus campos propios no se pueden cambiar en CT
(se editarían en vano, porque el próximo sync los volvería a pisar). Se rechaza con **FIELD_OWNED_EXTERNALLY** (*"El
campo «…» lo gestiona <proveedor> y no puede editarse aquí; se edita en el origen"*). Casos actuales:

- **Cliente importado de Twenty:** nombre, web, tipo de organización y **relación** (los roles) los posee Twenty. Su
  **estado** y sus **notas** son de CT.
- **Contacto importado de Twenty:** todo lo posee Twenty (nombre, email, teléfono, cargo y empresa).
- **Tarea importada de Twenty:** **título y fecha** los posee Twenty (hasta el 2026-09-26 la fecha se reprogramaba en
  CT; con el write-back retirado, guardarla aquí sería guardar una fecha que Twenty no conoce).
- **Asset importado de GitHub:** nombre, descripción y URLs del repo los posee GitHub (no editables en CT).

Ojo: esto sólo afecta a registros **importados** de ese proveedor. Los registros **nativos de CT** —incluidos los
clientes y contactos que se crearon aquí en su día (hoy ya no se pueden crear en CT)— no tienen ningún campo bloqueado, y tampoco viajan a Twenty. El **único**
dato que Control Tower empuja a Twenty es la **etapa** de una oportunidad.

### 6. Aislamiento, auditoría, retención y seguridad del borde

- **Aislamiento por organización:** cada fila lleva su `organization_id` y toda consulta se filtra por él. No se puede
  leer ni tocar un dato de otra organización: para tu sesión, sencillamente "no existe" (`NOT_FOUND`).
- **Auditoría a prueba de borrado:** **cada cambio** deja rastro en dos registros **append-only** (que nunca se
  editan ni se borran): *quién hizo qué* (audit log) y *cómo cambió el estado* (diff antes→después). Por eso, aunque
  una tarea se purgue por retención, **queda constancia** de que existió y de que se eliminó.
- **Retención (borrado controlado):** hay tres borrados automáticos, **todos opt-in** (por defecto "conservar
  siempre") y todos dejan anotación en el audit log. El plazo se elige en *Ajustes › Datos*; en
  *Ajustes › Zona de peligro*, cada política tiene un **«Purgar ahora…»** que ejecuta ese barrido en el momento sin
  esperar al worker. Antes de borrar te dice **cuántos registros** se van, qué son y que no se puede deshacer, y sólo
  borra si lo confirmas:
  - **Retención de tareas completadas:** elimina las **tareas completadas (`DONE`)** más antiguas que el umbral de
    *Ajustes › Datos › Retención de tareas completadas*. Una tarea que tenga subtareas se conserva (borrarla las dejaría
    huérfanas).
  - **Retención de archivados:** el archivado es un **borrado suave reversible** (se conservan indefinidamente hasta
    que los restaures); si configuras un umbral en *Ajustes › Datos › Retención de archivados*, lo que lleve archivado más de
    N días se **borra definitivamente** (ya no se puede restaurar). Al borrar un elemento se llevan por delante sus
    piezas internas (las fases de un proyecto, sus enlaces a reutilizables), pero lo que **un registro vivo aún use**
    —por ejemplo un cliente archivado con un proyecto activo— se conserva y te lo dice en el resultado: primero
    archiva o reasigna lo que lo usa.
  - **Retención de «Por revisar»:** borra de la cola lo **descartado**, y lo **revisado sólo si ya lo pasaste a la
    biblioteca** — ahí sigue, con su enlace, así que no se pierde nada. Un revisado que **no** has procesado es la
    única copia que queda de él (su título, su enlace y tus notas), así que **se conserva indefinidamente** por
    mucho que pase el umbral: la retención está para tirar lo resuelto, no para decidir por ti. Lo pendiente no se
    toca nunca.
  Otros barridos afines: archivar oportunidades cerradas ~1 semana después y limpiar las capturas del Inbox **ya
  procesadas** (su contenido ya vive en la Library). Todos son **idempotentes** (ejecutarlos de más no rompe nada) y
  se pueden activar/desactivar en *Sistema › Automatizaciones*.
- **Idempotencia (sin duplicados):** los syncs no duplican registros (CT recuerda la correspondencia externa↔interna con
  una identidad única por proveedor). El botón *crear colaboración* de una oportunidad ganada tampoco duplica: si ya
  existe la de esa oportunidad, no crea otra.
- **Seguridad del borde (API):** cada petición de escritura pasa por **sesión válida** (si no, `UNAUTHENTICATED`),
  **protección CSRF** por origen (peticiones de navegador con origen distinto al host → `CSRF`) y **límite de frecuencia**
  por IP (`RATE_LIMITED`). Los datos entrantes se validan (esquemas Zod): lo mal formado se rechaza con `VALIDATION`.
- **Secretos, nunca en CT:** el campo "credential location" es un **puntero** al gestor de contraseñas, jamás el secreto.
  Los **tokens de los canales del Inbox** se guardan **hasheados** (SHA-256); el texto plano se muestra **una sola vez**
  al crear o regenerar el canal (si lo pierdes, se regenera, no se recupera).

## Preguntas frecuentes

- **Edité un cliente en CT: ¿se refleja en Twenty?** No. De un cliente, en CT sólo son tuyos el **estado** y las
  **notas**, y no viajan a Twenty; lo demás se edita en Twenty. Lo único que CT envía a Twenty es la **etapa** de una
  oportunidad.
- **¿Puedo guardar una contraseña de un acceso?** No. Guarda **dónde** está la credencial (el puntero); el secreto vive
  en tu gestor de contraseñas. CT nunca almacena secretos.
- **Borré una tarea completada y ya no aparece.** El borrado por retención elimina la fila, pero **el registro queda en
  el historial (audit log)**. La retención se ajusta en Ajustes › Datos.
- **Un documento no abre dentro de CT.** Por diseño: los documentos son **referencias**; "Abrir" te lleva al fichero
  real en Google Drive. CT nunca guarda el contenido del fichero.
- **¿Detecta CT los documentos dentro de subcarpetas de Drive?** Sí, el sync es **recursivo**: recorre la carpeta
  configurada y todas sus subcarpetas a cualquier profundidad. Las carpetas en sí no se importan, solo los ficheros.
- **¿Dónde veo los recursos de un cliente?** En la ficha del **Cliente** (o del **Proyecto**), pestaña **Recursos**: incluye
  los suyos y los de sus proyectos.
- **No veo mis eventos en Inicio.** Comparte tu(s) calendario(s) con el email de la cuenta de servicio de Google (permiso
  "Ver todos los detalles"), conéctalo en Sistema › Integraciones y pulsa **«Sincronizar ahora»**. Inicio muestra los de
  **hoy**, y el **Calendario** los de un mes atrás a tres meses adelante. Son de solo lectura: para editarlos, ve a
  Google Calendar.
- **Tengo varios calendarios: ¿los veo todos?** Sí. Se configuran juntos (sus IDs separados por coma) e Inicio **agrega
  los eventos de todos**. Basta con compartir cada uno con el email de la cuenta de servicio.
- **La app no me deja cambiar un estado.** Es una regla de la máquina de estados: sólo se permiten las transiciones
  contempladas (ver "Integridad de los datos"). Por ejemplo, una oportunidad cerrada o un proyecto cerrado no se
  reabren, y una tarea hecha sólo puede **reabrirse** a "en curso". El mensaje indica la causa.
- **No puedo cerrar un proyecto.** Tiene tareas activas (por hacer / en curso / bloqueadas). Termínalas o cancélalas y
  vuelve a intentarlo.
- **No puedo editar una oportunidad.** No es un fallo: **en CT sólo se cambia su etapa**; el nombre, el importe, la
  fecha y el cliente se editan **en Twenty** y llegan con el sync. Si tampoco puedes cambiar la etapa, está
  **archivada** (congelada), y desde CT no se restaura: depende de lo que haya en Twenty.
- **No me deja cambiar el título de una tarea o los datos de un repo.** Ese campo lo **posee un sistema externo**
  (Twenty para el título de tareas importadas; GitHub para nombre/URLs de un asset importado). Edítalo en el origen; el
  próximo sync lo trae a CT.
