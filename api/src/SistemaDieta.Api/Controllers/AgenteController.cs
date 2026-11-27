using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SistemaDieta.Api.Agente;
using SistemaDieta.Api.Configurations;

namespace SistemaDieta.Api.Controllers;

[ApiController]
[Route("api/agente")]
[EnableRateLimiting(RateLimitConfiguration.Agente)]
public sealed class AgenteController(
    IAgenteService agente
) : ControllerBase
{
    /// <summary>Cabeçalho com a chave da Anthropic do jogador. Vem em cada chamada; a API não a guarda.</summary>
    public const string CabecalhoDaChave = "X-Chave-Anthropic";

    /// <summary>Confere se a chave do jogador é aceita pela Anthropic.</summary>
    [HttpPost("chave")]
    public async Task<IActionResult> VerificarChave(
        CancellationToken cancelamento
    )
    {
        await agente.VerificarChaveAsync(LerChave(), cancelamento);
        return NoContent();
    }

    /// <summary>Uma fala do jogador ao Sistema. Devolve o texto e os registros que o app deve aplicar.</summary>
    [HttpPost("mensagem")]
    [RequestSizeLimit(8_000_000)]
    public async Task<ActionResult<RespostaDoAgente>> Mensagem(
        PedidoAoAgente pedido,
        CancellationToken cancelamento
    ) => await agente.ResponderAsync(LerChave(), pedido, cancelamento);

    private string LerChave()
    {
        var chave = Request.Headers[CabecalhoDaChave].ToString().Trim();
        if (chave.Length == 0)
        {
            throw new ErroEsperado(401, "Informe a sua chave da Anthropic na aba Sistema.", "chave");
        }

        if (!chave.StartsWith("sk-ant-", StringComparison.Ordinal) || chave.Length is < 20 or > 300 || chave.Any(c => c is < '!' or > '~'))
        {
            throw new ErroEsperado(401, "Isso não parece uma chave da Anthropic (começa com sk-ant-).", "chave");
        }

        return chave;
    }
}
