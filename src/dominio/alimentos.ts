import type { Alimento } from "./tipos.ts";

export type Porcao = {
  kcal: number;
  proteina: number;
  carboidrato: number;
  gordura: number;
};

function umaCasa(valor: number): number {
  return Math.round(valor * 10) / 10;
}

/** Valores do alimento para a quantidade informada em gramas. */
export function calcularPorcao(alimento: Alimento, gramas: number): Porcao {
  const fator = Math.max(0, gramas) / 100;
  return {
    kcal: Math.round(alimento.kcal * fator),
    proteina: umaCasa(alimento.proteina * fator),
    carboidrato: umaCasa(alimento.carboidrato * fator),
    gordura: umaCasa(alimento.gordura * fator),
  };
}

/** Minúsculas e sem acento, para a busca não depender de como a pessoa digita. */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Busca por todas as palavras digitadas, em qualquer ordem.
 * Vem primeiro o que começa com o termo, depois nomes mais curtos.
 */
export function buscarAlimentos(alimentos: Alimento[], termo: string, limite = 40): Alimento[] {
  const palavras = normalizar(termo).split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return [];
  const achados: { alimento: Alimento; nota: number }[] = [];
  for (const alimento of alimentos) {
    const nome = normalizar(alimento.nome);
    if (!palavras.every((palavra) => nome.includes(palavra))) continue;
    const nota = (nome.startsWith(palavras[0]) ? 0 : 1000) + nome.length;
    achados.push({ alimento, nota });
  }
  achados.sort((a, b) => a.nota - b.nota);
  return achados.slice(0, limite).map((achado) => achado.alimento);
}
