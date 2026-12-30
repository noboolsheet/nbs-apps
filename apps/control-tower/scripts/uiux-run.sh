#!/bin/bash
# Validación de la interfaz contra una organización DE PRUEBA (fase 11 del plan UI/UX; F-50).
#
#   bash scripts/uiux-run.sh [carpeta-salida] [a11y|objectives|all]
#
# Arranca la web standalone ya construida (`pnpm build`) en el puerto 4290, crea un usuario y una organización
# «UIUX Org» (Europe/Rome) con lo justo para que los diez objetivos tengan algo que medir —una colaboración activa
# con una tarea vencida y otra de hoy, una cerrada, una tarea personal, un cliente de Twenty con factura, un
# documento, Notion en error y GitHub activo, una captura ya resuelta—, pasa `uiux-validate.mjs` y lo borra todo al
# salir (también con Ctrl-C). Así `uiux-validate` nunca toca la organización real, que es lo que pide su cabecera.
#
# Necesita la base de dev levantada (`control-tower-db-dev`) y el chromium de Playwright; si la versión instalada no
# es la que pide Playwright, pásale el ejecutable: CHROMIUM=/ruta/a/chrome-headless-shell bash scripts/uiux-run.sh
set -u
DIR="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$(mktemp -d)}"; mkdir -p "$OUT"
MODE="${2:-all}"
PORT=4290
DB="postgres://control_tower:control_tower@localhost:5432/control_tower"
psql_t() { docker exec control-tower-db-dev psql -U control_tower -d control_tower -tAc "$1" 2>/dev/null; }

# El server standalone no lleva los estáticos ni `public/`: sin ellos no carga el JS y los diálogos no abren.
kill_port() { lsof -tiTCP:"$1" -sTCP:LISTEN 2>/dev/null | xargs -r kill -9 2>/dev/null; }
kill_port $PORT; sleep 1
rm -rf "$DIR/apps/web/.next/standalone/apps/web/.next/static"; cp -R "$DIR/apps/web/.next/static" "$DIR/apps/web/.next/standalone/apps/web/.next/static"
[ -d "$DIR/apps/web/public" ] && cp -R "$DIR/apps/web/public" "$DIR/apps/web/.next/standalone/apps/web/"
# ALLOW_OPEN_REGISTRATION: el alta es BOOTSTRAP-ONLY (solo el primer usuario; seguridad, ver `lib/auth.ts`).
# Contra una BD de dev que ya tiene usuarios, el `sign-up` de abajo devolvía 403, el script se quedaba sin
# sesión y TODOS los journeys fallaban en cascada con 307/308/401 — parecía una regresión de la app y era el
# propio script. Es la vía de escape que el código ya documenta, y aquí es un servidor efímero de pruebas.
DATABASE_URL="$DB" BETTER_AUTH_SECRET='e2e-secret-0123456789abcdef0123456789' BETTER_AUTH_URL="http://127.0.0.1:$PORT" \
  ALLOW_OPEN_REGISTRATION=true \
  HOSTNAME=0.0.0.0 PORT=$PORT node "$DIR/apps/web/.next/standalone/apps/web/server.js" > "$OUT/server.log" 2>&1 &
SRV=$!
for i in $(seq 1 20); do curl -sf -o /dev/null "http://127.0.0.1:$PORT/api/health" && break; sleep 1; done
B="http://127.0.0.1:$PORT"
JAR="$OUT/jar.txt"; rm -f "$JAR"
EMAIL="uiux-$(date +%s)@example.com"
uuid() { grep -oE '"id":"[0-9a-f-]{36}"' | head -1 | grep -oE '[0-9a-f-]{36}'; }

# --- limpieza (registrada ANTES de crear nada) ---
# Va en un `trap` y no al final del script porque SIN ÉL una ejecución que no llega al final —Ctrl-C, un
# `exit` a mitad, el server que no levanta— dejaba su organización y su usuario dentro de la base de dev
# PARA SIEMPRE. Así se llenó: 15 organizaciones «J Org»/«tw-*» y 28 usuarios `journeys-*`/`repro-*` que
# hubo que borrar a mano el 2026-12-26. El trap corre pase lo que pase.
#
# La lista cubre TODAS las tablas con `organization_id` (hija→padre, según las FKs reales). Las que no lo
# tienen se acotan por su padre. Faltaban ocho —`automation_runs`, `sync_runs`, `review_items`, `payments`,
# `assets`, `services`, `calendar_events`, `log_archives`— y, como `psql_t` se traga el stderr, el borrado
# que la FK bloqueaba fallaba **en silencio**.
ORGID=''
USERID=''
cleanup() {
  if [ -n "$ORGID" ]; then
    # Hijas sin `organization_id`: se acotan por su padre y van ANTES que él o la FK bloquea el borrado.
    psql_t "delete from project_phases where project_id in (select id from projects where organization_id='$ORGID');" >/dev/null
    psql_t "delete from project_assets where project_id in (select id from projects where organization_id='$ORGID');" >/dev/null
    psql_t "delete from service_capabilities where service_id in (select id from services where organization_id='$ORGID');" >/dev/null
    psql_t "update projects set current_phase_id = null where organization_id='$ORGID';" >/dev/null
    for t in saved_views favorites quick_notes notes learning_items resources inbox_channels audit_logs change_events \
             outbox_events portfolio_items review_items fiscal_obligations payments invoices tasks deliverables decisions documents \
             knowledge_items knowledge_inbox external_identities integrations jobs automation_runs \
             automations sync_runs calendar_events log_archives projects contracts contacts opportunities clients \
             assets services capabilities goals strategic_areas; do
      psql_t "delete from $t where organization_id='$ORGID';" >/dev/null
    done
    psql_t "delete from organization_members where organization_id='$ORGID';" >/dev/null
  fi
  if [ -n "$USERID" ]; then
    psql_t "delete from sessions where user_id='$USERID'; delete from accounts where user_id='$USERID';" >/dev/null
    psql_t "delete from organization_members where user_id='$USERID';" >/dev/null
    psql_t "delete from users where id='$USERID';" >/dev/null
  fi
  [ -n "$ORGID" ] && psql_t "delete from organizations where id='$ORGID';" >/dev/null
  kill $SRV 2>/dev/null
  kill_port $PORT
  return 0
}
# INT y TERM además de EXIT: con un `trap` sólo en EXIT, un Ctrl-C mata el shell sin pasar por él
# en algunas versiones de bash — justo el caso que esto viene a tapar.
trap cleanup EXIT INT TERM

# --- provisioning ---
USERID=$(curl -s -c $JAR -X POST "$B/api/auth/sign-up/email" -H 'Content-Type: application/json' -d "{\"email\":\"$EMAIL\",\"password\":\"supersecret123\",\"name\":\"J\"}" | uuid)
# El hook de registro auto-provisiona una org; para aislar el test la quitamos y creamos la nuestra.
psql_t "delete from organization_members where user_id='$USERID';" >/dev/null
ORGID=$(uuidgen | tr 'A-Z' 'a-z')
psql_t "insert into organizations (id,name,slug,status,settings,created_at,updated_at) values ('$ORGID','UIUX Org','uiux-$(date +%s)','ACTIVE','{\"timezone\":\"Europe/Rome\"}',now(),now());" >/dev/null
psql_t "insert into organization_members (organization_id,user_id,role,created_at,updated_at) values ('$ORGID','$USERID','OWNER',now(),now());" >/dev/null
echo "org de prueba=$ORGID"
J='Content-Type: application/json'
PRJID=$(curl -s -b $JAR -X POST "$B/api/v1/projects" -H "$J" -d '{"name":"Colaboración cerrada"}' | uuid)
TASKID=$(curl -s -b $JAR -X POST "$B/api/v1/projects/$PRJID/tasks" -H "$J" -d '{"title":"Tarea de una cerrada"}' | uuid)
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/tasks/$TASKID/status" -H "$J" -d '{"status":"DONE"}'
for st in ACTIVE CLOSED; do curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/projects/$PRJID/status" -H "$J" -d "{\"status\":\"$st\"}"; done
CAPID=$(curl -s -b $JAR -X POST "$B/api/v1/knowledge-inbox" -H "$J" -d '{"rawContent":"captura resuelta","sourceType":"MANUAL"}' | uuid)
curl -s -b $JAR -o /dev/null -X POST "$B/api/v1/knowledge-inbox/$CAPID/promote" -H "$J" -d '{"title":"Item","knowledgeType":"NOTE"}'
# --- datos que piden los objetivos (sólo en esta organización de prueba) ---
TODAY=$(TZ=Europe/Rome date +%Y-%m-%d); PAST=$(TZ=Europe/Rome date -v-5d +%Y-%m-%d)
P1=$(curl -s -b $JAR -X POST "$B/api/v1/projects" -H "$J" -d '{"name":"Web y redes"}' | uuid)
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/projects/$P1/status" -H "$J" -d '{"status":"ACTIVE"}'
curl -s -b $JAR -o /dev/null -X POST "$B/api/v1/projects/$P1/tasks" -H "$J" -d "{\"title\":\"Vencida\",\"dueDate\":\"$PAST\"}"
curl -s -b $JAR -o /dev/null -X POST "$B/api/v1/projects/$P1/tasks" -H "$J" -d "{\"title\":\"De hoy\",\"dueDate\":\"$TODAY\"}"
curl -s -b $JAR -o /dev/null -X POST "$B/api/v1/tasks" -H "$J" -d '{"title":"Tarea para borrar","personal":true}'
CLI=$(curl -s -b $JAR -X POST "$B/api/v1/clients" -H "$J" -d '{"name":"Tempsa"}' | uuid)
psql_t "insert into external_identities (organization_id,provider,external_type,external_id,internal_type,internal_id) values ('$ORGID','TWENTY','company','uiux-$CLI','client','$CLI');" >/dev/null
curl -s -b $JAR -o /dev/null -X POST "$B/api/v1/invoices" -H "$J" -d "{\"number\":\"2026/01\",\"issueDate\":\"$TODAY\",\"clientId\":\"$CLI\",\"taxableAmount\":400}"
psql_t "insert into documents (organization_id,name,status) values ('$ORGID','Contrato marco Tempsa.pdf','ACTIVE');" >/dev/null
psql_t "insert into integrations (organization_id,provider,status,display_name) values ('$ORGID','NOTION','ERROR','Notion'),('$ORGID','GITHUB','ACTIVE','GitHub');" >/dev/null
# Los objetivos abren esta colaboración y este cliente (`uiux-objectives.mjs` los lee del entorno).
export P1 CLI
COOKIE=$(awk '$6 ~ /session_token/ {print $6"="$7}' "$JAR" | head -1)
BASE=$B node "$DIR/scripts/uiux-validate.mjs" "$COOKIE" "$OUT" "$MODE"
echo "resultados en $OUT"
