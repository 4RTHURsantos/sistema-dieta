using System.Text.Json;
using SistemaDieta.Api.Alimentos;

namespace SistemaDieta.Api.Agente;

/// <summary>Uma fala da conversa. Papel: "usuario" ou "sistema".</summary>
public sealed record MensagemDoChat(
    string Papel,
    string Texto
);

/// <summary>Foto anexada à última fala do jogador, em base64.</summary>
public sealed record ImagemEnviada(
    string Tipo,
    string Dados
);

public sealed record AtividadeDoCatalogo(
    string Id,
    string Nome,
    string Tipo,
    double Met
);

/// <summary>
/// O que o app sabe do jogador neste instante. Os dados vivem no aparelho, então chegam a cada chamada.
/// </summary>
public sealed record ContextoDoJogador(
    string Hoje,
    string IniciadoEm,
    double PesoKg,
    JsonElement Resumo,
    List<AtividadeDoCatalogo>? Atividades,
    List<Alimento>? AlimentosProprios
);

public sealed record PedidoAoAgente(
    List<MensagemDoChat> Mensagens,
    ImagemEnviada? Imagem,
    ContextoDoJogador Contexto
);

/// <summary>
/// Registro que o agente decidiu fazer. A API não grava nada: devolve a ação e o app a aplica no aparelho.
/// Tipo: "refeicao", "atividade", "agua" ou "peso".
/// </summary>
public sealed record AcaoDoAgente
{
    public required string Tipo { get; init; }
    public required string Dia { get; init; }
    public string? Refeicao { get; init; }
    public string? Nome { get; init; }
    public double? Gramas { get; init; }
    public double? Kcal { get; init; }
    public double? Proteina { get; init; }
    public double? Carboidrato { get; init; }
    public double? Gordura { get; init; }
    public bool? Estimado { get; init; }
    public string? TipoDeAtividade { get; init; }
    public double? Minutos { get; init; }
    public double? Ml { get; init; }
    public double? Kg { get; init; }
}

public sealed record UsoDeTokens(
    long Entrada,
    long Saida,
    long LidosDoCache
);

public sealed record MedidorDaJanela(
    string Rotulo,
    double Atual,
    double Alvo,
    string? Unidade
);

public sealed record NumeroDaJanela(
    string Rotulo,
    string Valor
);

/// <summary>Marca: "ok", "falha", "pendente", "mais" ou nula.</summary>
public sealed record ItemDaJanela(
    string Texto,
    string? Detalhe,
    string? Marca
);

/// <summary>
/// Janela do Sistema que o agente pediu para mostrar: o app desenha barras, números e listas a partir dela.
/// Variante: "padrao", "alerta" ou "conquista".
/// </summary>
public sealed record JanelaDoAgente(
    string Variante,
    string Titulo,
    string? Texto,
    List<MedidorDaJanela> Medidores,
    List<NumeroDaJanela> Numeros,
    List<ItemDaJanela> Itens
);

public sealed record RespostaDoAgente(
    string Texto,
    List<AcaoDoAgente> Acoes,
    List<JanelaDoAgente> Janelas,
    UsoDeTokens Uso
);

public sealed record EstadoDoAgente(
    bool Pronto,
    string Modelo
);
