/** Chave do dia no fuso do aparelho: AAAA-MM-DD. */
export function chaveDoDia(data: Date): string {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

export function paraData(chave: string): Date {
  const [ano, mes, dia] = chave.split("-").map(Number);
  return new Date(ano, mes - 1, dia, 12);
}

export function somarDias(chave: string, quantidade: number): string {
  const data = paraData(chave);
  data.setDate(data.getDate() + quantidade);
  return chaveDoDia(data);
}

/** Dias de `inicio` até `fim`, inclusive. Vazio quando `inicio` é depois de `fim`. */
export function intervaloDeDias(inicio: string, fim: string): string[] {
  const dias: string[] = [];
  for (let dia = inicio; dia <= fim; dia = somarDias(dia, 1)) {
    dias.push(dia);
  }
  return dias;
}

export function chaveValida(chave: unknown): chave is string {
  return typeof chave === "string" && /^\d{4}-\d{2}-\d{2}$/.test(chave) && chaveDoDia(paraData(chave)) === chave;
}
