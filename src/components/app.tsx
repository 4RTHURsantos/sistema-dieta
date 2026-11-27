"use client";

import { useEffect, useMemo, useState } from "react";
import type { Estado, Perfil } from "@/dominio/tipos.ts";
import { somarDias } from "@/dominio/datas.ts";
import type { Missao } from "@/dominio/missoes.ts";
import { XP_PENALIDADE } from "@/dominio/missoes.ts";
import { calcularProgresso } from "@/dominio/progresso.ts";
import { acoes, useEstado, useHoje } from "@/lib/armazenamento";
import { formatarDia, formatarDiaCurto } from "@/lib/formato";
import { Aviso } from "@/components/ui/base";
import { Despertar } from "@/components/despertar";
import { TelaStatus } from "@/components/tela-status";
import { TelaDiario } from "@/components/tela-diario";
import { TelaEvolucao } from "@/components/tela-evolucao";
import { TelaPerfil } from "@/components/tela-perfil";
import { TelaSistema } from "@/components/tela-sistema";

type Aba = "status" | "diario" | "sistema" | "evolucao" | "perfil";

const ABAS: { id: Aba; rotulo: string; desenho: string }[] = [
  { id: "status", rotulo: "Status", desenho: "M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zm0 5a4 4 0 100 8 4 4 0 000-8z" },
  { id: "diario", rotulo: "Diário", desenho: "M6 3h12v18H6V3zm3 5h6M9 12h6M9 16h4" },
  { id: "sistema", rotulo: "Sistema", desenho: "M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2L12 3z" },
  { id: "evolucao", rotulo: "Evolução", desenho: "M4 19h16M5 15l4-5 4 3 6-8" },
  { id: "perfil", rotulo: "Jogador", desenho: "M12 12a4 4 0 100-8 4 4 0 000 8zm-7 9a7 7 0 0114 0" },
];

export function App() {
  const estado = useEstado();
  const hoje = useHoje();

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(() => {
        // Sem service worker o app só não abre offline.
      });
    }
  }, []);

  if (!estado || !hoje) {
    return (
      <main className="flex min-h-dvh items-center justify-center">
        <p className="titulo-sistema animate-pulsar text-sm">Iniciando o Sistema…</p>
      </main>
    );
  }
  if (!estado.perfil) return <Despertar hoje={hoje} />;
  return <Jogo estado={estado} perfil={estado.perfil} hoje={hoje} />;
}

function Jogo({ estado, perfil, hoje }: { estado: Estado; perfil: Perfil; hoje: string }) {
  const progresso = useMemo(() => calcularProgresso(estado, hoje), [estado, hoje]);
  const [aba, setAba] = useState<Aba>("status");
  const [diaEscolhido, setDiaEscolhido] = useState<string | null>(null);
  const diaDoDiario = diaEscolhido && diaEscolhido <= hoje ? diaEscolhido : hoje;

  // Registro apagado pode baixar o nível: acompanha, para a próxima subida avisar de novo.
  useEffect(() => {
    if (progresso.nivel < estado.nivelVisto) acoes.marcarNivelVisto(progresso.nivel);
  }, [progresso.nivel, estado.nivelVisto]);

  const missoesDeHoje = progresso.dias.at(-1)?.missoes ?? [];
  const feitasHoje = missoesDeHoje
    .filter((missao) => missao.estado === "concluida")
    .map((missao) => missao.id)
    .join(",");
  const [memoria, setMemoria] = useState({ dia: hoje, feitas: feitasHoje });
  const [recemConcluida, setRecemConcluida] = useState<Missao | null>(null);
  if (memoria.dia !== hoje || memoria.feitas !== feitasHoje) {
    const antes = memoria.dia === hoje ? memoria.feitas.split(",") : null;
    setMemoria({ dia: hoje, feitas: feitasHoje });
    const nova = antes && missoesDeHoje.find((missao) => missao.estado === "concluida" && !antes.includes(missao.id));
    if (nova) setRecemConcluida(nova);
  }
  useEffect(() => {
    if (!recemConcluida) return;
    const espera = window.setTimeout(() => setRecemConcluida(null), 3500);
    return () => window.clearTimeout(espera);
  }, [recemConcluida]);

  const penalidades = progresso.dias.filter(
    (dia) => dia.penalidade > 0 && dia.dia > (estado.penalidadeVistaAte ?? ""),
  );
  const subiuDeNivel = progresso.nivel > estado.nivelVisto;

  function trocarAba(nova: Aba) {
    setAba(nova);
    window.scrollTo(0, 0);
  }

  function abrirDiario(dia: string) {
    setDiaEscolhido(dia);
    trocarAba("diario");
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col">
      <header className="flex items-baseline justify-between px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <h1 className="titulo-sistema text-base">Sistema</h1>
        <p className="text-xs text-suave first-letter:uppercase">{formatarDia(hoje)}</p>
      </header>

      <main key={aba} className="cascata flex-1 space-y-4 px-4 pb-28">
        {aba === "status" && (
          <TelaStatus estado={estado} perfil={perfil} hoje={hoje} progresso={progresso} aoAbrirDiario={() => abrirDiario(hoje)} />
        )}
        {aba === "diario" && (
          <TelaDiario estado={estado} perfil={perfil} hoje={hoje} dia={diaDoDiario} aoMudarDia={setDiaEscolhido} />
        )}
        {aba === "evolucao" && (
          <TelaEvolucao estado={estado} hoje={hoje} progresso={progresso} aoAbrirDia={abrirDiario} />
        )}
        {aba === "sistema" && <TelaSistema />}
        {aba === "perfil" && <TelaPerfil estado={estado} perfil={perfil} hoje={hoje} />}
      </main>

      {recemConcluida && (
        <div role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-20 flex justify-center px-4">
          <div className="janela janela-ouro animate-subir-aviso px-4 py-3 text-center">
            <p className="titulo-sistema text-xs">Missão concluída</p>
            <p className="text-sm">
              {recemConcluida.titulo} <span className="numero text-ouro">+{recemConcluida.xp} XP</span>
            </p>
          </div>
        </div>
      )}

      <nav
        aria-label="Seções"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-borda bg-fundo/90 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <div className="mx-auto flex max-w-xl">
          {ABAS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={aba === item.id ? "page" : undefined}
              onClick={() => trocarAba(item.id)}
              className={`aba flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[10px] uppercase tracking-wider transition active:scale-95 ${
                aba === item.id ? "aba-ativa text-brilho" : "text-suave"
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={item.desenho} />
              </svg>
              {item.rotulo}
            </button>
          ))}
        </div>
      </nav>

      <Aviso
        aberto={penalidades.length > 0}
        aoFechar={() => acoes.marcarPenalidadeVista(somarDias(hoje, -1))}
        titulo="Penalidade"
        variante="perigo"
      >
        <p className="text-sm text-texto">Missões diárias não cumpridas:</p>
        <ul className="mt-2 space-y-1 text-sm">
          {penalidades.slice(-5).map((dia) => (
            <li key={dia.dia} className="flex justify-between gap-4">
              <span>
                {formatarDiaCurto(dia.dia)} · {dia.concluidas}/{dia.missoes.length} missões
              </span>
              <span className="numero text-perigo">−{dia.penalidade} XP</span>
            </li>
          ))}
        </ul>
        {penalidades.length > 5 && (
          <p className="mt-2 text-xs text-suave">
            e mais {penalidades.length - 5} dias (−{(penalidades.length - 5) * XP_PENALIDADE} XP)
          </p>
        )}
      </Aviso>

      <Aviso
        aberto={subiuDeNivel && penalidades.length === 0}
        aoFechar={() => acoes.marcarNivelVisto(progresso.nivel)}
        titulo="Você subiu de nível"
        variante="ouro"
      >
        <div className="relative mx-auto flex h-32 w-32 items-center justify-center">
          <span className="raios" aria-hidden="true" />
          <p className="numero animate-estourar relative text-5xl text-ouro">Nv. {progresso.nivel}</p>
        </div>
        <p className="mt-2 text-sm text-suave">Rank {progresso.rank}</p>
      </Aviso>
    </div>
  );
}
