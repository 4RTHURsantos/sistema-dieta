import type { Estado, ItemAtividade, ItemRefeicao, TipoAtividade, TipoRefeicao } from "./tipos.ts";
import { DIA_VAZIO } from "./tipos.ts";
import { chaveValida } from "./datas.ts";
import { ATIVIDADES } from "./atividades.ts";
import { calcularAlvos, idadeEm, pesoNoDia } from "./metabolismo.ts";
import { calcularTotais } from "./missoes.ts";
import type { Progresso } from "./progresso.ts";

/** Registro que o agente pediu. A API só devolve a ação; quem grava é o app, depois de conferir. */
export type AcaoDoAgente =
  | { tipo: "refeicao"; dia: string; item: Omit<ItemRefeicao, "id">; estimado: boolean }
  | { tipo: "atividade"; dia: string; atividade: Omit<ItemAtividade, "id"> }
  | { tipo: "agua"; dia: string; ml: number }
  | { tipo: "peso"; dia: string; kg: number };

const REFEICOES: TipoRefeicao[] = ["cafe", "almoco", "lanche", "jantar"];

function numero(valor: unknown, minimo: number, maximo: number): number | null {
  return typeof valor === "number" && Number.isFinite(valor) && valor >= minimo && valor <= maximo ? valor : null;
}

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() !== "" ? valor.trim().slice(0, 120) : null;
}

/**
 * Confere o que veio da API antes de gravar no aparelho: tipos, limites e o dia
 * (do início do jogador até hoje). O que não passar é descartado.
 */
export function lerAcoes(bruto: unknown, inicio: string, hoje: string): AcaoDoAgente[] {
  if (!Array.isArray(bruto)) return [];
  const acoes: AcaoDoAgente[] = [];
  for (const entrada of bruto) {
    if (typeof entrada !== "object" || entrada === null) continue;
    const a = entrada as Record<string, unknown>;
    const dia = a.dia;
    if (!chaveValida(dia) || dia < inicio || dia > hoje) continue;

    if (a.tipo === "refeicao") {
      const nome = texto(a.nome);
      const valores = [
        numero(a.gramas, 1, 5000),
        numero(a.kcal, 0, 45000),
        numero(a.proteina, 0, 5000),
        numero(a.carboidrato, 0, 5000),
        numero(a.gordura, 0, 5000),
      ];
      const refeicao = REFEICOES.find((r) => r === a.refeicao);
      if (!nome || !refeicao || valores.some((v) => v === null)) continue;
      const [gramas, kcal, proteina, carboidrato, gordura] = valores as number[];
      acoes.push({
        tipo: "refeicao",
        dia,
        item: { refeicao, nome, gramas, kcal, proteina, carboidrato, gordura },
        estimado: a.estimado === true,
      });
    } else if (a.tipo === "atividade") {
      const nome = texto(a.nome);
      const minutos = numero(a.minutos, 1, 600);
      const kcal = numero(a.kcal, 0, 5000);
      const tipo: TipoAtividade | null = a.tipoDeAtividade === "forca" || a.tipoDeAtividade === "cardio" ? a.tipoDeAtividade : null;
      if (!nome || !tipo || minutos === null || kcal === null) continue;
      acoes.push({ tipo: "atividade", dia, atividade: { nome, tipo, minutos, kcal } });
    } else if (a.tipo === "agua") {
      const ml = numero(a.ml, 50, 5000);
      if (ml !== null) acoes.push({ tipo: "agua", dia, ml });
    } else if (a.tipo === "peso") {
      const kg = numero(a.kg, 35, 300);
      if (kg !== null) acoes.push({ tipo: "peso", dia, kg });
    }
  }
  return acoes;
}

/** Linha curta para mostrar na conversa o que foi registrado. */
export function descreverAcao(acao: AcaoDoAgente): string {
  switch (acao.tipo) {
    case "refeicao":
      return `${acao.item.nome} · ${Math.round(acao.item.gramas)} g · ${Math.round(acao.item.kcal)} kcal${acao.estimado ? " (estimado)" : ""}`;
    case "atividade":
      return `${acao.atividade.nome} · ${Math.round(acao.atividade.minutos)} min · +${Math.round(acao.atividade.kcal)} kcal`;
    case "agua":
      return `Água · +${Math.round(acao.ml)} ml`;
    case "peso":
      return `Peso · ${acao.kg.toLocaleString("pt-BR")} kg`;
  }
}

export type VarianteDeJanela = "padrao" | "alerta" | "conquista";
export type MarcaDeItem = "ok" | "falha" | "pendente" | "mais";

/** Janela que o agente pediu para mostrar; o app desenha barras, destaques e listas a partir dela. */
export type JanelaDoAgente = {
  variante: VarianteDeJanela;
  titulo: string;
  texto: string | null;
  medidores: { rotulo: string; atual: number; alvo: number; unidade: string | null }[];
  numeros: { rotulo: string; valor: string }[];
  itens: { texto: string; detalhe: string | null; marca: MarcaDeItem | null }[];
};

const VARIANTES: VarianteDeJanela[] = ["padrao", "alerta", "conquista"];
const MARCAS: MarcaDeItem[] = ["ok", "falha", "pendente", "mais"];

function objetos(valor: unknown, limite: number): Record<string, unknown>[] {
  if (!Array.isArray(valor)) return [];
  return valor.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null).slice(0, limite);
}

/** Confere as janelas vindas da API: o que estiver torto some, e janela sem conteúdo não aparece. */
export function lerJanelas(bruto: unknown): JanelaDoAgente[] {
  const janelas: JanelaDoAgente[] = [];
  for (const j of objetos(bruto, 5)) {
    const titulo = texto(j.titulo);
    if (!titulo) continue;
    const janela: JanelaDoAgente = {
      variante: VARIANTES.find((v) => v === j.variante) ?? "padrao",
      titulo: titulo.slice(0, 48),
      texto: typeof j.texto === "string" && j.texto.trim() !== "" ? j.texto.trim().slice(0, 500) : null,
      medidores: objetos(j.medidores, 6).flatMap((m) => {
        const rotulo = texto(m.rotulo);
        const atual = numero(m.atual, -1e6, 1e6);
        const alvo = numero(m.alvo, -1e6, 1e6);
        if (!rotulo || atual === null || alvo === null) return [];
        return [{ rotulo, atual, alvo, unidade: texto(m.unidade) }];
      }),
      numeros: objetos(j.numeros, 4).flatMap((n) => {
        const rotulo = texto(n.rotulo);
        const valor = texto(n.valor);
        return rotulo && valor ? [{ rotulo: rotulo.slice(0, 24), valor: valor.slice(0, 24) }] : [];
      }),
      itens: objetos(j.itens, 12).flatMap((i) => {
        const dito = texto(i.texto);
        return dito ? [{ texto: dito, detalhe: texto(i.detalhe), marca: MARCAS.find((m) => m === i.marca) ?? null }] : [];
      }),
    };
    if (janela.texto || janela.medidores.length > 0 || janela.numeros.length > 0 || janela.itens.length > 0) {
      janelas.push(janela);
    }
  }
  return janelas;
}

/**
 * Fala do Sistema como texto, para a conversa enviada ao modelo nas próximas chamadas:
 * sem isso ele não lembraria do que mostrou em janelas.
 */
export function falaParaHistorico(dito: string, janelas: JanelaDoAgente[], acoes: AcaoDoAgente[]): string {
  const partes: string[] = [];
  if (acoes.length > 0) partes.push(`(registrado no app: ${acoes.map(descreverAcao).join("; ")})`);
  for (const janela of janelas) {
    const conteudo = [
      janela.texto,
      ...janela.numeros.map((n) => `${n.rotulo}: ${n.valor}`),
      ...janela.medidores.map((m) => `${m.rotulo}: ${m.atual} de ${m.alvo}${m.unidade ? ` ${m.unidade}` : ""}`),
      ...janela.itens.map((i) => `${i.marca ? `${i.marca}: ` : ""}${i.texto}${i.detalhe ? ` (${i.detalhe})` : ""}`),
    ].filter(Boolean);
    partes.push(`(janela exibida "${janela.titulo}": ${conteudo.join("; ")})`);
  }
  if (dito.trim() !== "") partes.push(dito.trim());
  return partes.length > 0 ? partes.join("\n") : "(sem texto)";
}

const DIAS_DE_HISTORICO = 14;

/**
 * O que o agente precisa saber do jogador a cada fala. Os dados vivem no aparelho,
 * então seguem junto com a mensagem; `null` quando ainda não há jogador.
 */
export function montarContexto(estado: Estado, hoje: string, hora: string, progresso: Progresso) {
  const perfil = estado.perfil;
  const pesoKg = pesoNoDia(estado.pesagens, hoje);
  if (!perfil || pesoKg === null) return null;

  const alvos = calcularAlvos(perfil, pesoKg, hoje);
  const dia = estado.dias[hoje] ?? DIA_VAZIO;
  const totais = calcularTotais(dia, alvos);
  const valorDaMissao = (resumo: Progresso["dias"][number], id: string) =>
    resumo.missoes.find((missao) => missao.id === id);

  return {
    hoje,
    iniciadoEm: perfil.iniciadoEm,
    pesoKg,
    atividades: ATIVIDADES,
    alimentosProprios: estado.alimentosProprios,
    resumo: {
      hora,
      perfil: {
        nome: perfil.nome,
        sexo: perfil.sexo,
        idade: idadeEm(perfil, hoje),
        alturaCm: perfil.alturaCm,
        deficit: perfil.ritmo,
      },
      metas: {
        kcalSemAtividades: alvos.metaKcal,
        gastoBaseKcal: alvos.gastoBase,
        proteinaG: alvos.proteinaG,
        carboidratoG: alvos.carboidratoG,
        gorduraG: alvos.gorduraG,
        aguaMl: alvos.aguaMl,
      },
      hoje: {
        itens: dia.itens.map(({ refeicao, nome, gramas, kcal, proteina }) => ({ refeicao, nome, gramas, kcal, proteina })),
        atividades: dia.atividades.map(({ nome, minutos, kcal }) => ({ nome, minutos, kcal })),
        aguaMl: dia.aguaMl,
        totais: {
          kcal: totais.kcal,
          proteina: totais.proteina,
          carboidrato: totais.carboidrato,
          gordura: totais.gordura,
          kcalAtividades: totais.kcalAtividades,
          metaDoDiaComAtividades: totais.orcamento,
          kcalRestantes: totais.restante,
        },
      },
      missoesDeHoje: (progresso.dias.at(-1)?.missoes ?? []).map(({ titulo, descricao, estado: situacao, atual, alvo, unidade, xp }) => ({
        titulo,
        descricao,
        situacao,
        atual,
        alvo,
        unidade,
        xp,
      })),
      progresso: {
        nivel: progresso.nivel,
        rank: progresso.rank,
        xpNoNivel: progresso.xpNoNivel,
        xpDoNivel: progresso.xpDoNivel,
        diasSeguidosNaMeta: progresso.sequencia,
        recorde: progresso.recorde,
        atributos: progresso.atributos,
      },
      diasAnteriores: progresso.dias
        .filter((resumo) => resumo.encerrado)
        .slice(-DIAS_DE_HISTORICO)
        .map((resumo) => ({
          dia: resumo.dia,
          kcal: resumo.kcal,
          metaDoDiaComAtividades: resumo.orcamento,
          kcalNaMeta: valorDaMissao(resumo, "kcal")?.estado === "concluida",
          proteinaG: valorDaMissao(resumo, "proteina")?.atual ?? 0,
          aguaMl: valorDaMissao(resumo, "agua")?.atual ?? 0,
          minutosDeTreino: valorDaMissao(resumo, "treino")?.atual ?? 0,
          missoesConcluidas: resumo.concluidas,
          penalidadeXp: resumo.penalidade,
          semRegistro: !resumo.registrado,
        })),
      pesagens: [...estado.pesagens].sort((a, b) => a.dia.localeCompare(b.dia)).slice(-12),
    },
  };
}
