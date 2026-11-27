import { test } from "node:test";
import assert from "node:assert/strict";

import type { Estado } from "../src/dominio/tipos.ts";
import { ESTADO_INICIAL } from "../src/dominio/tipos.ts";
import { descreverAcao, falaParaHistorico, lerAcoes, lerJanelas, montarContexto } from "../src/dominio/agente.ts";
import { calcularProgresso } from "../src/dominio/progresso.ts";

const estado: Estado = {
  ...ESTADO_INICIAL,
  perfil: { nome: "Teste", sexo: "masculino", anoNascimento: 1996, alturaCm: 180, ritmo: 0.2, iniciadoEm: "2026-11-20" },
  pesagens: [{ dia: "2026-11-20", kg: 80 }],
  dias: {
    "2026-11-26": {
      itens: [{ id: "1", refeicao: "almoco", nome: "Arroz", gramas: 150, kcal: 1700, proteina: 170, carboidrato: 0, gordura: 0 }],
      atividades: [{ id: "a", nome: "Musculação", tipo: "forca", minutos: 60, kcal: 320 }],
      aguaMl: 2800,
    },
    "2026-11-27": {
      itens: [{ id: "2", refeicao: "cafe", nome: "Pão", gramas: 50, kcal: 150, proteina: 4, carboidrato: 29, gordura: 1.5 }],
      atividades: [],
      aguaMl: 500,
    },
  },
};

test("agente: ações válidas da API viram registros", () => {
  const acoes = lerAcoes(
    [
      { tipo: "refeicao", dia: "2026-11-27", refeicao: "almoco", nome: "Arroz, tipo 1, cozido", gramas: 150, kcal: 192, proteina: 3.8, carboidrato: 42.2, gordura: 0.3, estimado: false },
      { tipo: "atividade", dia: "2026-11-27", nome: "Musculação", tipoDeAtividade: "forca", minutos: 45, kcal: 240 },
      { tipo: "agua", dia: "2026-11-26", ml: 500 },
      { tipo: "peso", dia: "2026-11-27", kg: 79.6 },
    ],
    "2026-11-20",
    "2026-11-27",
  );
  assert.equal(acoes.length, 4);
  assert.deepEqual(acoes[0], {
    tipo: "refeicao",
    dia: "2026-11-27",
    item: { refeicao: "almoco", nome: "Arroz, tipo 1, cozido", gramas: 150, kcal: 192, proteina: 3.8, carboidrato: 42.2, gordura: 0.3 },
    estimado: false,
  });
  assert.equal(descreverAcao(acoes[0]), "Arroz, tipo 1, cozido · 150 g · 192 kcal");
  assert.equal(descreverAcao(acoes[1]), "Musculação · 45 min · +240 kcal");
  assert.equal(descreverAcao(acoes[2]), "Água · +500 ml");
});

test("agente: o que vem torto da API é descartado, não gravado", () => {
  const base = { tipo: "refeicao", dia: "2026-11-27", refeicao: "almoco", nome: "X", gramas: 100, kcal: 100, proteina: 1, carboidrato: 1, gordura: 1 };
  const recusadas = [
    { ...base, dia: "2026-11-28" }, // futuro
    { ...base, dia: "2026-11-19" }, // antes de o jogador começar
    { ...base, dia: "27/11/2026" },
    { ...base, refeicao: "ceia" },
    { ...base, gramas: -5 },
    { ...base, kcal: "muitas" },
    { ...base, nome: "  " },
    { tipo: "atividade", dia: "2026-11-27", nome: "Voo", tipoDeAtividade: "magia", minutos: 30, kcal: 100 },
    { tipo: "agua", dia: "2026-11-27", ml: 999999 },
    { tipo: "peso", dia: "2026-11-27", kg: 5 },
    { tipo: "apagar_tudo", dia: "2026-11-27" },
    null,
    "texto",
  ];
  assert.deepEqual(lerAcoes(recusadas, "2026-11-20", "2026-11-27"), []);
  assert.deepEqual(lerAcoes("nada", "2026-11-20", "2026-11-27"), []);
  assert.equal(lerAcoes([base, ...recusadas], "2026-11-20", "2026-11-27").length, 1);
});

test("agente: o contexto leva o dia, as metas e o histórico, sem ids internos", () => {
  const hoje = "2026-11-27";
  const contexto = montarContexto(estado, hoje, "13:10", calcularProgresso(estado, hoje));
  assert.ok(contexto);
  assert.equal(contexto.hoje, hoje);
  assert.equal(contexto.iniciadoEm, "2026-11-20");
  assert.equal(contexto.pesoKg, 80);
  assert.ok(contexto.atividades.some((a) => a.id === "musculacao" && a.met === 5));
  const { resumo } = contexto;
  assert.equal(resumo.hora, "13:10");
  assert.equal(resumo.perfil.idade, 30);
  assert.equal(resumo.metas.kcalSemAtividades, 1709);
  assert.equal(resumo.hoje.totais.kcal, 150);
  assert.equal(resumo.hoje.totais.kcalRestantes, 1709 - 150);
  assert.deepEqual(resumo.hoje.itens, [{ refeicao: "cafe", nome: "Pão", gramas: 50, kcal: 150, proteina: 4 }]);
  assert.equal(resumo.missoesDeHoje.length, 5);
  // Dias encerrados de 20 a 26: sete, com o dia 26 dentro da meta (1700 de 1709 + 320).
  assert.equal(resumo.diasAnteriores.length, 7);
  const ontem = resumo.diasAnteriores.at(-1)!;
  assert.equal(ontem.dia, "2026-11-26");
  assert.equal(ontem.kcalNaMeta, true);
  assert.equal(ontem.metaDoDiaComAtividades, 1709 + 320);
  assert.equal(ontem.minutosDeTreino, 60);
  assert.equal(resumo.diasAnteriores[0].semRegistro, true);
  assert.equal(JSON.stringify(contexto).includes('"id":"2"'), false);
});

test("agente: sem jogador não há contexto", () => {
  assert.equal(montarContexto(ESTADO_INICIAL, "2026-11-27", "10:00", calcularProgresso(ESTADO_INICIAL, "2026-11-27")), null);
});

test("agente: janelas válidas são lidas e as tortas somem", () => {
  const janelas = lerJanelas([
    {
      variante: "alerta",
      titulo: "Alerta de proteína",
      texto: "Faltam 134 g.",
      medidores: [{ rotulo: "Proteína", atual: 26, alvo: 160, unidade: "g" }, { rotulo: "Sem números" }],
      numeros: [{ rotulo: "Restam", valor: "1.385 kcal" }, { rotulo: "", valor: "x" }],
      itens: [{ texto: "200 g de frango", detalhe: "64 g", marca: "mais" }, { texto: "Marca estranha", marca: "talvez" }, { detalhe: "sem texto" }],
    },
    { variante: "neon", titulo: "Variante desconhecida vira padrão", texto: "ok" },
    { titulo: "Sem conteúdo" },
    { texto: "Sem título" },
    "texto solto",
  ]);
  assert.equal(janelas.length, 2);
  assert.deepEqual(janelas[0], {
    variante: "alerta",
    titulo: "Alerta de proteína",
    texto: "Faltam 134 g.",
    medidores: [{ rotulo: "Proteína", atual: 26, alvo: 160, unidade: "g" }],
    numeros: [{ rotulo: "Restam", valor: "1.385 kcal" }],
    itens: [
      { texto: "200 g de frango", detalhe: "64 g", marca: "mais" },
      { texto: "Marca estranha", detalhe: null, marca: null },
    ],
  });
  assert.equal(janelas[1].variante, "padrao");
  assert.deepEqual(lerJanelas(undefined), []);
});

test("agente: o histórico da conversa leva o que foi mostrado em janelas e registrado", () => {
  const [janela] = lerJanelas([{ titulo: "Estado do dia", medidores: [{ rotulo: "Kcal", atual: 564, alvo: 1949, unidade: "kcal" }], itens: [{ texto: "Treino", marca: "ok" }] }]);
  const [acao] = lerAcoes([{ tipo: "agua", dia: "2026-11-27", ml: 500 }], "2026-11-20", "2026-11-27");
  const historico = falaParaHistorico("Assumi 1 concha = 100 g.", [janela], [acao]);
  assert.match(historico, /registrado no app: Água · \+500 ml/);
  assert.match(historico, /janela exibida "Estado do dia": Kcal: 564 de 1949 kcal; ok: Treino/);
  assert.match(historico, /Assumi 1 concha = 100 g\.$/);
  assert.equal(falaParaHistorico("  ", [], []), "(sem texto)");
});
