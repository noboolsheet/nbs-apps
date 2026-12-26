#!/bin/bash
# Instala una clave JSON de cuenta de servicio de Google en el .env del perfil, como
# GOOGLE_SA_KEY_B64 (base64 en UNA línea). La usan Drive y Calendar, con scopes distintos.
#
# Uso:  ./scripts/install-google-sa-key.sh ~/Downloads/la-clave.json [perfil]
#       (perfil por defecto: dev)
#
# Existe porque los tres fallos de este paso son siempre los mismos y ninguno avisa claro:
#   · el base64 partido en varias líneas (un `base64` sin `tr -d '\n'`),
#   · el nombre duplicado dentro del valor, GOOGLE_SA_KEY_B64=GOOGLE_SA_KEY_B64=... (F-21),
#   · y pegar la clave de OTRA cuenta, con lo que el recurso compartido no coincide.
# Aquí se valida el JSON, se imprime el client_email para poder compararlo con el que tiene
# compartido el calendario, y la línea se escribe entera de una vez.
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
JSON=${1:?Uso: install-google-sa-key.sh <clave.json> [perfil]}
PROFILE=${2:-dev}
ENV_FILE="$DIR/.env.$PROFILE"

[ -f "$JSON" ] || { echo "❌ No existe $JSON"; exit 1; }
[ -f "$ENV_FILE" ] || { echo "❌ No existe $ENV_FILE"; exit 1; }

# Validación: que sea de verdad una clave de cuenta de servicio y no otro JSON cualquiera.
EMAIL=$(python3 - "$JSON" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
if d.get('type') != 'service_account':
    sys.exit('el JSON no es de type "service_account"')
for k in ('client_email', 'private_key'):
    if not d.get(k):
        sys.exit(f'al JSON le falta {k}')
print(d['client_email'])
PY
)
echo "🔑 Cuenta de servicio: $EMAIL"
echo "   Comprueba que es la MISMA con la que están compartidos los calendarios."

B64=$(base64 -i "$JSON" | tr -d '\n')

# Reemplaza la línea si existe (puesta o comentada) y, si no, la añade al final.
python3 - "$ENV_FILE" "$B64" <<'PY'
import re, sys
path, b64 = sys.argv[1], sys.argv[2]
line = f'GOOGLE_SA_KEY_B64={b64}'
src = open(path).read()
new, n = re.subn(r'^#?\s*GOOGLE_SA_KEY_B64=.*$', line.replace('\\', '\\\\'), src, count=1, flags=re.M)
if n == 0:
    new = src + ('' if src.endswith('\n') else '\n') + line + '\n'
open(path, 'w').write(new)
print('   línea ' + ('reemplazada' if n else 'añadida') + f' en {path}')
PY

# Comprobación de ida y vuelta: que lo escrito decodifica a la misma cuenta.
CHECK=$(grep '^GOOGLE_SA_KEY_B64=' "$ENV_FILE" | head -1 | cut -d= -f2- | base64 -d 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin)["client_email"])' 2>/dev/null || echo '')
if [ "$CHECK" = "$EMAIL" ]; then
  echo "✅ Verificado: lo escrito en $ENV_FILE decodifica a $EMAIL"
else
  echo "❌ Lo escrito NO decodifica bien (obtenido: '${CHECK:-nada}'). Revisa el fichero."; exit 1
fi

echo
echo "Siguiente:"
echo "  1) añade GCAL_CALENDAR_ID=<email/ID, varios por coma> en $ENV_FILE"
echo "  2) docker compose up -d --force-recreate --no-deps worker"
echo "  3) borra el JSON descargado:  rm '$JSON'"
