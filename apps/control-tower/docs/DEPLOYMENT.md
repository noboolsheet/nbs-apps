# Control Tower — Deployment (self-hosted)

Runbook de despliegue (modelo-1 del monorepo). Target: Linux **ARM64**/x64 con Docker + Compose + Caddy.
Puertos **4270 (dev) / 4272 (prod)**; ruta Caddy `control-tower.noboolsheet.local`.

**⚑ Hoy no hay servidor (2026-12-27).** CT corre sólo en local, en el Mac (`compose.yml`, `localhost:4270`). El
servidor casero que había se apagó el 2026-12-26 y no vuelve; antes de él hubo una Raspberry Pi (hasta 2026-09-24).
Puede que más adelante haya un **VPS**, pero no por ahora. Este runbook, los compose `prod`/`demo` y
`deploy-control-tower.sh` se conservan para ese día: describen cómo se despliega, no algo que esté corriendo.

## Compatibilidad ARM64
Todas las imágenes son oficiales multi-arch (funcionaron en la Pi ARM64 y en el servidor x86_64):
- `node:24-slim` (web + worker) · `postgres:18` (db, hoy en `nbs-db`) · `caddy` (reverse proxy, ya desplegado en `infrastructure/caddy`).
El **dominio es portable** (doc 4 §29): Pi → servidor → VPS → cloud sin cambiar el código. La mudanza de 2026-09 lo confirmó.

## Antes de desplegar en un servidor nuevo (p. ej. un VPS)

Hoy no hay servidor. Cuando lo haya, esto va **antes** del primer `deploy-control-tower.sh prod`, porque lo que
estaba pendiente en el servidor anterior quedó aquí (ver la nota del 2026-12-27 en `FINDINGS_AND_DEFERRED.md`):

1. **Datos:** `pg_dump` completo de la base local (`control-tower-db-dev`) y restore dentro de la database
   `control_tower` de `nbs-db`, **con** `external_identities` (§ «Mover Control Tower a otro servidor»). Nunca
   repoblar desde los orígenes. El worker aplica solo las migraciones que falten.
2. **Exposición:** un VPS tiene IP pública, así que `0.0.0.0` es internet. Ata el 4272 a la IP de Tailscale (o a
   loopback detrás de Caddy), cierra el resto con firewall y pasa la **Parte II** de `SECURITY_CHECKLIST.md`.
3. **Contraseña de Postgres:** no la de por defecto (`SECURITY_CHECKLIST.md`, ítem 2; el deploy avisa).
4. **Login:** `BETTER_AUTH_URL` con la URL real y `BETTER_AUTH_ALLOWED_HOSTS` sólo con los hosts por los que se vaya a
   entrar.
5. **Techo de memoria (F-31):** `grep memory /sys/fs/cgroup/cgroup.controllers` y `docker stats` con cifras reales;
   ajustar `CONTROL_TOWER_MEM_*` a la máquina.
6. **Rendimiento (E-14):** correr `scripts/measure-perf.sh` una vez y anotar el resultado.

## Gate previo a producción (IMP-010)
```
[ ] Imágenes ARM64 (node:24-slim, postgres:18, caddy) — OK
[ ] apps/control-tower/.env con POSTGRES_* + BETTER_AUTH_SECRET (aleatorio largo) + claves de integración
[ ] CONTROL_TOWER_DATA_DIR definido en envs/.env.prod (bind-mount persistente)
[ ] Migraciones reproducibles desde cero (verificado en cada milestone)
[ ] Backups + prueba de restauración (scripts/backup.sh + restore.sh) — verificado
[ ] Healthchecks (web /api/health; db pg_isready) — en el compose
[ ] Restart policy (unless-stopped) — en el compose
[ ] HTTPS vía Caddy (tls internal o dominio)
[ ] Reverse proxy: bloque en infrastructure/caddy/CaddyFile — añadido
```

## Primer despliegue (en el servidor)
```sh
# 1. Secretos de la app (gitignored). Genera un secret fuerte:
cd apps/control-tower
cp .env.example .env
#   edita .env: POSTGRES_PASSWORD, BETTER_AUTH_SECRET=$(openssl rand -hex 32), TWENTY_API_KEY, ...

# 2. Deploy (crea la red, el dir de datos, levanta web+worker+db y aplica migraciones)
./deploy-control-tower.sh prod

# 3. Reverse proxy (una vez; primero en el orden)
../../infrastructure/caddy/deploy.sh

# 4. Verifica salud
curl -s http://<IP-Pi>:4272/api/health        # {"status":"ok"}
curl -s http://<IP-Pi>:4272/api/health/db      # {"status":"ok"} cuando la db responde
```
`deploy-control-tower.sh` carga `envs/.env.prod` + `apps/control-tower/.env.prod`, crea `CONTROL_TOWER_DATA_DIR`
(bind-mount de PostgreSQL), levanta el stack y ejecuta `pnpm --filter @ct/db migrate` en el worker.

> ⚠️ **Usa SIEMPRE el script para desplegar/recrear**, nunca `docker compose …` a pelo. El `DATABASE_URL` de
> prod se construye de `POSTGRES_USER/PASSWORD/DB`, que viven en `apps/control-tower/.env.prod` y **solo el script
> los carga al shell** para la interpolación. Un `docker compose` manual sin cargarlos generaría una URL con
> usuario vacío (→ fallo `password authentication failed for user "root"`). El compose ahora tiene guardas `:?`
> que **abortan con un error claro** si faltan esas variables, en vez de romperse en silencio. Si de verdad
> necesitas un compose manual: `set -a; source apps/control-tower/.env; source ../../envs/.env.prod; set +a` antes.

## Bootstrap del primer usuario/organización
El registro crea el usuario (Better Auth) pero la **membresía de organización** se siembra una vez:
```sh
# opción A: seed de desarrollo (crea org + owner de ejemplo)
docker compose --env-file ../../envs/.env.prod -f control-tower.docker-compose.prod.yml exec worker pnpm --filter @ct/db seed
# opción B: registra tu usuario en /login y enlázalo a una org por SQL (una sola vez).
```

## Conectar integraciones (Twenty / Notion / GitHub / Google Drive)
Los secretos van en **`apps/control-tower/.env.<perfil>`** (gitignored) y los **lee el worker** al ejecutar un job
de sync (ver plantilla en `.env.example`). **No hay un `.env` a secas: hay uno por perfil** — `.env.dev` en el Mac,
`.env.prod`/`.env.demo` en el servidor, cuando lo haya—, y es el nombre que leen tanto `compose.yml` (local) como
`deploy-control-tower.sh <perfil>`:
- **Twenty** (self-hosted): `TWENTY_API_KEY` se crea en Twenty → Settings → APIs. Las dos URLs dependen de dónde
  corra Twenty, y **no son la misma**: `TWENTY_API_URL` la usa el contenedor del worker, `TWENTY_CRM_URL` la usa tu
  navegador (enlace "Open in CRM").
  - **En el Mac (perfil `dev`), que es donde está Twenty desde el 2026-12-26:**
    `TWENTY_API_URL=http://host.docker.internal:3000` y `TWENTY_CRM_URL=http://localhost:3000`.
    `localhost` NO vale para la primera (dentro del contenedor es el propio contenedor) y `twenty.app.dev` tampoco
    (el `compose.yml` local es self-contained y no comparte red con el stack de Twenty). Docker Desktop sí reenvía
    `host.docker.internal` al loopback del host, aunque Twenty esté atado a `127.0.0.1`.
  - **En un servidor (perfil `prod`):** `TWENTY_API_URL=http://twenty.app.prod:3000` (DNS interno de Docker) y
    `TWENTY_CRM_URL=http://<TWENTY_TS_IP>:3000` (vía Tailscale).

  Al cambiar cualquiera de las tres, **recrea** el worker (`docker compose up -d --force-recreate worker`): el
  `env_file` se lee al crear el contenedor, no al reiniciarlo.
- **Notion**: `NOTION_API_KEY` (integración interna; comparte con ella las páginas/DB).
- **GitHub**: `GITHUB_TOKEN` (PAT lectura de repos) + opcional `GITHUB_OWNER`.
- **Google Drive y Google Calendar**: `GOOGLE_SA_KEY_B64` = clave JSON de una **cuenta de servicio** en base64 (el
  token se renueva solo; comparte con su email la carpeta de Drive y los calendarios). Scoping de Drive por
  `integrations.configuration.folderId`; calendarios en `GCAL_CALENDAR_ID` (admite varios por coma).
  `GOOGLE_DRIVE_TOKEN`/`GOOGLE_CALENDAR_TOKEN` quedan sólo como **fallback de desarrollo** (access token estático que
  caduca ~1h). Valida siempre que el base64 decodifica a JSON válido antes de sincronizar.

Tras editar `.env.<perfil>`, **recrea** el worker (`./deploy-control-tower.sh <perfil>` en el servidor; en local
`docker compose up -d --force-recreate --no-deps worker`). Un `restart` a secas NO relee el `env_file`.
Luego en la UI `/automation/integrations`: **Connect** el proveedor → **Sync now**. El estado (ACTIVE/ERROR) y
`lastHealthCheckAt` se actualizan al terminar el sync; el detalle en `/automation/health`.

> **`dev-sync` es solo de desarrollo.** El script `apps/worker/scripts/dev-sync.ts` sirve para conectar+encolar
> un sync desde la CLI en local; **en prod NO se usa**. En prod las integraciones funcionan igual porque el sync lo
> ejecuta el **worker** (mismo código) con los secretos del `.env` (via `env_file`), y el **scheduler** las encola
> **una vez al día** a `SYNC_DAILY_HOUR` (7am por defecto) en la zona horaria de la org. Si conectaste en local con `dev-sync`, el `displayName` queda como
> "PROVIDER (dev-sync)" — es **cosmético**; en prod conecta por la UI y saldrá el nombre correcto.

## Por dónde se entra: tailnet, red local y Caddy (prod)

**El contenedor ya escucha en las tres.** `CONTROL_TOWER_APP_IFACE="${DOCKER_IFACE}"` (= `0.0.0.0`) en
`nbs-apps/envs/.env.prod`. En el servidor casero eso era LAN de casa + tailnet, y **no** internet, porque no tenía IP
pública ni puertos abiertos. Caddy, además, sirve `https://control-tower.noboolsheet.local` en 80/443 de todas las
interfaces.

> **⚠ En un VPS con IP pública, `0.0.0.0` es internet** (y Caddy en 80/443 también). Antes de desplegar allí: ata el
> 4272 a la IP de Tailscale (`CONTROL_TOWER_APP_IFACE=<IP-TAILSCALE>`) o a loopback detrás de Caddy, cierra el resto
> con firewall, y revisa `SECURITY_CHECKLIST.md` **Parte II (público)** entera: lo de esta sección se escribió para
> una red sin entrada desde fuera.

Lo que fallaba (owner 2026-09-27: «entré desde la IP de la red local y me dijo que el origen no era
permitido») **no era la red: era el login**. Better Auth valida el `Origin` de las peticiones de auth contra
su `baseURL`, que es UNA; cualquier otra URL se rechaza con 403. Se resuelve declarando los hosts admitidos:

```sh
APP_URL=http://<IP-TAILSCALE>:4272
BETTER_AUTH_URL=http://<IP-TAILSCALE>:4272     # la URL canónica (la de los enlaces que genera el worker)
# Los DEMÁS sitios por los que quieres entrar (coma, admite comodines):
BETTER_AUTH_ALLOWED_HOSTS=control-tower.noboolsheet.local,192.168.*.*:4272,100.*.*.*:4272
```

- Es una **allowlist**: un host que no esté en la lista sigue rechazado, y un `Origin` ajeno con un `Host`
  permitido —la forma real de un CSRF— también. Lo sostiene `apps/web/lib/auth-access.test.ts`, que monta
  Better Auth de verdad y comprueba los tres casos.
- **Cookies `Secure` y http plano no se llevan**: con `BETTER_AUTH_URL` en https, entrar por
  `http://<IP>:4272` deja iniciar sesión y luego no guarda nada (la cookie no viaja por http). Si quieres los
  dos esquemas a la vez, `BETTER_AUTH_SECURE_COOKIES=false`; si prefieres cookies Secure, entra siempre por
  Caddy y pon `BETTER_AUTH_URL=https://control-tower.noboolsheet.local`.
- Detrás de Caddy el esquema real llega en `X-Forwarded-Proto`; la app se fía de esa cabecera **sólo** cuando
  hay `BETTER_AUTH_ALLOWED_HOSTS` (el host que traiga tiene que pasar igualmente por la allowlist).
- Para que el nombre de Caddy funcione desde la LAN tiene que **resolver a la IP del servidor** (router, Pi-hole o
  `/etc/hosts`) y el dispositivo tiene que confiar en la CA interna de Caddy o aceptar el aviso del
  certificado. Las demás apps del servidor (Twenty, n8n, Zammad) sólo tienen esta vía: ver
  `nbs-infra/docs/PORTS.md`.

## Configuración de integraciones en la DB (Drive/Notion)
Twenty, GitHub y Calendar se configuran **solo con `.env`** (no usan `integrations.configuration`). **Drive**
(`folderId`) y **Notion** (`databases`) guardan su config en la fila de `integrations` (jsonb no sensible).

**Desde la UI (recomendado, sin tocar la DB):** `/automation/integrations` → **Connect** el proveedor → abre
**"Configuración"** en su fila y pega el JSON:
- Drive: `{ "folderId": "<ID de la carpeta compartida con la service account>" }`
- Notion: `{ "databases": { "decisions": "<id>", "projects": "<id>", … } }` (los 10 IDs; ver
  [`NOTION_INFORMATION_ARCHITECTURE.md`](./NOTION_INFORMATION_ARCHITECTURE.md) §9). Guarda → **Sync now**.

Los **secretos** (API keys, tokens, `GOOGLE_SA_KEY_B64`, `GCAL_CALENDAR_ID`) siguen en `.env`, **nunca** en la
configuración. Alternativa: migrar la DB local con `pg_dump`/`restore` (trae integraciones + configuration + datos).

## ⚠ Mover Control Tower a otro servidor: `pg_dump` completo, NO repoblar desde los orígenes

**La única forma correcta de migrar CT es restaurar el backup entero**, con la tabla `external_identities`
incluida. Levantar CT con la base vacía y «volver a sincronizar» **duplica los datos por diseño**, y pasó de
verdad en la migración de la Raspberry Pi al siguiente servidor (2026-09-24).

Por qué: la idempotencia de los syncs vive en `external_identities`, que mapea
`(proveedor, tipo, id externo) → id interno`. Es una tabla **local de CT**: Notion, GitHub y Twenty no saben
nada de ella. Con esa tabla vacía y los orígenes llenos, el import de Notion crea un registro por página y el
sync de GitHub crea **otro** por repo, sin que nada los cruce; y el push de vuelta crea páginas nuevas en
Notion. Una copia más de todo por cada arranque en vacío.

```sh
# EN EL SERVIDOR VIEJO
DB_CONTAINER=nbs-db.prod DB_EXEC_USER=postgres POSTGRES_USER=postgres \
  POSTGRES_DB=control_tower BACKUP_DIR=/ruta ./scripts/backup.sh

# EN EL NUEVO: primero nbs-db, luego el restore, y SÓLO DESPUÉS levantar CT y sincronizar
nbs-infra/postgres/deploy-postgres.sh prod
DB_CONTAINER=nbs-db.prod DB_EXEC_USER=postgres POSTGRES_USER=postgres \
  TARGET_DB=control_tower ./scripts/restore.sh <backup.sql.gz>
./deploy-control-tower.sh prod
```

Desde M40 el daño está acotado aunque se haga mal —GitHub **adopta** el asset que ya existe con su misma URL en
vez de duplicarlo, y la reconciliación archiva lo que ya no está en el origen— pero eso es una red de seguridad,
no el procedimiento. Si te encuentras la base ya duplicada, el arreglo es el script de limpieza:

**Primero despliega**: el script vive dentro de la imagen del worker, que es **horneada**. Hasta que no
reconstruyas, dentro del contenedor no existe.

```sh
./deploy-control-tower.sh prod      # reconstruye la imagen y aplica la migración
```

Y luego, **por nombre de contenedor** (lo más simple: en el servidor `docker compose` a secas no encuentra nada,
porque el stack se levanta con `-f control-tower.docker-compose.<perfil>.yml` y su propio `name:`):

```sh
W=$(docker ps --filter name=worker --format '{{.Names}}' | grep control-tower)   # p. ej. ct-worker.prod
# Informe, no escribe nada. Cuatro fases: identidades huérfanas · duplicados en CT · repos muertos · Notion.
docker exec -it "$W" pnpm --filter @ct/db exec tsx src/scripts/cleanup-duplicates.ts
# …repásalo y entonces:
docker exec -it "$W" pnpm --filter @ct/db exec tsx src/scripts/cleanup-duplicates.ts --apply
```

El script vive en **`@ct/db`**, no en el worker: usa Drizzle directamente y `apps/worker` no declara
`drizzle-orm` (todo le llega a través de `@ct/db`/`@ct/application`), así que con el node_modules estricto de
pnpm un script del worker que lo importe falla con `ERR_MODULE_NOT_FOUND`. El contenedor del worker lleva
`packages/` entero, así que desde ahí se ejecuta igual que `migrate` o `seed`.

Con `docker compose` hay que darle el fichero y el env, igual que hace el deploy — desde `apps/control-tower/`:

```sh
docker compose --env-file ../../envs/.env.prod -f control-tower.docker-compose.prod.yml \
  exec worker pnpm --filter @ct/db exec tsx src/scripts/cleanup-duplicates.ts
```

Las fases C y D sólo corren si el worker tiene `GITHUB_TOKEN` / `NOTION_API_KEY` en su `env_file` (ya los tiene
si esas integraciones funcionan). Si hubiera más de una organización, `ORGANIZATION_ID=<uuid>`.

**Haz un backup antes del `--apply`.** Lo que archiva se recupera desde Ajustes › Archivados; lo que borra son
punteros de sync, que se regeneran en el siguiente sync.

**Y nunca `pnpm --filter @ct/db seed` en un CT con datos reales:** hace `TRUNCATE` de todas las tablas,
`external_identities` incluida — es decir, deja la base en el estado exacto que provoca el duplicado. El deploy
sólo lo ejecuta en el perfil `demo`.

## Backups y restauración (old_9 §28 — "un backup nunca restaurado no cuenta")
En el servidor **la base ya no es de control-tower**: la database `control_tower`
vive en `nbs-db`, el único cluster Postgres del servidor (repo `nbs-infra`,
carpeta `postgres/`). El backup diario de TODAS las databases lo hace
`nbs-infra/scripts/backup.sh`; lo de aquí es para copias puntuales.

```sh
# Backup manual (prod), contra el cluster compartido:
DB_CONTAINER=nbs-db.prod DB_EXEC_USER=postgres POSTGRES_USER=postgres \
  POSTGRES_DB=control_tower BACKUP_DIR=/opt/noboolsheet/control-tower-backups \
  ./scripts/backup.sh

# Prueba de restauración (a una base NUEVA, sin tocar prod) — hazla periódicamente.
# Crear una database exige el superusuario: el rol `control_tower` sólo es
# propietario de la suya.
DB_CONTAINER=nbs-db.prod DB_EXEC_USER=postgres POSTGRES_USER=postgres \
  ./scripts/restore.sh <backup.sql.gz>
```
El backup incluye `--clean --if-exists`; el restore por defecto crea `control_tower_restore` para no pisar prod.
**Regla:** guarda una copia de los backups fuera del servidor.

### En el Mac: copia diaria automática (2026-12-26)
Desde que el owner trabaja en local, los datos reales viven en el volumen `ct_pgdata_dev` del Mac, así que la copia
no es opcional. Hay un agente de launchd, **`com.noboolsheet.control-tower-backup`**, que corre **todos los días a
las 14:00** (si el Mac está dormido, launchd lo ejecuta al despertar: no se salta el día) y conserva **14** copias.

```sh
launchctl list | grep control-tower-backup                                   # ¿está cargado?
launchctl kickstart -k gui/$(id -u)/com.noboolsheet.control-tower-backup     # lanzarlo ahora
tail -f ~/Library/Logs/control-tower-backup.log                              # qué hizo
ls -lt "$HOME/Library/Application Support/noboolsheet/control-tower-backups" # las copias
launchctl bootout gui/$(id -u)/com.noboolsheet.control-tower-backup          # desinstalar
```

> ⚠ **Ni el agente ni sus copias están dentro del repo, y no es por gusto.** macOS protege `~/Documents` con TCC: un
> agente de launchd **no puede leer ni ejecutar** nada de ahí (el primer intento murió con `Operation not permitted`
> antes de arrancar bash) ni escribir en `backups/`. Por eso la copia programada es **autónoma** —sólo habla con
> Docker, que no está protegido— y vive en `~/Library/Application Support/noboolsheet/ct-backup.sh`, con los
> `.sql.gz` al lado. `scripts/backup-scheduled.sh` es el equivalente **para cron en un VPS**, donde esto no aplica.
> La copia **a mano** sigue siendo `./scripts/backup.sh` desde el repo: la Terminal sí tiene permiso sobre
> `~/Documents`, y esas copias van a `backups/` (gitignored).
>
> Lo que el agente **no** cubre: los datos de **Twenty**, que viven en otro cluster (`nbs-db.dev`, repo `nbs-infra`).
> Verificado de punta a punta el 2026-12-26: disparado desde launchd → `pg_dump` → `gzip` → `restore.sh` a una base
> de pruebas → **43 tablas y los recuentos correctos**. Un backup nunca restaurado no cuenta.

## Recuperación ante desastre
Reconstruible desde: **Git (código) + apps/control-tower/.env (config) + último backup de PostgreSQL**.
```
git clone → cp .env → deploy-control-tower.sh prod → restore.sh <backup> (TARGET_DB=<db real>)
```

## Actualizaciones
```sh
git pull && ./deploy-control-tower.sh prod   # rebuild + up -d + migrate (idempotente)
```

## Observabilidad
Logs estructurados (JSON) a stdout de web/worker (`docker logs`). Estado operativo en la UI:
`/automation` (jobs/outbox) y `/automation/health` (System Health). Métricas/tracing avanzados = Fase 2.

### Medir el rendimiento (E-14)

Toda consulta a Postgres va **instrumentada** (`packages/db/src/instrument.ts`), en web y en worker. Dos salidas:

- **Cabecera `Server-Timing`** en todas las rutas `/api/v1/*`: `db;dur=<ms>;desc="suma de N consultas"` y
  `total;dur=<ms>`. Se ve en la pestaña **Red** del navegador sin instalar nada.
  `db` es la **suma** de la latencia de las consultas (emisión → resultado, con la espera por una conexión libre
  dentro), **no** tiempo de pared: con consultas paralelas puede superar a `total`, y eso es buena señal.
- **Aviso de consulta lenta** en el log: cualquier consulta que pase de `DB_SLOW_QUERY_MS` (por defecto **200 ms**)
  sale como `warn` con su SQL recortado y sin parámetros.

```sh
# Ver las lentas mientras usas la app
docker logs -f control-tower-app.prod 2>&1 | grep 'consulta lenta'

# Sesión de diagnóstico: registrar TODAS las consultas (no dejarlo puesto)
#   añade DB_LOG_QUERIES=true y LOG_LEVEL=debug al .env y recrea el contenedor
docker compose -f control-tower.docker-compose.prod.yml up -d --force-recreate --no-deps web
```

**Medición completa, desde la propia Pi:**

```sh
CT_EMAIL=tu@correo CT_PASSWORD=tuclave ./scripts/measure-perf.sh http://localhost:4272 3
```

Imprime el tiempo de pared por página (1ª pasada en frío, mejor y media) y el reparto `db`/`total` de las rutas de
API. **Cómo interpretarlo:**

| Lo que ves | Qué significa |
|---|---|
| Páginas lentas y `db` **alto** | Es la base de datos: consultas o índices |
| Páginas lentas y `db` **bajo** | **No** es la base de datos → render, Node, E/S o memoria. Mira `free -h` y `docker stats` (si `docker stats` da `0B`, ver la nota del cgroup de memoria más abajo) |
| 1ª pasada lenta, 2ª rápida | Arranque en frío, no un problema de estado estacionario |

> Referencia medida en el portátil (Postgres local, pocos datos): páginas **12–27 ms**, `/api/v1/context/home`
> **28 consultas**. Si en el servidor el mismo endpoint da un `db` parecido pero la página tarda segundos, el
> problema **no** está en las consultas.

### ⚠ Techo de memoria: comprobar que el cgroup está activo (F-31)

`web` y `worker` llevan `mem_limit` en los compose del servidor. Si el host **no** tiene activo el cgroup de memoria,
al levantar los contenedores Docker avisa —*«Your kernel does not support memory limit capabilities or the cgroup is
not mounted. Limitation discarded.»*—, **descarta el límite** y arranca igual: nada falla, pero no hay techo (una fuga
se lleva la máquina entera) y `docker stats` devuelve `0B` para todo, así que tampoco se puede medir por contenedor.

Comprobación en el servidor, cuando lo haya (un comando, sin reiniciar nada):

```sh
grep memory /sys/fs/cgroup/cgroup.controllers                 # debe aparecer "memory"
docker stats --no-stream control-tower-web.prod control-tower-worker.prod   # cifras reales, no 0B / 0B
```

En una distribución moderna con **cgroup v2** (Fedora, Debian 12+, Ubuntu 22.04+, lo normal en un VPS) viene activo,
así que lo esperable es que salga bien. **La Raspberry Pi** (la máquina hasta el 2026-09-24) era la excepción:
Raspberry Pi OS traía `cgroup_disable=memory` y había que añadir `cgroup_enable=memory cgroup_memory=1` a
`/boot/firmware/cmdline.txt` y reiniciar. Eso sólo aplica a Raspberry Pi OS.

> Nota: los contenedores **sí pueden usar swap** (no se pone `memswap_limit`). La razón original era de la Pi (swap en
> zram, comprimido y en RAM, con la raíz en SSD: swapear salía barato y hacía de colchón ante un pico, mientras que
> prohibirlo sólo adelantaba el OOM). Al medir en el próximo servidor, revisar si sigue siendo la decisión correcta.
> Los valores por defecto (768m/512m) están medidos **en local** y sin confirmar en ningún servidor.
