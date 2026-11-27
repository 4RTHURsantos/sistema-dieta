import type { Estado, Perfil, TipoRefeicao } from "@/dominio/tipos.ts";
import type { Alvos } from "@/dominio/metabolismo.ts";
import { calcularAlvos, pesoNoDia } from "@/dominio/metabolismo.ts";
import { paraData } from "@/dominio/datas.ts";

const DIA_LONGO = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });
const DIA_CURTO = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" });

export function formatarDia(chave: string): string {
  return DIA_LONGO.format(paraData(chave));
}

export function formatarDiaCurto(chave: string): string {
  return DIA_CURTO.format(paraData(chave));
}

export function inteiro(valor: number): string {
  return Math.round(valor).toLocaleString("pt-BR");
}

export function umaCasa(valor: number): string {
  return valor.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export const REFEICOES: { id: TipoRefeicao; rotulo: string }[] = [
  { id: "cafe", rotulo: "Café da manhã" },
  { id: "almoco", rotulo: "Almoço" },
  { id: "lanche", rotulo: "Lanche" },
  { id: "jantar", rotulo: "Jantar" },
];

/** Metas do dia, com o peso que valia nele. */
export function alvosDoDia(estado: Estado, perfil: Perfil, dia: string): Alvos {
  return calcularAlvos(perfil, pesoNoDia(estado.pesagens, dia) ?? 70, dia);
}
