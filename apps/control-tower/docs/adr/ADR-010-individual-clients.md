# ADR-010 — Una Person de Twenty con `INDIVIDUAL_CLIENT` es un **cliente** de Control Tower

- **Estado:** Aceptada
- **Fecha:** 2026-09-27
- **Decisor:** owner (noboolsheet)
- **Relacionada:** [ADR-009](./ADR-009-twenty-owns-the-crm.md) (Twenty es el dueño del CRM),
  [ADR-002](./ADR-002-opportunity-stages.md), `packages/domain/src/crm-classification.ts` (§2.2 del handoff)

## Contexto

El sync de Twenty proyectaba **companies → clients** y **people → contacts**, punto. Pero en Twenty cada Person lleva
un multi-select **`Relationship Roles`** que dice qué tipo de relación comercial existe: contacto de una empresa,
colaborador, proveedor, prescriptor… o **`INDIVIDUAL_CLIENT`**, que es alguien para quien trabajas y a quien facturas
directamente, sin empresa detrás.

Con el mapeo anterior, un cliente particular aparecía en Control Tower como un **contacto**: no se le podía asignar un
proyecto (`projects.client_id` apunta a `clients`), ni un pago de cliente, ni recursos, y no salía en «Clientes». O sea:
la mitad de la aplicación no servía para la mitad de los clientes.

El dominio ya tenía media decisión tomada: `classifyBillingSubject` (§2.2 del handoff) usa **ese mismo rol** para
decidir que el sujeto de facturación es la persona y no una empresa, y el handoff **prohíbe crear una Company de
relleno** para un particular. Faltaba aplicar la misma idea a qué entidad de CT lo representa.

## Decisión

**Una Person con `INDIVIDUAL_CLIENT` entre sus roles se sincroniza como `clients`; el resto, como `contacts`.**

1. **La regla vive en el dominio** (`person-roles.ts`: `parsePersonRoles` + `crmTargetForPerson`), pura y probada. El
   parseo es defensivo porque la forma del multi-select no la controlamos: array o cadena con comas, etiquetas con
   espacios, guiones o minúsculas («Individual Client» → `INDIVIDUAL_CLIENT`).
2. **Empresa o particular se DERIVA, no se guarda.** Se sabe por el `external_type` de su identidad: `company` ⇒
   empresa, `person` ⇒ particular. Guardarlo en una columna crearía un tercer valor que podría quedarse viejo respecto
   a Twenty, que es su dueño, y que CT no puede corregir (ADR-009). La lista de Clientes lo muestra como columna
   **Tipo** (con faceta) y la ficha con una insignia «Particular».
3. **Si una persona cambia de rol, su registro se MUEVE**: se crea en la familia nueva, el viejo se **archiva** —nunca
   se borra, porque un proyecto, una oportunidad o un pago pueden estar apuntándolo— y la identidad se re-apunta.
4. **El nombre del campo de roles es configuración, no adivinanza**:
   `integrations.configuration.fields.personRelationshipRoles`, con `relationshipRoles` por defecto. El handoff
   prohíbe inferir identificadores de API en silencio, así que **si el campo no viene en el pull, no se reclasifica a
   nadie** y el run queda «con advertencias» explicando qué configurar. Mantener a la gente donde está es reversible;
   moverla por una suposición, no.
5. **Un cliente-particular no lleva empresa**: su `clients.name` es el nombre de la persona, y `industry`/`websiteUrl`
   quedan vacíos. Su **email y teléfono siguen en Twenty** (la ficha enlaza), porque `clients` no tiene esas columnas y
   no se inventan datos aquí.

## Consecuencias

- Un cliente particular ya **funciona como cliente**: proyectos, pagos, recursos, documentos y su ficha.
- **Deja de estar en Contactos.** Si tenía relaciones como contacto (era el contacto de un proyecto o el POC de una
  oportunidad), esas relaciones siguen apuntando a la fila archivada: se conservan, pero conviene rehacerlas. La
  auditoría deja rastro de la reclasificación (CREATE del cliente + ARCHIVE del contacto).
- **Una Person es una cosa o la otra, nunca las dos.** `external_identities` tiene `UNIQUE(provider, external_type,
  external_id)`: un registro externo mapea a **una** fila de CT. Por eso no se puede tener a la vez el cliente y su
  contacto espejo.
- La reconciliación de borrados (M40) pasa a ser **por tipo interno**: las personas se reconcilian dos veces, una
  contra `contacts` y otra contra `clients`. Sin eso, la identidad de una persona-cliente se habría visto como huérfana
  al reconciliar «person» contra `contacts`, se habría borrado el puntero y el sync siguiente habría creado un
  duplicado — exactamente la trampa de M40, en otra tabla.
- **Bug arreglado por el camino:** `upsertIdentity` actualizaba `internal_id` pero **no `internal_type`** en el
  conflicto. Sin ese arreglo, mover a una persona de contacto a cliente dejaba el puntero diciendo `contact` mientras
  apuntaba a un `client`, con la misma consecuencia del párrafo anterior.

## Alternativas descartadas

- **Dejarlo como contacto y sólo mostrarlo en la lista de Clientes.** Es una mentira de interfaz: seguiría sin poder
  tener proyectos ni pagos, que es el motivo real del cambio.
- **Duplicar: crear el cliente y mantener el contacto.** Lo impide el `UNIQUE` de `external_identities`, y además
  significaría dos filas de CT para una persona, con dos estados que se pueden contradecir.
- **Añadir `email`/`phone` a `clients`.** Se valoró para no perder el contacto del particular, pero dejaría dos campos
  vacíos y bloqueados en el panel de todos los clientes-empresa. Si en el uso real molesta consultarlo en Twenty, es
  una migración aditiva de dos columnas y se hace entonces.

## Addendum (2026-09-27, mismo día) — tres consecuencias de que el CRM sea de Twenty

1. **`clients.industry` guarda el «Organization Type» de Twenty** (Empresa, Centro educativo, Organismo público,
   Asociación, Autónomo…), no el viejo campo «industry» del CRM —que el contrato nuevo no incluye y que probablemente
   ya no exista allí—. Se guarda el **código** del enum `ORGANIZATION_TYPE` y la interfaz lo traduce con `enumLabel`;
   una etiqueta propia de ese Twenty se conserva tal cual, porque mostrarla informa más que descartarla. La columna
   de la base de datos **no se renombra** (el modelo es aditivo), pero la etiqueta visible pasa a ser «Tipo de
   organización»: llamarla «Industria» cuando dice «Autónomo» sería mentir. El nombre del campo en la API es
   configuración (`configuration.fields.companyOrganizationType`, por defecto `organizationType`) y, si no viene en el
   pull, **no se pisa** lo que hubiera: borrar un dato por no encontrar un campo es peor que no actualizarlo.
2. **La columna «Fuente» de la lista de clientes se sustituye por un enlace «Abrir en el CRM»**. Con todo el CRM
   viniendo de Twenty, saber que un cliente viene de Twenty no informa de nada; poder abrirlo allí, sí. La procedencia
   sigue visible en la ficha (donde un cliente nativo de CT se distingue) y la columna nueva muestra «—» cuando no hay
   registro externo.
3. **No hay botones para crear clientes, contactos ni oportunidades.** Nacen en Twenty y llegan con el sync, así que
   un «＋ Nuevo» aquí sólo podía producir un registro que el CRM no conoce. Se retiran el botón de las dos listas y el
   «Nuevo contacto» de la ficha del cliente, y los `RecordSpec` de `client`/`contact` pierden su `createPath` (el panel
   dice «Este registro no se crea desde Control Tower» si alguien llega por URL), igual que ya hacía `opportunity`.
   **Los comandos `createClient`/`createContact` siguen existiendo**: los usa el sync y son la vía para importar. A
   diferencia de `createOpportunity` (ADR-008) **no rechazan a un actor USER**, porque el e2e crea sus fixtures por
   HTTP; si se quiere cerrar también a nivel de API, hay que reescribir esas pruebas primero.


## Addendum (2026-10-02) — el juego de roles, y qué pasa con una etiqueta que no está en él

Integrando Twenty de verdad, el sync avisó: *«config CONTACT: Roles de relación que Twenty trae y Control Tower no
conoce: se han ignorado al clasificar»*. El aviso funcionó —dice el nombre de la etiqueta en el campo del id— y
señalaba un agujero real: **`CONTACT` no estaba en `PERSON_RELATIONSHIP_ROLE`**, aunque es el rol más común de todos
y el owner lo había descrito desde el principio («si la persona es sólo un contacto de una empresa (CONTACT)»). El
handoff listaba los otros cinco y ése se quedó fuera, así que **cada sincronización marcaba el run «con
advertencias» por el caso normal**, y el ruido tapaba los avisos que sí importan.

**Los roles de persona que CT reconoce** (`PERSON_RELATIONSHIP_ROLE`) son: `INDIVIDUAL_CLIENT` · **`CONTACT`** ·
**`COMPANY_OWNER`** · **`REFERENCE`** · `PARTNER` · `SUPPLIER` · `COLLABORATOR` · `REFERRAL_SOURCE` · `OTHER`.
*(Las dos en negrita se añadieron el **2026-12-27**, con el mismo aviso que `CONTACT` en su día, al conectar el Twenty
nuevo del owner. Ninguna reclasifica: sólo `INDIVIDUAL_CLIENT` hace cliente a una persona.)* La comparación es **tolerante**: se normaliza
mayúsculas, espacios y guiones («Individual Client», `individual-client` y `INDIVIDUAL_CLIENT` son el mismo rol). La
regla de clasificación no cambia: sólo `INDIVIDUAL_CLIENT` convierte a una persona en cliente de CT; con los dos roles
a la vez, manda `INDIVIDUAL_CLIENT` (es a quien se factura).

**Qué hace CT con un valor que no conoce, por campo** — y la respuesta no es la misma, a propósito:

| Campo de Twenty | Si la etiqueta no está en el contrato |
|---|---|
| **People › Relationship Roles** | se **ignora** ese rol (los demás del registro sí cuentan) y el sync lo informa con su nombre. Nadie se reclasifica por un rol que no se entiende. |
| **Companies › Organization Type** | se **guarda tal cual**. Es una etiqueta descriptiva: mostrar «Cooperativa» sin traducir informa más que descartarla, y se ve en pantalla sin necesidad de aviso. **Addendum 2026-12-27:** ese «se ve en pantalla» tiene un filo. Al no avisar nunca, un tipo nuevo sólo se nota **mirando la lista**, y `enumLabel` lo pinta como **código en mayúsculas** (`TRAINING_ACADEMY`), que parece un fallo. Sigue siendo etiqueta libre —no se descarta nada—, pero cuando una aparezca y vaya a quedarse, conviene añadirla a `ORGANIZATION_TYPE` + su `enum.<CODIGO>` para que salga traducida. Hecho con `TRAINING_ACADEMY` → «Academia de formación». |
| **Opportunity › Stage** | cae a `LEAD` **y ahora se avisa** (antes era silencioso). Es el caso más delicado: el stage es lo único que CT escribe de vuelta, así que una etapa nueva en Twenty aparecía aquí como «Prospecto» sin que nada lo dijera. |

**Lo que CT NO lee de esos tres objetos**, aunque tenga el enum declarado: los campos del handoff que aún no se tiran
— idioma y canal preferidos, tipo de servicio, origen del lead, motivo de pérdida. *(`COMPANY_RELATIONSHIP_ROLE` estaba
en esta lista hasta el 2026-10-04: ahora **sí** se lee, ver el addendum de abajo.)* Están en el dominio y traducidos porque se usarán, pero hoy el pull no los pide: no es que no
los reconozca, es que no los mira. Decidir cuáles merecen viajar es parte de E-18.

### Verificación contra el Twenty real (2026-10-03)

Pedidos 4 registros de cada entidad a la instancia del owner, los valores en uso son:

| Objeto · campo | Valores en uso | ¿En el contrato? |
|---|---|---|
| `people.relationshipRoles` | `CONTACT` · `INDIVIDUAL_CLIENT` | sí, **tras añadir `CONTACT`** |
| `people.preferredLanguage` | `ES` · `IT` | sí (pero CT no lee el campo) |
| `companies.organizationType` | `BUSINESS` · `SCHOOL_EDUCATION` | sí |
| `companies.relationshipRoles` | `COMMERCIAL_ACCOUNT` · `SUPPLIER` · `COLLABORATOR` | sí — **y desde el 2026-10-04 CT lo lee** (M46) |
| `opportunities.stage` | — (0 oportunidades) | sin verificar: no hay registros |

Ningún enum se queda corto con los datos que hay. **Las etapas quedan sin verificar** porque la tabla está vacía: los
valores de un select no se pueden deducir de los registros cuando no hay registros. Como el stage desconocido ya avisa,
la primera oportunidad que llegue con una etapa fuera del contrato lo dirá en el historial del sync — y si se quiere
comprobar antes, hay que preguntarle las opciones a la **API de metadatos** de Twenty, no a los registros.

Lo que esa misma verificación destapó —los campos del contrato que Twenty ya tiene y el pull no pide— es **E-19**.


## Addendum 2026-10-04 — los roles de la EMPRESA sí se traen: la columna «Relación» (M46)

Pedido del owner, cerrando la única pregunta que quedaba abierta de **E-19**:

> «Puedes traer el rol de las empresas con la propuesta 1 de crear una columna Relación.»

**Por qué entra, cuando casi todo lo demás de E-19 se descartó.** El criterio del owner es que de clientes y contactos
CT sólo trae **lo que los identifica y los diferencia**, porque las decisiones se toman en Twenty. El rol de relación es
exactamente eso: dentro de la **misma** lista de Clientes conviven empresas que son clientes y empresas que están en el
CRM por ser **proveedoras** o **colaboradoras**, y hasta ahora nada las distinguía. Es el mismo problema que este ADR ya
había resuelto para las personas con `INDIVIDUAL_CLIENT`, pero en el otro objeto.

**Simetría con las personas, con una diferencia que importa.** Las dos familias usan el mismo lector tolerante
(`parseRelationshipRoles` en `@ct/domain/relationship-roles`: normaliza mayúsculas, espacios y guiones, informa de lo
desconocido y distingue «el campo no viene» de «viene vacío»), pero **el vocabulario es propio de cada una**:
`COMPANY_RELATIONSHIP_ROLE` = `COMMERCIAL_ACCOUNT` · **`CONTRACTING_ENTITY`** · `PARTNER` · `SUPPLIER` ·
`COLLABORATOR` · `REFERRAL_SOURCE` · `OTHER`. *(`CONTRACTING_ENTITY` —la entidad con la que se firma, que no siempre
es quien recibe el servicio— se añadió el **2026-12-27**: el sync avisaba «no se han guardado» y el rol se descartaba
entero.)* Un `INDIVIDUAL_CLIENT` en una empresa **no** se guarda: se avisa como etiqueta desconocida. Esa es la guarda que
delata el error más probable —apuntar la configuración al campo de la otra familia—, porque en un Twenty estándar los dos
campos se llaman igual (`relationshipRoles`) y son campos distintos.

**Y una diferencia de fondo con `INDIVIDUAL_CLIENT`: el rol de empresa NO reclasifica nada.** No mueve el registro de
lista ni cambia lo que es: sólo lo describe. Un proveedor sigue viviendo en `clients` —es la tabla de «empresas y
personas con las que trabajo», y partirla en dos sería traerse a CT un gobierno que es de Twenty (ADR-009)—, pero ahora
se ve de un golpe qué es cada ficha y se puede filtrar por ello.

**Decisiones concretas:**

| Decisión | Por qué |
|---|---|
| Columna `clients.relationship_roles` `varchar[]`, aditiva y **NULLable** | `NULL` = sin dato (cliente nativo de CT, o el sync no encontró el campo) · `{}` = Twenty dice «ninguno». El sync distingue los dos y **nunca pisa con vacío**. Es la primera columna array del esquema, a propósito: es una lista de códigos, no un documento (los `jsonb` de la base guardan payloads). |
| Sin `CHECK` sobre el array | Sólo se guardan códigos del enum (el mapper descarta y avisa lo demás), y un CHECK obligaría a migrar cada vez que Twenty estrene una etiqueta. |
| Nombre del campo de Twenty **configurable** (`configuration.fields.companyRelationshipRoles`) y **aparte** del de personas | No se adivinan identificadores de API (regla del handoff). Aparte porque son dos campos distintos del CRM: renombrar uno no renombra el otro. |
| **Propiedad de Twenty** (`FIELD_OWNERSHIP.client.TWENTY`) | Bloqueo por procedencia, como `name` o `industry`: editarlo en CT sería un cambio que el siguiente sync borra. Tampoco está en el esquema de creación, así que no cuela por API. |
| Se ve como **columna con faceta** en `/crm/clients`, no en el panel | Es un dato para **comparar en lista** («quién es qué»), no para leer ficha a ficha. Con varios roles el valor de la celda es la combinación (`Proveedor · Colaborador`) y ésa es su propia opción en el filtro: lo que se ve en la columna es lo que se puede elegir. |
| ~~Vacío en los clientes particulares~~ → **«Cliente individual» + «Cuenta comercial»** (owner, mismo día) | Ver el apartado de abajo: dejar las dos columnas vacías hacía que un cliente-persona pareciera un registro a medias. |
| No se refleja en Notion | `clients` no es una entidad del espejo (`notion-specs.ts` no la tiene): nada que contagiar. |

**Qué NO se hizo, y por qué:** una lista separada de proveedores, o un filtro que escondiera de Clientes lo que no es
cliente. Las dos obligan a CT a decidir qué es un cliente de verdad —gobierno que es de Twenty (ADR-009)— y la segunda
además esconde registros sin que se vea que los esconde.


### Las dos columnas de un cliente que es una PERSONA (owner, 2026-10-04)

Con la columna «Relación» ya puesta, el owner vio el efecto secundario y lo corrigió:

> «En las columnas tipo de organización y relación de un cliente que es una persona pon cliente individual (como
> corresponde con su etiqueta) y cuenta comercial como el resto de las empresas que son mis clientes.»

**El problema:** las dos columnas salen de columnas de `clients` que **sólo rellena el pull de companies**
(`industry` y `relationship_roles`). Un cliente que llega de una **Person** las dejaba las dos en «—», así que en la
lista parecía un registro a medias cuando en realidad es un cliente completo: lo que le falta no es dato, es que su
dato vive en el otro objeto de Twenty.

**La regla:** un cliente cuya identidad es `person` enseña **«Cliente individual»** en Tipo de organización —la
etiqueta que le corresponde en Twenty (`INDIVIDUAL_CLIENT`), que es justo la que lo trajo a esta lista— y **«Cuenta
comercial»** en Relación, igual que las empresas que sí son clientes. Lo segundo no es una suposición: si está en esta
lista es porque en Twenty está marcado como cliente, y eso en el vocabulario de relación es una cuenta comercial.

**Se deriva, no se guarda** (`apps/web/lib/client-crm-display.ts`, pura y con test), por lo mismo que «Empresa /
Particular»: escribirlo en la tabla sería un **tercer valor que CT se inventa**, que Twenty no conoce, que el pull de
companies no mantiene y que podría quedarse viejo. Además `INDIVIDUAL_CLIENT` no es un código de `ORGANIZATION_TYPE` ni
`COMMERCIAL_ACCOUNT` un rol que Twenty tenga puesto en esa Person: son **lectura**, no dato. Y en una persona lo
derivado **manda** sobre lo que hubiera en las columnas (un residuo de un sync viejo no se enseña).

Mismo criterio en la **ficha** del cliente, que enseñaba `industry` crudo bajo la etiqueta «Industria» —el nombre del
campo en el CRM anterior—: ahora dice «Tipo de organización» y «Relación», con los mismos valores que la lista.

**De paso:** `enum.INDIVIDUAL_CLIENT` pasa de «Cliente particular» a **«Cliente individual»**, que es la etiqueta de
Twenty y la que pidió el owner. La columna «Tipo» sigue diciendo «Particular» (es otro eje: empresa o persona).
