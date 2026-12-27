# ADR-011 — Colaboraciones, contratos y MariFer: cómo se organiza el trabajo de una autónoma

- **Estado:** Aceptada
- **Fecha:** 2026-12-27
- **Decisora:** owner (Nanda)
- **Relacionada:** [ADR-005](./ADR-005-project-type.md) (tipo de proyecto), [ADR-009](./ADR-009-twenty-owns-the-crm.md)
  (Twenty es el dueño del CRM), [ADR-010](./ADR-010-individual-clients.md), plan completo en
  [`TRANSFORMATION_PLAN_2027.md`](../TRANSFORMATION_PLAN_2027.md)

## Contexto

La owner trabaja como autónoma (partita IVA, régimen **forfettario**) en varias actividades a la vez: cursos para
academias (Management Academy), cursos y laboratorios en escuelas a través de una asociación (Tempsa Formazione),
alumnos particulares y consultoría (Alondra). Al abrir CT necesita ver **todos sus encargos de un vistazo**, el punto
en que está cada uno, sus contratos y su dinero.

Dos documentos externos (`Control_Tower_Especificacion_Claude.docx` y `…_Plan_de_Transformacion_Claude.docx`)
proponían organizarlo en **seis espacios** (MariFer, Learning, Academy, Schools, Private, Software) con un selector
global. La owner lo revisó y **lo descartó** para el día a día.

## Decisión

1. **No hay espacios ni selector.** Todos los encargos viven en **una sola lista**, sea cual sea el tipo de trabajo o
   el cliente. Lo que distingue a uno de otro se ve **dentro de su ficha**.
2. **El encargo es el proyecto.** No hay tabla nueva: `projects` gana los campos del encargo (M47: objetivos, punto
   actual con su fecha, próxima acción con su fecha, horas contratadas, importe acordado). En la interfaz la sección
   se llama **Colaboraciones**; la tabla, la API y la ruta `/projects` no cambian.
3. **El tipo de una colaboración es su servicio** (`projects.service_id` → `services`, ya existía). No hay columna de
   tipo nueva. La columna `type` (`INTERNAL`/`CLIENT`/`LAB`, ADR-005) se queda, rebautizada en pantalla como
   **«Ámbito»**.
4. **Dónde vive cada dato:** empresas y personas en **Twenty**; los encargos en **Notion** (la base «Projects»,
   renombrada a «Colaboraciones») y en CT; **qué cliente y qué servicio tiene cada encargo lo decide CT**, que los
   empuja a Notion (`Client` como texto; `Service` como relación a la base Services, corregido el 2026-12-27). La entidad «Colaboraciones» que existía en Twenty **se elimina**
   allí (chocaba con la base de Notion).
5. **Los contratos se gestionan desde la ficha del cliente.** No hay una entrada de menú por cliente. Un contrato
   puede cubrir varias colaboraciones: dos cursos bajo un mismo contrato marco siguen siendo dos encargos
   independientes. *(Fase 2, M48, hecha el 2026-12-27.)* Tres detalles decididos al implementarlo:
   - **Siempre de un cliente** (`client_id` NOT NULL), sin camino por contacto: desde ADR-010 un particular ya es
     cliente.
   - **Una colaboración solo cuelga de un contrato de su cliente** (`CONTRACT_CLIENT_MISMATCH`). Si no tiene
     cliente, lo hereda del contrato.
   - **No se autoarchiva** al vencer ni al rescindirse: es historia del cliente, como un pago cobrado. Al purgarlo,
     sus colaboraciones siguen vivas y solo pierden el enlace (`ON DELETE SET NULL`).
6. **MariFer es una sección propia** —la actividad de la owner como autónoma— y **sustituye a Pagos**: facturas
   (referencias manuales al software de facturación externo), movimientos, reserva para impuestos y calendario
   fiscal italiano. *(Fase 3, M49, hecha el 2026-12-27.)* Decidido al implementarlo:
   - **Una factura es una referencia**, no el documento fiscal: número (único por año), fecha, cliente, colaboración y
     contrato opcionales, base imponible, bollo, total (= base + bollo, lo calcula el comando) y enlace al programa
     externo. Su estado sólo dice si vale o se anuló; **lo cobrado se deriva** de los cobros enlazados
     (`payments.invoice_id`), así nunca se queda viejo. Un cobro no supera el total ni paga facturas de otro cliente.
   - **La categoría del movimiento decide su dirección** (`INCOME` entra; `EXPENSE`, `TAX`, `INPS`, `STAMP_DUTY` salen;
     `OTHER` deja elegir). Lo que había antes se clasificó por su dirección.
   - **El calendario fiscal es una plantilla de recordatorios** (`domain/fiscal/forfettario.ts`): saldo y anticipos
     del impuesto y de la INPS, bollo por trimestre y declaración, movidos al siguiente día hábil (fines de semana y
     festivos nacionales fijos). Generarlo es idempotente y no pisa lo editado. **No calcula importes**: los pone la
     owner con el aviso de la commercialista. Marcar un vencimiento pagado crea su movimiento, que es lo que descuenta
     de la reserva.
   - `/payments` redirige a `/marifer`. Facturas y vencimientos **no se autoarchivan**: son registro fiscal.
7. **Impuestos: un 30 % redondo sobre lo facturado**, no la fórmula exacta del forfettario (coeficiente, impuesto
   sustitutivo, INPS). La regla vive en `domain/tax-reserve.ts` (`taxReserveSummary`) y es la misma en Inicio y en
   MariFer: **reserva = facturado del año × %**, y **por apartar = reserva − F24 e INPS ya pagados en el año**. El
   porcentaje se cambia en MariFer › Resumen (`settings.taxReservePct`, 30 por defecto).

## Consecuencias

- La «vista general» es la lista de Colaboraciones más Inicio; no hay que mantener un filtro de espacio en cada
  consulta.
- El aislamiento fuerte que pedían los documentos para Management Academy (calendario solo «ocupado», búsquedas
  separadas) **no** se resuelve con espacios. Queda anotado como diferido en `FINDINGS_AND_DEFERRED.md` (E-20).
- **IET no existe** (se coló en la documentación). HCT y UAI-UTCS no se dan de alta como empresas por ahora.
- Los campos nuevos de la colaboración son **solo de CT**: no viajan a Notion, salvo el servicio. `Service` es una
  **relación** a la base Services de Notion. CT escribe la página del servicio, que resuelve por sus identidades. Si
  la propiedad no existe o es de otro tipo, el push la omite, y en el segundo caso lo avisa en el sync.
