namespace SistemaDieta.Api.Agente;

/// <summary>
/// Erro previsto (pedido inválido, agente desligado, modelo fora do ar). O handler devolve em ProblemDetails
/// com este status, sem tratar como falha da aplicação.
/// </summary>
public sealed class ErroEsperado(
    int status,
    string mensagem,
    string? campo = null
) : Exception(mensagem)
{
    public int Status { get; } = status;

    public string? Campo { get; } = campo;
}
