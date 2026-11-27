namespace SistemaDieta.Api.Agente;

/// <summary>
/// Configuração do agente. A chave da Anthropic não fica aqui: é de cada jogador e chega em cada chamada.
/// </summary>
public sealed class AgenteOptions
{
    public const string Secao = "Agente";

    public string Modelo { get; set; } = "claude-opus-5-5";

    /// <summary>low, medium, high ou max.</summary>
    public string Esforco { get; set; } = "low";

    public int MaximoDeTokens { get; set; } = 16000;

    /// <summary>Quantas idas ao modelo uma fala pode custar (cada rodada de ferramentas é uma).</summary>
    public int MaximoDeRodadas { get; set; } = 6;

    /// <summary>Quantas falas anteriores entram na conversa enviada ao modelo.</summary>
    public int MaximoDeMensagens { get; set; } = 24;
}
