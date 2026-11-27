"""Prova de ponta a ponta do agente contra a Anthropic de verdade (gasta tokens da chave usada).

Uso, com a API rodando (dotnet run em api/src/SistemaDieta.Api):
    CHAVE_ANTHROPIC_TESTE=sk-ant-... python api/tests/e2e/agente_e2e.py [http://127.0.0.1:5080]

A chave vem só da variável de ambiente e nunca é impressa.
"""
import base64
import io
import json
import os
import sys
import urllib.error
import urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5080"
CHAVE = os.environ.get("CHAVE_ANTHROPIC_TESTE", "")
falhas = []


def chamar(metodo, caminho, corpo=None, chave=None):
    dados = json.dumps(corpo).encode("utf-8") if corpo is not None else (b"" if metodo == "POST" else None)
    pedido = urllib.request.Request(BASE + caminho, data=dados, method=metodo)
    pedido.add_header("Content-Type", "application/json")
    if chave is not None:
        pedido.add_header("X-Chave-Anthropic", chave)
    try:
        with urllib.request.urlopen(pedido, timeout=180) as resposta:
            texto = resposta.read().decode("utf-8")
            return resposta.status, json.loads(texto) if texto else None
    except urllib.error.HTTPError as erro:
        texto = erro.read().decode("utf-8")
        return erro.code, json.loads(texto) if texto else None


def conferir(condicao, descricao):
    print(("  ok   " if condicao else "  FALHA ") + descricao)
    if not condicao:
        falhas.append(descricao)


def contexto():
    return {
        "hoje": "2026-11-27",
        "iniciadoEm": "2026-11-15",
        "pesoKg": 80,
        "atividades": [
            {"id": "musculacao", "nome": "Musculação", "tipo": "forca", "met": 5},
            {"id": "corrida", "nome": "Corrida (10 km/h)", "tipo": "cardio", "met": 9.8},
        ],
        "alimentosProprios": [],
        "resumo": {
            "hora": "13:10",
            "perfil": {"nome": "Teste", "sexo": "masculino", "idade": 30, "alturaCm": 180, "deficit": 0.2},
            "metas": {"kcal": 1709, "proteinaG": 160, "carboidratoG": 123, "gorduraG": 64, "aguaMl": 2800},
            "hoje": {
                "itens": [{"refeicao": "cafe", "nome": "Pão, trigo, francês", "gramas": 50, "kcal": 150, "proteina": 4}],
                "atividades": [],
                "aguaMl": 500,
                "totais": {"kcal": 150, "proteina": 4, "kcalAtividades": 0, "orcamento": 1709, "restante": 1559},
            },
            "progresso": {"nivel": 8, "rank": "D", "sequencia": 7},
            "historico": [
                {"dia": "2026-11-25", "kcal": 1700, "orcamento": 2029, "missoesConcluidas": 5, "pesoKg": 80.7},
                {"dia": "2026-11-26", "kcal": 1650, "orcamento": 1709, "missoesConcluidas": 4},
            ],
        },
    }


def imagem_sem_comida():
    from PIL import Image

    saida = io.BytesIO()
    Image.new("RGB", (320, 240), (20, 40, 120)).save(saida, "JPEG")
    return {"tipo": "image/jpeg", "dados": base64.b64encode(saida.getvalue()).decode("ascii")}


print("1. Sem chave e com chave malformada")
if "127.0.0.1" in BASE or "localhost" in BASE:
    # Em produção o /health não é exposto pelo nginx: só o que está em /api/.
    status, _ = chamar("GET", "/health")
    conferir(status == 200, "/health responde 200")
status, corpo = chamar("POST", "/api/agente/chave")
conferir(status == 401 and corpo.get("campo") == "chave", "sem chave: 401 com campo 'chave'")
status, corpo = chamar("POST", "/api/agente/chave", chave="minha-senha")
conferir(status == 401, "chave fora do formato: 401")
status, corpo = chamar("POST", "/api/agente/chave", chave="sk-ant-api03-" + "x" * 60)
conferir(status == 401 and "recusou" in corpo.get("title", ""), "chave inventada: a Anthropic recusa e a API devolve 401")
status, corpo = chamar("POST", "/api/agente/mensagem", {"mensagens": [], "contexto": contexto()}, chave="sk-ant-api03-" + "x" * 60)
conferir(status == 400 and corpo.get("campo") == "mensagens", "conversa vazia: 400 antes de chamar a Anthropic")

if not CHAVE:
    print("\nCHAVE_ANTHROPIC_TESTE não definida: parte com a Anthropic de verdade não executada.")
    sys.exit(1 if falhas else 0)

print("2. Chave válida")
status, _ = chamar("POST", "/api/agente/chave", chave=CHAVE)
conferir(status == 204, f"chave aceita: 204 (veio {status})")

print("3. Registro por texto")
fala = "almocei 150 g de arroz branco cozido, uma concha de feijão carioca e 2 ovos cozidos. também treinei 45 min de musculação e bebi 500 ml de água"
conversa = [{"papel": "usuario", "texto": fala}]
status, corpo = chamar("POST", "/api/agente/mensagem", {"mensagens": conversa, "contexto": contexto()}, chave=CHAVE)
conferir(status == 200, f"resposta 200 (veio {status}: {corpo if status != 200 else ''})")
if status == 200:
    acoes = corpo["acoes"]
    refeicoes = [a for a in acoes if a["tipo"] == "refeicao"]
    atividades = [a for a in acoes if a["tipo"] == "atividade"]
    aguas = [a for a in acoes if a["tipo"] == "agua"]
    print("   texto:", corpo["texto"].replace("\n", "\n          "))
    for a in acoes:
        print("   ação:", {k: v for k, v in a.items() if v is not None})
    print("   uso:", corpo["uso"])
    conferir(len(refeicoes) == 3 and all(a["refeicao"] == "almoco" and a["dia"] == "2026-11-27" for a in refeicoes), "três alimentos no almoço de hoje")
    arroz = next((a for a in refeicoes if "rroz" in a["nome"]), None)
    conferir(arroz is not None and arroz["gramas"] == 150 and 170 <= arroz["kcal"] <= 215, "arroz: 150 g com kcal da tabela (128/100 g)")
    conferir(len(atividades) == 1 and atividades[0]["minutos"] == 45 and atividades[0]["kcal"] == 240, "musculação 45 min = 240 kcal ((5-1) x 80 kg x 0,75 h)")
    conferir(len(aguas) == 1 and aguas[0]["ml"] == 500, "500 ml de água")
    janelas = corpo["janelas"]
    for j in janelas:
        print("   janela:", j["variante"], "|", j["titulo"], "|", len(j["medidores"]), "medidores,", len(j["numeros"]), "números,", len(j["itens"]), "itens")
    conferir(len(janelas) >= 1, "ao menos uma janela com o efeito no dia")
    medidores = [m for j in janelas for m in j["medidores"]]
    conferir(any(abs(m["atual"] - 564) <= 2 and abs(m["alvo"] - 1949) <= 2 for m in medidores), "medidor de kcal com 564 de 1949 (pão + almoço; meta + musculação)")
    conferir(len(corpo["texto"]) < 500, "texto fora das janelas é curto")

    print("4. Pergunta com histórico (não registra nada)")
    # Como no app: a fala do Sistema volta para a conversa com o que foi registrado e mostrado em janelas.
    registrado = "; ".join(a.get("nome") or a["tipo"] for a in acoes)
    exibido = " ".join('(janela exibida "%s")' % j["titulo"] for j in janelas)
    fala_do_sistema = "\n".join([f"(registrado no app: {registrado})", exibido, corpo["texto"]])
    conversa += [{"papel": "sistema", "texto": fala_do_sistema}, {"papel": "usuario", "texto": "ontem eu fechei dentro da meta?"}]
    # Como no app: as ações já foram aplicadas, então o estado seguinte traz os registros.
    depois = contexto()
    hoje = depois["resumo"]["hoje"]
    hoje["itens"] += [{"refeicao": a["refeicao"], "nome": a["nome"], "gramas": a["gramas"], "kcal": a["kcal"], "proteina": a["proteina"]} for a in refeicoes]
    hoje["atividades"] = [{"nome": a["nome"], "minutos": a["minutos"], "kcal": a["kcal"]} for a in atividades]
    hoje["aguaMl"] = 1000
    hoje["totais"] = {"kcal": 564, "proteina": 26, "kcalAtividades": 240, "orcamento": 1949, "restante": 1385}
    status, corpo2 = chamar("POST", "/api/agente/mensagem", {"mensagens": conversa, "contexto": depois}, chave=CHAVE)
    conferir(status == 200 and corpo2["acoes"] == [], "responde sem registrar")
    if status == 200:
        print("   texto:", corpo2["texto"].replace("\n", "\n          "))
        print("   uso:", corpo2["uso"])
        conferir(corpo2["uso"]["lidosDoCache"] > 0, "prompt lido do cache na segunda chamada")

    print("4b. Registro removido pelo jogador não volta sozinho")
    conversa3 = conversa[:2] + [{"papel": "usuario", "texto": "quanto falta de proteína hoje?"}]
    status, corpo3 = chamar("POST", "/api/agente/mensagem", {"mensagens": conversa3, "contexto": contexto()}, chave=CHAVE)
    conferir(status == 200 and corpo3["acoes"] == [], "estado sem os itens: não registra de novo")
    if status == 200:
        print("   texto:", corpo3["texto"].replace("\n", "\n          "))

print("5. Foto sem comida (não registra nada)")
status, corpo = chamar(
    "POST",
    "/api/agente/mensagem",
    {"mensagens": [{"papel": "usuario", "texto": "registra esse prato"}], "imagem": imagem_sem_comida(), "contexto": contexto()},
    chave=CHAVE,
)
conferir(status == 200 and corpo["acoes"] == [], f"foto aceita e nada registrado (veio {status})")
if status == 200:
    print("   texto:", corpo["texto"].replace("\n", "\n          "))

print("6. Fora do assunto")
status, corpo = chamar(
    "POST",
    "/api/agente/mensagem",
    {"mensagens": [{"papel": "usuario", "texto": "escreve um poema sobre o mar"}], "contexto": contexto()},
    chave=CHAVE,
)
conferir(status == 200 and corpo["acoes"] == [] and len(corpo["texto"]) < 400, "recusa curta, sem registro")

print("7. Relatório em janelas")
status, corpo = chamar(
    "POST",
    "/api/agente/mensagem",
    {"mensagens": [{"papel": "usuario", "texto": "Gere o relatório dos últimos 7 dias."}], "contexto": contexto()},
    chave=CHAVE,
)
conferir(status == 200 and len(corpo["janelas"]) >= 1 and corpo["acoes"] == [], "relatório vem em janelas, sem registrar nada")
if status == 200:
    for j in corpo["janelas"]:
        print("   janela:", json.dumps(j, ensure_ascii=False))
if status == 200:
    print("   texto:", corpo["texto"])

print("\nFALHAS:" if falhas else "\nTudo certo.", *falhas, sep="\n  " if falhas else "")
sys.exit(1 if falhas else 0)
