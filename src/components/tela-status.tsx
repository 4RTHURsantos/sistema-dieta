"use client";

import type { CSSProperties } from "react";
import type { Estado, Perfil } from "@/dominio/tipos.ts";
import { DIA_VAZIO } from "@/dominio/tipos.ts";
import type { Missao } from "@/dominio/missoes.ts";
import { MISSOES_PARA_EVITAR_PENALIDADE, XP_BONUS_TODAS, XP_PENALIDADE, calcularTotais } from "@/dominio/missoes.ts";
import type { Progresso } from "@/dominio/progresso.ts";
import { acoes } from "@/lib/armazenamento";
import { alvosDoDia, inteiro } from "@/lib/formato";
import { Barra, Botao, Janela } from "@/components/ui/base";
import { Contagem } from "@/components/ui/vivo";

const ATRIBUTOS: { id: keyof Progresso["atributos"]; rotulo: string; origem: string }[] = [
  { id: "forca", rotulo: "Força", origem: "treinos de força" },
  { id: "agilidade", rotulo: "Agilidade", origem: "cardio" },
  { id: "vitalidade", rotulo: "Vitalidade", origem: "água e proteína" },
  { id: "disciplina", rotulo: "Disciplina", origem: "dias na meta de kcal" },
  { id: "percepcao", rotulo: "Percepção", origem: "refeições registradas" },
];

function AnelDeKcal({ consumido, orcamento }: { consumido: number; orcamento: number }) {
  const raio = 52;
  const volta = 2 * Math.PI * raio;
  const fracao = orcamento > 0 ? Math.min(1, consumido / orcamento) : 0;
  const restante = orcamento - consumido;
  const acima = restante < 0;
  const cor = acima ? "var(--perigo)" : "var(--brilho)";
  return (
    <div className="relative h-36 w-36 shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={raio} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" />
        {fracao > 0 && (
        <circle
          cx="60"
          cy="60"
          r={raio}
          fill="none"
          stroke={cor}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${volta * fracao} ${volta}`}
          className="anel-vivo"
          style={{ filter: `drop-shadow(0 0 6px ${cor})`, transition: "stroke-dasharray 0.5s", "--de": volta * fracao } as CSSProperties}
        />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`numero text-3xl ${acima ? "text-perigo" : "text-texto"}`}>
          <Contagem valor={Math.abs(restante)} />
        </span>
        <span className="text-[11px] uppercase tracking-wider text-suave">{acima ? "kcal acima" : "kcal restantes"}</span>
      </div>
    </div>
  );
}

function LinhaDeMissao({ missao }: { missao: Missao }) {
  const marca = missao.estado === "concluida" ? "✓" : missao.estado === "falhou" ? "✕" : "";
  const cor = missao.estado === "concluida" ? "var(--ok)" : missao.estado === "falhou" ? "var(--perigo)" : "var(--brilho)";
  const situacao = missao.estado === "concluida" ? "Concluída" : missao.estado === "falhou" ? "Falhou" : "Em andamento";
  return (
    <li className="flex gap-3">
      <span
        key={missao.estado}
        aria-hidden="true"
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border text-sm font-bold ${marca ? "animate-estourar" : ""}`}
        style={{ borderColor: cor, color: cor }}
      >
        {marca}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-sm font-semibold">{missao.titulo}</p>
          <span className="numero shrink-0 text-xs text-ouro">+{missao.xp} XP</span>
        </div>
        <p className="text-xs text-suave">
          {missao.descricao} · <span className="sr-only">{situacao}. </span>
          <span className="numero text-texto">
            {inteiro(missao.atual)}/{inteiro(missao.alvo)}
          </span>{" "}
          {missao.unidade}
        </p>
        <div className="mt-1.5">
          <Barra valor={missao.atual} maximo={missao.alvo} cor={cor} rotulo={missao.titulo} />
        </div>
      </div>
    </li>
  );
}

export function TelaStatus({
  estado,
  perfil,
  hoje,
  progresso,
  aoAbrirDiario,
}: {
  estado: Estado;
  perfil: Perfil;
  hoje: string;
  progresso: Progresso;
  aoAbrirDiario: () => void;
}) {
  const dia = estado.dias[hoje] ?? DIA_VAZIO;
  const alvos = alvosDoDia(estado, perfil, hoje);
  const totais = calcularTotais(dia, alvos);
  const missoes = progresso.dias.at(-1)?.missoes ?? [];
  const macros = [
    { rotulo: "Proteína", atual: totais.proteina, alvo: alvos.proteinaG },
    { rotulo: "Carboidrato", atual: totais.carboidrato, alvo: alvos.carboidratoG },
    { rotulo: "Gordura", atual: totais.gordura, alvo: alvos.gorduraG },
  ];

  return (
    <>
      <Janela titulo="Status">
        <div className="flex items-center gap-4">
          <div className="rank-vivo flex h-16 w-16 shrink-0 flex-col items-center justify-center border border-ouro/70">
            <span className="text-[10px] uppercase tracking-widest text-suave">Rank</span>
            <span className="numero text-3xl leading-none text-ouro">{progresso.rank}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold">{perfil.nome}</p>
            <p className="text-sm text-suave">
              Nível <span className="numero text-xl text-brilho">{progresso.nivel}</span>
            </p>
          </div>
          <div className="text-right">
            <p className="numero text-2xl leading-none text-texto">{progresso.sequencia}</p>
            <p className="text-[10px] uppercase tracking-wider text-suave">dias seguidos</p>
          </div>
        </div>
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-xs text-suave">
            <span>XP</span>
            <span className="numero text-texto">
              <Contagem valor={progresso.xpNoNivel} /> / {inteiro(progresso.xpDoNivel)}
            </span>
          </div>
          <Barra valor={progresso.xpNoNivel} maximo={progresso.xpDoNivel} rotulo="Experiência no nível" brilhante />
        </div>
      </Janela>

      <Janela titulo="Energia do dia">
        <div className="flex items-center gap-4">
          <AnelDeKcal consumido={totais.kcal} orcamento={totais.orcamento} />
          <dl className="grid flex-1 grid-cols-1 gap-2 text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-suave">Meta</dt>
              <dd className="numero">{inteiro(alvos.metaKcal)} kcal</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-suave">Atividades</dt>
              <dd className="numero text-ok">+{inteiro(totais.kcalAtividades)} kcal</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-suave">Consumido</dt>
              <dd className="numero">{inteiro(totais.kcal)} kcal</dd>
            </div>
          </dl>
        </div>
        <ul className="mt-4 space-y-2">
          {macros.map((macro) => (
            <li key={macro.rotulo}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-suave">{macro.rotulo}</span>
                <span className="numero">
                  {inteiro(macro.atual)} / {inteiro(macro.alvo)} g
                </span>
              </div>
              <Barra valor={macro.atual} maximo={macro.alvo} rotulo={macro.rotulo} />
            </li>
          ))}
        </ul>
        <Botao className="mt-4 w-full" onClick={aoAbrirDiario}>
          Registrar no diário
        </Botao>
      </Janela>

      <Janela titulo="Missões diárias">
        <ul className="space-y-3">
          {missoes.map((missao) => (
            <LinhaDeMissao key={missao.id} missao={missao} />
          ))}
        </ul>
        <p className="mt-3 border-t border-borda pt-2 text-xs text-suave">
          Todas concluídas: <span className="numero text-ouro">+{XP_BONUS_TODAS} XP</span>. Menos de{" "}
          {MISSOES_PARA_EVITAR_PENALIDADE} no fim do dia: <span className="numero text-perigo">−{XP_PENALIDADE} XP</span>.
        </p>
      </Janela>

      <Janela titulo="Hidratação">
        <div className="mb-2 flex justify-between text-sm">
          <span className="text-suave">Água de hoje</span>
          <span className="numero">
            {inteiro(dia.aguaMl)} / {inteiro(alvos.aguaMl)} ml
          </span>
        </div>
        <Barra valor={dia.aguaMl} maximo={alvos.aguaMl} rotulo="Água de hoje" />
        <div className="mt-3 flex gap-2">
          <Botao variante="contorno" className="flex-1" onClick={() => acoes.somarAgua(hoje, 250)}>
            +250 ml
          </Botao>
          <Botao variante="contorno" className="flex-1" onClick={() => acoes.somarAgua(hoje, 500)}>
            +500 ml
          </Botao>
          <Botao variante="texto" aria-label="Tirar 250 ml" disabled={dia.aguaMl === 0} onClick={() => acoes.somarAgua(hoje, -250)}>
            −250
          </Botao>
        </div>
      </Janela>

      <Janela titulo="Atributos">
        <ul className="grid grid-cols-2 gap-x-4 gap-y-3">
          {ATRIBUTOS.map((atributo) => (
            <li key={atributo.id} className="flex items-baseline justify-between gap-2 border-b border-borda/50 pb-1">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{atributo.rotulo}</p>
                <p className="truncate text-[11px] text-suave">{atributo.origem}</p>
              </div>
              <span className="numero text-xl text-brilho">
                <Contagem valor={progresso.atributos[atributo.id]} />
              </span>
            </li>
          ))}
        </ul>
      </Janela>
    </>
  );
}
