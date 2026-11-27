"use client";

import { useMemo, useState } from "react";
import type { Alimento, Estado, ItemRefeicao, Perfil, TipoRefeicao } from "@/dominio/tipos.ts";
import { DIA_VAZIO } from "@/dominio/tipos.ts";
import { somarDias } from "@/dominio/datas.ts";
import { buscarAlimentos, calcularPorcao } from "@/dominio/alimentos.ts";
import { ATIVIDADES, kcalDaAtividade } from "@/dominio/atividades.ts";
import { calcularTotais } from "@/dominio/missoes.ts";
import { acoes } from "@/lib/armazenamento";
import { TABELA } from "@/lib/tabela";
import { REFEICOES, alvosDoDia, formatarDia, inteiro, umaCasa } from "@/lib/formato";
import { Botao, Campo, Folha, Janela, lerNumero } from "@/components/ui/base";

type Recente = Omit<ItemRefeicao, "id" | "refeicao">;

/** Últimos alimentos registrados, sem repetir, para lançar de novo com um toque. */
function alimentosRecentes(estado: Estado, limite = 8): Recente[] {
  const vistos = new Set<string>();
  const recentes: Recente[] = [];
  const dias = Object.keys(estado.dias).sort().reverse();
  for (const dia of dias) {
    for (const item of [...estado.dias[dia].itens].reverse()) {
      const chave = `${item.nome}|${item.gramas}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      recentes.push({
        nome: item.nome,
        gramas: item.gramas,
        kcal: item.kcal,
        proteina: item.proteina,
        carboidrato: item.carboidrato,
        gordura: item.gordura,
      });
      if (recentes.length >= limite) return recentes;
    }
  }
  return recentes;
}

function BotaoRemover({ rotulo, aoRemover }: { rotulo: string; aoRemover: () => void }) {
  return (
    <button type="button" aria-label={rotulo} onClick={aoRemover} className="min-h-11 min-w-11 shrink-0 text-suave active:text-perigo">
      ✕
    </button>
  );
}

function FormularioDeAlimento({
  estado,
  dia,
  refeicao,
  aoConcluir,
}: {
  estado: Estado;
  dia: string;
  refeicao: TipoRefeicao;
  aoConcluir: () => void;
}) {
  const [termo, setTermo] = useState("");
  const [escolhido, setEscolhido] = useState<Alimento | null>(null);
  const [gramas, setGramas] = useState("100");
  const [criando, setCriando] = useState(false);
  const [novo, setNovo] = useState({ nome: "", kcal: "", proteina: "", carboidrato: "", gordura: "" });
  const [erro, setErro] = useState<string | null>(null);

  const todos = useMemo(() => [...estado.alimentosProprios, ...TABELA], [estado.alimentosProprios]);
  const achados = useMemo(() => buscarAlimentos(todos, termo), [todos, termo]);
  const recentes = useMemo(() => alimentosRecentes(estado), [estado]);

  if (escolhido) {
    const quantidade = lerNumero(gramas);
    const porcao = calcularPorcao(escolhido, quantidade ?? 0);
    const valida = quantidade !== null && quantidade > 0 && quantidade <= 5000;
    return (
      <form
        className="space-y-4"
        onSubmit={(evento) => {
          evento.preventDefault();
          if (!valida) return;
          acoes.adicionarItem(dia, { refeicao, nome: escolhido.nome, gramas: quantidade, ...porcao });
          aoConcluir();
        }}
      >
        <div>
          <p className="font-semibold">{escolhido.nome}</p>
          <p className="text-xs text-suave">
            {escolhido.categoria} · {inteiro(escolhido.kcal)} kcal por 100 g
          </p>
        </div>
        <Campo rotulo="Quantidade" sufixo="g" inputMode="decimal" autoFocus value={gramas} onChange={(e) => setGramas(e.target.value)} />
        <div className="flex gap-2">
          {[50, 100, 150, 200, 300].map((atalho) => (
            <button
              key={atalho}
              type="button"
              onClick={() => setGramas(String(atalho))}
              className="min-h-11 flex-1 border border-borda bg-campo text-sm text-suave"
            >
              {atalho} g
            </button>
          ))}
        </div>
        <dl className="grid grid-cols-4 gap-2 text-center">
          {[
            { rotulo: "kcal", valor: inteiro(porcao.kcal) },
            { rotulo: "Proteína", valor: `${umaCasa(porcao.proteina)} g` },
            { rotulo: "Carbo", valor: `${umaCasa(porcao.carboidrato)} g` },
            { rotulo: "Gordura", valor: `${umaCasa(porcao.gordura)} g` },
          ].map((celula) => (
            <div key={celula.rotulo} className="border border-borda/60 py-2">
              <dd className="numero text-lg">{celula.valor}</dd>
              <dt className="text-[10px] uppercase tracking-wider text-suave">{celula.rotulo}</dt>
            </div>
          ))}
        </dl>
        <div className="flex gap-2">
          <Botao variante="contorno" onClick={() => setEscolhido(null)}>
            Voltar
          </Botao>
          <Botao type="submit" className="flex-1" disabled={!valida}>
            Registrar
          </Botao>
        </div>
      </form>
    );
  }

  if (criando) {
    return (
      <form
        className="space-y-3"
        onSubmit={(evento) => {
          evento.preventDefault();
          const kcal = lerNumero(novo.kcal);
          if (novo.nome.trim() === "" || kcal === null) return setErro("Informe o nome e as kcal por 100 g.");
          const criado = acoes.adicionarAlimentoProprio({
            nome: novo.nome.trim(),
            kcal,
            proteina: lerNumero(novo.proteina) ?? 0,
            carboidrato: lerNumero(novo.carboidrato) ?? 0,
            gordura: lerNumero(novo.gordura) ?? 0,
          });
          setCriando(false);
          setErro(null);
          setEscolhido(criado);
        }}
      >
        <p className="text-xs text-suave">Valores por 100 g, como no rótulo. Fica salvo em “Meus alimentos”.</p>
        <Campo rotulo="Nome" autoFocus maxLength={80} value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Energia" sufixo="kcal" inputMode="decimal" value={novo.kcal} onChange={(e) => setNovo({ ...novo, kcal: e.target.value })} />
          <Campo rotulo="Proteína" sufixo="g" inputMode="decimal" value={novo.proteina} onChange={(e) => setNovo({ ...novo, proteina: e.target.value })} />
          <Campo rotulo="Carboidrato" sufixo="g" inputMode="decimal" value={novo.carboidrato} onChange={(e) => setNovo({ ...novo, carboidrato: e.target.value })} />
          <Campo rotulo="Gordura" sufixo="g" inputMode="decimal" value={novo.gordura} onChange={(e) => setNovo({ ...novo, gordura: e.target.value })} />
        </div>
        {erro && (
          <p role="alert" className="text-sm text-perigo">
            {erro}
          </p>
        )}
        <div className="flex gap-2">
          <Botao variante="contorno" onClick={() => setCriando(false)}>
            Voltar
          </Botao>
          <Botao type="submit" className="flex-1">
            Salvar alimento
          </Botao>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-3">
      <Campo
        rotulo="Buscar alimento"
        placeholder="Ex.: arroz cozido, frango, banana"
        autoFocus
        value={termo}
        onChange={(e) => setTermo(e.target.value)}
      />
      {termo.trim() === "" && recentes.length > 0 && (
        <div>
          <p className="mb-1 text-xs uppercase tracking-wider text-suave">Recentes (toque para repetir)</p>
          <ul className="divide-y divide-borda/40">
            {recentes.map((recente) => (
              <li key={`${recente.nome}|${recente.gramas}`}>
                <button
                  type="button"
                  className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left active:bg-campo"
                  onClick={() => {
                    acoes.adicionarItem(dia, { refeicao, ...recente });
                    aoConcluir();
                  }}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{recente.nome}</span>
                    <span className="text-xs text-suave">{inteiro(recente.gramas)} g</span>
                  </span>
                  <span className="numero shrink-0 text-sm">{inteiro(recente.kcal)} kcal</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {termo.trim() !== "" && (
        <ul className="divide-y divide-borda/40">
          {achados.map((alimento) => (
            <li key={alimento.id}>
              <button
                type="button"
                className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left active:bg-campo"
                onClick={() => setEscolhido(alimento)}
              >
                <span className="min-w-0">
                  <span className="block text-sm">{alimento.nome}</span>
                  <span className="text-xs text-suave">{alimento.categoria}</span>
                </span>
                <span className="numero shrink-0 text-sm text-suave">{inteiro(alimento.kcal)} kcal/100 g</span>
              </button>
            </li>
          ))}
          {achados.length === 0 && <li className="py-3 text-sm text-suave">Nada encontrado na tabela.</li>}
        </ul>
      )}
      <Botao variante="contorno" className="w-full" onClick={() => setCriando(true)}>
        Cadastrar alimento próprio
      </Botao>
    </div>
  );
}

function FormularioDeAtividade({ dia, pesoKg, aoConcluir }: { dia: string; pesoKg: number; aoConcluir: () => void }) {
  const [atividadeId, setAtividadeId] = useState(ATIVIDADES[0].id);
  const [minutos, setMinutos] = useState("30");
  const [kcalInformada, setKcalInformada] = useState("");
  const atividade = ATIVIDADES.find((item) => item.id === atividadeId) ?? ATIVIDADES[0];
  const duracao = lerNumero(minutos);
  const estimada = kcalDaAtividade(atividade.met, pesoKg, duracao ?? 0);
  const informada = lerNumero(kcalInformada);
  const valida = duracao !== null && duracao > 0 && duracao <= 600 && (informada === null || informada <= 5000);

  return (
    <form
      className="space-y-4"
      onSubmit={(evento) => {
        evento.preventDefault();
        if (!valida) return;
        acoes.adicionarAtividade(dia, {
          nome: atividade.nome,
          tipo: atividade.tipo,
          minutos: Math.round(duracao),
          kcal: Math.round(informada ?? estimada),
        });
        aoConcluir();
      }}
    >
      <div>
        <label htmlFor="atividade" className="mb-1 block text-xs uppercase tracking-wider text-suave">
          Atividade
        </label>
        <select
          id="atividade"
          value={atividadeId}
          onChange={(e) => setAtividadeId(e.target.value)}
          className="min-h-11 w-full border border-borda bg-painel px-3 text-base text-texto outline-none focus:border-brilho"
        >
          {ATIVIDADES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.nome}
            </option>
          ))}
        </select>
      </div>
      <Campo rotulo="Duração" sufixo="min" inputMode="numeric" value={minutos} onChange={(e) => setMinutos(e.target.value)} />
      <div className="border border-borda/60 p-3 text-center">
        <p className="numero text-2xl text-ok">+{inteiro(estimada)} kcal</p>
        <p className="text-xs text-suave">
          Estimativa pelo seu peso ({umaCasa(pesoKg)} kg), já sem o gasto de repouso que entra na meta do dia.
        </p>
      </div>
      <Campo
        rotulo="Kcal do relógio ou aparelho (opcional)"
        sufixo="kcal"
        inputMode="numeric"
        placeholder="Deixe vazio para usar a estimativa"
        value={kcalInformada}
        onChange={(e) => setKcalInformada(e.target.value)}
      />
      <Botao type="submit" className="w-full" disabled={!valida}>
        Registrar
      </Botao>
    </form>
  );
}

export function TelaDiario({
  estado,
  perfil,
  hoje,
  dia,
  aoMudarDia,
}: {
  estado: Estado;
  perfil: Perfil;
  hoje: string;
  dia: string;
  aoMudarDia: (dia: string) => void;
}) {
  const [refeicaoAberta, setRefeicaoAberta] = useState<TipoRefeicao | null>(null);
  const [atividadeAberta, setAtividadeAberta] = useState(false);
  const registros = estado.dias[dia] ?? DIA_VAZIO;
  const alvos = alvosDoDia(estado, perfil, dia);
  const totais = calcularTotais(registros, alvos);
  const acima = totais.restante < 0;

  return (
    <>
      <Janela>
        <div className="flex items-center justify-between gap-2">
          <Botao variante="texto" aria-label="Dia anterior" disabled={dia <= perfil.iniciadoEm} onClick={() => aoMudarDia(somarDias(dia, -1))}>
            ‹
          </Botao>
          <div className="text-center">
            <p className="titulo-sistema text-sm">{dia === hoje ? "Hoje" : dia === somarDias(hoje, -1) ? "Ontem" : "Registro"}</p>
            <p className="text-xs text-suave first-letter:uppercase">{formatarDia(dia)}</p>
          </div>
          <Botao variante="texto" aria-label="Dia seguinte" disabled={dia >= hoje} onClick={() => aoMudarDia(somarDias(dia, 1))}>
            ›
          </Botao>
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div>
            <dd className="numero text-xl">{inteiro(totais.kcal)}</dd>
            <dt className="text-[10px] uppercase tracking-wider text-suave">Consumido</dt>
          </div>
          <div>
            <dd className="numero text-xl">{inteiro(totais.orcamento)}</dd>
            <dt className="text-[10px] uppercase tracking-wider text-suave">Meta + atividades</dt>
          </div>
          <div>
            <dd className={`numero text-xl ${acima ? "text-perigo" : "text-ok"}`}>{inteiro(Math.abs(totais.restante))}</dd>
            <dt className="text-[10px] uppercase tracking-wider text-suave">{acima ? "Acima" : "Restante"}</dt>
          </div>
        </dl>
      </Janela>

      {REFEICOES.map((refeicao) => {
        const itens = registros.itens.filter((item) => item.refeicao === refeicao.id);
        const soma = itens.reduce((total, item) => total + item.kcal, 0);
        return (
          <Janela
            key={refeicao.id}
            titulo={refeicao.rotulo}
            acao={<span className="numero text-sm text-suave">{inteiro(soma)} kcal</span>}
          >
            {itens.length > 0 && (
              <ul className="mb-2 divide-y divide-borda/40">
                {itens.map((item) => (
                  <li key={item.id} className="animate-entrar flex items-center gap-2 py-1">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{item.nome}</p>
                      <p className="text-xs text-suave">
                        {inteiro(item.gramas)} g · P {umaCasa(item.proteina)} · C {umaCasa(item.carboidrato)} · G {umaCasa(item.gordura)}
                      </p>
                    </div>
                    <span className="numero shrink-0 text-sm">{inteiro(item.kcal)} kcal</span>
                    <BotaoRemover rotulo={`Remover ${item.nome}`} aoRemover={() => acoes.removerItem(dia, item.id)} />
                  </li>
                ))}
              </ul>
            )}
            <Botao variante="contorno" className="w-full" onClick={() => setRefeicaoAberta(refeicao.id)}>
              + Adicionar alimento
            </Botao>
          </Janela>
        );
      })}

      <Janela titulo="Atividades" acao={<span className="numero text-sm text-ok">+{inteiro(totais.kcalAtividades)} kcal</span>}>
        {registros.atividades.length > 0 && (
          <ul className="mb-2 divide-y divide-borda/40">
            {registros.atividades.map((atividade) => (
              <li key={atividade.id} className="animate-entrar flex items-center gap-2 py-1">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{atividade.nome}</p>
                  <p className="text-xs text-suave">{inteiro(atividade.minutos)} min</p>
                </div>
                <span className="numero shrink-0 text-sm text-ok">+{inteiro(atividade.kcal)} kcal</span>
                <BotaoRemover rotulo={`Remover ${atividade.nome}`} aoRemover={() => acoes.removerAtividade(dia, atividade.id)} />
              </li>
            ))}
          </ul>
        )}
        <Botao variante="contorno" className="w-full" onClick={() => setAtividadeAberta(true)}>
          + Adicionar atividade
        </Botao>
      </Janela>

      <Folha
        aberta={refeicaoAberta !== null}
        aoFechar={() => setRefeicaoAberta(null)}
        titulo={REFEICOES.find((refeicao) => refeicao.id === refeicaoAberta)?.rotulo ?? "Refeição"}
      >
        {refeicaoAberta && (
          <FormularioDeAlimento estado={estado} dia={dia} refeicao={refeicaoAberta} aoConcluir={() => setRefeicaoAberta(null)} />
        )}
      </Folha>

      <Folha aberta={atividadeAberta} aoFechar={() => setAtividadeAberta(false)} titulo="Nova atividade">
        <FormularioDeAtividade dia={dia} pesoKg={alvos.pesoKg} aoConcluir={() => setAtividadeAberta(false)} />
      </Folha>
    </>
  );
}
