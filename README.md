# Sistema — Dieta

App pessoal de dieta em formato de RPG: você registra o que comeu e as atividades que fez, o app calcula as kcal do dia e transforma a rotina em missões diárias, XP, nível, rank (E a S) e atributos.

Funciona como PWA: abre no celular, pode ser instalado na tela inicial e funciona sem internet. Os registros ficam só no aparelho.

## O que tem

- **Cálculo de kcal**: metabolismo basal (Mifflin-St Jeor), meta com déficit e kcal das atividades somadas à meta do dia.
- **Diário**: busca na tabela TACO (591 alimentos), quantidades em gramas, alimentos próprios e atividades com estimativa pelo peso.
- **Jogo**: cinco missões diárias, XP, nível, rank, atributos, sequência de dias e penalidade por dia ignorado. Todo o progresso é recalculado a partir dos registros.
- **Evolução**: gráfico de peso, calendário e recorde de sequência.
- **Sistema (agente de IA)**: registra refeições por texto ou foto, responde sobre o dia e gera relatórios em janelas próprias. Usa a chave da Anthropic de cada jogador, que fica só no aparelho e segue em cada chamada; a API não guarda chave.

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `src/dominio/` | Regras puras: metabolismo, missões, progresso, leitura do que vem de fora |
| `src/components/`, `src/lib/` | Telas e armazenamento no aparelho (Next.js, exportação estática) |
| `src/dados/` | Tabela de alimentos, usada pelo site e pela API |
| `api/` | API do agente (ASP.NET Core, .NET 10) e seus testes |
| `tests/` | Testes das regras do app |

## Rodar

```bash
npm install
npm run build                      # gera a pasta out/
python -m http.server 4173 --directory out
```

Para o agente funcionar localmente, suba a API e gere o site apontando para ela:

```bash
dotnet run --project api/src/SistemaDieta.Api --launch-profile http   # http://127.0.0.1:5080
NEXT_PUBLIC_API_AGENTE=http://127.0.0.1:5080/api npm run build
```

Em produção o site e a API ficam no mesmo endereço, e o site chama `/api`.

## Testar

```bash
npm test          # regras do app
dotnet test api   # API do agente
```

A prova de ponta a ponta do agente (`api/tests/e2e/agente_e2e.py`) chama a Anthropic de verdade e lê a chave só da variável de ambiente `CHAVE_ANTHROPIC_TESTE`.

## Dados

Os valores nutricionais vêm da Tabela Brasileira de Composição de Alimentos (TACO, 4ª edição, NEPA/UNICAMP). `src/dados/complemento.json` traz alguns itens que a TACO não cobre, com valores médios de rótulo.

Os cálculos são estimativas e não substituem a orientação de um nutricionista ou médico.

## Licença

[MIT](LICENSE). A tabela TACO pertence ao NEPA/UNICAMP e é distribuída aqui como dado de referência.
