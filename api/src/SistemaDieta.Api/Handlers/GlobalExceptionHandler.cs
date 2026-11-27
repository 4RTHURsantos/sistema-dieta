using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using SistemaDieta.Api.Agente;

namespace SistemaDieta.Api.Handlers;

public sealed class GlobalExceptionHandler(
    ILogger<GlobalExceptionHandler> logger,
    IProblemDetailsService problemDetails
) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext contexto,
        Exception excecao,
        CancellationToken cancelamento
    )
    {
        var detalhes = new ProblemDetails();
        if (excecao is ErroEsperado esperado)
        {
            detalhes.Status = esperado.Status;
            detalhes.Title = esperado.Message;
            if (esperado.Campo is not null)
            {
                detalhes.Extensions["campo"] = esperado.Campo;
            }
        }
        else
        {
            logger.LogError(excecao, "Erro não tratado em {Method} {Path}", contexto.Request.Method, contexto.Request.Path);
            detalhes.Status = StatusCodes.Status500InternalServerError;
            detalhes.Title = "Erro interno do Sistema.";
        }

        contexto.Response.StatusCode = detalhes.Status.Value;
        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = contexto,
            ProblemDetails = detalhes,
            Exception = excecao,
        });
    }
}
