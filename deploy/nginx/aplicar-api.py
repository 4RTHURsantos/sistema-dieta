"""Roda NA VPS (python3 - < deploy/nginx/aplicar-api.py): acrescenta o bloco /api/ ao site dieta.jingg.dev.

O arquivo vivo tem as linhas do certbot, então não é sobrescrito pelo do repositório: só o bloco entra,
antes do error_page. Faz cópia, testa a configuração e desfaz se o nginx recusar.
"""
import shutil
import subprocess
import sys
import time

SITE = "/etc/nginx/sites-available/dieta.jingg.dev"
ANCORA = "    error_page 404 /404.html;\n"
BLOCO = r"""    # Agente (API .NET no container): só o que está em /api/.
    # X-Forwarded-For é sobrescrito com o IP real: o limite de chamadas da API é por IP.
    location /api/ {
        client_max_body_size 8m;
        proxy_pass http://127.0.0.1:13830;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 180s;
        add_header Cache-Control "no-store" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
        add_header X-Robots-Tag "noindex, nofollow" always;
    }

"""

with open(SITE, encoding="utf-8") as f:
    atual = f.read()

if "location /api/" in atual:
    print("O bloco /api/ já está no site: nada a fazer.")
    sys.exit(0)
if atual.count(ANCORA) != 1:
    print("Não achei o ponto de inserção (error_page) uma única vez: nada foi alterado.")
    sys.exit(1)

copia = f"/root/dieta.jingg.dev.nginx.{time.strftime('%Y%m%d-%H%M%S')}.bak"
shutil.copy2(SITE, copia)
with open(SITE, "w", encoding="utf-8", newline="\n") as f:
    f.write(atual.replace(ANCORA, BLOCO + ANCORA))

if subprocess.run(["nginx", "-t"]).returncode != 0:
    shutil.copy2(copia, SITE)
    print("O nginx recusou a configuração: arquivo restaurado, nada foi recarregado.")
    sys.exit(1)

subprocess.run(["systemctl", "reload", "nginx"], check=True)
print("Bloco /api/ aplicado e nginx recarregado. Cópia do arquivo anterior em", copia)
