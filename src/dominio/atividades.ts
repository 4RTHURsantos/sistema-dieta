import type { TipoAtividade } from "./tipos.ts";

export type Atividade = {
  id: string;
  nome: string;
  tipo: TipoAtividade;
  /** Equivalente metabólico (1 MET = repouso). */
  met: number;
};

export const ATIVIDADES: Atividade[] = [
  { id: "musculacao", nome: "Musculação", tipo: "forca", met: 5 },
  { id: "musculacao-leve", nome: "Musculação leve", tipo: "forca", met: 3.5 },
  { id: "calistenia", nome: "Calistenia", tipo: "forca", met: 5 },
  { id: "crossfit", nome: "Crossfit / funcional", tipo: "forca", met: 8 },
  { id: "caminhada", nome: "Caminhada", tipo: "cardio", met: 3.5 },
  { id: "caminhada-rapida", nome: "Caminhada rápida", tipo: "cardio", met: 4.3 },
  { id: "corrida-leve", nome: "Corrida leve (8 km/h)", tipo: "cardio", met: 8.3 },
  { id: "corrida", nome: "Corrida (10 km/h)", tipo: "cardio", met: 9.8 },
  { id: "bicicleta-leve", nome: "Bicicleta leve", tipo: "cardio", met: 4 },
  { id: "bicicleta", nome: "Bicicleta moderada", tipo: "cardio", met: 6.8 },
  { id: "ergometrica", nome: "Bicicleta ergométrica", tipo: "cardio", met: 6.8 },
  { id: "eliptico", nome: "Elíptico", tipo: "cardio", met: 5 },
  { id: "escada", nome: "Subir escadas", tipo: "cardio", met: 8 },
  { id: "pular-corda", nome: "Pular corda", tipo: "cardio", met: 11 },
  { id: "hiit", nome: "HIIT", tipo: "cardio", met: 8 },
  { id: "natacao", nome: "Natação", tipo: "cardio", met: 6 },
  { id: "futebol", nome: "Futebol", tipo: "cardio", met: 7 },
  { id: "basquete", nome: "Basquete", tipo: "cardio", met: 6.5 },
  { id: "volei", nome: "Vôlei", tipo: "cardio", met: 4 },
  { id: "lutas", nome: "Lutas (treino)", tipo: "cardio", met: 7.8 },
  { id: "danca", nome: "Dança", tipo: "cardio", met: 5 },
  { id: "pilates", nome: "Pilates", tipo: "forca", met: 3 },
  { id: "yoga", nome: "Yoga", tipo: "forca", met: 2.5 },
  { id: "domesticas", nome: "Tarefas domésticas", tipo: "cardio", met: 3.3 },
];

/**
 * Kcal extras da atividade. Desconta 1 MET porque o repouso desse período
 * já está contado no gasto base do dia.
 */
export function kcalDaAtividade(met: number, pesoKg: number, minutos: number): number {
  if (minutos <= 0 || pesoKg <= 0) return 0;
  return Math.round(Math.max(0, met - 1) * pesoKg * (minutos / 60));
}
