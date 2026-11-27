"use client";

import { useEffect, useId, useRef } from "react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

/** Lê número digitado com vírgula ou ponto. `null` quando não é um número válido. */
export function lerNumero(texto: string): number | null {
  const limpo = texto.trim().replace(",", ".");
  if (limpo === "") return null;
  const valor = Number(limpo);
  return Number.isFinite(valor) && valor >= 0 ? valor : null;
}

export function Janela({
  titulo,
  acao,
  variante = "padrao",
  className = "",
  children,
}: {
  titulo?: string;
  acao?: ReactNode;
  variante?: "padrao" | "perigo" | "ouro";
  className?: string;
  children: ReactNode;
}) {
  const extra = variante === "perigo" ? "janela-perigo" : variante === "ouro" ? "janela-ouro" : "";
  return (
    <section className={`janela ${extra} p-4 ${className}`}>
      {titulo && (
        <header className="mb-3 flex items-center justify-between gap-3">
          <h2 className="titulo-sistema text-sm">{titulo}</h2>
          {acao}
        </header>
      )}
      {children}
    </section>
  );
}

type Variante = "primario" | "contorno" | "texto" | "perigo";

const ESTILOS: Record<Variante, string> = {
  primario: "bg-brilho text-fundo font-bold shadow-[0_0_18px_rgba(86,200,255,0.45)] active:brightness-90",
  contorno: "border border-borda text-brilho bg-campo active:bg-brilho/20",
  texto: "text-brilho active:bg-campo",
  perigo: "border border-perigo/60 text-perigo active:bg-perigo/15",
};

export function Botao({
  variante = "primario",
  className = "",
  type = "button",
  ...resto
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  return (
    <button
      type={type}
      className={`min-h-11 px-4 font-titulo text-base uppercase tracking-widest transition active:scale-[0.97] disabled:opacity-40 ${ESTILOS[variante]} ${className}`}
      {...resto}
    />
  );
}

export function Campo({
  rotulo,
  sufixo,
  className = "",
  ...resto
}: InputHTMLAttributes<HTMLInputElement> & { rotulo: string; sufixo?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-xs uppercase tracking-wider text-suave">
        {rotulo}
      </label>
      <div className="flex items-center border border-borda bg-campo focus-within:border-brilho">
        <input
          id={id}
          className="min-h-11 w-full min-w-0 bg-transparent px-3 text-base text-texto outline-none placeholder:text-suave/60"
          {...resto}
        />
        {sufixo && <span className="pr-3 text-sm text-suave">{sufixo}</span>}
      </div>
    </div>
  );
}

export function Opcoes<T extends string | number>({
  rotulo,
  valor,
  opcoes,
  aoMudar,
}: {
  rotulo: string;
  valor: T;
  opcoes: readonly { valor: T; rotulo: string }[];
  aoMudar: (valor: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-xs uppercase tracking-wider text-suave">{rotulo}</legend>
      <div className="flex gap-2">
        {opcoes.map((opcao) => (
          <button
            key={String(opcao.valor)}
            type="button"
            aria-pressed={opcao.valor === valor}
            onClick={() => aoMudar(opcao.valor)}
            className={`min-h-11 flex-1 border px-2 text-sm transition ${
              opcao.valor === valor ? "border-brilho bg-brilho/20 font-bold text-brilho" : "border-borda bg-campo text-suave"
            }`}
          >
            {opcao.rotulo}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Barra({
  valor,
  maximo,
  cor = "var(--brilho)",
  rotulo,
  brilhante = false,
}: {
  valor: number;
  maximo: number;
  cor?: string;
  rotulo: string;
  /** Reflexo passando pela barra (ex.: XP). */
  brilhante?: boolean;
}) {
  const fracao = maximo > 0 ? Math.min(1, Math.max(0, valor / maximo)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={rotulo}
      aria-valuenow={Math.round(valor)}
      aria-valuemin={0}
      aria-valuemax={Math.round(maximo)}
      className="h-2 w-full overflow-hidden bg-white/10"
    >
      <div
        className={`barra-viva h-full transition-[width] duration-700 ${brilhante ? "barra-brilhante" : ""}`}
        style={{ width: `${fracao * 100}%`, background: cor, boxShadow: `0 0 10px ${cor}` }}
      />
    </div>
  );
}

function useDialogo(aberta: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (aberta && !dialogo.open) {
      dialogo.showModal();
      // O navegador foca o primeiro botão (fechar); o que interessa é o primeiro campo.
      dialogo.querySelector<HTMLElement>("input, select")?.focus();
    }
    if (!aberta && dialogo.open) dialogo.close();
  }, [aberta]);
  return ref;
}

/** Gaveta que sobe de baixo, para registrar algo sem sair da tela. */
export function Folha({
  aberta,
  aoFechar,
  titulo,
  children,
}: {
  aberta: boolean;
  aoFechar: () => void;
  titulo: string;
  children: ReactNode;
}) {
  const ref = useDialogo(aberta);
  return (
    <dialog
      ref={ref}
      className="folha"
      aria-label={titulo}
      onClose={aoFechar}
      onClick={(evento) => {
        if (evento.target === evento.currentTarget) aoFechar();
      }}
    >
      {aberta && (
        <div className="janela flex max-h-[92dvh] flex-col p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <header className="mb-3 flex items-center justify-between gap-3">
            <h2 className="titulo-sistema text-sm">{titulo}</h2>
            <button type="button" onClick={aoFechar} aria-label="Fechar" className="min-h-11 min-w-11 text-xl text-suave">
              ✕
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </div>
      )}
    </dialog>
  );
}

/** Janela de aviso do Sistema, no meio da tela. */
export function Aviso({
  aberto,
  aoFechar,
  titulo,
  variante = "padrao",
  children,
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  variante?: "padrao" | "perigo" | "ouro";
  children: ReactNode;
}) {
  const ref = useDialogo(aberto);
  return (
    <dialog ref={ref} className="aviso" aria-label={titulo} onClose={aoFechar}>
      {aberto && (
        <Janela variante={variante} className="text-center">
          <p className="titulo-sistema mb-3 text-lg">{titulo}</p>
          {children}
          <Botao variante="contorno" className="mt-4 w-full" onClick={aoFechar}>
            Confirmar
          </Botao>
        </Janela>
      )}
    </dialog>
  );
}
