"use client";

import { useEffect, useRef, useState } from "react";

function semMovimento(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Número que corre até o valor: do zero ao aparecer e do valor anterior quando muda. */
export function Contagem({ valor, duracao = 700 }: { valor: number; duracao?: number }) {
  const [mostrado, setMostrado] = useState(0);
  const anterior = useRef(0);

  useEffect(() => {
    const de = anterior.current;
    const inicio = performance.now();
    const tempo = semMovimento() ? 0 : duracao;
    let quadro = 0;
    const passo = (agora: number) => {
      const avanco = tempo === 0 ? 1 : Math.min(1, (agora - inicio) / tempo);
      const suave = 1 - Math.pow(1 - avanco, 3);
      const atual = de + (valor - de) * suave;
      anterior.current = atual;
      setMostrado(atual);
      if (avanco < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [valor, duracao]);

  return (
    <>
      <span aria-hidden="true">{Math.round(mostrado).toLocaleString("pt-BR")}</span>
      <span className="sr-only">{Math.round(valor).toLocaleString("pt-BR")}</span>
    </>
  );
}

/** Texto que aparece letra a letra, como mensagem de terminal. Leitores de tela recebem o texto inteiro. */
export function Digitado({ texto, animar }: { texto: string; animar: boolean }) {
  const [visiveis, setVisiveis] = useState(animar ? 0 : texto.length);
  const completo = visiveis >= texto.length;

  useEffect(() => {
    if (!animar || semMovimento()) {
      const quadro = requestAnimationFrame(() => setVisiveis(texto.length));
      return () => cancelAnimationFrame(quadro);
    }
    // No máximo ~1,5 s, por mais longo que seja o texto.
    const porPasso = Math.max(2, Math.ceil(texto.length / 90));
    const intervalo = window.setInterval(() => {
      setVisiveis((atual) => {
        if (atual + porPasso >= texto.length) window.clearInterval(intervalo);
        return Math.min(texto.length, atual + porPasso);
      });
    }, 16);
    return () => window.clearInterval(intervalo);
  }, [texto, animar]);

  return (
    <>
      <span aria-hidden="true">
        {texto.slice(0, visiveis)}
        {!completo && <span className="cursor-digitando" />}
        {/* O resto já ocupa o lugar, invisível: a mensagem não cresce (nem empurra a tela) enquanto é digitada. */}
        <span className="invisible">{texto.slice(visiveis)}</span>
      </span>
      <span className="sr-only">{texto}</span>
    </>
  );
}
