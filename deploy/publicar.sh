#!/usr/bin/env bash
# Publica o app em https://dieta.jingg.dev (VPS srv1781423).
# Uso (Git Bash, na raiz do projeto): bash deploy/publicar.sh
# Roda os testes, gera a pasta out/ e troca a pasta do site no servidor de uma vez.
set -euo pipefail

SERVIDOR="root@srv1781423.hstgr.cloud"
CHAVE="$HOME/.ssh/srv1781423"
PASTA="/var/www/dieta.jingg.dev"
SSH=(ssh -i "$CHAVE" -o IdentitiesOnly=yes -o BatchMode=yes "$SERVIDOR")

cd "$(dirname "$0")/.."

npm test
npm run lint
npm run build
test -f out/index.html

tar -C out -czf - . | "${SSH[@]}" "
  set -e
  rm -rf '$PASTA.nova'
  mkdir -p '$PASTA.nova'
  tar -xzf - -C '$PASTA.nova'
  test -f '$PASTA.nova/index.html'
  chmod -R a+rX '$PASTA.nova'
  rm -rf '$PASTA.antiga'
  if [ -d '$PASTA' ]; then mv '$PASTA' '$PASTA.antiga'; fi
  mv '$PASTA.nova' '$PASTA'
"

codigo=$(curl -s -o /dev/null -m 20 -w '%{http_code}' https://dieta.jingg.dev/)
echo "https://dieta.jingg.dev respondeu $codigo"
test "$codigo" = "200"
