"use client";

import { useSyncExternalStore } from "react";
import type { Alimento, Dia, Estado, ItemAtividade, ItemRefeicao, Perfil } from "@/dominio/tipos.ts";
import { DIA_VAZIO, ESTADO_INICIAL } from "@/dominio/tipos.ts";
import { lerEstado } from "@/dominio/copia.ts";
import { chaveDoDia } from "@/dominio/datas.ts";

const CHAVE = "sistema-dieta:v1";

let estado: Estado | null = null;
const ouvintes = new Set<() => void>();

function carregar(): Estado {
  try {
    const salvo = window.localStorage.getItem(CHAVE);
    if (salvo) return lerEstado(JSON.parse(salvo)) ?? ESTADO_INICIAL;
  } catch {
    // Armazenamento indisponível ou conteúdo quebrado: começa do zero, sem derrubar o app.
  }
  return ESTADO_INICIAL;
}

function obter(): Estado {
  if (estado === null) estado = carregar();
  return estado;
}

/** Estado deste instante, para quem não está num componente (ex.: o agente ao montar o contexto). */
export function estadoAtual(): Estado {
  return obter();
}

function avisar() {
  for (const ouvinte of ouvintes) ouvinte();
}

function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  const aoMudarEmOutraAba = (evento: StorageEvent) => {
    if (evento.key !== CHAVE) return;
    estado = carregar();
    ouvinte();
  };
  window.addEventListener("storage", aoMudarEmOutraAba);
  return () => {
    ouvintes.delete(ouvinte);
    window.removeEventListener("storage", aoMudarEmOutraAba);
  };
}

function alterar(mudanca: (atual: Estado) => Estado) {
  estado = mudanca(obter());
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(estado));
  } catch {
    // Sem espaço ou sem permissão: o dado vale até fechar o app.
  }
  avisar();
}

function alterarDia(dia: string, mudanca: (atual: Dia) => Dia) {
  alterar((atual) => ({ ...atual, dias: { ...atual.dias, [dia]: mudanca(atual.dias[dia] ?? DIA_VAZIO) } }));
}

/** Estado do app; `null` enquanto a página ainda não leu o aparelho. */
export function useEstado(): Estado | null {
  return useSyncExternalStore(assinar, obter, () => null);
}

function assinarRelogio(ouvinte: () => void) {
  const intervalo = window.setInterval(ouvinte, 30_000);
  document.addEventListener("visibilitychange", ouvinte);
  return () => {
    window.clearInterval(intervalo);
    document.removeEventListener("visibilitychange", ouvinte);
  };
}

/** Dia de hoje no aparelho; muda sozinho à meia-noite. `null` antes de a página carregar. */
export function useHoje(): string | null {
  return useSyncExternalStore(assinarRelogio, () => chaveDoDia(new Date()), () => null);
}

export function novoId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export const acoes = {
  criarJogador(perfil: Perfil, pesoKg: number) {
    alterar((atual) => ({
      ...atual,
      perfil,
      pesagens: [...atual.pesagens.filter((p) => p.dia !== perfil.iniciadoEm), { dia: perfil.iniciadoEm, kg: pesoKg }],
      nivelVisto: 1,
      penalidadeVistaAte: null,
    }));
  },
  atualizarPerfil(mudancas: Partial<Omit<Perfil, "iniciadoEm">>) {
    alterar((atual) => (atual.perfil ? { ...atual, perfil: { ...atual.perfil, ...mudancas } } : atual));
  },
  adicionarItem(dia: string, item: Omit<ItemRefeicao, "id">) {
    alterarDia(dia, (atual) => ({ ...atual, itens: [...atual.itens, { ...item, id: novoId() }] }));
  },
  removerItem(dia: string, id: string) {
    alterarDia(dia, (atual) => ({ ...atual, itens: atual.itens.filter((item) => item.id !== id) }));
  },
  adicionarAtividade(dia: string, atividade: Omit<ItemAtividade, "id">) {
    alterarDia(dia, (atual) => ({ ...atual, atividades: [...atual.atividades, { ...atividade, id: novoId() }] }));
  },
  removerAtividade(dia: string, id: string) {
    alterarDia(dia, (atual) => ({ ...atual, atividades: atual.atividades.filter((a) => a.id !== id) }));
  },
  somarAgua(dia: string, ml: number) {
    alterarDia(dia, (atual) => ({ ...atual, aguaMl: Math.max(0, atual.aguaMl + ml) }));
  },
  registrarPeso(dia: string, kg: number) {
    alterar((atual) => ({ ...atual, pesagens: [...atual.pesagens.filter((p) => p.dia !== dia), { dia, kg }] }));
  },
  /** A última pesagem não sai: sem peso não há meta. */
  removerPesagem(dia: string) {
    alterar((atual) =>
      atual.pesagens.length > 1 ? { ...atual, pesagens: atual.pesagens.filter((p) => p.dia !== dia) } : atual,
    );
  },
  adicionarAlimentoProprio(alimento: Omit<Alimento, "id" | "categoria">): Alimento {
    const novo: Alimento = { ...alimento, id: `proprio-${novoId()}`, categoria: "Meus alimentos" };
    alterar((atual) => ({ ...atual, alimentosProprios: [...atual.alimentosProprios, novo] }));
    return novo;
  },
  removerAlimentoProprio(id: string) {
    alterar((atual) => ({ ...atual, alimentosProprios: atual.alimentosProprios.filter((a) => a.id !== id) }));
  },
  marcarNivelVisto(nivel: number) {
    alterar((atual) => (atual.nivelVisto === nivel ? atual : { ...atual, nivelVisto: nivel }));
  },
  marcarPenalidadeVista(ate: string) {
    alterar((atual) => ({ ...atual, penalidadeVistaAte: ate }));
  },
  exportar(): string {
    return JSON.stringify(obter(), null, 2);
  },
  /** Troca tudo pelo conteúdo da cópia. Devolve `false` quando o arquivo não é deste app. */
  importar(conteudo: string): boolean {
    let lido: Estado | null = null;
    try {
      lido = lerEstado(JSON.parse(conteudo));
    } catch {
      lido = null;
    }
    if (!lido) return false;
    const novo = lido;
    alterar(() => novo);
    return true;
  },
  apagarTudo() {
    alterar(() => ESTADO_INICIAL);
  },
};
