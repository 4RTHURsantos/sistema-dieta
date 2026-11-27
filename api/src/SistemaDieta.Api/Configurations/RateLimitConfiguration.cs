using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Mvc;

namespace SistemaDieta.Api.Configurations;

public sealed class RateLimitOptions
{
    public const string Secao = "RateLimit";

    /// <summary>Chamadas ao agente por IP em cada janela.</summary>
    public int ChamadasPorJanela { get; set; } = 30;

    public int JanelaEmSegundos { get; set; } = 60;
}

public static class RateLimitConfiguration
{
    public const string Agente = "agente";

    public static IServiceCollection AddLimiteDeChamadas(
        this IServiceCollection services
    )
    {
        services.AddOptions<RateLimitOptions>().BindConfiguration(RateLimitOptions.Secao);
        services.AddRateLimiter(limitador =>
        {
            limitador.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            limitador.OnRejected = async (contexto, cancelamento) =>
            {
                var problemas = contexto.HttpContext.RequestServices.GetRequiredService<IProblemDetailsService>();
                await problemas.TryWriteAsync(new ProblemDetailsContext
                {
                    HttpContext = contexto.HttpContext,
                    ProblemDetails = new ProblemDetails
                    {
                        Status = StatusCodes.Status429TooManyRequests,
                        Title = "Muitas chamadas em pouco tempo. Aguarde um instante.",
                    },
                });
            };
            limitador.AddPolicy(Agente, contexto =>
            {
                var opcoes = contexto.RequestServices.GetRequiredService<Microsoft.Extensions.Options.IOptions<RateLimitOptions>>().Value;
                var ip = contexto.Connection.RemoteIpAddress?.ToString() ?? "desconhecido";
                return RateLimitPartition.GetFixedWindowLimiter(ip, _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = opcoes.ChamadasPorJanela,
                    Window = TimeSpan.FromSeconds(opcoes.JanelaEmSegundos),
                    QueueLimit = 0,
                });
            });
        });
        return services;
    }
}
