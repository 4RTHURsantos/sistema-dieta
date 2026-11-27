"use client";

import { useSyncExternalStore } from "react";
import type { AcaoDoAgente, JanelaDoAgente } from "@/dominio/agente.ts";
import { falaParaHistorico, lerAcoes, lerJanelas, montarContexto } from "@/dominio/agente.ts";
import { chaveDoDia } from "@/dominio/datas.ts";
import { calcularProgresso } from "@/dominio/progresso.ts";
import { acoes, estadoAtual, novoId } from "@/lib/armazenamento";

/** Endereço da API do agente. Em produção fica no mesmo site, em /api. */
const API = (process.env.NEXT_PUBLIC_API_AGENTE ?? "api").replace(/\/$/, "");
/** A chave da Anthropic é de cada jogador e fica só neste aparelho, fora da cópia de segurança. */
const CHAVE = "sistema-dieta:chave-anthropic";
const CABECALHO = "X-Chave-Anthropic";

export type Foto = { tipo: string; dados: string };

export type Fala = {
  id: string;
  papel: "usuario" | "sistema";
  texto: string;
  comFoto?: boolean;
  acoes?: AcaoDoAgente[];
  janelas?: JanelaDoAgente[];
  erro?: boolean;
};

type Conversa = { falas: Fala[]; enviando: boolean; chave: string | null };

let conversa: Conversa | null = null;
const ouvintes = new Set<() => void>();

function lerChave(): string | null {
  try {
    return window.localStorage.getItem(CHAVE);
  } catch {
    return null;
  }
}

function obter(): Conversa {
  if (conversa === null) conversa = { falas: [], enviando: false, chave: lerChave() };
  return conversa;
}

function alterar(mudanca: Partial<Conversa>) {
  conversa = { ...obter(), ...mudanca };
  for (const ouvinte of ouvintes) ouvinte();
}

function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

/** Conversa com o Sistema. Vale enquanto o app está aberto; `null` antes de a página carregar. */
export function useConversa(): Conversa | null {
  return useSyncExternalStore(assinar, obter, () => null);
}

class FalhaDaApi extends Error {
  status: number;
  campo: string | null;

  constructor(status: number, mensagem: string, campo: string | null) {
    super(mensagem);
    this.status = status;
    this.campo = campo;
  }
}

async function chamar(caminho: string, chave: string, corpo?: unknown): Promise<unknown> {
  let resposta: Response;
  try {
    resposta = await fetch(`${API}${caminho}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", [CABECALHO]: chave },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new FalhaDaApi(0, "Sem conexão com o Sistema. Confira a internet e tente de novo.", null);
  }
  if (resposta.status === 204) return null;
  const dados: unknown = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const problema = (dados ?? {}) as { title?: unknown; campo?: unknown };
    throw new FalhaDaApi(
      resposta.status,
      typeof problema.title === "string" ? problema.title : "O Sistema não respondeu. Tente de novo.",
      typeof problema.campo === "string" ? problema.campo : null,
    );
  }
  return dados;
}

function aplicar(lista: AcaoDoAgente[]) {
  for (const acao of lista) {
    if (acao.tipo === "refeicao") acoes.adicionarItem(acao.dia, acao.item);
    else if (acao.tipo === "atividade") acoes.adicionarAtividade(acao.dia, acao.atividade);
    else if (acao.tipo === "agua") acoes.somarAgua(acao.dia, acao.ml);
    else acoes.registrarPeso(acao.dia, acao.kg);
  }
}

export const agente = {
  /** Confere a chave na Anthropic e, se aceita, guarda neste aparelho. Devolve a mensagem de erro, se houver. */
  async conectar(chave: string): Promise<string | null> {
    const limpa = chave.trim();
    try {
      await chamar("/agente/chave", limpa);
    } catch (falha) {
      return falha instanceof FalhaDaApi ? falha.message : "Não foi possível conferir a chave.";
    }
    try {
      window.localStorage.setItem(CHAVE, limpa);
    } catch {
      // Sem armazenamento: a chave vale até fechar o app.
    }
    alterar({ chave: limpa });
    return null;
  },

  desconectar() {
    try {
      window.localStorage.removeItem(CHAVE);
    } catch {
      // Nada a remover.
    }
    alterar({ chave: null, falas: [] });
  },

  limpar() {
    alterar({ falas: [] });
  },

  async enviar(texto: string, foto: Foto | null = null) {
    const atual = obter();
    const estado = estadoAtual();
    if (atual.enviando || !atual.chave || !estado.perfil) return;

    const agora = new Date();
    const hoje = chaveDoDia(agora);
    const hora = `${String(agora.getHours()).padStart(2, "0")}:${String(agora.getMinutes()).padStart(2, "0")}`;
    const contexto = montarContexto(estado, hoje, hora, calcularProgresso(estado, hoje));
    if (!contexto) return;

    const falas: Fala[] = [...atual.falas, { id: novoId(), papel: "usuario", texto, comFoto: foto !== null }];
    alterar({ falas, enviando: true });

    try {
      const resposta = (await chamar("/agente/mensagem", atual.chave, {
        // Falas com erro não vão para o modelo: não foram ditas por ele.
        mensagens: falas
          .filter((fala) => !fala.erro)
          .map((fala) => ({
            papel: fala.papel,
            texto: fala.papel === "sistema" ? falaParaHistorico(fala.texto, fala.janelas ?? [], fala.acoes ?? []) : fala.texto,
          })),
        imagem: foto,
        contexto,
      })) as { texto?: unknown; acoes?: unknown; janelas?: unknown } | null;

      const registros = lerAcoes(resposta?.acoes, contexto.iniciadoEm, hoje);
      aplicar(registros);
      alterar({
        enviando: false,
        falas: [
          ...falas,
          {
            id: novoId(),
            papel: "sistema",
            texto: typeof resposta?.texto === "string" ? resposta.texto : "",
            acoes: registros,
            janelas: lerJanelas(resposta?.janelas),
          },
        ],
      });
    } catch (falha) {
      const mensagem = falha instanceof FalhaDaApi ? falha.message : "Falha inesperada ao falar com o Sistema.";
      alterar({
        enviando: false,
        falas: [...falas, { id: novoId(), papel: "sistema", texto: `[Erro] ${mensagem}`, erro: true }],
      });
    }
  },
};

const LADO_MAXIMO = 1280;

/** Reduz a foto antes de enviar: menos dados no celular e menos tokens na chave do jogador. */
export async function prepararFoto(arquivo: File): Promise<Foto> {
  const imagem = await createImageBitmap(arquivo);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagem.width, imagem.height));
  const tela = document.createElement("canvas");
  tela.width = Math.round(imagem.width * escala);
  tela.height = Math.round(imagem.height * escala);
  tela.getContext("2d")?.drawImage(imagem, 0, 0, tela.width, tela.height);
  imagem.close();
  const endereco = tela.toDataURL("image/jpeg", 0.82);
  return { tipo: "image/jpeg", dados: endereco.slice(endereco.indexOf(",") + 1) };
}
