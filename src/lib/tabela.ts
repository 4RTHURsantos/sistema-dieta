import type { Alimento } from "@/dominio/tipos.ts";
import taco from "@/dados/taco.json";
import complemento from "@/dados/complemento.json";

type LinhaTaco = [number, string, number, number, number, number, number];

/**
 * Tabela Brasileira de Composição de Alimentos (TACO, NEPA/UNICAMP, 4ª edição),
 * valores por 100 g. Gerada de `src/dados/taco.json`.
 */
const DA_TACO: Alimento[] = (taco.alimentos as LinhaTaco[]).map(
  ([id, nome, categoria, kcal, proteina, carboidrato, gordura]) => ({
    id: `taco-${id}`,
    nome,
    categoria: taco.categorias[categoria],
    kcal,
    proteina,
    carboidrato,
    gordura,
  }),
);

/**
 * Itens comuns que a TACO não traz (ou traz sem o valor de energia).
 * Valores médios de rótulo, por 100 g: aproximados. A API do agente lê o mesmo arquivo.
 */
const COMPLEMENTO: Alimento[] = complemento;

export const TABELA: Alimento[] = [...DA_TACO, ...COMPLEMENTO];
