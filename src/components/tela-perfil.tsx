"use client";

import { useRef, useState } from "react";
import type { Estado, Perfil } from "@/dominio/tipos.ts";
import { FATOR_BASE, idadeEm, perdaSemanalKg } from "@/dominio/metabolismo.ts";
import { RANKS } from "@/dominio/progresso.ts";
import { acoes } from "@/lib/armazenamento";
import { alvosDoDia, inteiro, umaCasa } from "@/lib/formato";
import { LIMITES, OPCOES_DE_RITMO, SEXOS } from "@/components/despertar";
import { Botao, Campo, Janela, Opcoes, lerNumero } from "@/components/ui/base";

export function TelaPerfil({ estado, perfil, hoje }: { estado: Estado; perfil: Perfil; hoje: string }) {
  const [nome, setNome] = useState(perfil.nome);
  const [idade, setIdade] = useState(String(idadeEm(perfil, hoje)));
  const [altura, setAltura] = useState(String(perfil.alturaCm));
  const [aviso, setAviso] = useState<{ onde: "dados" | "copia"; tipo: "ok" | "erro"; texto: string } | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const alvos = alvosDoDia(estado, perfil, hoje);

  function salvar(evento: React.FormEvent) {
    evento.preventDefault();
    const anos = lerNumero(idade);
    const cm = lerNumero(altura);
    if (nome.trim() === "") return setAviso({ onde: "dados", tipo: "erro", texto: "Informe o nome." });
    if (anos === null || anos < LIMITES.idade.minimo || anos > LIMITES.idade.maximo) {
      return setAviso({ onde: "dados", tipo: "erro", texto: "Idade entre 18 e 90 anos." });
    }
    if (cm === null || cm < LIMITES.altura.minimo || cm > LIMITES.altura.maximo) {
      return setAviso({ onde: "dados", tipo: "erro", texto: "Altura em centímetros, entre 120 e 230." });
    }
    acoes.atualizarPerfil({ nome: nome.trim(), anoNascimento: Number(hoje.slice(0, 4)) - Math.floor(anos), alturaCm: cm });
    setAviso({ onde: "dados", tipo: "ok", texto: "Dados salvos." });
  }

  function exportar() {
    const endereco = URL.createObjectURL(new Blob([acoes.exportar()], { type: "application/json" }));
    const ligacao = document.createElement("a");
    ligacao.href = endereco;
    ligacao.download = `sistema-dieta-${hoje}.json`;
    ligacao.click();
    URL.revokeObjectURL(endereco);
  }

  async function importar(evento: React.ChangeEvent<HTMLInputElement>) {
    const escolhido = evento.target.files?.[0];
    evento.target.value = "";
    if (!escolhido) return;
    const ok = acoes.importar(await escolhido.text());
    setAviso(
      ok
        ? { onde: "copia", tipo: "ok", texto: "Cópia restaurada." }
        : { onde: "copia", tipo: "erro", texto: "Este arquivo não é uma cópia do Sistema." },
    );
  }

  return (
    <>
      <Janela titulo="Dados do jogador">
        <form onSubmit={salvar} className="space-y-4">
          <Campo rotulo="Nome" maxLength={30} value={nome} onChange={(e) => setNome(e.target.value)} />
          <Opcoes rotulo="Sexo" valor={perfil.sexo} opcoes={SEXOS} aoMudar={(sexo) => acoes.atualizarPerfil({ sexo })} />
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Idade" sufixo="anos" inputMode="numeric" value={idade} onChange={(e) => setIdade(e.target.value)} />
            <Campo rotulo="Altura" sufixo="cm" inputMode="numeric" value={altura} onChange={(e) => setAltura(e.target.value)} />
          </div>
          <Opcoes rotulo="Ritmo para secar" valor={perfil.ritmo} opcoes={OPCOES_DE_RITMO} aoMudar={(ritmo) => acoes.atualizarPerfil({ ritmo })} />
          <Botao type="submit" variante="contorno" className="w-full">
            Salvar dados
          </Botao>
        </form>
        {aviso?.onde === "dados" && (
          <p role="status" className={`mt-2 text-center text-sm ${aviso.tipo === "ok" ? "text-ok" : "text-perigo"}`}>
            {aviso.texto}
          </p>
        )}
        <p className="mt-2 text-xs text-suave">O peso é registrado na aba Evolução.</p>
      </Janela>

      <Janela titulo="Cálculo do Sistema">
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-suave">Metabolismo basal (Mifflin-St Jeor)</dt>
            <dd className="numero shrink-0">{inteiro(alvos.tmb)} kcal</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-suave">Gasto do dia sem exercício (× {umaCasa(FATOR_BASE)})</dt>
            <dd className="numero shrink-0">{inteiro(alvos.gastoBase)} kcal</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-suave">Meta de consumo (déficit de {inteiro(perfil.ritmo * 100)}%)</dt>
            <dd className="numero shrink-0 text-brilho">{inteiro(alvos.metaKcal)} kcal</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-suave">Perda estimada</dt>
            <dd className="numero shrink-0">{umaCasa(perdaSemanalKg(alvos))} kg/semana</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-suave">Proteína · Carboidrato · Gordura</dt>
            <dd className="numero shrink-0">
              {alvos.proteinaG} · {alvos.carboidratoG} · {alvos.gorduraG} g
            </dd>
          </div>
        </dl>
        {alvos.noPiso && (
          <p className="mt-3 text-xs text-ouro">
            A meta foi mantida no mínimo de segurança ({inteiro(alvos.metaKcal)} kcal): o déficit escolhido ficaria abaixo dele.
          </p>
        )}
        <p className="mt-3 text-xs text-suave">
          As atividades registradas somam kcal à meta do dia. Os valores são estimativas e não substituem a orientação de
          um nutricionista ou médico.
        </p>
      </Janela>

      <Janela titulo="Ranks">
        <ul className="flex justify-between text-center">
          {RANKS.map((faixa) => (
            <li key={faixa.rank}>
              <p className="numero text-xl text-ouro">{faixa.rank}</p>
              <p className="text-[10px] text-suave">Nv. {faixa.nivelMinimo}+</p>
            </li>
          ))}
        </ul>
      </Janela>

      {estado.alimentosProprios.length > 0 && (
        <Janela titulo="Meus alimentos">
          <ul className="divide-y divide-borda/40">
            {estado.alimentosProprios.map((alimento) => (
              <li key={alimento.id} className="flex items-center gap-2 py-1">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{alimento.nome}</p>
                  <p className="text-xs text-suave">{inteiro(alimento.kcal)} kcal por 100 g</p>
                </div>
                <button
                  type="button"
                  aria-label={`Remover ${alimento.nome}`}
                  onClick={() => acoes.removerAlimentoProprio(alimento.id)}
                  className="min-h-11 min-w-11 text-suave active:text-perigo"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </Janela>
      )}

      <Janela titulo="Cópia de segurança">
        <p className="mb-3 text-xs text-suave">
          Seus registros ficam só neste aparelho. Exporte uma cópia de vez em quando; limpar os dados do navegador apaga tudo.
        </p>
        <div className="flex gap-2">
          <Botao variante="contorno" className="flex-1" onClick={exportar}>
            Exportar
          </Botao>
          <Botao variante="contorno" className="flex-1" onClick={() => arquivo.current?.click()}>
            Restaurar
          </Botao>
          <input ref={arquivo} type="file" accept="application/json,.json" className="hidden" onChange={importar} />
        </div>
        {aviso?.onde === "copia" && (
          <p role="status" className={`mt-2 text-center text-sm ${aviso.tipo === "ok" ? "text-ok" : "text-perigo"}`}>
            {aviso.texto}
          </p>
        )}
        <div className="mt-3">
          {confirmando ? (
            <div className="flex items-center gap-2 text-sm">
              <span className="flex-1 text-perigo">Apagar todos os registros e o jogador?</span>
              <Botao variante="perigo" onClick={() => acoes.apagarTudo()}>
                Sim
              </Botao>
              <Botao variante="texto" onClick={() => setConfirmando(false)}>
                Não
              </Botao>
            </div>
          ) : (
            <Botao variante="perigo" className="w-full" onClick={() => setConfirmando(true)}>
              Apagar tudo
            </Botao>
          )}
        </div>
      </Janela>

    </>
  );
}
