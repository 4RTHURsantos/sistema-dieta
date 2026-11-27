using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using SistemaDieta.Api.Agente;

namespace SistemaDieta.Testes;

/// <summary>
/// A porta de entrada do agente com o serviço trocado por um falso: nenhuma chamada sai para a Anthropic.
/// </summary>
public sealed class AgenteControllerTestes : IClassFixture<WebApplicationFactory<Program>>
{
    private const string ChaveDeMentira = "sk-ant-api03-chave-de-mentira-para-teste";

    private readonly AgenteFalso _agente = new();
    private readonly HttpClient _cliente;

    public AgenteControllerTestes(
        WebApplicationFactory<Program> fabrica
    )
    {
        _cliente = fabrica
            .WithWebHostBuilder(host => host
                .UseSetting("RateLimit:ChamadasPorJanela", "1000")
                .ConfigureServices(services => services.AddScoped<IAgenteService>(_ => _agente)))
            .CreateClient();
    }

    private static object Pedido() => new
    {
        mensagens = new[] { new { papel = "usuario", texto = "almocei arroz" } },
        contexto = new { hoje = "2026-11-27", iniciadoEm = "2026-11-15", pesoKg = 80, resumo = new { } },
    };

    private HttpRequestMessage Chamada(
        string caminho,
        string? chave,
        object? corpo = null
    )
    {
        var chamada = new HttpRequestMessage(HttpMethod.Post, caminho);
        if (chave is not null)
        {
            chamada.Headers.Add("X-Chave-Anthropic", chave);
        }

        if (corpo is not null)
        {
            chamada.Content = JsonContent.Create(corpo);
        }

        return chamada;
    }

    [Fact]
    public async Task Health_responde_sem_chave()
    {
        var resposta = await _cliente.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("minha-senha")]
    [InlineData("sk-ant-curta")]
    [InlineData("sk-ant-api03-com espaco no meio da chave")]
    public async Task Sem_chave_valida_a_chamada_nao_chega_ao_agente(
        string? chave
    )
    {
        var resposta = await _cliente.SendAsync(Chamada("/api/agente/mensagem", chave, Pedido()));

        Assert.Equal(HttpStatusCode.Unauthorized, resposta.StatusCode);
        var problema = await resposta.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("chave", problema.GetProperty("campo").GetString());
        Assert.Equal(0, _agente.Chamadas);
    }

    [Fact]
    public async Task Com_chave_a_fala_chega_ao_agente_com_a_chave_do_jogador()
    {
        var resposta = await _cliente.SendAsync(Chamada("/api/agente/mensagem", ChaveDeMentira, Pedido()));

        Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
        var corpo = await resposta.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("[Registro concluído]", corpo.GetProperty("texto").GetString());
        var acao = corpo.GetProperty("acoes")[0];
        Assert.Equal("agua", acao.GetProperty("tipo").GetString());
        Assert.Equal(500, acao.GetProperty("ml").GetDouble());
        Assert.Equal(ChaveDeMentira, _agente.UltimaChave);
        Assert.Equal("almocei arroz", _agente.UltimoPedido!.Mensagens[0].Texto);
    }

    [Fact]
    public async Task Verificar_chave_responde_204()
    {
        var resposta = await _cliente.SendAsync(Chamada("/api/agente/chave", ChaveDeMentira));

        Assert.Equal(HttpStatusCode.NoContent, resposta.StatusCode);
        Assert.Equal(ChaveDeMentira, _agente.UltimaChave);
    }

    [Fact]
    public async Task Erro_esperado_do_agente_vira_problem_details_com_o_status_dele()
    {
        _agente.Erro = new ErroEsperado(429, "Limite de uso da sua chave atingido. Aguarde um instante.");

        var resposta = await _cliente.SendAsync(Chamada("/api/agente/mensagem", ChaveDeMentira, Pedido()));

        Assert.Equal((HttpStatusCode)429, resposta.StatusCode);
        var problema = await resposta.Content.ReadFromJsonAsync<JsonElement>();
        Assert.StartsWith("Limite de uso", problema.GetProperty("title").GetString());
    }

    [Fact]
    public async Task Falha_inesperada_responde_500_sem_vazar_a_chave()
    {
        _agente.Erro = new InvalidOperationException($"estourou com {ChaveDeMentira}");

        var resposta = await _cliente.SendAsync(Chamada("/api/agente/mensagem", ChaveDeMentira, Pedido()));

        Assert.Equal(HttpStatusCode.InternalServerError, resposta.StatusCode);
        Assert.DoesNotContain(ChaveDeMentira, await resposta.Content.ReadAsStringAsync());
    }

    private sealed class AgenteFalso : IAgenteService
    {
        public int Chamadas { get; private set; }

        public string? UltimaChave { get; private set; }

        public PedidoAoAgente? UltimoPedido { get; private set; }

        public Exception? Erro { get; set; }

        public Task VerificarChaveAsync(
            string chave,
            CancellationToken cancelamento
        )
        {
            Chamadas++;
            UltimaChave = chave;
            return Erro is null ? Task.CompletedTask : Task.FromException(Erro);
        }

        public Task<RespostaDoAgente> ResponderAsync(
            string chave,
            PedidoAoAgente pedido,
            CancellationToken cancelamento
        )
        {
            Chamadas++;
            UltimaChave = chave;
            UltimoPedido = pedido;
            if (Erro is not null)
            {
                return Task.FromException<RespostaDoAgente>(Erro);
            }

            return Task.FromResult(new RespostaDoAgente(
                "[Registro concluído]",
                [new AcaoDoAgente { Tipo = "agua", Dia = pedido.Contexto.Hoje, Ml = 500 }],
                [new JanelaDoAgente("padrao", "Estado do dia", null, [new MedidorDaJanela("Água", 1000, 2800, "ml")], [], [])],
                new UsoDeTokens(10, 5, 0)));
        }
    }
}
