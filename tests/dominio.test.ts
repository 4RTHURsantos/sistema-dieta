import { test } from "node:test";
import assert from "node:assert/strict";

import type { Dia, Estado, ItemRefeicao, Perfil, TipoRefeicao } from "../src/dominio/tipos.ts";
import { ESTADO_INICIAL } from "../src/dominio/tipos.ts";
import { chaveDoDia, chaveValida, intervaloDeDias, somarDias } from "../src/dominio/datas.ts";
import { calcularAlvos, calcularTmb, perdaSemanalKg, pesoNoDia } from "../src/dominio/metabolismo.ts";
import { kcalDaAtividade } from "../src/dominio/atividades.ts";
import { buscarAlimentos, calcularPorcao } from "../src/dominio/alimentos.ts";
import { calcularTotais, missoesDoDia } from "../src/dominio/missoes.ts";
import { calcularProgresso, nivelPeloXp, rankDoNivel, xpParaSubir } from "../src/dominio/progresso.ts";
import { lerEstado } from "../src/dominio/copia.ts";

const perfil: Perfil = {
  nome: "Teste",
  sexo: "masculino",
  anoNascimento: 1996,
  alturaCm: 180,
  ritmo: 0.2,
  iniciadoEm: "2026-11-01",
};

function item(refeicao: TipoRefeicao, kcal: number, proteina = 0): ItemRefeicao {
  return { id: `${refeicao}-${kcal}-${proteina}`, refeicao, nome: "x", gramas: 100, kcal, proteina, carboidrato: 0, gordura: 0 };
}

function estadoCom(dias: Record<string, Dia>, extras: Partial<Estado> = {}): Estado {
  return { ...ESTADO_INICIAL, perfil, pesagens: [{ dia: "2026-11-01", kg: 80 }], dias, ...extras };
}

test("datas: soma dias atravessando mês e ano", () => {
  assert.equal(somarDias("2026-11-30", 1), "2026-12-01");
  assert.equal(somarDias("2026-01-01", -1), "2025-12-31");
  assert.deepEqual(intervaloDeDias("2026-02-27", "2026-03-01"), ["2026-02-27", "2026-02-28", "2026-03-01"]);
  assert.deepEqual(intervaloDeDias("2026-03-02", "2026-03-01"), []);
  assert.equal(chaveDoDia(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
  assert.equal(chaveValida("2026-02-30"), false);
  assert.equal(chaveValida("2026-02-28"), true);
});

test("metabolismo: Mifflin-St Jeor e meta com déficit", () => {
  // 10*80 + 6,25*180 - 5*30 + 5 = 1780
  assert.equal(calcularTmb(perfil, 80, "2026-11-10"), 1780);
  assert.equal(calcularTmb({ ...perfil, sexo: "feminino" }, 80, "2026-11-10"), 1614);
  const alvos = calcularAlvos(perfil, 80, "2026-11-10");
  assert.equal(alvos.gastoBase, 2136);
  assert.equal(alvos.metaKcal, 1709); // 2136 * 0,8
  assert.equal(alvos.noPiso, false);
  assert.equal(alvos.proteinaG, 160);
  assert.equal(alvos.gorduraG, 64);
  assert.equal(alvos.carboidratoG, Math.round((1709 - 640 - 576) / 4));
  assert.equal(alvos.aguaMl, 2800);
  assert.ok(Math.abs(perdaSemanalKg(alvos) - ((2136 - 1709) * 7) / 7700) < 1e-9);
});

test("metabolismo: a meta nunca fica abaixo do piso de segurança", () => {
  const pequena: Perfil = { ...perfil, sexo: "feminino", alturaCm: 150, ritmo: 0.25 };
  const alvos = calcularAlvos(pequena, 45, "2026-11-10");
  assert.equal(alvos.metaKcal, 1200);
  assert.equal(alvos.noPiso, true);
});

test("metabolismo: peso do dia é a pesagem mais recente até ele", () => {
  const pesagens = [
    { dia: "2026-11-10", kg: 79 },
    { dia: "2026-11-01", kg: 80 },
  ];
  assert.equal(pesoNoDia(pesagens, "2026-11-05"), 80);
  assert.equal(pesoNoDia(pesagens, "2026-11-10"), 79);
  assert.equal(pesoNoDia(pesagens, "2026-10-01"), 80);
  assert.equal(pesoNoDia([], "2026-11-05"), null);
});

test("atividades: kcal desconta o repouso já contado no gasto base", () => {
  assert.equal(kcalDaAtividade(5, 80, 60), 320);
  assert.equal(kcalDaAtividade(5, 80, 30), 160);
  assert.equal(kcalDaAtividade(1, 80, 60), 0);
  assert.equal(kcalDaAtividade(5, 80, 0), 0);
});

test("alimentos: porção proporcional e busca sem acento, em qualquer ordem", () => {
  const arroz = { id: "1", nome: "Arroz, tipo 1, cozido", categoria: "Cereais", kcal: 128, proteina: 2.5, carboidrato: 28.1, gordura: 0.2 };
  const feijao = { id: "2", nome: "Feijão, carioca, cozido", categoria: "Leguminosas", kcal: 76, proteina: 4.8, carboidrato: 13.6, gordura: 0.5 };
  const pao = { id: "3", nome: "Pão, de queijo, assado", categoria: "Cereais", kcal: 363, proteina: 5.1, carboidrato: 34.2, gordura: 24.6 };
  assert.deepEqual(calcularPorcao(arroz, 150), { kcal: 192, proteina: 3.8, carboidrato: 42.2, gordura: 0.3 });
  assert.deepEqual(calcularPorcao(arroz, -5), { kcal: 0, proteina: 0, carboidrato: 0, gordura: 0 });
  const lista = [arroz, feijao, pao];
  assert.deepEqual(buscarAlimentos(lista, "feijao"), [feijao]);
  assert.deepEqual(buscarAlimentos(lista, "cozido arroz"), [arroz]);
  assert.deepEqual(buscarAlimentos(lista, "PAO queijo"), [pao]);
  assert.deepEqual(buscarAlimentos(lista, "  "), []);
  assert.deepEqual(buscarAlimentos(lista, "cozido").map((a) => a.id), ["1", "2"]);
});

test("missões: as atividades aumentam o orçamento de kcal", () => {
  const alvos = calcularAlvos(perfil, 80, "2026-11-10");
  const dia: Dia = {
    itens: [item("cafe", 500), item("almoco", 700)],
    atividades: [{ id: "a", nome: "Musculação", tipo: "forca", minutos: 60, kcal: 320 }],
    aguaMl: 0,
  };
  const totais = calcularTotais(dia, alvos);
  assert.equal(totais.orcamento, 1709 + 320);
  assert.equal(totais.restante, 1709 + 320 - 1200);
  assert.equal(totais.refeicoesRegistradas, 2);
  assert.equal(totais.minutosForca, 60);
});

test("missões: kcal só é decidida no fim do dia, mas estourar já falha", () => {
  const alvos = calcularAlvos(perfil, 80, "2026-11-10");
  const estadoKcal = (kcal: number, encerrado: boolean) =>
    missoesDoDia({ itens: [item("almoco", kcal)], atividades: [], aguaMl: 0 }, alvos, encerrado).find((m) => m.id === "kcal")!.estado;
  assert.equal(estadoKcal(1600, false), "andamento");
  assert.equal(estadoKcal(1600, true), "concluida");
  assert.equal(estadoKcal(1794, true), "concluida"); // 105% de 1709
  assert.equal(estadoKcal(1795, false), "falhou");
  assert.equal(estadoKcal(1282, true), "concluida"); // 75% de 1709
  assert.equal(estadoKcal(1281, true), "falhou"); // comer de menos não conta
  assert.equal(estadoKcal(0, true), "falhou");
});

test("missões: dia perfeito conclui as cinco", () => {
  const alvos = calcularAlvos(perfil, 80, "2026-11-10");
  const dia: Dia = {
    itens: [item("cafe", 500, 50), item("almoco", 700, 60), item("jantar", 500, 50)],
    atividades: [{ id: "a", nome: "Corrida", tipo: "cardio", minutos: 30, kcal: 0 }],
    aguaMl: 2800,
  };
  assert.ok(missoesDoDia(dia, alvos, true).every((m) => m.estado === "concluida"));
  const aberto = missoesDoDia(dia, alvos, false);
  assert.equal(aberto.find((m) => m.id === "kcal")!.estado, "andamento");
  assert.equal(aberto.filter((m) => m.estado === "concluida").length, 4);
});

test("progresso: níveis e ranks", () => {
  assert.equal(xpParaSubir(1), 100);
  assert.equal(xpParaSubir(2), 150);
  assert.deepEqual(nivelPeloXp(0), { nivel: 1, xpNoNivel: 0, xpDoNivel: 100 });
  assert.deepEqual(nivelPeloXp(99), { nivel: 1, xpNoNivel: 99, xpDoNivel: 100 });
  assert.deepEqual(nivelPeloXp(100), { nivel: 2, xpNoNivel: 0, xpDoNivel: 150 });
  assert.deepEqual(nivelPeloXp(260), { nivel: 3, xpNoNivel: 10, xpDoNivel: 200 });
  assert.equal(rankDoNivel(1), "E");
  assert.equal(rankDoNivel(5), "D");
  assert.equal(rankDoNivel(19), "C");
  assert.equal(rankDoNivel(50), "S");
});

const diaPerfeito: Dia = {
  itens: [item("cafe", 500, 50), item("almoco", 700, 60), item("jantar", 500, 50)],
  atividades: [{ id: "a", nome: "Musculação", tipo: "forca", minutos: 45, kcal: 0 }],
  aguaMl: 2800,
};

test("progresso: dia perfeito encerrado rende missões + bônus + pesagem", () => {
  const estado = estadoCom({ "2026-11-01": diaPerfeito });
  const progresso = calcularProgresso(estado, "2026-11-02");
  // 20 + 40 + 30 + 20 + 30 = 140, bônus 50, pesagem 10. O dia 02 (hoje) está vazio e não pune.
  assert.equal(progresso.xp, 200);
  assert.equal(progresso.nivel, 2);
  assert.equal(progresso.sequencia, 1);
  assert.equal(progresso.recorde, 1);
  assert.equal(progresso.atributos.forca, 11);
  assert.equal(progresso.atributos.disciplina, 11);
  assert.equal(progresso.atributos.vitalidade, 11);
  assert.equal(progresso.dias.length, 2);
  assert.equal(progresso.dias[1].penalidade, 0);
});

test("progresso: no próprio dia a missão das kcal ainda não conta", () => {
  const estado = estadoCom({ "2026-11-01": diaPerfeito });
  const progresso = calcularProgresso(estado, "2026-11-01");
  assert.equal(progresso.xp, 110); // 20 + 30 + 20 + 30 + pesagem 10
  assert.equal(progresso.sequencia, 0);
});

test("progresso: dia ignorado recebe penalidade, quebra a sequência e o XP não fica negativo", () => {
  const estado = estadoCom({ "2026-11-01": diaPerfeito, "2026-11-03": diaPerfeito });
  const progresso = calcularProgresso(estado, "2026-11-05");
  // dia 01: 200 | dia 02: -25 | dia 03: 190 | dia 04: -25
  assert.equal(progresso.xp, 200 - 25 + 190 - 25);
  assert.equal(progresso.sequencia, 0);
  assert.equal(progresso.recorde, 1);
  assert.deepEqual(progresso.dias.map((d) => d.penalidade), [0, 25, 0, 25, 0]);

  const soFalhas = calcularProgresso(estadoCom({}), "2026-11-04");
  assert.equal(soFalhas.xp, 0);
  assert.equal(soFalhas.nivel, 1);
});

test("progresso: apagar um registro desfaz o XP dele", () => {
  const cheio = calcularProgresso(estadoCom({ "2026-11-01": diaPerfeito }), "2026-11-02");
  const semAgua = calcularProgresso(estadoCom({ "2026-11-01": { ...diaPerfeito, aguaMl: 0 } }), "2026-11-02");
  assert.equal(cheio.xp - semAgua.xp, 20 + 50); // a missão da água e o bônus de todas
});

test("progresso: a meta acompanha o peso de cada dia", () => {
  const estado = estadoCom({}, { pesagens: [{ dia: "2026-11-01", kg: 80 }, { dia: "2026-11-03", kg: 78 }] });
  const progresso = calcularProgresso(estado, "2026-11-03");
  const meta = (indice: number) => progresso.dias[indice].orcamento;
  assert.equal(meta(0), 1709);
  assert.equal(meta(1), 1709);
  assert.equal(meta(2), calcularAlvos(perfil, 78, "2026-11-03").metaKcal);
  assert.ok(meta(2) < meta(0));
});

test("progresso: sem perfil não há progresso", () => {
  const progresso = calcularProgresso(ESTADO_INICIAL, "2026-11-03");
  assert.equal(progresso.xp, 0);
  assert.equal(progresso.dias.length, 0);
});

test("cópia: estado exportado volta igual, e arquivo estranho é recusado", () => {
  const estado = estadoCom({ "2026-11-01": diaPerfeito }, { nivelVisto: 2, penalidadeVistaAte: "2026-11-01" });
  assert.deepEqual(lerEstado(JSON.parse(JSON.stringify(estado))), estado);
  assert.equal(lerEstado(null), null);
  assert.equal(lerEstado({ versao: 2 }), null);
  assert.equal(lerEstado("texto"), null);
});

test("cópia: registros quebrados são descartados sem perder o resto", () => {
  const lido = lerEstado({
    versao: 1,
    perfil,
    pesagens: [{ dia: "2026-11-01", kg: 80 }, { dia: "ontem", kg: 80 }, { dia: "2026-11-02", kg: -3 }],
    dias: {
      "2026-11-01": { itens: [diaPerfeito.itens[0], { nome: "sem id" }], atividades: [{ id: "a", nome: "x", tipo: "voo", minutos: 1, kcal: 1 }], aguaMl: "muita" },
      "dia-invalido": { itens: [], atividades: [], aguaMl: 0 },
    },
    nivelVisto: -4,
  });
  assert.ok(lido);
  assert.deepEqual(lido.pesagens, [{ dia: "2026-11-01", kg: 80 }]);
  assert.deepEqual(Object.keys(lido.dias), ["2026-11-01"]);
  assert.equal(lido.dias["2026-11-01"].itens.length, 1);
  assert.equal(lido.dias["2026-11-01"].atividades.length, 0);
  assert.equal(lido.dias["2026-11-01"].aguaMl, 0);
  assert.equal(lido.nivelVisto, 1);
  // Sem nenhuma pesagem válida não há meta: o cadastro é refeito.
  assert.equal(lerEstado({ versao: 1, perfil, pesagens: [] })?.perfil, null);
});
