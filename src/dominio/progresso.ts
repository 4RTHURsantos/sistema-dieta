import type { Estado } from "./tipos.ts";
import { DIA_VAZIO } from "./tipos.ts";
import { intervaloDeDias } from "./datas.ts";
import { calcularAlvos, pesoNoDia } from "./metabolismo.ts";
import type { Missao } from "./missoes.ts";
import {
  MISSOES_PARA_EVITAR_PENALIDADE,
  XP_BONUS_TODAS,
  XP_PENALIDADE,
  XP_PESAGEM,
  calcularTotais,
  missoesDoDia,
} from "./missoes.ts";

export type Rank = "E" | "D" | "C" | "B" | "A" | "S";

export const RANKS: { rank: Rank; nivelMinimo: number }[] = [
  { rank: "E", nivelMinimo: 1 },
  { rank: "D", nivelMinimo: 5 },
  { rank: "C", nivelMinimo: 10 },
  { rank: "B", nivelMinimo: 20 },
  { rank: "A", nivelMinimo: 35 },
  { rank: "S", nivelMinimo: 50 },
];

export function rankDoNivel(nivel: number): Rank {
  let rank: Rank = "E";
  for (const faixa of RANKS) {
    if (nivel >= faixa.nivelMinimo) rank = faixa.rank;
  }
  return rank;
}

/** XP para sair do nível `nivel` e chegar ao seguinte. */
export function xpParaSubir(nivel: number): number {
  return 100 + 50 * (nivel - 1);
}

export function nivelPeloXp(xp: number): { nivel: number; xpNoNivel: number; xpDoNivel: number } {
  let nivel = 1;
  let resto = Math.max(0, xp);
  while (resto >= xpParaSubir(nivel)) {
    resto -= xpParaSubir(nivel);
    nivel += 1;
  }
  return { nivel, xpNoNivel: resto, xpDoNivel: xpParaSubir(nivel) };
}

export type Atributos = {
  forca: number;
  agilidade: number;
  vitalidade: number;
  disciplina: number;
  percepcao: number;
};

export type ResumoDoDia = {
  dia: string;
  encerrado: boolean;
  missoes: Missao[];
  concluidas: number;
  /** XP ganho no dia (missões, bônus e pesagem), sem a penalidade. */
  xp: number;
  penalidade: number;
  kcal: number;
  orcamento: number;
  /** O dia tem algum registro (comida, atividade ou água). */
  registrado: boolean;
};

export type Progresso = {
  xp: number;
  nivel: number;
  xpNoNivel: number;
  xpDoNivel: number;
  rank: Rank;
  atributos: Atributos;
  /** Dias seguidos com a missão das kcal concluída, até ontem. */
  sequencia: number;
  recorde: number;
  dias: ResumoDoDia[];
};

const ATRIBUTO_BASE = 10;

/**
 * Todo o progresso do jogador é recalculado a partir dos registros.
 * Nada de XP guardado: apagar ou corrigir um registro corrige o progresso junto.
 */
export function calcularProgresso(estado: Estado, hoje: string): Progresso {
  const vazio: Progresso = {
    xp: 0,
    ...nivelPeloXp(0),
    rank: "E",
    atributos: {
      forca: ATRIBUTO_BASE,
      agilidade: ATRIBUTO_BASE,
      vitalidade: ATRIBUTO_BASE,
      disciplina: ATRIBUTO_BASE,
      percepcao: ATRIBUTO_BASE,
    },
    sequencia: 0,
    recorde: 0,
    dias: [],
  };
  const perfil = estado.perfil;
  if (!perfil) return vazio;

  const diasPesados = new Set(estado.pesagens.map((pesagem) => pesagem.dia));
  let xp = 0;
  let minutosForca = 0;
  let minutosCardio = 0;
  let diasAgua = 0;
  let diasProteina = 0;
  let diasKcal = 0;
  let diasRegistro = 0;
  let sequencia = 0;
  let recorde = 0;
  const dias: ResumoDoDia[] = [];

  for (const chave of intervaloDeDias(perfil.iniciadoEm, hoje)) {
    const peso = pesoNoDia(estado.pesagens, chave);
    if (peso === null) continue;
    const dia = estado.dias[chave] ?? DIA_VAZIO;
    const alvos = calcularAlvos(perfil, peso, chave);
    const encerrado = chave < hoje;
    const missoes = missoesDoDia(dia, alvos, encerrado);
    const totais = calcularTotais(dia, alvos);
    const feitas = missoes.filter((missao) => missao.estado === "concluida");

    let xpDoDia = feitas.reduce((soma, missao) => soma + missao.xp, 0);
    if (feitas.length === missoes.length) xpDoDia += XP_BONUS_TODAS;
    if (diasPesados.has(chave)) xpDoDia += XP_PESAGEM;
    const penalidade = encerrado && feitas.length < MISSOES_PARA_EVITAR_PENALIDADE ? XP_PENALIDADE : 0;
    xp = Math.max(0, xp + xpDoDia - penalidade);

    minutosForca += totais.minutosForca;
    minutosCardio += totais.minutosCardio;
    const feita = (id: string) => feitas.some((missao) => missao.id === id);
    if (feita("agua")) diasAgua += 1;
    if (feita("proteina")) diasProteina += 1;
    if (feita("registro")) diasRegistro += 1;
    if (feita("kcal")) diasKcal += 1;

    if (encerrado) {
      sequencia = feita("kcal") ? sequencia + 1 : 0;
      recorde = Math.max(recorde, sequencia);
    }

    dias.push({
      dia: chave,
      encerrado,
      missoes,
      concluidas: feitas.length,
      xp: xpDoDia,
      penalidade,
      kcal: totais.kcal,
      orcamento: totais.orcamento,
      registrado: dia.itens.length > 0 || dia.atividades.length > 0 || dia.aguaMl > 0,
    });
  }

  const nivel = nivelPeloXp(xp);
  return {
    xp,
    ...nivel,
    rank: rankDoNivel(nivel.nivel),
    atributos: {
      forca: ATRIBUTO_BASE + Math.floor(minutosForca / 45),
      agilidade: ATRIBUTO_BASE + Math.floor(minutosCardio / 45),
      vitalidade: ATRIBUTO_BASE + Math.floor((diasAgua + diasProteina) / 2),
      disciplina: ATRIBUTO_BASE + diasKcal,
      percepcao: ATRIBUTO_BASE + Math.floor(diasRegistro / 2),
    },
    sequencia,
    recorde,
    dias,
  };
}
