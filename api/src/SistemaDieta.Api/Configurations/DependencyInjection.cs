using Microsoft.AspNetCore.HttpOverrides;
using Serilog;
using SistemaDieta.Api.Agente;
using SistemaDieta.Api.Alimentos;
using SistemaDieta.Api.Handlers;

namespace SistemaDieta.Api.Configurations;

public static class DependencyInjection
{
    private const string PoliticaDeCors = "app";

    public static IServiceCollection AddApplication(
        this IServiceCollection services
    )
    {
        services.AddSerilog((serviceProvider, logger) => logger
            .ReadFrom.Configuration(serviceProvider.GetRequiredService<IConfiguration>())
            .ReadFrom.Services(serviceProvider)
            .Enrich.FromLogContext());

        services.AddProblemDetails();
        services.AddExceptionHandler<GlobalExceptionHandler>();
        services.AddControllers();
        services.AddOpenApi();
        services.AddLimiteDeChamadas();

        // Atrás do nginx do host: o IP de quem chama vem no X-Forwarded-For.
        // No container o nginx chega pelo gateway do Docker, não por 127.0.0.1, então a lista de proxies
        // conhecidos é esvaziada. É seguro porque a porta só abre em 127.0.0.1 do host: só o nginx alcança a API,
        // e ele sobrescreve o cabeçalho com o IP real.
        services.Configure<ForwardedHeadersOptions>(opcoes =>
        {
            opcoes.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
            opcoes.KnownIPNetworks.Clear();
            opcoes.KnownProxies.Clear();
        });

        // Em produção o app e a API ficam no mesmo endereço; origens extras só para desenvolvimento.
        services.AddCors();
        services.AddOptions<Microsoft.AspNetCore.Cors.Infrastructure.CorsOptions>()
            .Configure<IConfiguration>((cors, configuracao) => cors.AddPolicy(PoliticaDeCors, politica =>
            {
                var origens = configuracao.GetSection("Cors:Origens").Get<string[]>() ?? [];
                politica.WithOrigins(origens).AllowAnyHeader().WithMethods("GET", "POST");
            }));

        services.AddOptions<AgenteOptions>().BindConfiguration(AgenteOptions.Secao);
        services.AddHttpClient(AgenteService.ClienteHttp, cliente => cliente.Timeout = TimeSpan.FromMinutes(3));
        services.AddSingleton(_ => TabelaDeAlimentos.Carregar(Path.Combine(AppContext.BaseDirectory, "Dados")));
        services.AddScoped<IAgenteService, AgenteService>();

        return services;
    }

    public static WebApplication UseApplication(
        this WebApplication app
    )
    {
        // O log de requisições fica por fora do tratamento de erros: assim ele registra o status que saiu de
        // verdade (401, 429...) em vez de "500 + pilha" para cada erro esperado.
        app.UseSerilogRequestLogging();
        app.UseExceptionHandler();
        app.UseForwardedHeaders();

        if (app.Environment.IsDevelopment())
        {
            app.MapOpenApi();
            app.UseSwaggerUI(opcoes => opcoes.SwaggerEndpoint("/openapi/v1.json", "Sistema — Dieta"));
        }

        app.UseCors(PoliticaDeCors);
        app.UseRateLimiter();
        app.MapControllers();

        return app;
    }
}
