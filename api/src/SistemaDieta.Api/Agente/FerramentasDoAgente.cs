using System.Globalization;
using System.Text.Json;
using SistemaDieta.Api.Alimentos;

namespace SistemaDieta.Api.Agente;

/// <summary>Descrição de uma ferramenta para o modelo: nome, quando usar e o esquema da entrada.</summary>
public sealed record DefinicaoDeFerramenta(
    string Nome,
    string Descricao,
    Dictionary<string, JsonElement> Propriedades,
    string[] Obrigatorios
);

public sealed record ResultadoDeFerramenta(
    string Texto,
    bool Erro
);

/// <summary>
/// Ferramentas do Sistema. Nenhuma grava nada: as de registro acumulam ações que o app aplica no aparelho.
/// Uma instância por chamada.
/// </summary>
public sealed class FerramentasDoAgente(
    TabelaDeAlimentos tabela,
    ContextoDoJogador contexto
)
{
    private static readonly string[] Refeicoes = ["cafe", "almoco", "lanche", "jantar"];
    private static readonly JsonSerializerOptions Saida = new(JsonSerializerDefaults.Web);

    private const int MaximoDeJanelas = 5;
    private static readonly string[] Variantes = ["padrao", "alerta", "conquista"];
    private static readonly string[] Marcas = ["ok", "falha", "pendente", "mais"];

    public List<AcaoDoAgente> Acoes { get; } = [];

    public List<JanelaDoAgente> Janelas { get; } = [];

    public static IReadOnlyList<DefinicaoDeFerramenta> Definicoes { get; } =
    [
        new(
            "buscar_alimentos",
            "Procura alimentos na tabela do app (TACO e os alimentos cadastrados pelo jogador) e devolve os valores por 100 g. Use antes de registrar uma refeição. Aceita vários termos de uma vez; cada termo é procurado por todas as suas palavras, sem acento, em qualquer ordem. Termos curtos acham mais: 'arroz cozido', 'frango peito grelhado', 'ovo cozido'.",
            new()
            {
                ["termos"] = Esquema(new { type = "array", items = new { type = "string" }, description = "Um termo por alimento." }),
            },
            ["termos"]),
        new(
            "registrar_refeicao",
            "Registra alimentos no diário do jogador. Envie os valores por 100 g de cada item (da tabela ou estimados) e a quantidade em gramas; o app calcula a porção.",
            new()
            {
                ["refeicao"] = Esquema(new { type = "string", @enum = Refeicoes }),
                ["dia"] = Esquema(new { type = "string", description = "AAAA-MM-DD. Omita para hoje." }),
                ["itens"] = Esquema(new
                {
                    type = "array",
                    items = new
                    {
                        type = "object",
                        properties = new
                        {
                            nome = new { type = "string", description = "Nome como deve aparecer no diário." },
                            gramas = new { type = "number" },
                            kcal_por_100g = new { type = "number" },
                            proteina_por_100g = new { type = "number" },
                            carboidrato_por_100g = new { type = "number" },
                            gordura_por_100g = new { type = "number" },
                            estimado = new { type = "boolean", description = "Verdadeiro quando os valores não vieram da tabela." },
                        },
                        required = new[] { "nome", "gramas", "kcal_por_100g", "proteina_por_100g", "carboidrato_por_100g", "gordura_por_100g" },
                    },
                }),
            },
            ["refeicao", "itens"]),
        new(
            "registrar_atividade",
            "Registra uma atividade física. Com atividade_id do catálogo e sem kcal, o app calcula as kcal pelo peso do jogador. Envie kcal quando o jogador informar o valor do relógio ou quando a atividade não estiver no catálogo.",
            new()
            {
                ["atividade_id"] = Esquema(new { type = "string", description = "Id do catálogo do bloco de estado, quando houver correspondência." }),
                ["nome"] = Esquema(new { type = "string" }),
                ["tipo"] = Esquema(new { type = "string", @enum = new[] { "forca", "cardio" } }),
                ["minutos"] = Esquema(new { type = "number" }),
                ["kcal"] = Esquema(new { type = "number", description = "Kcal extras da atividade, já sem o gasto de repouso." }),
                ["dia"] = Esquema(new { type = "string", description = "AAAA-MM-DD. Omita para hoje." }),
            },
            ["nome", "tipo", "minutos"]),
        new(
            "registrar_agua",
            "Soma água ao dia do jogador, em mililitros.",
            new()
            {
                ["ml"] = Esquema(new { type = "number" }),
                ["dia"] = Esquema(new { type = "string", description = "AAAA-MM-DD. Omita para hoje." }),
            },
            ["ml"]),
        new(
            "registrar_peso",
            "Registra o peso corporal do jogador em quilos. Um peso por dia: registrar de novo substitui.",
            new()
            {
                ["kg"] = Esquema(new { type = "number" }),
                ["dia"] = Esquema(new { type = "string", description = "AAAA-MM-DD. Omita para hoje." }),
            },
            ["kg"]),
        new(
            "exibir_janela",
            "Mostra ao jogador uma janela do Sistema, desenhada pelo app com barras, números e listas. É a forma principal de apresentar estado, análise, alerta, sugestão e relatório. Use só os blocos que fizerem sentido: 'medidores' viram barras de progresso (atual de alvo), 'numeros' viram destaques lado a lado, 'itens' viram uma lista com marca. Pode chamar mais de uma vez na mesma resposta (uma janela por assunto).",
            new()
            {
                ["variante"] = Esquema(new { type = "string", @enum = Variantes, description = "padrao (azul) para estado e análise; alerta (vermelho) para falha, risco ou meta estourada; conquista (dourado) para meta batida ou marco." }),
                ["titulo"] = Esquema(new { type = "string", description = "Curto, sem colchetes. Ex.: Estado do dia, Alerta de proteína, Relatório semanal." }),
                ["texto"] = Esquema(new { type = "string", description = "Opcional: uma ou duas frases secas dentro da janela." }),
                ["medidores"] = Esquema(new
                {
                    type = "array",
                    items = new
                    {
                        type = "object",
                        properties = new
                        {
                            rotulo = new { type = "string" },
                            atual = new { type = "number" },
                            alvo = new { type = "number" },
                            unidade = new { type = "string", description = "kcal, g, ml, min, dias..." },
                        },
                        required = new[] { "rotulo", "atual", "alvo" },
                    },
                }),
                ["numeros"] = Esquema(new
                {
                    type = "array",
                    description = "Até quatro destaques.",
                    items = new
                    {
                        type = "object",
                        properties = new
                        {
                            rotulo = new { type = "string", description = "Curto. Ex.: Restam, Sequência, Peso." },
                            valor = new { type = "string", description = "Já formatado e curto. Ex.: 1.385 kcal, 7 dias, -1,5 kg." },
                        },
                        required = new[] { "rotulo", "valor" },
                    },
                }),
                ["itens"] = Esquema(new
                {
                    type = "array",
                    items = new
                    {
                        type = "object",
                        properties = new
                        {
                            texto = new { type = "string" },
                            detalhe = new { type = "string", description = "Opcional, à direita. Ex.: 320 kcal, 64 g de proteína." },
                            marca = new { type = "string", @enum = Marcas, description = "ok = cumprido, falha = não cumprido, pendente = em aberto, mais = sugestão ou acréscimo." },
                        },
                        required = new[] { "texto" },
                    },
                }),
            },
            ["titulo"]),
    ];

    public ResultadoDeFerramenta Executar(
        string nome,
        IReadOnlyDictionary<string, JsonElement> entrada
    )
    {
        try
        {
            return nome switch
            {
                "buscar_alimentos" => BuscarAlimentos(entrada),
                "registrar_refeicao" => RegistrarRefeicao(entrada),
                "registrar_atividade" => RegistrarAtividade(entrada),
                "registrar_agua" => RegistrarAgua(entrada),
                "registrar_peso" => RegistrarPeso(entrada),
                "exibir_janela" => ExibirJanela(entrada),
                _ => new ResultadoDeFerramenta($"Ferramenta desconhecida: {nome}.", true),
            };
        }
        catch (EntradaInvalida erro)
        {
            return new ResultadoDeFerramenta(erro.Message, true);
        }
    }

    private ResultadoDeFerramenta BuscarAlimentos(
        IReadOnlyDictionary<string, JsonElement> entrada
    )
    {
        if (!entrada.TryGetValue("termos", out var termos) || termos.ValueKind != JsonValueKind.Array || termos.GetArrayLength() == 0)
        {
            throw new EntradaInvalida("Informe ao menos um termo em 'termos'.");
        }

        var todos = (contexto.AlimentosProprios ?? []).Concat(tabela.Alimentos).ToList();
        var resposta = new Dictionary<string, object>();
        foreach (var termo in termos.EnumerateArray().Take(12))
        {
            var texto = termo.ValueKind == JsonValueKind.String ? termo.GetString() ?? "" : "";
            resposta[texto] = TabelaDeAlimentos.Buscar(todos, texto)
                .Select(a => new
                {
                    nome = a.Nome,
                    kcal_por_100g = a.Kcal,
                    proteina_por_100g = a.Proteina,
                    carboidrato_por_100g = a.Carboidrato,
                    gordura_por_100g = a.Gordura,
                })
                .ToList();
        }

        return new ResultadoDeFerramenta(JsonSerializer.Serialize(resposta, Saida), false);
    }

    private ResultadoDeFerramenta RegistrarRefeicao(
        IReadOnlyDictionary<string, JsonElement> entrada
    )
    {
        var refeicao = Texto(entrada, "refeicao");
        if (!Refeicoes.Contains(refeicao))
        {
            throw new EntradaInvalida("'refeicao' deve ser cafe, almoco, lanche ou jantar.");
        }

        var dia = Dia(entrada);
        if (!entrada.TryGetValue("itens", out var itens) || itens.ValueKind != JsonValueKind.Array || itens.GetArrayLength() == 0)
        {
            throw new EntradaInvalida("Informe ao menos um item em 'itens'.");
        }

        // Valida tudo antes de registrar: ou a refeição entra inteira, ou não entra.
        var novas = new List<AcaoDoAgente>();
        foreach (var item in itens.EnumerateArray().Take(30))
        {
            if (item.ValueKind != JsonValueKind.Object)
            {
                throw new EntradaInvalida("Cada item deve ser um objeto.");
            }

            var campos = item.EnumerateObject().ToDictionary(p => p.Name, p => p.Value);
            var nome = Texto(campos, "nome");
            var gramas = Numero(campos, "gramas", 1, 5000);
            var fator = gramas / 100;
            novas.Add(new AcaoDoAgente
            {
                Tipo = "refeicao",
                Dia = dia,
                Refeicao = refeicao,
                Nome = nome.Length > 120 ? nome[..120] : nome,
                Gramas = Math.Round(gramas),
                Kcal = Math.Round(Numero(campos, "kcal_por_100g", 0, 900) * fator),
                Proteina = Math.Round(Numero(campos, "proteina_por_100g", 0, 100) * fator, 1),
                Carboidrato = Math.Round(Numero(campos, "carboidrato_por_100g", 0, 100) * fator, 1),
                Gordura = Math.Round(Numero(campos, "gordura_por_100g", 0, 100) * fator, 1),
                Estimado = campos.TryGetValue("estimado", out var estimado) && estimado.ValueKind == JsonValueKind.True,
            });
        }

        Acoes.AddRange(novas);
        return new ResultadoDeFerramenta(JsonSerializer.Serialize(new
        {
            registrado = novas.Select(a => new { nome = a.Nome, gramas = a.Gramas, kcal = a.Kcal, proteina = a.Proteina }),
            total_registrado_agora = new
            {
                kcal = novas.Sum(a => a.Kcal ?? 0),
                proteina = Math.Round(novas.Sum(a => a.Proteina ?? 0), 1),
                carboidrato = Math.Round(novas.Sum(a => a.Carboidrato ?? 0), 1),
                gordura = Math.Round(novas.Sum(a => a.Gordura ?? 0), 1),
            },
            observacao = "Some estes valores aos totais do bloco de estado para dizer o que resta no dia.",
        }, Saida), false);
    }

    private ResultadoDeFerramenta RegistrarAtividade(
        IReadOnlyDictionary<string, JsonElement> entrada
    )
    {
        var dia = Dia(entrada);
        var minutos = Numero(entrada, "minutos", 1, 600);
        var id = entrada.TryGetValue("atividade_id", out var bruto) && bruto.ValueKind == JsonValueKind.String ? bruto.GetString() : null;
        var doCatalogo = (contexto.Atividades ?? []).FirstOrDefault(a => a.Id == id);

        var nome = doCatalogo?.Nome ?? Texto(entrada, "nome");
        var tipo = doCatalogo?.Tipo ?? Texto(entrada, "tipo");
        if (tipo is not ("forca" or "cardio"))
        {
            throw new EntradaInvalida("'tipo' deve ser forca ou cardio.");
        }

        double kcal;
        if (entrada.ContainsKey("kcal") && entrada["kcal"].ValueKind == JsonValueKind.Number)
        {
            kcal = Numero(entrada, "kcal", 0, 5000);
        }
        else if (doCatalogo is not null)
        {
            // Mesma conta do app: desconta 1 MET, que já está no gasto base do dia.
            kcal = Math.Max(0, doCatalogo.Met - 1) * contexto.PesoKg * (minutos / 60);
        }
        else
        {
            throw new EntradaInvalida("Atividade fora do catálogo: envie 'kcal' com a sua estimativa.");
        }

        var acao = new AcaoDoAgente
        {
            Tipo = "atividade",
            Dia = dia,
            Nome = nome.Length > 80 ? nome[..80] : nome,
            TipoDeAtividade = tipo,
            Minutos = Math.Round(minutos),
            Kcal = Math.Round(kcal),
        };
        Acoes.Add(acao);
        return new ResultadoDeFerramenta(JsonSerializer.Serialize(new
        {
            registrado = new { nome = acao.Nome, minutos = acao.Minutos, kcal_somadas_a_meta = acao.Kcal },
        }, Saida), false);
    }

    private ResultadoDeFerramenta RegistrarAgua(
        IReadOnlyDictionary<string, JsonElement> entrada
    )
    {
        var acao = new AcaoDoAgente { Tipo = "agua", Dia = Dia(entrada), Ml = Math.Round(Numero(entrada, "ml", 50, 5000)) };
        Acoes.Add(acao);
        return new ResultadoDeFerramenta(JsonSerializer.Serialize(new { registrado_ml = acao.Ml }, Saida), false);
    }

    private ResultadoDeFerramenta RegistrarPeso(
        IReadOnlyDictionary<string, JsonElement> entrada
    )
    {
        var acao = new AcaoDoAgente { Tipo = "peso", Dia = Dia(entrada), Kg = Math.Round(Numero(entrada, "kg", 35, 300), 1) };
        Acoes.Add(acao);
        return new ResultadoDeFerramenta(JsonSerializer.Serialize(new { registrado_kg = acao.Kg }, Saida), false);
    }

    private ResultadoDeFerramenta ExibirJanela(
        IReadOnlyDictionary<string, JsonElement> entrada
    )
    {
        if (Janelas.Count >= MaximoDeJanelas)
        {
            throw new EntradaInvalida($"Limite de {MaximoDeJanelas} janelas por resposta atingido.");
        }

        var variante = entrada.TryGetValue("variante", out var bruta) && bruta.ValueKind == JsonValueKind.String ? bruta.GetString()! : "padrao";
        var medidores = Lista(entrada, "medidores", 6)
            .Where(m => m.TryGetValue("atual", out var atual) && atual.ValueKind == JsonValueKind.Number
                && m.TryGetValue("alvo", out var alvo) && alvo.ValueKind == JsonValueKind.Number)
            .Select(m => new MedidorDaJanela(
                Curto(TextoOpcional(m, "rotulo") ?? "", 40),
                Math.Round(m["atual"].GetDouble(), 1),
                Math.Round(m["alvo"].GetDouble(), 1),
                TextoOpcional(m, "unidade") is { } unidade ? Curto(unidade, 12) : null))
            .ToList();
        var numeros = Lista(entrada, "numeros", 4)
            .Where(n => TextoOpcional(n, "rotulo") is not null && TextoOpcional(n, "valor") is not null)
            .Select(n => new NumeroDaJanela(Curto(TextoOpcional(n, "rotulo")!, 24), Curto(TextoOpcional(n, "valor")!, 24)))
            .ToList();
        var itens = Lista(entrada, "itens", 12)
            .Where(i => TextoOpcional(i, "texto") is not null)
            .Select(i => new ItemDaJanela(
                Curto(TextoOpcional(i, "texto")!, 160),
                TextoOpcional(i, "detalhe") is { } detalhe ? Curto(detalhe, 40) : null,
                Marcas.Contains(TextoOpcional(i, "marca")) ? TextoOpcional(i, "marca") : null))
            .ToList();
        var texto = TextoOpcional(entrada, "texto");

        if (texto is null && medidores.Count == 0 && numeros.Count == 0 && itens.Count == 0)
        {
            throw new EntradaInvalida("A janela precisa de ao menos um conteúdo: texto, medidores, numeros ou itens.");
        }

        Janelas.Add(new JanelaDoAgente(
            Variantes.Contains(variante) ? variante : "padrao",
            Curto(Texto(entrada, "titulo"), 48),
            texto is null ? null : Curto(texto, 500),
            medidores,
            numeros,
            itens));
        return new ResultadoDeFerramenta("Janela exibida ao jogador.", false);
    }

    private static IEnumerable<Dictionary<string, JsonElement>> Lista(
        IReadOnlyDictionary<string, JsonElement> entrada,
        string campo,
        int limite
    ) => entrada.TryGetValue(campo, out var lista) && lista.ValueKind == JsonValueKind.Array
        ? lista.EnumerateArray()
            .Where(item => item.ValueKind == JsonValueKind.Object)
            .Take(limite)
            .Select(item => item.EnumerateObject().ToDictionary(p => p.Name, p => p.Value))
        : [];

    private static string? TextoOpcional(
        IReadOnlyDictionary<string, JsonElement> entrada,
        string campo
    ) => entrada.TryGetValue(campo, out var valor) && valor.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(valor.GetString())
        ? valor.GetString()!.Trim()
        : null;

    private static string Curto(
        string texto,
        int maximo
    ) => texto.Length > maximo ? texto[..maximo] : texto;

    /// <summary>Dia do registro: hoje quando omitido; nunca antes do início do jogador nem no futuro.</summary>
    private string Dia(
        IReadOnlyDictionary<string, JsonElement> entrada
    )
    {
        if (!entrada.TryGetValue("dia", out var bruto) || bruto.ValueKind != JsonValueKind.String || string.IsNullOrWhiteSpace(bruto.GetString()))
        {
            return contexto.Hoje;
        }

        var dia = bruto.GetString()!;
        if (!DiaValido(dia))
        {
            throw new EntradaInvalida("'dia' deve estar no formato AAAA-MM-DD.");
        }

        if (string.CompareOrdinal(dia, contexto.Hoje) > 0 || string.CompareOrdinal(dia, contexto.IniciadoEm) < 0)
        {
            throw new EntradaInvalida($"Só é possível registrar de {contexto.IniciadoEm} até {contexto.Hoje}.");
        }

        return dia;
    }

    public static bool DiaValido(
        string? dia
    ) => DateOnly.TryParseExact(dia, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);

    private static string Texto(
        IReadOnlyDictionary<string, JsonElement> entrada,
        string campo
    )
    {
        if (!entrada.TryGetValue(campo, out var valor) || valor.ValueKind != JsonValueKind.String || string.IsNullOrWhiteSpace(valor.GetString()))
        {
            throw new EntradaInvalida($"Informe '{campo}'.");
        }

        return valor.GetString()!.Trim();
    }

    private static double Numero(
        IReadOnlyDictionary<string, JsonElement> entrada,
        string campo,
        double minimo,
        double maximo
    )
    {
        if (!entrada.TryGetValue(campo, out var valor) || valor.ValueKind != JsonValueKind.Number)
        {
            throw new EntradaInvalida($"Informe '{campo}' como número.");
        }

        var numero = valor.GetDouble();
        if (double.IsNaN(numero) || numero < minimo || numero > maximo)
        {
            throw new EntradaInvalida($"'{campo}' deve ficar entre {minimo} e {maximo}.");
        }

        return numero;
    }

    private static JsonElement Esquema(
        object esquema
    ) => JsonSerializer.SerializeToElement(esquema);

    private sealed class EntradaInvalida(
        string mensagem
    ) : Exception(mensagem);
}
