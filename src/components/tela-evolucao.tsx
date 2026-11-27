"use client";

import { useState } from "react";
import type { Estado, Pesagem } from "@/dominio/tipos.ts";
import { paraData } from "@/dominio/datas.ts";
import { pesoNoDia } from "@/dominio/metabolismo.ts";
import type { Progresso, ResumoDoDia } from "@/dominio/progresso.ts";
import { XP_PESAGEM } from "@/dominio/missoes.ts";
import { acoes } from "@/lib/armazenamento";
import { formatarDiaCurto, umaCasa } from "@/lib/formato";
import { LIMITES } from "@/components/despertar";
import { Botao, Campo, Janela, lerNumero } from "@/components/ui/base";
import { Contagem } from "@/components/ui/vivo";

const LARGURA = 320;
const ALTURA = 170;
const MARGEM = { esquerda: 34, direita: 46, topo: 14, base: 24 };
const UM_DIA = 86_400_000;

function GraficoDePeso({ pesagens }: { pesagens: Pesagem[] }) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const inicio = paraData(pesagens[0].dia).getTime();
  const dias = Math.max(1, Math.round((paraData(pesagens.at(-1)!.dia).getTime() - inicio) / UM_DIA));
  const pesos = pesagens.map((pesagem) => pesagem.kg);
  const minimo = Math.floor(Math.min(...pesos) - 0.5);
  const maximo = Math.ceil(Math.max(...pesos) + 0.5);
  const areaX = LARGURA - MARGEM.esquerda - MARGEM.direita;
  const areaY = ALTURA - MARGEM.topo - MARGEM.base;

  const pontos = pesagens.map((pesagem) => {
    const passados = Math.round((paraData(pesagem.dia).getTime() - inicio) / UM_DIA);
    return {
      ...pesagem,
      x: MARGEM.esquerda + (pesagens.length === 1 ? areaX / 2 : (passados / dias) * areaX),
      y: MARGEM.topo + (1 - (pesagem.kg - minimo) / (maximo - minimo)) * areaY,
    };
  });
  const ultimo = pontos.at(-1)!;
  const linhas = [minimo, (minimo + maximo) / 2, maximo];
  const destaque = ativo !== null ? pontos[ativo] : null;

  function aoApontar(evento: React.PointerEvent<SVGSVGElement>) {
    const caixa = evento.currentTarget.getBoundingClientRect();
    const x = ((evento.clientX - caixa.left) / caixa.width) * LARGURA;
    let maisPerto = 0;
    pontos.forEach((ponto, indice) => {
      if (Math.abs(ponto.x - x) < Math.abs(pontos[maisPerto].x - x)) maisPerto = indice;
    });
    setAtivo(maisPerto);
  }

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${LARGURA} ${ALTURA}`}
        className="w-full touch-pan-y"
        role="img"
        aria-label={`Evolução do peso: de ${umaCasa(pesos[0])} kg para ${umaCasa(ultimo.kg)} kg`}
        onPointerMove={aoApontar}
        onPointerDown={aoApontar}
        onPointerLeave={() => setAtivo(null)}
      >
        {linhas.map((valor) => {
          const y = MARGEM.topo + (1 - (valor - minimo) / (maximo - minimo)) * areaY;
          return (
            <g key={valor}>
              <line x1={MARGEM.esquerda} x2={LARGURA - MARGEM.direita} y1={y} y2={y} stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
              <text x={MARGEM.esquerda - 6} y={y + 4} textAnchor="end" fontSize="10" fill="var(--suave)">
                {umaCasa(valor)}
              </text>
            </g>
          );
        })}
        <text x={MARGEM.esquerda} y={ALTURA - 6} fontSize="10" fill="var(--suave)">
          {formatarDiaCurto(pesagens[0].dia)}
        </text>
        {pesagens.length > 1 && (
          <text x={LARGURA - MARGEM.direita} y={ALTURA - 6} textAnchor="end" fontSize="10" fill="var(--suave)">
            {formatarDiaCurto(ultimo.dia)}
          </text>
        )}
        {destaque && (
          <line x1={destaque.x} x2={destaque.x} y1={MARGEM.topo} y2={ALTURA - MARGEM.base} stroke="var(--suave)" strokeWidth="1" strokeDasharray="3 3" />
        )}
        <polyline
          points={pontos.map((ponto) => `${ponto.x},${ponto.y}`).join(" ")}
          fill="none"
          stroke="var(--serie)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          pathLength={1}
          className="linha-viva"
        />
        {pontos.map((ponto, indice) => (
          <circle
            key={ponto.dia}
            cx={ponto.x}
            cy={ponto.y}
            r={indice === ativo ? 5.5 : 4}
            fill="var(--serie)"
            stroke="var(--painel)"
            strokeWidth="2"
          />
        ))}
        <text x={ultimo.x + 8} y={ultimo.y + 4} fontSize="11" fontWeight="700" fill="var(--texto)">
          {umaCasa(ultimo.kg)}
        </text>
      </svg>
      {destaque && (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 border border-borda bg-fundo px-2 py-1 text-center text-xs"
          style={{ left: `${Math.min(82, Math.max(18, (destaque.x / LARGURA) * 100))}%` }}
        >
          <p className="numero text-sm">{umaCasa(destaque.kg)} kg</p>
          <p className="text-suave">{formatarDiaCurto(destaque.dia)}</p>
        </div>
      )}
    </div>
  );
}

function Calendario({ dias, aoAbrirDia }: { dias: ResumoDoDia[]; aoAbrirDia: (dia: string) => void }) {
  const recentes = dias.slice(-35);
  const vazios = recentes.length > 0 ? paraData(recentes[0].dia).getDay() : 0;
  return (
    <>
      <div className="grid grid-cols-7 gap-1 text-center">
        {["D", "S", "T", "Q", "Q", "S", "S"].map((letra, indice) => (
          <span key={indice} aria-hidden="true" className="text-[10px] text-suave">
            {letra}
          </span>
        ))}
        {Array.from({ length: vazios }, (_, indice) => (
          <span key={`vazio-${indice}`} />
        ))}
        {recentes.map((resumo) => {
          const kcal = resumo.missoes.find((missao) => missao.id === "kcal")?.estado ?? "andamento";
          const marca = kcal === "concluida" ? "✓" : kcal === "falhou" ? "✕" : "…";
          const cor = kcal === "concluida" ? "var(--ok)" : kcal === "falhou" ? "var(--perigo)" : "var(--brilho)";
          const leitura = kcal === "concluida" ? "meta de kcal cumprida" : kcal === "falhou" ? "meta de kcal não cumprida" : "em andamento";
          return (
            <button
              key={resumo.dia}
              type="button"
              onClick={() => aoAbrirDia(resumo.dia)}
              aria-label={`${formatarDiaCurto(resumo.dia)}: ${leitura}, ${resumo.concluidas} de ${resumo.missoes.length} missões`}
              className="flex aspect-square flex-col items-center justify-center border text-xs transition active:scale-90 active:bg-campo"
              style={{ borderColor: resumo.encerrado ? "rgba(86,190,255,0.25)" : "var(--brilho)" }}
            >
              <span className="text-suave">{Number(resumo.dia.slice(8))}</span>
              <span className="text-sm font-bold leading-none" style={{ color: cor }}>
                {marca}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-suave">
        <span className="font-bold text-ok">✓</span> dentro da meta de kcal · <span className="font-bold text-perigo">✕</span> fora da meta ·{" "}
        <span className="font-bold text-brilho">…</span> hoje. Toque num dia para abrir o registro.
      </p>
    </>
  );
}

export function TelaEvolucao({
  estado,
  hoje,
  progresso,
  aoAbrirDia,
}: {
  estado: Estado;
  hoje: string;
  progresso: Progresso;
  aoAbrirDia: (dia: string) => void;
}) {
  const [peso, setPeso] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const pesagens = [...estado.pesagens].sort((a, b) => a.dia.localeCompare(b.dia));
  const atual = pesoNoDia(pesagens, hoje) ?? 0;
  const inicial = pesagens[0]?.kg ?? atual;
  const diferenca = atual - inicial;
  const pesouHoje = pesagens.some((pesagem) => pesagem.dia === hoje);

  function registrar(evento: React.FormEvent) {
    evento.preventDefault();
    const kg = lerNumero(peso);
    if (kg === null || kg < LIMITES.peso.minimo || kg > LIMITES.peso.maximo) {
      return setErro("Peso em quilos, entre 35 e 300.");
    }
    acoes.registrarPeso(hoje, kg);
    setPeso("");
    setErro(null);
  }

  return (
    <>
      <Janela titulo="Peso corporal">
        <dl className="mb-3 grid grid-cols-3 gap-2 text-center">
          <div>
            <dd className="numero text-xl">{umaCasa(inicial)}</dd>
            <dt className="text-[10px] uppercase tracking-wider text-suave">Início (kg)</dt>
          </div>
          <div>
            <dd className="numero text-xl text-brilho">{umaCasa(atual)}</dd>
            <dt className="text-[10px] uppercase tracking-wider text-suave">Atual (kg)</dt>
          </div>
          <div>
            <dd className="numero text-xl">
              {diferenca > 0 ? "+" : diferenca < 0 ? "−" : ""}
              {umaCasa(Math.abs(diferenca))}
            </dd>
            <dt className="text-[10px] uppercase tracking-wider text-suave">Variação (kg)</dt>
          </div>
        </dl>
        {pesagens.length > 0 && <GraficoDePeso pesagens={pesagens} />}
        <form onSubmit={registrar} className="mt-3 flex items-end gap-2">
          <Campo
            className="flex-1"
            rotulo={pesouHoje ? "Corrigir o peso de hoje" : `Peso de hoje (+${XP_PESAGEM} XP)`}
            sufixo="kg"
            inputMode="decimal"
            value={peso}
            onChange={(e) => setPeso(e.target.value)}
          />
          <Botao type="submit">Registrar</Botao>
        </form>
        {erro && (
          <p role="alert" className="mt-2 text-sm text-perigo">
            {erro}
          </p>
        )}
        <details className="mt-3">
          <summary className="min-h-11 cursor-pointer py-3 text-xs uppercase tracking-wider text-suave">
            Pesagens ({pesagens.length})
          </summary>
          <table className="w-full text-sm">
            <thead className="sr-only">
              <tr>
                <th>Dia</th>
                <th>Peso</th>
                <th>Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borda/40">
              {[...pesagens].reverse().map((pesagem) => (
                <tr key={pesagem.dia}>
                  <td className="py-1 text-suave">{formatarDiaCurto(pesagem.dia)}</td>
                  <td className="numero py-1 text-right">{umaCasa(pesagem.kg)} kg</td>
                  <td className="w-11 text-right">
                    {pesagens.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remover pesagem de ${formatarDiaCurto(pesagem.dia)}`}
                        onClick={() => acoes.removerPesagem(pesagem.dia)}
                        className="min-h-11 min-w-11 text-suave active:text-perigo"
                      >
                        ✕
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </Janela>

      <Janela titulo="Sequência">
        <dl className="grid grid-cols-2 gap-2 text-center">
          <div>
            <dd className="numero text-3xl text-brilho">
              <Contagem valor={progresso.sequencia} />
            </dd>
            <dt className="text-[10px] uppercase tracking-wider text-suave">Dias seguidos na meta</dt>
          </div>
          <div>
            <dd className="numero text-3xl text-ouro">
              <Contagem valor={progresso.recorde} />
            </dd>
            <dt className="text-[10px] uppercase tracking-wider text-suave">Recorde</dt>
          </div>
        </dl>
      </Janela>

      <Janela titulo="Histórico">
        <Calendario dias={progresso.dias} aoAbrirDia={aoAbrirDia} />
      </Janela>
    </>
  );
}
