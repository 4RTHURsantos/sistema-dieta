"use client";

import { useEffect, useRef, useState } from "react";
import type { AcaoDoAgente, JanelaDoAgente } from "@/dominio/agente.ts";
import { descreverAcao } from "@/dominio/agente.ts";
import type { Fala, Foto } from "@/lib/agente";
import { agente, prepararFoto, useConversa } from "@/lib/agente";
import { Barra, Botao, Campo, Janela } from "@/components/ui/base";
import { Digitado } from "@/components/ui/vivo";

const ATALHOS = [
  { rotulo: "O que falta hoje?", texto: "O que falta para eu fechar as missões de hoje?" },
  { rotulo: "Relatório do dia", texto: "Gere o relatório do dia de hoje." },
  { rotulo: "Relatório da semana", texto: "Gere o relatório dos últimos 7 dias." },
  { rotulo: "Sugerir refeição", texto: "Sugira a próxima refeição com as kcal e a proteína que me restam hoje." },
];

function Conectar() {
  const [chave, setChave] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [conferindo, setConferindo] = useState(false);

  async function conectar(evento: React.FormEvent) {
    evento.preventDefault();
    if (chave.trim() === "") return setErro("Cole a sua chave da Anthropic.");
    setConferindo(true);
    setErro(await agente.conectar(chave));
    setConferindo(false);
  }

  return (
    <>
      <Janela className="text-center">
        <p className="titulo-sistema text-lg">Sistema desconectado</p>
        <p className="mt-2 text-sm text-suave">
          A inteligência do Sistema usa a sua própria chave da Anthropic. Com ela conectada, você registra refeições por
          texto ou foto, tira dúvidas e pede relatórios.
        </p>
      </Janela>
      <Janela titulo="Conectar">
        <form onSubmit={conectar} className="space-y-3">
          <Campo
            rotulo="Chave da Anthropic"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-ant-..."
            value={chave}
            onChange={(e) => setChave(e.target.value)}
          />
          {erro && (
            <p role="alert" className="text-sm text-perigo">
              {erro}
            </p>
          )}
          <Botao type="submit" className="w-full" disabled={conferindo}>
            {conferindo ? "Conferindo…" : "Conectar"}
          </Botao>
        </form>
        <p className="mt-3 text-xs text-suave">
          A chave fica guardada só neste aparelho e segue em cada mensagem; o servidor do app não a armazena. O uso é
          cobrado na sua conta da Anthropic. Crie uma em platform.claude.com, em API keys.
        </p>
      </Janela>
    </>
  );
}

const MARCAS = {
  ok: { simbolo: "✓", cor: "var(--ok)", leitura: "Cumprido" },
  falha: { simbolo: "✕", cor: "var(--perigo)", leitura: "Não cumprido" },
  pendente: { simbolo: "…", cor: "var(--brilho)", leitura: "Pendente" },
  mais: { simbolo: "+", cor: "var(--ouro)", leitura: "Sugestão" },
} as const;

const VARIANTES = { padrao: "padrao", alerta: "perigo", conquista: "ouro" } as const;

function numeroCurto(valor: number): string {
  return valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

/** Janela desenhada a partir do que o agente pediu: destaques, medidores e lista com marcas. */
function JanelaDoSistema({ janela, atraso }: { janela: JanelaDoAgente; atraso: number }) {
  const cor = janela.variante === "alerta" ? "var(--perigo)" : janela.variante === "conquista" ? "var(--ouro)" : "var(--brilho)";
  return (
    <div className="animate-entrar" style={{ animationDelay: `${atraso}ms` }}>
      <Janela titulo={janela.titulo} variante={VARIANTES[janela.variante]}>
        {janela.texto && <p className="text-sm leading-relaxed">{janela.texto}</p>}
        {janela.numeros.length > 0 && (
          <dl className={`grid gap-2 text-center ${janela.numeros.length > 2 && janela.numeros.length !== 4 ? "grid-cols-3" : "grid-cols-2"} ${janela.texto ? "mt-3" : ""}`}>
            {janela.numeros.map((numero, indice) => (
              <div key={indice} className="animate-estourar border border-borda/60 px-1 py-2" style={{ animationDelay: `${atraso + 120 + indice * 80}ms` }}>
                <dd className="numero text-lg leading-tight" style={{ color: cor }}>
                  {numero.valor}
                </dd>
                <dt className="text-[10px] uppercase tracking-wider text-suave">{numero.rotulo}</dt>
              </div>
            ))}
          </dl>
        )}
        {janela.medidores.length > 0 && (
          <ul className={`space-y-2 ${janela.texto || janela.numeros.length > 0 ? "mt-3" : ""}`}>
            {janela.medidores.map((medidor, indice) => (
                <li key={indice}>
                  <div className="mb-1 flex justify-between gap-2 text-xs">
                    <span className="text-suave">{medidor.rotulo}</span>
                    <span className="numero">
                      {numeroCurto(medidor.atual)} / {numeroCurto(medidor.alvo)}
                      {medidor.unidade ? ` ${medidor.unidade}` : ""}
                    </span>
                  </div>
                  <Barra valor={medidor.atual} maximo={medidor.alvo} cor={cor} rotulo={medidor.rotulo} />
                </li>
            ))}
          </ul>
        )}
        {janela.itens.length > 0 && (
          <ul className={`space-y-1.5 ${janela.texto || janela.numeros.length > 0 || janela.medidores.length > 0 ? "mt-3 border-t border-borda/60 pt-3" : ""}`}>
            {janela.itens.map((item, indice) => {
              const marca = item.marca ? MARCAS[item.marca] : null;
              return (
                <li key={indice} className="animate-entrar flex items-start gap-2 text-sm" style={{ animationDelay: `${atraso + 150 + indice * 60}ms` }}>
                  {marca ? (
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border text-xs font-bold"
                      style={{ borderColor: marca.cor, color: marca.cor }}
                    >
                      {marca.simbolo}
                    </span>
                  ) : (
                    <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 bg-suave" />
                  )}
                  <span className="min-w-0 flex-1">
                    {marca && <span className="sr-only">{marca.leitura}: </span>}
                    {item.texto}
                  </span>
                  {item.detalhe && <span className="numero shrink-0 text-xs text-suave">{item.detalhe}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </Janela>
    </div>
  );
}

/** Janela automática com o que de fato entrou no diário (vem das ações aplicadas, não do texto do agente). */
function JanelaDeRegistro({ acoes }: { acoes: AcaoDoAgente[] }) {
  const kcal = acoes.reduce((soma, acao) => soma + (acao.tipo === "refeicao" ? acao.item.kcal : 0), 0);
  return (
    <div className="animate-entrar">
      <Janela
        titulo="Registro concluído"
        acao={kcal > 0 ? <span className="numero text-sm text-ok">+{Math.round(kcal).toLocaleString("pt-BR")} kcal</span> : undefined}
      >
        <ul className="space-y-1.5">
          {acoes.map((acao, indice) => (
            <li key={indice} className="animate-entrar flex items-start gap-2 text-sm" style={{ animationDelay: `${100 + indice * 70}ms` }}>
              <span aria-hidden="true" className="animate-estourar mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border border-ok text-xs font-bold text-ok" style={{ animationDelay: `${150 + indice * 70}ms` }}>
                ✓
              </span>
              <span className="min-w-0 flex-1">{descreverAcao(acao)}</span>
            </li>
          ))}
        </ul>
      </Janela>
    </div>
  );
}

function Balao({ fala, animar }: { fala: Fala; animar: boolean }) {
  if (fala.papel === "usuario") {
    return (
      <li className="animate-entrar flex justify-end">
        <div className="max-w-[85%] border border-borda bg-brilho/15 px-3 py-2 text-sm">
          {fala.comFoto && <p className="mb-1 text-xs uppercase tracking-wider text-brilho">Foto enviada</p>}
          <p className="whitespace-pre-wrap break-words">{fala.texto}</p>
        </div>
      </li>
    );
  }
  const acoes = fala.acoes ?? [];
  const janelas = fala.janelas ?? [];
  return (
    <li className="space-y-3">
      {acoes.length > 0 && <JanelaDeRegistro acoes={acoes} />}
      {janelas.map((janela, indice) => (
        <JanelaDoSistema key={indice} janela={janela} atraso={animar ? (indice + (acoes.length > 0 ? 1 : 0)) * 160 : 0} />
      ))}
      {fala.texto.trim() !== "" && (
        <div className="animate-entrar" style={{ animationDelay: animar ? `${(janelas.length + (acoes.length > 0 ? 1 : 0)) * 160}ms` : undefined }}>
          <div className={`janela ${fala.erro ? "janela-perigo" : ""} max-w-[92%] px-3 py-2 text-sm`}>
            <p className="whitespace-pre-wrap break-words leading-relaxed">
              <Digitado texto={fala.texto} animar={animar} />
            </p>
          </div>
        </div>
      )}
    </li>
  );
}

export function TelaSistema() {
  const conversa = useConversa();
  const [texto, setTexto] = useState("");
  const [foto, setFoto] = useState<Foto | null>(null);
  const [erroDaFoto, setErroDaFoto] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  // O que já estava na conversa ao abrir a aba aparece pronto; só o que chega depois é "digitado".
  const [antigas] = useState(() => new Set((conversa?.falas ?? []).map((fala) => fala.id)));
  const arquivo = useRef<HTMLInputElement>(null);
  const fim = useRef<HTMLDivElement>(null);
  const quantidade = conversa?.falas.length ?? 0;
  const enviando = conversa?.enviando ?? false;

  useEffect(() => {
    if (quantidade > 0) fim.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [quantidade, enviando]);

  if (!conversa) return null;
  if (!conversa.chave) return <Conectar />;

  function enviar(mensagem: string) {
    const dito = mensagem.trim();
    if ((dito === "" && !foto) || enviando) return;
    void agente.enviar(dito === "" ? "Registre o que aparece nesta foto." : dito, foto);
    setTexto("");
    setFoto(null);
    setErroDaFoto(null);
  }

  async function escolherFoto(evento: React.ChangeEvent<HTMLInputElement>) {
    const escolhido = evento.target.files?.[0];
    evento.target.value = "";
    if (!escolhido) return;
    try {
      setFoto(await prepararFoto(escolhido));
      setErroDaFoto(null);
    } catch {
      setErroDaFoto("Não foi possível ler esta imagem.");
    }
  }

  return (
    <>
      <Janela
        titulo="Sistema"
        acao={
          confirmando ? (
            <span className="flex items-center gap-1 text-xs">
              <span className="text-perigo">Remover a chave deste aparelho?</span>
              <button type="button" className="min-h-11 px-2 text-perigo" onClick={() => agente.desconectar()}>
                Sim
              </button>
              <button type="button" className="min-h-11 px-2 text-suave" onClick={() => setConfirmando(false)}>
                Não
              </button>
            </span>
          ) : (
            <span className="flex items-center gap-1 text-xs">
              {conversa.falas.length > 0 && (
                <button type="button" className="min-h-11 px-2 text-suave" onClick={() => agente.limpar()}>
                  Limpar
                </button>
              )}
              <button type="button" className="min-h-11 px-2 text-suave" onClick={() => setConfirmando(true)}>
                Desconectar
              </button>
            </span>
          )
        }
      >
        <p className="text-sm text-suave">
          Diga o que comeu, bebeu ou treinou e o Sistema registra. Também aceita foto do prato e perguntas sobre o seu dia.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {ATALHOS.map((atalho) => (
            <button
              key={atalho.rotulo}
              type="button"
              disabled={enviando}
              onClick={() => enviar(atalho.texto)}
              className="min-h-11 border border-borda bg-campo px-3 text-xs uppercase tracking-wider text-brilho transition active:scale-95 disabled:opacity-40"
            >
              {atalho.rotulo}
            </button>
          ))}
        </div>
      </Janela>

      {(conversa.falas.length > 0 || enviando) && (
        <ul className="space-y-3" aria-live="polite">
          {conversa.falas.map((fala) => (
            <Balao key={fala.id} fala={fala} animar={!antigas.has(fala.id)} />
          ))}
          {enviando && (
            <li className="animate-entrar">
              <div className="janela inline-flex items-center gap-2 px-3 py-3 text-xs uppercase tracking-wider text-brilho">
                Processando
                <span className="pontos-digitando" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              </div>
            </li>
          )}
        </ul>
      )}
      <div ref={fim} className="scroll-mb-44" />

      <form
        onSubmit={(evento) => {
          evento.preventDefault();
          enviar(texto);
        }}
        className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-[5] border border-borda bg-fundo/95 p-2 shadow-[0_0_22px_rgba(86,200,255,0.18)] backdrop-blur"
      >
        {(foto || erroDaFoto) && (
          <p className="mb-2 flex items-center justify-between gap-2 px-1 text-xs">
            <span className={erroDaFoto ? "text-perigo" : "text-ok"}>{erroDaFoto ?? "Foto anexada"}</span>
            {foto && (
              <button type="button" className="min-h-11 px-2 text-suave" onClick={() => setFoto(null)}>
                Remover foto
              </button>
            )}
          </p>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Anexar foto da refeição"
            onClick={() => arquivo.current?.click()}
            className="flex min-h-11 min-w-11 items-center justify-center border border-borda bg-campo text-brilho transition active:scale-95"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 8h3l2-3h6l2 3h3v11H4V8zm8 2.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z" />
            </svg>
          </button>
          <input ref={arquivo} type="file" accept="image/*" className="hidden" onChange={escolherFoto} />
          <input
            aria-label="Mensagem para o Sistema"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Ex.: almocei arroz, feijão e 2 ovos"
            maxLength={2000}
            enterKeyHint="send"
            className="min-h-11 w-full min-w-0 border border-borda bg-campo px-3 text-base text-texto outline-none placeholder:text-suave/60 focus:border-brilho"
          />
          <Botao type="submit" disabled={enviando || (texto.trim() === "" && !foto)} aria-label="Enviar">
            ›
          </Botao>
        </div>
      </form>
    </>
  );
}
