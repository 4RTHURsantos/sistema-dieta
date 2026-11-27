#!/usr/bin/env bash
# Publica a API do agente na VPS srv1781423 (container em 127.0.0.1:13830, atrás do nginx em /api/).
# Uso (Git Bash, na raiz do projeto): bash deploy/publicar-api.sh
# Roda os testes, envia o código, reconstrói o container e confere por fora.
set -euo pipefail

SERVIDOR="root@srv1781423.hstgr.cloud"
CHAVE="$HOME/.ssh/srv1781423"
PASTA="/opt/sistema-dieta"
SSH=(ssh -i "$CHAVE" -o IdentitiesOnly=yes -o BatchMode=yes "$SERVIDOR")

cd "$(dirname "$0")/.."

dotnet test api

tar --exclude='bin' --exclude='obj' --exclude='logs' -czf - api/src src/dados deploy/api | "${SSH[@]}" "
  set -e
  mkdir -p '$PASTA/logs'
  chown 1654 '$PASTA/logs'
  rm -rf '$PASTA/api' '$PASTA/src' '$PASTA/deploy'
  tar -xzf - -C '$PASTA'
  cp '$PASTA/deploy/api/compose.yml' '$PASTA/compose.yml'
  cd '$PASTA'
  docker compose up -d --build 2>&1 | tail -5
  for tentativa in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    if curl -fsS -m 3 http://127.0.0.1:13830/health >/dev/null; then echo 'API no ar'; exit 0; fi
    sleep 2
  done
  echo 'A API não respondeu:'; docker logs --tail 30 sistema-dieta-api; exit 1
"

codigo=$(curl -s -o /dev/null -m 20 -w '%{http_code}' -X POST https://dieta.jingg.dev/api/agente/chave)
echo "https://dieta.jingg.dev/api/agente/chave sem chave respondeu $codigo (esperado 401)"
test "$codigo" = "401"
