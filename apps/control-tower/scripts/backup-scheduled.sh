#!/bin/bash
# Lanzadera de la copia PROGRAMADA por cron (servidor). A mano sigue siendo
# `./scripts/backup.sh`; esto sólo envuelve esa llamada con lo que hace falta cuando nadie
# está mirando: PATH, comprobaciones previas y un log legible.
#
# ⚠ EN EL MAC, launchd NO PUEDE EJECUTAR ESTE FICHERO. macOS protege `~/Documents` con TCC:
#   un agente de launchd no llega ni a leerlo ahí —falla con "Operation not permitted" antes
#   de arrancar bash— ni podría escribir en `backups/`. Por eso la copia diaria del Mac vive
#   fuera del repo, en `~/Library/Application Support/noboolsheet/ct-backup.sh` (autónoma: sólo
#   habla con Docker) y guarda los `.sql.gz` en `~/Library/Application Support/noboolsheet/
#   control-tower-backups/`. Agente: `com.noboolsheet.control-tower-backup`.
#   Este script sigue aquí porque en un VPS con cron no hay TCC y es el que se usará allí.
#
# Resuelve su propia ruta desde $(dirname "$0") y NO lleva ninguna escrita: los repos no
# están colocados igual en el Mac y en el servidor (ver el CLAUDE.md de `proyectos/`), y
# ésa es la trampa que más veces ha roto un script de este repo.
set -uo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$DIR" || exit 1

# launchd arranca con un PATH mínimo que NO incluye /usr/local/bin, que es donde Docker
# Desktop deja su enlace. Sin esto el agente falla con "docker: command not found" y la
# copia no se hace — en silencio, que es la peor forma de no tener backups.
export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"

ts() { date '+%Y-%m-%d %H:%M:%S'; }
DB_CONTAINER=${DB_CONTAINER:-control-tower-db-dev}
BACKUP_DIR=${BACKUP_DIR:-./backups}

# Edad de la copia más reciente. Se registra SIEMPRE, también cuando no se puede copiar:
# es lo único que convierte "no ha pasado nada" en "llevas N días sin copia".
ultima_copia() {
  local f
  f=$(ls -1t "$BACKUP_DIR"/control-tower-*.sql.gz 2>/dev/null | head -1)
  if [ -z "$f" ]; then echo "no hay ninguna copia todavía"; return; fi
  echo "la última es $(basename "$f"), de hace $(( ( $(date +%s) - $(stat -f %m "$f") ) / 86400 )) día(s)"
}

if ! docker info >/dev/null 2>&1; then
  echo "$(ts) ⚠ Docker no responde: no se puede copiar. $(ultima_copia)"
  exit 1
fi
if [ "$(docker inspect -f '{{.State.Running}}' "$DB_CONTAINER" 2>/dev/null)" != "true" ]; then
  echo "$(ts) ⚠ $DB_CONTAINER no está levantado: no se puede copiar. $(ultima_copia)"
  exit 1
fi

echo "$(ts) copia programada: inicio"
if ./scripts/backup.sh; then
  echo "$(ts) copia programada: OK"
else
  echo "$(ts) ⚠ copia programada: FALLÓ. $(ultima_copia)"
  exit 1
fi
