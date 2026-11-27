import type { Perfil, Pesagem } from "./tipos.ts";

/** Fator do dia a dia sem exercício; o exercício entra pelas atividades registradas. */
export const FATOR_BASE = 1.2;
export const KCAL_POR_KG_DE_GORDURA = 7700;

export const RITMOS = [
  { valor: 0.1, rotulo: "Leve", descricao: "Déficit de 10%" },
  { valor: 0.2, rotulo: "Moderado", descricao: "Déficit de 20%" },
  { valor: 0.25, rotulo: "Intenso", descricao: "Déficit de 25%" },
] as const;

export type Alvos = {
  pesoKg: number;
  /** Taxa metabólica basal (Mifflin-St Jeor). */
  tmb: number;
  /** Gasto do dia sem contar as atividades registradas. */
  gastoBase: number;
  /** Meta de consumo antes de somar as atividades. */
  metaKcal: number;
  /** Verdadeiro quando a meta foi segurada no piso de segurança. */
  noPiso: boolean;
  proteinaG: number;
  gorduraG: number;
  carboidratoG: number;
  aguaMl: number;
};

export function idadeEm(perfil: Perfil, dia: string): number {
  return Number(dia.slice(0, 4)) - perfil.anoNascimento;
}

/** Peso que valia no dia: a pesagem mais recente até ele, ou a primeira de todas. */
export function pesoNoDia(pesagens: Pesagem[], dia: string): number | null {
  if (pesagens.length === 0) return null;
  const ordenadas = [...pesagens].sort((a, b) => a.dia.localeCompare(b.dia));
  let peso = ordenadas[0].kg;
  for (const pesagem of ordenadas) {
    if (pesagem.dia <= dia) peso = pesagem.kg;
  }
  return peso;
}

export function calcularTmb(perfil: Perfil, pesoKg: number, dia: string): number {
  const base = 10 * pesoKg + 6.25 * perfil.alturaCm - 5 * idadeEm(perfil, dia);
  return perfil.sexo === "masculino" ? base + 5 : base - 161;
}

export function pisoDeKcal(perfil: Perfil): number {
  return perfil.sexo === "masculino" ? 1500 : 1200;
}

export function calcularAlvos(perfil: Perfil, pesoKg: number, dia: string): Alvos {
  const tmb = calcularTmb(perfil, pesoKg, dia);
  const gastoBase = tmb * FATOR_BASE;
  const piso = pisoDeKcal(perfil);
  const desejada = gastoBase * (1 - perfil.ritmo);
  const metaKcal = Math.round(Math.max(desejada, piso));
  const proteinaG = Math.round(pesoKg * 2);
  const gorduraG = Math.round(pesoKg * 0.8);
  const carboidratoG = Math.max(0, Math.round((metaKcal - proteinaG * 4 - gorduraG * 9) / 4));
  return {
    pesoKg,
    tmb: Math.round(tmb),
    gastoBase: Math.round(gastoBase),
    metaKcal,
    noPiso: desejada < piso,
    proteinaG,
    gorduraG,
    carboidratoG,
    aguaMl: Math.round((pesoKg * 35) / 50) * 50,
  };
}

/** Perda estimada por semana (kg) seguindo a meta sem atividades extras. */
export function perdaSemanalKg(alvos: Alvos): number {
  return ((alvos.gastoBase - alvos.metaKcal) * 7) / KCAL_POR_KG_DE_GORDURA;
}
