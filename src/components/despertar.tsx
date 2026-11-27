"use client";

import { useState } from "react";
import type { Sexo } from "@/dominio/tipos.ts";
import { RITMOS } from "@/dominio/metabolismo.ts";
import { acoes } from "@/lib/armazenamento";
import { Botao, Campo, Janela, Opcoes, lerNumero } from "@/components/ui/base";

export const LIMITES = {
  idade: { minimo: 18, maximo: 90 },
  altura: { minimo: 120, maximo: 230 },
  peso: { minimo: 35, maximo: 300 },
} as const;

export const SEXOS: { valor: Sexo; rotulo: string }[] = [
  { valor: "masculino", rotulo: "Masculino" },
  { valor: "feminino", rotulo: "Feminino" },
];

export const OPCOES_DE_RITMO = RITMOS.map((ritmo) => ({ valor: ritmo.valor, rotulo: ritmo.rotulo }));

function dentro(valor: number | null, limite: { minimo: number; maximo: number }): valor is number {
  return valor !== null && valor >= limite.minimo && valor <= limite.maximo;
}

/** Primeira abertura: o Sistema coleta os dados para calcular o gasto diário. */
export function Despertar({ hoje }: { hoje: string }) {
  const [nome, setNome] = useState("");
  const [sexo, setSexo] = useState<Sexo>("masculino");
  const [idade, setIdade] = useState("");
  const [altura, setAltura] = useState("");
  const [peso, setPeso] = useState("");
  const [ritmo, setRitmo] = useState<number>(0.2);
  const [erro, setErro] = useState<string | null>(null);

  function iniciar(evento: React.FormEvent) {
    evento.preventDefault();
    const anos = lerNumero(idade);
    const cm = lerNumero(altura);
    const kg = lerNumero(peso);
    if (nome.trim() === "") return setErro("Informe como o Sistema deve chamar você.");
    if (!dentro(anos, LIMITES.idade)) return setErro("Idade entre 18 e 90 anos.");
    if (!dentro(cm, LIMITES.altura)) return setErro("Altura em centímetros, entre 120 e 230.");
    if (!dentro(kg, LIMITES.peso)) return setErro("Peso em quilos, entre 35 e 300.");
    acoes.criarJogador(
      {
        nome: nome.trim(),
        sexo,
        anoNascimento: Number(hoje.slice(0, 4)) - Math.floor(anos),
        alturaCm: cm,
        ritmo,
        iniciadoEm: hoje,
      },
      kg,
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 px-4 py-8">
      <Janela className="animate-surgir text-center">
        <p className="titulo-sistema text-lg">O Sistema foi ativado</p>
        <p className="mt-2 text-sm text-suave">
          Informe seus dados. Com eles o Sistema calcula seu gasto diário de energia e define suas missões.
        </p>
      </Janela>

      <Janela titulo="Registro do jogador">
        <form onSubmit={iniciar} className="space-y-4">
          <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="given-name" maxLength={30} />
          <Opcoes rotulo="Sexo (para o cálculo do metabolismo)" valor={sexo} opcoes={SEXOS} aoMudar={setSexo} />
          <div className="grid grid-cols-3 gap-3">
            <Campo rotulo="Idade" sufixo="anos" inputMode="numeric" value={idade} onChange={(e) => setIdade(e.target.value)} />
            <Campo rotulo="Altura" sufixo="cm" inputMode="numeric" value={altura} onChange={(e) => setAltura(e.target.value)} />
            <Campo rotulo="Peso" sufixo="kg" inputMode="decimal" value={peso} onChange={(e) => setPeso(e.target.value)} />
          </div>
          <Opcoes rotulo="Ritmo para secar" valor={ritmo} opcoes={OPCOES_DE_RITMO} aoMudar={setRitmo} />
          <p className="text-xs text-suave">
            {RITMOS.find((item) => item.valor === ritmo)?.descricao} sobre o seu gasto diário. Dá para mudar depois.
          </p>
          {erro && (
            <p role="alert" className="text-sm text-perigo">
              {erro}
            </p>
          )}
          <Botao type="submit" className="w-full">
            Iniciar
          </Botao>
        </form>
      </Janela>
    </main>
  );
}
