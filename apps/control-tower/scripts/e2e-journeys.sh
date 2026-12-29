#!/bin/bash
# E2E de los journeys críticos del MVP (doc old_9 §25) vía HTTP contra la app real.
# Alternativa runnable a Playwright cuando no hay navegadores. Arranca el server standalone,
# provisiona usuario+org, ejecuta los 5 journeys + checks de hardening, y limpia.
set -u
FAIL=0
PORT=${PORT:-3211}
DB="postgres://control_tower:control_tower@localhost:5432/control_tower"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
psql_t() { docker exec control-tower-db-dev psql -U control_tower -d control_tower -tAc "$1" 2>/dev/null; }
check() { if [ "$1" = "$2" ]; then echo "  ✓ $3"; else echo "  ✗ $3 (esperado '$2', obtenido '$1')"; FAIL=1; fi; }

# Matar por PUERTO, no por línea de comandos: el server standalone de Next se renombra a
# "next-server (vX.Y.Z)" nada más arrancar, así que `pkill -f standalone/apps/web/server.js` NO lo
# encuentra. Consecuencia real: un server de una ejecución anterior seguía ocupando el puerto, el nuevo
# no llegaba a levantar y los curl hablaban con el VIEJO (sin las env de esta ejecución) → toda la suite
# fallaba en cascada con 307/308/401 y parecía una regresión de la app.
kill_port() { lsof -tiTCP:"$1" -sTCP:LISTEN 2>/dev/null | xargs -r kill -9 2>/dev/null; }
kill_port $PORT; sleep 1
# ALLOW_OPEN_REGISTRATION: el alta es BOOTSTRAP-ONLY (solo el primer usuario; seguridad, ver `lib/auth.ts`).
# Contra una BD de dev que ya tiene usuarios, el `sign-up` de abajo devolvía 403, el script se quedaba sin
# sesión y TODOS los journeys fallaban en cascada con 307/308/401 — parecía una regresión de la app y era el
# propio script. Es la vía de escape que el código ya documenta, y aquí es un servidor efímero de pruebas.
DATABASE_URL="$DB" BETTER_AUTH_SECRET='e2e-secret-0123456789abcdef0123456789' BETTER_AUTH_URL="http://127.0.0.1:$PORT" \
  ALLOW_OPEN_REGISTRATION=true \
  HOSTNAME=0.0.0.0 PORT=$PORT node "$DIR/apps/web/.next/standalone/apps/web/server.js" > /tmp/ct-journeys.log 2>&1 &
SRV=$!
for i in $(seq 1 20); do curl -sf -o /dev/null "http://127.0.0.1:$PORT/api/health" && break; sleep 1; done
B="http://127.0.0.1:$PORT"
JAR=/tmp/ct-journeys.txt; rm -f $JAR
EMAIL="journeys-$(date +%s)@example.com"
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
psql_t "insert into organizations (id,name,slug,status,created_at,updated_at) values ('$ORGID','J Org','j-$(date +%s)','ACTIVE',now(),now());" >/dev/null
psql_t "insert into organization_members (organization_id,user_id,role,created_at,updated_at) values ('$ORGID','$USERID','OWNER',now(),now());" >/dev/null
echo "provisioned user=$USERID org=$ORGID"

echo "J1: login → Home"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' "$B/")" "200" "GET / (Home) autenticado"
check "$(curl -s -b $JAR "$B/api/v1/context/home" | grep -oE '"snapshot"' | head -1)" '"snapshot"' "context/home devuelve snapshot"

echo "J2: Client → Project → Task → completar"
CLI=$(curl -s -b $JAR -X POST "$B/api/v1/clients" -H 'Content-Type: application/json' -d '{"name":"Cliente J"}'); CLIID=$(echo "$CLI" | uuid)
check "$([ -n "$CLIID" ] && echo ok)" "ok" "cliente creado"
PRJ=$(curl -s -b $JAR -X POST "$B/api/v1/projects" -H 'Content-Type: application/json' -d "{\"name\":\"Proyecto J\",\"clientId\":\"$CLIID\"}"); PRJID=$(echo "$PRJ" | uuid)
TASK=$(curl -s -b $JAR -X POST "$B/api/v1/projects/$PRJID/tasks" -H 'Content-Type: application/json' -d '{"title":"Tarea J"}'); TASKID=$(echo "$TASK" | uuid)
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/tasks/$TASKID/status" -H 'Content-Type: application/json' -d '{"status":"DONE"}'
check "$(curl -s -b $JAR "$B/api/v1/projects" | grep -oE '"progress":[0-9]+' | head -1)" '"progress":100' "progreso derivado = 100 tras completar"

echo "J3: Capture → Review → Approve (knowledge)"
CAP=$(curl -s -b $JAR -X POST "$B/api/v1/knowledge-inbox" -H 'Content-Type: application/json' -d '{"rawContent":"idea J","sourceType":"MANUAL"}'); CAPID=$(echo "$CAP" | uuid)
ITEM=$(curl -s -b $JAR -X POST "$B/api/v1/knowledge-inbox/$CAPID/promote" -H 'Content-Type: application/json' -d '{"title":"Item J","knowledgeType":"NOTE"}'); ITEMID=$(echo "$ITEM" | uuid)
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/knowledge-items/$ITEMID/status" -H 'Content-Type: application/json' -d '{"status":"REVIEW"}'
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X PATCH "$B/api/v1/knowledge-items/$ITEMID/status" -H 'Content-Type: application/json' -d '{"status":"APPROVED"}')" "200" "knowledge item DRAFT→REVIEW→APPROVED"

echo "J4: Decision Draft → Review → Approved"
DEC=$(curl -s -b $JAR -X POST "$B/api/v1/decisions" -H 'Content-Type: application/json' -d '{"title":"Decisión J","decision":"Hacer X"}'); DECID=$(echo "$DEC" | uuid)
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/decisions/$DECID/status" -H 'Content-Type: application/json' -d '{"status":"REVIEW"}'
check "$(curl -s -b $JAR -X PATCH "$B/api/v1/decisions/$DECID/status" -H 'Content-Type: application/json' -d '{"status":"APPROVED"}' | grep -oE '"status":"APPROVED"')" '"status":"APPROVED"' "decisión aprobada"

echo "J5: Portfolio Item → Link Project"
PF=$(curl -s -b $JAR -X POST "$B/api/v1/portfolio-items" -H 'Content-Type: application/json' -d "{\"name\":\"Caso J\",\"type\":\"CaseStudy\",\"projectId\":\"$PRJID\"}")
check "$(echo "$PF" | grep -oE "\"projectId\":\"$PRJID\"")" "\"projectId\":\"$PRJID\"" "portfolio item enlazado al proyecto"

echo "J6: Detalle + edición inline (GET/PATCH por id)"
# Decision: editar context + rationale y verificar persistencia
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/decisions/$DECID" -H 'Content-Type: application/json' -d '{"context":"Surgió al planear","rationale":"Menor coste"}'
check "$(curl -s -b $JAR "$B/api/v1/decisions/$DECID" | grep -oE '"rationale":"Menor coste"')" '"rationale":"Menor coste"' "decisión: PATCH context/rationale persiste"
# Task: editar descripción + dueDate
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/tasks/$TASKID" -H 'Content-Type: application/json' -d '{"description":"detalle tarea","dueDate":"2026-12-31"}'
check "$(curl -s -b $JAR "$B/api/v1/tasks/$TASKID" | grep -oE '"description":"detalle tarea"')" '"description":"detalle tarea"' "tarea: PATCH descripción persiste"
# Contact: crear, abrir detalle, editar
CT=$(curl -s -b $JAR -X POST "$B/api/v1/contacts" -H 'Content-Type: application/json' -d "{\"firstName\":\"Ana\",\"clientId\":\"$CLIID\"}"); CTID=$(echo "$CT" | uuid)
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/contacts/$CTID" -H 'Content-Type: application/json' -d '{"jobTitle":"CTO","email":"ana@example.com"}'
check "$(curl -s -b $JAR "$B/api/v1/contacts/$CTID" | grep -oE '"jobTitle":"CTO"')" '"jobTitle":"CTO"' "contacto: PATCH jobTitle persiste"
# Capability: crear y editar madurez
CAPB=$(curl -s -b $JAR -X POST "$B/api/v1/capabilities" -H 'Content-Type: application/json' -d '{"name":"Cap J"}'); CAPBID=$(echo "$CAPB" | uuid)
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/capabilities/$CAPBID" -H 'Content-Type: application/json' -d '{"maturity":"ADVANCED","description":"desc cap"}'
check "$(curl -s -b $JAR "$B/api/v1/capabilities/$CAPBID" | grep -oE '"maturity":"ADVANCED"')" '"maturity":"ADVANCED"' "capability: PATCH maturity persiste"
# Aislamiento cross-org: GET con id inexistente → 404
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' "$B/api/v1/contacts/00000000-0000-0000-0000-000000000000")" "404" "detalle de id inexistente → 404"

echo "J7: Fuente de verdad visible (SourceBadge + identidad externa)"
# Las páginas con SourceBadge renderizan (200) para el usuario autenticado.
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' "$B/crm/clients")" "200" "GET /crm/clients (columna Fuente)"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' "$B/crm/clients/$CLIID")" "200" "GET detalle de cliente (Fuente + Open in CRM)"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' "$B/portfolio")" "200" "GET /portfolio (columna Fuente)"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' "$B/knowledge/library")" "200" "GET /knowledge/library (columna Fuente)"
# Cliente nativo (sin identidad externa) → el detalle indica que es nativo de Control Tower.
check "$(curl -s -b $JAR "$B/crm/clients/$CLIID" | grep -c 'nativo de Control Tower')" "1" "cliente sin identidad externa → 'nativo de Control Tower'"

echo "J8: Settings (organización editable + perfil)"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' "$B/settings")" "200" "GET /settings (página)"
check "$(curl -s -b $JAR "$B/api/v1/organization" | grep -oE '"slug":"j-[0-9]+"' | head -1 | grep -oE 'j-[0-9]+')" "$(psql_t "select slug from organizations where id='$ORGID';")" "GET organización (slug coincide)"
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/organization" -H 'Content-Type: application/json' -d '{"name":"J Org 2","timezone":"Europe/Madrid","defaultCurrency":"EUR"}'
check "$(curl -s -b $JAR "$B/api/v1/organization" | grep -oE '"timezone":"Europe/Madrid"')" '"timezone":"Europe/Madrid"' "PATCH organización: timezone persiste en settings"
check "$(psql_t "select name from organizations where id='$ORGID';")" "J Org 2" "PATCH organización: nombre persiste en DB"

echo "J9: Tareas (vencidas/hoy, reprogramar) + retención de completadas"
# Tarea vencida (2020) en el proyecto de J2.
OVER=$(curl -s -b $JAR -X POST "$B/api/v1/projects/$PRJID/tasks" -H 'Content-Type: application/json' -d '{"title":"Tarea vencida J","dueDate":"2020-01-01"}'); OVERID=$(echo "$OVER" | uuid)
check "$([ -n "$OVERID" ] && echo ok)" "ok" "tarea vencida creada"
# Home LISTA las vencidas (con acciones) y ya NO las duplica como aviso de «Requiere atención» (owner 2026-09-27).
HOME=$(curl -s -b $JAR "$B/api/v1/context/home")
check "$(echo "$HOME" | grep -c 'Tarea vencida J')" "1" "Home: la vencida sale en su lista"
check "$(echo "$HOME" | grep -oE '"kind":"tasks_overdue"' | head -1)" "" "Home: y no se repite como aviso"
# Vista global de tareas renderiza y muestra el bucket "Vencidas".
check "$(curl -s -b $JAR "$B/tasks" | grep -c 'Vencidas')" "1" "GET /tasks muestra bucket Vencidas"
# Reprogramar la fecha de la vencida (reasignar fecha nueva).
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/tasks/$OVERID" -H 'Content-Type: application/json' -d '{"dueDate":"2027-01-01"}'
check "$(curl -s -b $JAR "$B/api/v1/tasks/$OVERID" | grep -oE '"dueDate":"2027-01-01"')" '"dueDate":"2027-01-01"' "reprogramar tarea vencida persiste"
# Retención: política 30 días + tarea DONE antigua (TASKID de J2, ya completada) → purga.
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/organization" -H 'Content-Type: application/json' -d '{"completedTaskRetentionDays":30}'
psql_t "update tasks set completed_at = now() - interval '60 days' where id='$TASKID';" >/dev/null
PURGE=$(curl -s -b $JAR -X POST "$B/api/v1/maintenance/purge-completed-tasks" -H 'Content-Type: application/json' -d '{}')
check "$(echo "$PURGE" | grep -oE '"deleted":1')" '"deleted":1' "purga: borra 1 tarea completada antigua"
check "$(psql_t "select count(*) from tasks where id='$TASKID';")" "0" "tarea completada eliminada de la tabla"
check "$(psql_t "select count(*) from audit_logs where organization_id='$ORGID' and entity_type='task' and action='DELETE';")" "1" "el borrado queda registrado en el audit log"

echo "J10: Business cross-refs (Área↔Goal) + Client→Projects inverso"
AR1=$(curl -s -b $JAR -X POST "$B/api/v1/strategic-areas" -H 'Content-Type: application/json' -d '{"name":"Área J"}'); AR1ID=$(echo "$AR1" | uuid)
AR2=$(curl -s -b $JAR -X POST "$B/api/v1/strategic-areas" -H 'Content-Type: application/json' -d '{"name":"Área J2"}'); AR2ID=$(echo "$AR2" | uuid)
GOAL=$(curl -s -b $JAR -X POST "$B/api/v1/goals" -H 'Content-Type: application/json' -d "{\"name\":\"Objetivo J\",\"strategicAreaId\":\"$AR1ID\"}"); GOALID=$(echo "$GOAL" | uuid)
check "$(curl -s -b $JAR "$B/api/v1/goals/$GOALID" | grep -oE "\"strategicAreaId\":\"$AR1ID\"")" "\"strategicAreaId\":\"$AR1ID\"" "goal creado con área (selector nombre→id)"
# Reasignar el goal a otra área desde el detalle (edición de relación por nombre).
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/goals/$GOALID" -H 'Content-Type: application/json' -d "{\"strategicAreaId\":\"$AR2ID\"}"
check "$(curl -s -b $JAR "$B/api/v1/goals/$GOALID" | grep -oE "\"strategicAreaId\":\"$AR2ID\"")" "\"strategicAreaId\":\"$AR2ID\"" "reasignar área del goal persiste"
# El detalle del área lista sus goals.
check "$(curl -s -b $JAR "$B/business/strategic-areas/$AR2ID" | grep -c 'Objetivo J')" "1" "detalle de Área lista su Goal"
# Cross-org: área de otra org → 404 (aislamiento).
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X PATCH "$B/api/v1/goals/$GOALID" -H 'Content-Type: application/json' -d '{"strategicAreaId":"00000000-0000-0000-0000-000000000000"}')" "404" "área inexistente → 404"
# Client → Projects inverso: el proyecto de J2 (cliente CLIID) aparece en la pestaña del cliente.
check "$(curl -s -b $JAR "$B/crm/clients/$CLIID" | grep -oE 'Colaboraciones \([0-9]+\)' | head -1)" "Colaboraciones (1)" "detalle de cliente cuenta sus colaboraciones (ADR-011)"

echo "J11: Documents (lista solo-lectura + detalle → origen)"
DOC=$(curl -s -b $JAR -X POST "$B/api/v1/documents" -H 'Content-Type: application/json' -d '{"name":"Contrato J","externalProvider":"GDRIVE","externalUrl":"https://drive.google.com/file/xyz","status":"ACTIVE"}'); DOCID=$(echo "$DOC" | uuid)
check "$([ -n "$DOCID" ] && echo ok)" "ok" "documento (referencia) creado"
check "$(curl -s -b $JAR "$B/knowledge/documents" | grep -c 'Contrato J')" "1" "lista de Documents muestra el documento"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' "$B/knowledge/documents/$DOCID")" "200" "detalle de Document 200"
check "$(curl -s -b $JAR "$B/knowledge/documents/$DOCID" | grep -c 'Abrir en el origen')" "1" "detalle redirige al origen (Drive)"

echo "J12: Subtareas (CT, dentro de una tarea; fuera de la vista global)"
PT=$(curl -s -b $JAR -X POST "$B/api/v1/projects/$PRJID/tasks" -H 'Content-Type: application/json' -d '{"title":"Tarea con pasos"}'); PTID=$(echo "$PT" | uuid)
ST=$(curl -s -b $JAR -X POST "$B/api/v1/tasks/$PTID/subtasks" -H 'Content-Type: application/json' -d '{"title":"Paso uno"}'); STID=$(echo "$ST" | uuid)
check "$([ -n "$STID" ] && echo ok)" "ok" "subtarea creada"
check "$(curl -s -b $JAR "$B/api/v1/tasks/$STID" | grep -oE "\"parentTaskId\":\"$PTID\"")" "\"parentTaskId\":\"$PTID\"" "subtarea enlazada al padre"
check "$(curl -s -b $JAR "$B/tasks/$PTID" | grep -c 'Paso uno')" "1" "detalle del padre lista la subtarea"
check "$(curl -s -b $JAR "$B/tasks" | grep -c 'Paso uno')" "0" "vista global /tasks excluye subtareas"

echo "J13: Canales de captura del Inbox (webhook con token)"
CH=$(curl -s -b $JAR -X POST "$B/api/v1/inbox-channels" -H 'Content-Type: application/json' -d '{"name":"n8n test"}')
CHID=$(echo "$CH" | uuid); TOKEN=$(echo "$CH" | grep -oE '"token":"[^"]+"' | sed 's/"token":"//; s/"$//')
check "$([ -n "$CHID" ] && [ -n "$TOKEN" ] && echo ok)" "ok" "canal creado con token"
check "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/inbox/webhook/$CHID" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"content":"nota desde n8n"}')" "201" "webhook con token válido captura (201)"
check "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/inbox/webhook/$CHID" -H "Authorization: Bearer malo" -H 'Content-Type: application/json' -d '{"content":"x"}')" "401" "webhook con token inválido → 401"
check "$(curl -s -b $JAR "$B/knowledge/inbox" | grep -c 'nota desde n8n')" "1" "la nota capturada aparece en el Inbox"
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/inbox-channels/$CHID" -H 'Content-Type: application/json' -d '{"status":"DISABLED"}'
check "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/inbox/webhook/$CHID" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"content":"y"}')" "401" "canal desactivado → webhook 401"

echo "J14: Activos por cliente/proyecto (E-5, cliente derivado del proyecto)"
RC=$(curl -s -b $JAR -X POST "$B/api/v1/resources" -H 'Content-Type: application/json' -d "{\"name\":\"Cuenta Google\",\"type\":\"ACCESS\",\"clientId\":\"$CLIID\",\"credentialLocation\":\"1Password\"}"); RCID=$(echo "$RC" | uuid)
check "$([ -n "$RCID" ] && echo ok)" "ok" "activo personal del cliente creado"
RP=$(curl -s -b $JAR -X POST "$B/api/v1/resources" -H 'Content-Type: application/json' -d "{\"name\":\"App en Vercel\",\"type\":\"HOSTED_APP\",\"projectId\":\"$PRJID\",\"hosting\":\"THIRD_PARTY\"}"); RPID=$(echo "$RP" | uuid)
check "$(curl -s -b $JAR "$B/api/v1/resources/$RPID" | grep -oE "\"clientId\":\"$CLIID\"")" "\"clientId\":\"$CLIID\"" "activo de proyecto denormaliza el cliente"
check "$(curl -s -b $JAR "$B/crm/clients/$CLIID" | grep -oE 'Activos \([0-9]+\)' | head -1)" "Activos (2)" "cliente: 2 activos (personal + del proyecto)"
check "$(curl -s -b $JAR "$B/projects/$PRJID" | grep -oE 'Recursos \([0-9]+\)' | head -1)" "Recursos (1)" "proyecto: 1 recurso"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/resources" -H 'Content-Type: application/json' -d '{"name":"x","type":"OTHER"}')" "400" "activo sin cliente ni proyecto → 400"

echo "J15: Learning Path + sector de conocimiento"
LRN=$(curl -s -b $JAR -X POST "$B/api/v1/learning" -H 'Content-Type: application/json' -d '{"title":"Curso de Agentes","kind":"Curso","sector":"IA","url":"https://example.com/curso","progress":10}'); LRNID=$(echo "$LRN" | uuid)
check "$([ -n "$LRNID" ] && echo ok)" "ok" "learning item creado"
check "$(curl -s -b $JAR "$B/api/v1/learning/$LRNID" | grep -oE '"sector":"IA"')" '"sector":"IA"' "learning item guarda el sector"
curl -s -b $JAR -o /dev/null -X PATCH "$B/api/v1/learning/$LRNID" -H 'Content-Type: application/json' -d '{"status":"IN_PROGRESS","progress":50}'
check "$(curl -s -b $JAR "$B/api/v1/learning/$LRNID" | grep -oE '"progress":50')" '"progress":50' "learning item: PATCH progreso persiste"
check "$(curl -s -b $JAR "$B/knowledge/learning" | grep -oE 'Curso de Agentes' | head -1)" "Curso de Agentes" "learning aparece en la vista /knowledge/learning"
# Sector en la Knowledge Library (vía promote con sector)
SCAP=$(curl -s -b $JAR -X POST "$B/api/v1/knowledge-inbox" -H 'Content-Type: application/json' -d '{"rawContent":"nota IA","sourceType":"MANUAL"}'); SCAPID=$(echo "$SCAP" | uuid)
SITEM=$(curl -s -b $JAR -X POST "$B/api/v1/knowledge-inbox/$SCAPID/promote" -H 'Content-Type: application/json' -d '{"title":"Nota con sector","knowledgeType":"NOTE","sector":"IA"}'); SITEMID=$(echo "$SITEM" | uuid)
check "$(curl -s -b $JAR "$B/api/v1/knowledge-items/$SITEMID" | grep -oE '"sector":"IA"')" '"sector":"IA"' "knowledge item promovido guarda el sector"

echo "J16: Notas por registro (E-15) y orden manual de filas (E-12)"
# Ojo con el entrecomillado: dentro de `check "$(curl … )"` el payload va en COMILLAS SIMPLES, concatenando las
# variables. Con `-d "{\"a\":\"$X\"}"` las comillas escapadas las consume el `"$( )"` de fuera, el payload queda
# desbalanceado y curl acaba tomando los `{}`/`[]` como URLs con glob: hace VARIAS peticiones y `%{http_code}`
# imprime varios códigos. Pasó al escribir este journey.
N1=$(curl -s -b $JAR -X POST "$B/api/v1/notes" -H 'Content-Type: application/json' -d '{"entityType":"client","entityId":"'"$CLIID"'","body":"Hablado: entrega a marzo"}'); N1ID=$(echo "$N1" | uuid)
check "$([ -n "$N1ID" ] && echo ok)" "ok" "nota creada"
check "$(curl -s -b $JAR "$B/api/v1/notes?entity=client&id=$CLIID" | grep -c 'entrega a marzo')" "1" "la nota se lee del registro"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/notes" -H 'Content-Type: application/json' -d '{"entityType":"client","entityId":"'"$CLIID"'","body":"   "}')" "400" "nota vacía rechazada"
# `integration` no está en NOTE_TARGETS: una nota ahí no se vería desde ninguna pantalla.
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/notes" -H 'Content-Type: application/json' -d '{"entityType":"integration","entityId":"'"$CLIID"'","body":"x"}')" "400" "entidad que no admite notas rechazada"
check "$(curl -s -b $JAR -X PATCH "$B/api/v1/notes/$N1ID" -H 'Content-Type: application/json' -d '{"body":"Corregido: abril"}' | grep -c 'abril')" "1" "nota editada"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X DELETE "$B/api/v1/notes/$N1ID")" "200" "nota borrada"

# Orden manual: la subtarea del J12 + una segunda, y se invierte el orden por HTTP.
ST2=$(curl -s -b $JAR -X POST "$B/api/v1/tasks/$PTID/subtasks" -H 'Content-Type: application/json' -d '{"title":"Paso dos"}'); ST2ID=$(echo "$ST2" | uuid)
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/reorder" -H 'Content-Type: application/json' -d '{"entityType":"subtask","ids":["'"$ST2ID"'","'"$STID"'"]}')" "200" "reorden de subtareas aceptado"
check "$(psql_t "select sort_order from tasks where id='$ST2ID';")" "1" "la subtarea movida queda primera"
check "$(psql_t "select sort_order from tasks where id='$STID';")" "2" "la otra subtarea queda segunda"
# `client` no es reordenable: la allowlist es lo que evita renumerar una tabla cualquiera.
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/reorder" -H 'Content-Type: application/json' -d '{"entityType":"client","ids":["'"$CLIID"'","'"$CLIID"'"]}')" "400" "entidad no reordenable rechazada"

echo "J17: Archivado (cascada, CRM gobernado por el origen y borrado definitivo)"
# Un proyecto propio para no tocar el del resto de journeys.
APRJ=$(curl -s -b $JAR -X POST "$B/api/v1/projects" -H 'Content-Type: application/json' -d '{"name":"Proyecto a archivar"}'); APRJID=$(echo "$APRJ" | uuid)
ATSK=$(curl -s -b $JAR -X POST "$B/api/v1/projects/$APRJID/tasks" -H 'Content-Type: application/json' -d '{"title":"Tarea que va con el proyecto"}'); ATSKID=$(echo "$ATSK" | uuid)
ADEL=$(curl -s -b $JAR -X POST "$B/api/v1/projects/$APRJID/deliverables" -H 'Content-Type: application/json' -d '{"name":"Entregable"}'); ADELID=$(echo "$ADEL" | uuid)
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/archive" -H 'Content-Type: application/json' -d '{"entityType":"project","ids":["'"$APRJID"'"]}')" "200" "proyecto archivado"
check "$(psql_t "select archived_at is not null from tasks where id='$ATSKID';")" "t" "la tarea se archiva CON el proyecto"
check "$(psql_t "select archived_at is not null from deliverables where id='$ADELID';")" "t" "el entregable se archiva CON el proyecto"
check "$(curl -s -b $JAR "$B/api/v1/projects" | grep -c 'Proyecto a archivar')" "0" "el archivado desaparece de su lista"
# El CRM lo gobierna Twenty: archivar o restaurar un cliente desde CT se rechaza (409 CONFLICT).
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/archive" -H 'Content-Type: application/json' -d '{"entityType":"client","ids":["'"$CLIID"'"]}')" "409" "archivar un cliente se rechaza (lo gobierna el CRM)"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/restore" -H 'Content-Type: application/json' -d '{"entityType":"contact","ids":["'"$CTID"'"]}')" "409" "restaurar un contacto se rechaza"
# Restaurar el proyecto devuelve a los hijos que fueron con él.
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/restore" -H 'Content-Type: application/json' -d '{"entityType":"project","ids":["'"$APRJID"'"]}')" "200" "proyecto restaurado"
check "$(psql_t "select archived_at is null from tasks where id='$ATSKID';")" "t" "la tarea vuelve con él"
# Borrado definitivo: sólo sobre lo archivado, y no se puede usar para borrar algo vivo.
check "$(curl -s -b $JAR "$B/api/v1/purge" -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{"entityType":"project","ids":["'"$APRJID"'"]}' | head -1)" "200" "purga aceptada"
check "$(psql_t "select count(*) from projects where id='$APRJID';")" "1" "un proyecto VIVO no se borra con la purga"
curl -s -b $JAR -o /dev/null -X POST "$B/api/v1/archive" -H 'Content-Type: application/json' -d '{"entityType":"project","ids":["'"$APRJID"'"]}'
# 3 borrados: el proyecto + su tarea + su entregable (la purga a mano arrastra a los hijos archivados, igual que el
# archivado los arrastró; sin eso su FK bloqueaba al padre y el borrado no llegaba a ocurrir nunca).
check "$(curl -s -b $JAR -X POST "$B/api/v1/purge" -H 'Content-Type: application/json' -d '{"entityType":"project","ids":["'"$APRJID"'"]}' | grep -c '"deleted":3')" "1" "archivado + purga = borrado definitivo (con sus hijos)"
check "$(psql_t "select count(*) from projects where id='$APRJID';")" "0" "el proyecto ya no existe"
check "$(psql_t "select count(*) from tasks where id='$ATSKID';")" "0" "sus hijos se van con él"

echo "J18: Bloc de notas rápidas (destino final o descarte)"
QN1=$(curl -s -b $JAR -X POST "$B/api/v1/quick-notes" -H 'Content-Type: application/json' -d '{"body":"Llamar al banco\nPreguntar por la comisión"}'); QN1ID=$(echo "$QN1" | uuid)
check "$([ -n "$QN1ID" ] && echo ok)" "ok" "nota anotada"
check "$(curl -s -b $JAR "$B/api/v1/quick-notes" | grep -c 'Llamar al banco')" "1" "la nota se lee del bloc"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/quick-notes" -H 'Content-Type: application/json' -d '{"body":"   "}')" "400" "nota vacía rechazada"
# Destino final: se crea la tarea PERSONAL con el título y el cuerpo, y la nota se va del bloc.
FILED=$(curl -s -b $JAR -X POST "$B/api/v1/quick-notes/$QN1ID/file" -H 'Content-Type: application/json' -d '{"destination":"task"}')
check "$(echo "$FILED" | grep -c '"destination":"task"')" "1" "nota convertida en tarea"
# `uuid()` busca `"id":"…"`, y esta respuesta devuelve `entityId` (a dónde fue la nota): se extrae por su nombre.
QNTASK=$(echo "$FILED" | grep -oE '"entityId":"[0-9a-f-]{36}"' | grep -oE '[0-9a-f-]{36}')
check "$(psql_t "select personal from tasks where id='$QNTASK';")" "t" "la tarea creada es personal"
check "$(psql_t "select title from tasks where id='$QNTASK';")" "Llamar al banco" "el título es la primera línea"
check "$(psql_t "select count(*) from quick_notes where id='$QN1ID';")" "0" "la nota sale del bloc"
# Un destino que no existe se rechaza y la nota se queda donde está.
QN2=$(curl -s -b $JAR -X POST "$B/api/v1/quick-notes" -H 'Content-Type: application/json' -d '{"body":"Sigue aquí"}'); QN2ID=$(echo "$QN2" | uuid)
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/quick-notes/$QN2ID/file" -H 'Content-Type: application/json' -d '{"destination":"payment"}')" "400" "destino inventado rechazado"
check "$(psql_t "select count(*) from quick_notes where id='$QN2ID';")" "1" "y la nota no se pierde"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X DELETE "$B/api/v1/quick-notes/$QN2ID")" "200" "nota descartada"
check "$(psql_t "select count(*) from quick_notes where id='$QN2ID';")" "0" "descartar la borra"

echo "J19: Contratos desde la ficha del cliente (M48, ADR-011)"
CTR=$(curl -s -b $JAR -X POST "$B/api/v1/contracts" -H 'Content-Type: application/json' -d "{\"clientId\":\"$CLIID\",\"title\":\"Marco J\",\"amount\":1200,\"hours\":20}"); CTRID=$(echo "$CTR" | uuid)
check "$(echo "$CTR" | grep -c '"status":"DRAFT"')" "1" "contrato creado en borrador"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X PATCH "$B/api/v1/contracts/$CTRID/status" -H 'Content-Type: application/json' -d '{"status":"ACTIVE"}')" "200" "contrato en vigor"
CP=$(curl -s -b $JAR -X POST "$B/api/v1/projects" -H 'Content-Type: application/json' -d "{\"name\":\"Curso J\",\"contractId\":\"$CTRID\",\"objectives\":\"Aprender IA\"}"); CPID=$(echo "$CP" | uuid)
check "$(psql_t "select client_id from projects where id='$CPID';")" "$CLIID" "la colaboración hereda el cliente del contrato"
OTHER=$(curl -s -b $JAR -X POST "$B/api/v1/clients" -H 'Content-Type: application/json' -d '{"name":"Otro J"}'); OTHERID=$(echo "$OTHER" | uuid)
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X PATCH "$B/api/v1/projects/$CPID" -H 'Content-Type: application/json' -d "{\"clientId\":\"$OTHERID\"}")" "400" "contrato de otro cliente rechazado"
check "$(curl -s -b $JAR "$B/crm/clients/$CLIID" | grep -oE 'Contratos \([0-9]+\)' | head -1)" "Contratos (1)" "la ficha del cliente cuenta sus contratos"
# Al menos dos: resumen («en vigor») y pestaña. El HTML lleva además la carga RSC, así que el número exacto no sirve.
check "$([ "$(curl -s -b $JAR "$B/crm/clients/$CLIID" | grep -o 'Marco J' | wc -l)" -ge 2 ] && echo si)" "si" "el contrato sale en el resumen y en su pestaña"
check "$(curl -s -b $JAR "$B/projects/$CPID" | grep -c 'Aprender IA')" "1" "la ficha de la colaboración enseña sus objetivos"

echo "J20: MariFer — facturas, cobros, reserva y calendario fiscal (M49, ADR-011)"
INV=$(curl -s -b $JAR -X POST "$B/api/v1/invoices" -H 'Content-Type: application/json' -d "{\"number\":\"J-1\",\"issueDate\":\"2027-03-01\",\"clientId\":\"$CLIID\",\"taxableAmount\":1000,\"stampDuty\":2,\"dueDate\":\"2027-03-31\"}"); INVID=$(echo "$INV" | uuid)
check "$(echo "$INV" | grep -c '"total":"1002.00"')" "1" "factura con bollo: total = base + bollo"
# El cuerpo va en una variable: un JSON con comas DENTRO de `check "$(…)"` lo trocea la expansión de llaves de bash.
BODY="{\"concept\":\"Cobro J\",\"direction\":\"IN\",\"amount\":400,\"invoiceId\":\"$INVID\",\"status\":\"PAID\"}"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/payments" -H 'Content-Type: application/json' -d "$BODY")" "201" "cobro parcial enlazado a la factura"
check "$(curl -s -b $JAR "$B/api/v1/invoices?clientId=$CLIID" | grep -c '"paymentState":"PARTIALLY_PAID"')" "1" "la factura queda cobrada en parte"
BODY="{\"concept\":\"Cobro J2\",\"direction\":\"IN\",\"amount\":700,\"invoiceId\":\"$INVID\"}"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/payments" -H 'Content-Type: application/json' -d "$BODY")" "400" "lo cobrado no puede superar el total"
BODY="{\"number\":\"J-1\",\"issueDate\":\"2027-05-01\",\"clientId\":\"$CLIID\",\"taxableAmount\":1}"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/invoices" -H 'Content-Type: application/json' -d "$BODY")" "409" "número de factura repetido en el año → 409"
check "$(curl -s -b $JAR -X POST "$B/api/v1/fiscal-obligations/generate" -H 'Content-Type: application/json' -d '{"year":2027}' | grep -c '"created":9')" "1" "calendario fiscal 2027 generado"
check "$(curl -s -b $JAR -X POST "$B/api/v1/fiscal-obligations/generate" -H 'Content-Type: application/json' -d '{"year":2027}' | grep -c '"created":0')" "1" "generarlo otra vez no duplica"
MF=$(curl -s -b $JAR "$B/marifer?year=2027")
check "$(echo "$MF" | grep -c 'Reserva para impuestos (30%)')" "1" "MariFer enseña la reserva del 30 %"
check "$([ "$(echo "$MF" | grep -o 'J-1' | wc -l)" -ge 1 ] && echo si)" "si" "MariFer lista la factura pendiente de cobro"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code} %{redirect_url}' "$B/payments" | grep -c 'marifer?tab=movimientos')" "1" "/payments redirige a MariFer"
check "$(curl -s -b $JAR "$B/crm/clients/$CLIID" | grep -oE 'Facturación \([0-9]+\)' | head -1)" "Facturación (1)" "la ficha del cliente cuenta sus facturas"

HOME=$(curl -s -b $JAR "$B/")
check "$(echo "$HOME" | grep -c 'Próximos 30 días')" "1" "Inicio: agenda de los próximos 30 días (Fase 4)"
check "$([ "$(echo "$HOME" | grep -o 'Colaboraciones activas' | wc -l)" -ge 1 ] && echo si)" "si" "Inicio: bloque de colaboraciones activas"

echo "J21: Calendario (Fase 5, ADR-011)"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' "$B/calendar")" "200" "vista mensual"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' "$B/calendar?view=week&date=2027-02-28")" "200" "vista semanal en una fecha concreta"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' "$B/calendar?date=no-es-fecha")" "200" "fecha inválida en la URL → hoy, sin romper"
# La factura J-1 (J20) vence el 31/03/2027: tiene que salir en marzo como cobro.
check "$([ "$(curl -s -b $JAR "$B/calendar?date=2027-03-15" | grep -o 'Factura J-1' | wc -l)" -ge 1 ] && echo si)" "si" "el cobro de una factura sale en su día"

echo "Hardening:"
check "$(curl -s -b $JAR -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/clients" -H 'Origin: http://evil.example' -H 'Content-Type: application/json' -d '{"name":"x"}')" "403" "CSRF: Origin ajeno rechazado (403)"
check "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$B/api/v1/clients" -H 'Content-Type: application/json' -d '{"name":"x"}')" "401" "sin sesión → 401"
check "$(curl -s -D - -o /dev/null "$B/" | grep -qi 'x-content-type-options: nosniff' && echo present)" "present" "cabecera de seguridad presente"

# --- cleanup ---
# La limpieza vive en `cleanup()`, registrada con `trap` más arriba: aquí sólo se cierra el informe.
echo "-----"
if [ "$FAIL" = "0" ]; then echo "TODOS LOS JOURNEYS OK ✅"; else echo "HAY FALLOS ❌"; exit 1; fi
