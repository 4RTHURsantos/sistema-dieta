import type { Alimento, Dia, Estado, ItemAtividade, ItemRefeicao, Perfil, Pesagem } from "./tipos.ts";
import { ESTADO_INICIAL } from "./tipos.ts";
import { chaveValida } from "./datas.ts";

function objeto(valor: unknown): Record<string, unknown> | null {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : null;
}

function numero(valor: unknown, minimo = 0): number | null {
  return typeof valor === "number" && Number.isFinite(valor) && valor >= minimo ? valor : null;
}

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() !== "" ? valor.slice(0, 200) : null;
}

function lerPerfil(bruto: unknown): Perfil | null {
  const p = objeto(bruto);
  if (!p) return null;
  const nome = texto(p.nome);
  const ano = numero(p.anoNascimento, 1900);
  const altura = numero(p.alturaCm, 50);
  const ritmo = numero(p.ritmo);
  if (!nome || ano === null || altura === null || ritmo === null || ritmo > 0.5) return null;
  if (p.sexo !== "masculino" && p.sexo !== "feminino") return null;
  if (!chaveValida(p.iniciadoEm)) return null;
  return { nome, sexo: p.sexo, anoNascimento: ano, alturaCm: altura, ritmo, iniciadoEm: p.iniciadoEm };
}

function lerItem(bruto: unknown): ItemRefeicao | null {
  const i = objeto(bruto);
  if (!i) return null;
  const id = texto(i.id);
  const nome = texto(i.nome);
  const valores = [i.gramas, i.kcal, i.proteina, i.carboidrato, i.gordura].map((v) => numero(v));
  if (!id || !nome || valores.some((v) => v === null)) return null;
  if (i.refeicao !== "cafe" && i.refeicao !== "almoco" && i.refeicao !== "lanche" && i.refeicao !== "jantar") return null;
  const [gramas, kcal, proteina, carboidrato, gordura] = valores as number[];
  return { id, refeicao: i.refeicao, nome, gramas, kcal, proteina, carboidrato, gordura };
}

function lerAtividade(bruto: unknown): ItemAtividade | null {
  const a = objeto(bruto);
  if (!a) return null;
  const id = texto(a.id);
  const nome = texto(a.nome);
  const minutos = numero(a.minutos);
  const kcal = numero(a.kcal);
  if (!id || !nome || minutos === null || kcal === null) return null;
  if (a.tipo !== "forca" && a.tipo !== "cardio") return null;
  return { id, nome, tipo: a.tipo, minutos, kcal };
}

function lerAlimento(bruto: unknown): Alimento | null {
  const a = objeto(bruto);
  if (!a) return null;
  const id = texto(a.id);
  const nome = texto(a.nome);
  const valores = [a.kcal, a.proteina, a.carboidrato, a.gordura].map((v) => numero(v));
  if (!id || !nome || valores.some((v) => v === null)) return null;
  const [kcal, proteina, carboidrato, gordura] = valores as number[];
  return { id, nome, categoria: texto(a.categoria) ?? "Meus alimentos", kcal, proteina, carboidrato, gordura };
}

function lista<T>(bruto: unknown, ler: (item: unknown) => T | null): T[] {
  if (!Array.isArray(bruto)) return [];
  return bruto.map(ler).filter((item): item is T => item !== null);
}

/**
 * Lê um estado vindo de fora (armazenamento do aparelho ou arquivo de cópia).
 * Devolve `null` quando não é um estado deste app; registros quebrados são descartados.
 */
export function lerEstado(bruto: unknown): Estado | null {
  const e = objeto(bruto);
  if (!e || e.versao !== 1) return null;

  const dias: Record<string, Dia> = {};
  const diasBrutos = objeto(e.dias) ?? {};
  for (const [chave, valor] of Object.entries(diasBrutos)) {
    const d = objeto(valor);
    if (!d || !chaveValida(chave)) continue;
    dias[chave] = {
      itens: lista(d.itens, lerItem),
      atividades: lista(d.atividades, lerAtividade),
      aguaMl: numero(d.aguaMl) ?? 0,
    };
  }

  const pesagens = lista<Pesagem>(e.pesagens, (bruta) => {
    const p = objeto(bruta);
    const kg = p ? numero(p.kg, 20) : null;
    return p && chaveValida(p.dia) && kg !== null ? { dia: p.dia, kg } : null;
  });

  const perfil = lerPerfil(e.perfil);
  return {
    ...ESTADO_INICIAL,
    // Sem pesagem não há como calcular a meta: o jogador refaz o cadastro.
    perfil: pesagens.length > 0 ? perfil : null,
    dias,
    pesagens,
    alimentosProprios: lista(e.alimentosProprios, lerAlimento),
    nivelVisto: Math.max(1, Math.floor(numero(e.nivelVisto, 1) ?? 1)),
    penalidadeVistaAte: chaveValida(e.penalidadeVistaAte) ? e.penalidadeVistaAte : null,
  };
}
