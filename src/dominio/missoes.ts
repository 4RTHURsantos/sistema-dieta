import type { Dia } from "./tipos.ts";
import type { Alvos } from "./metabolismo.ts";

export type TotaisDoDia = {
  kcal: number;
  proteina: number;
  carboidrato: number;
  gordura: number;
  kcalAtividades: number;
  minutosAtividade: number;
  minutosForca: number;
  minutosCardio: number;
  refeicoesRegistradas: number;
  /** Meta de consumo do dia já somando as atividades. */
  orcamento: number;
  restante: number;
};

export function calcularTotais(dia: Dia, alvos: Alvos): TotaisDoDia {
  let kcal = 0;
  let proteina = 0;
  let carboidrato = 0;
  let gordura = 0;
  const refeicoes = new Set<string>();
  for (const item of dia.itens) {
    kcal += item.kcal;
    proteina += item.proteina;
    carboidrato += item.carboidrato;
    gordura += item.gordura;
    refeicoes.add(item.refeicao);
  }
  let kcalAtividades = 0;
  let minutosForca = 0;
  let minutosCardio = 0;
  for (const atividade of dia.atividades) {
    kcalAtividades += atividade.kcal;
    if (atividade.tipo === "forca") minutosForca += atividade.minutos;
    else minutosCardio += atividade.minutos;
  }
  const orcamento = alvos.metaKcal + kcalAtividades;
  return {
    kcal: Math.round(kcal),
    proteina: Math.round(proteina),
    carboidrato: Math.round(carboidrato),
    gordura: Math.round(gordura),
    kcalAtividades,
    minutosAtividade: minutosForca + minutosCardio,
    minutosForca,
    minutosCardio,
    refeicoesRegistradas: refeicoes.size,
    orcamento,
    restante: orcamento - Math.round(kcal),
  };
}

export type IdMissao = "registro" | "kcal" | "proteina" | "agua" | "treino";
export type EstadoMissao = "concluida" | "andamento" | "falhou";

export type Missao = {
  id: IdMissao;
  titulo: string;
  descricao: string;
  atual: number;
  alvo: number;
  unidade: string;
  estado: EstadoMissao;
  xp: number;
};

/** Faixa da meta de kcal: nem estourar, nem comer de menos. */
export const FAIXA_KCAL = { minimo: 0.75, maximo: 1.05 } as const;
export const MINUTOS_DE_TREINO = 30;
export const REFEICOES_NO_DIA = 3;
export const XP_BONUS_TODAS = 50;
export const XP_PESAGEM = 10;
export const XP_PENALIDADE = 25;
/** Dia encerrado com menos missões que isto recebe a penalidade. */
export const MISSOES_PARA_EVITAR_PENALIDADE = 2;

/**
 * Missões do dia. `encerrado` = o dia já passou: o que não foi concluído falhou,
 * e só então a missão das kcal é decidida (antes disso ainda dá para comer).
 */
export function missoesDoDia(dia: Dia, alvos: Alvos, encerrado: boolean): Missao[] {
  const totais = calcularTotais(dia, alvos);
  const pendente: EstadoMissao = encerrado ? "falhou" : "andamento";
  const simples = (ok: boolean): EstadoMissao => (ok ? "concluida" : pendente);

  const minimoKcal = Math.round(totais.orcamento * FAIXA_KCAL.minimo);
  const maximoKcal = Math.round(totais.orcamento * FAIXA_KCAL.maximo);
  let estadoKcal: EstadoMissao;
  if (totais.kcal > maximoKcal) estadoKcal = "falhou";
  else if (!encerrado) estadoKcal = "andamento";
  else estadoKcal = totais.kcal >= minimoKcal ? "concluida" : "falhou";

  return [
    {
      id: "registro",
      titulo: "Registro de suprimentos",
      descricao: `Registrar ${REFEICOES_NO_DIA} refeições diferentes`,
      atual: totais.refeicoesRegistradas,
      alvo: REFEICOES_NO_DIA,
      unidade: "refeições",
      estado: simples(totais.refeicoesRegistradas >= REFEICOES_NO_DIA),
      xp: 20,
    },
    {
      id: "kcal",
      titulo: "Controle de energia",
      descricao: `Fechar o dia entre ${minimoKcal} e ${maximoKcal} kcal`,
      atual: totais.kcal,
      alvo: totais.orcamento,
      unidade: "kcal",
      estado: estadoKcal,
      xp: 40,
    },
    {
      id: "proteina",
      titulo: "Reforço muscular",
      descricao: `Atingir ${alvos.proteinaG} g de proteína`,
      atual: totais.proteina,
      alvo: alvos.proteinaG,
      unidade: "g",
      estado: simples(totais.proteina >= alvos.proteinaG),
      xp: 30,
    },
    {
      id: "agua",
      titulo: "Hidratação",
      descricao: `Beber ${alvos.aguaMl} ml de água`,
      atual: dia.aguaMl,
      alvo: alvos.aguaMl,
      unidade: "ml",
      estado: simples(dia.aguaMl >= alvos.aguaMl),
      xp: 20,
    },
    {
      id: "treino",
      titulo: "Treinamento",
      descricao: `Fazer ${MINUTOS_DE_TREINO} minutos de atividade`,
      atual: totais.minutosAtividade,
      alvo: MINUTOS_DE_TREINO,
      unidade: "min",
      estado: simples(totais.minutosAtividade >= MINUTOS_DE_TREINO),
      xp: 30,
    },
  ];
}
