export type Sexo = "masculino" | "feminino";

export type Perfil = {
  nome: string;
  sexo: Sexo;
  anoNascimento: number;
  alturaCm: number;
  /** Fração de déficit sobre o gasto base (0.10, 0.20, 0.25). */
  ritmo: number;
  /** Primeiro dia do jogador (AAAA-MM-DD). */
  iniciadoEm: string;
};

export type TipoRefeicao = "cafe" | "almoco" | "lanche" | "jantar";

export type ItemRefeicao = {
  id: string;
  refeicao: TipoRefeicao;
  nome: string;
  gramas: number;
  kcal: number;
  proteina: number;
  carboidrato: number;
  gordura: number;
};

export type TipoAtividade = "forca" | "cardio";

export type ItemAtividade = {
  id: string;
  nome: string;
  tipo: TipoAtividade;
  minutos: number;
  kcal: number;
};

export type Dia = {
  itens: ItemRefeicao[];
  atividades: ItemAtividade[];
  aguaMl: number;
};

export type Pesagem = {
  dia: string;
  kg: number;
};

/** Valores por 100 g. */
export type Alimento = {
  id: string;
  nome: string;
  categoria: string;
  kcal: number;
  proteina: number;
  carboidrato: number;
  gordura: number;
};

export type Estado = {
  versao: 1;
  perfil: Perfil | null;
  dias: Record<string, Dia>;
  pesagens: Pesagem[];
  alimentosProprios: Alimento[];
  /** Último nível que o jogador já viu na tela (para o aviso de subida). */
  nivelVisto: number;
  /** Último dia cuja penalidade já foi mostrada. */
  penalidadeVistaAte: string | null;
};

export const DIA_VAZIO: Dia = { itens: [], atividades: [], aguaMl: 0 };

export const ESTADO_INICIAL: Estado = {
  versao: 1,
  perfil: null,
  dias: {},
  pesagens: [],
  alimentosProprios: [],
  nivelVisto: 1,
  penalidadeVistaAte: null,
};
