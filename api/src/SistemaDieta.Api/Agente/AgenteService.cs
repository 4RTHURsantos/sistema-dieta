using System.Text;
using System.Text.Json;
using Anthropic;
using Anthropic.Exceptions;
using Anthropic.Models.Beta.Messages;
using Microsoft.Extensions.Options;
using SistemaDieta.Api.Alimentos;

namespace SistemaDieta.Api.Agente;

public interface IAgenteService
{
    /// <summary>Confere a chave do jogador na Anthropic, sem gastar tokens.</summary>
    Task VerificarChaveAsync(
        string chave,
        CancellationToken cancelamento
    );

    Task<RespostaDoAgente> ResponderAsync(
        string chave,
        PedidoAoAgente pedido,
        CancellationToken cancelamento
    );
}

/// <summary>
/// O Sistema: conversa com o Claude usando a chave do próprio jogador e executa as ferramentas do app.
/// A chave vale só durante a chamada; não é guardada nem escrita em log.
/// </summary>
public sealed class AgenteService(
    IHttpClientFactory fabricaHttp,
    IOptions<AgenteOptions> opcoes,
    TabelaDeAlimentos tabela,
    ILogger<AgenteService> logger
) : IAgenteService
{
    public const string ClienteHttp = "anthropic";

    private const string BetaDeFallback = "server-side-fallback-2026-07-01";
    private static readonly string[] TiposDeImagem = ["image/jpeg", "image/png", "image/webp"];
    private static readonly JsonSerializerOptions Saida = new(JsonSerializerDefaults.Web);

    private readonly AgenteOptions _opcoes = opcoes.Value;

    public async Task VerificarChaveAsync(
        string chave,
        CancellationToken cancelamento
    )
    {
        var cliente = CriarCliente(chave);
        try
        {
            await cliente.Models.Retrieve(_opcoes.Modelo, cancellationToken: cancelamento);
        }
        catch (AnthropicApiException erro)
        {
            throw Traduzir(erro);
        }
    }

    public async Task<RespostaDoAgente> ResponderAsync(
        string chave,
        PedidoAoAgente pedido,
        CancellationToken cancelamento
    )
    {
        Validar(pedido);

        var cliente = CriarCliente(chave);
        var ferramentas = new FerramentasDoAgente(tabela, pedido.Contexto);
        var mensagens = MontarMensagens(pedido);
        long entrada = 0, saida = 0, cache = 0;

        for (var rodada = 1; rodada <= _opcoes.MaximoDeRodadas; rodada++)
        {
            BetaMessage resposta;
            try
            {
                resposta = await cliente.Beta.Messages.Create(MontarParametros(mensagens), cancellationToken: cancelamento);
            }
            catch (AnthropicApiException erro)
            {
                throw Traduzir(erro);
            }

            entrada += resposta.Usage.InputTokens;
            saida += resposta.Usage.OutputTokens;
            cache += resposta.Usage.CacheReadInputTokens ?? 0;

            // A resposta volta inteira para a conversa (pensamento e chamadas de ferramenta incluídos):
            // o modelo exige isso para continuar depois das ferramentas.
            var eco = new List<BetaContentBlockParam>();
            var resultados = new List<BetaContentBlockParam>();
            var texto = new StringBuilder();
            foreach (var bloco in resposta.Content)
            {
                if (bloco.TryPickText(out var escrito))
                {
                    eco.Add(new BetaTextBlockParam { Text = escrito.Text });
                    texto.Append(escrito.Text);
                }
                else if (bloco.TryPickThinking(out var pensamento))
                {
                    eco.Add(new BetaThinkingBlockParam { Thinking = pensamento.Thinking, Signature = pensamento.Signature });
                }
                else if (bloco.TryPickRedactedThinking(out var oculto))
                {
                    eco.Add(new BetaRedactedThinkingBlockParam { Data = oculto.Data });
                }
                else if (bloco.TryPickFallback(out var troca))
                {
                    // Marca de que outro modelo assumiu a resposta: volta como veio.
                    eco.Add(new BetaFallbackBlockParam
                    {
                        From = new BetaFallbackInfoParam { Model = troca.From.Model },
                        To = new BetaFallbackInfoParam { Model = troca.To.Model },
                    });
                }
                else if (bloco.TryPickToolUse(out var chamada))
                {
                    eco.Add(new BetaToolUseBlockParam { ID = chamada.ID, Name = chamada.Name, Input = chamada.Input });
                    var resultado = ferramentas.Executar(chamada.Name, chamada.Input);
                    logger.LogInformation(
                        "Ferramenta {Ferramenta} na rodada {Rodada}: {Situacao}",
                        chamada.Name, rodada, resultado.Erro ? "recusada" : "ok");
                    resultados.Add(new BetaToolResultBlockParam
                    {
                        ToolUseID = chamada.ID,
                        Content = resultado.Texto,
                        IsError = resultado.Erro,
                    });
                }
            }

            var parada = resposta.StopReason?.Raw();
            if (parada == "refusal")
            {
                return Fechar("[Fora das funções do Sistema] Esta solicitação não pode ser atendida.", ferramentas, entrada, saida, cache);
            }

            if (parada != "tool_use" || resultados.Count == 0)
            {
                // Texto vazio é normal quando a resposta foi dada em janelas ou registros.
                var final = texto.ToString().Trim();
                if (final.Length == 0 && ferramentas.Acoes.Count == 0 && ferramentas.Janelas.Count == 0)
                {
                    final = "[Sem resposta] Repita a solicitação.";
                }

                return Fechar(final, ferramentas, entrada, saida, cache);
            }

            mensagens.Add(new BetaAssistantMessageParam { Content = eco });
            mensagens.Add(new BetaUserMessageParam { Content = resultados });
        }

        logger.LogWarning("Conversa encerrada no limite de {Rodadas} rodadas", _opcoes.MaximoDeRodadas);
        return Fechar(
            ferramentas.Acoes.Count > 0 || ferramentas.Janelas.Count > 0 ? "" : "[Alerta] A solicitação excedeu o limite de processamento. Divida em partes.",
            ferramentas, entrada, saida, cache);
    }

    private static RespostaDoAgente Fechar(
        string texto,
        FerramentasDoAgente ferramentas,
        long entrada,
        long saida,
        long cache
    ) => new(texto, ferramentas.Acoes, ferramentas.Janelas, new UsoDeTokens(entrada, saida, cache));

    private AnthropicClient CriarCliente(
        string chave
    ) => new()
    {
        ApiKey = chave,
        HttpClient = fabricaHttp.CreateClient(ClienteHttp),
        MaxRetries = 1,
    };

    private MessageCreateParams MontarParametros(
        List<BetaMessageParam> mensagens
    ) => new()
    {
        Model = _opcoes.Modelo,
        MaxTokens = _opcoes.MaximoDeTokens,
        // Texto fixo + cache: as chamadas seguintes pagam uma fração pelo prompt.
        System = new List<BetaTextBlockParam>
        {
            new() { Text = PromptDoSistema.Texto, CacheControl = new BetaCacheControlEphemeral() },
        },
        Tools = FerramentasDoAgente.Definicoes
            .Select(definicao => (BetaToolUnion)new BetaTool
            {
                Name = definicao.Nome,
                Description = definicao.Descricao,
                InputSchema = new() { Properties = definicao.Propriedades, Required = definicao.Obrigatorios },
            })
            .ToList(),
        OutputConfig = new BetaOutputConfig { Effort = _opcoes.Esforco },
        // Se o modelo recusar por política, a própria Anthropic refaz o pedido em outro modelo na mesma chamada.
        Betas = [BetaDeFallback],
        Fallbacks = new Default(),
        Messages = mensagens,
    };

    /// <summary>
    /// Conversa anterior como texto simples; o estado do app e a foto vão só na última fala,
    /// para o que não muda (instruções e ferramentas) continuar no cache.
    /// </summary>
    private List<BetaMessageParam> MontarMensagens(
        PedidoAoAgente pedido
    )
    {
        var falas = pedido.Mensagens.TakeLast(_opcoes.MaximoDeMensagens).SkipWhile(m => m.Papel != "usuario").ToList();
        var mensagens = new List<BetaMessageParam>();
        foreach (var fala in falas.SkipLast(1))
        {
            mensagens.Add(fala.Papel == "usuario"
                ? new BetaUserMessageParam { Content = fala.Texto }
                : new BetaAssistantMessageParam { Content = fala.Texto });
        }

        var estado = new
        {
            hoje = pedido.Contexto.Hoje,
            jogador_desde = pedido.Contexto.IniciadoEm,
            peso_kg = pedido.Contexto.PesoKg,
            dados = pedido.Contexto.Resumo,
            catalogo_de_atividades = (pedido.Contexto.Atividades ?? []).Select(a => new { id = a.Id, nome = a.Nome, tipo = a.Tipo }),
        };
        var ultima = new List<BetaContentBlockParam>
        {
            new BetaTextBlockParam { Text = $"<estado_atual>\n{JsonSerializer.Serialize(estado, Saida)}\n</estado_atual>" },
        };
        if (pedido.Imagem is { } imagem)
        {
            ultima.Add(new BetaImageBlockParam
            {
                Source = new BetaBase64ImageSource { Data = imagem.Dados, MediaType = imagem.Tipo },
            });
        }

        ultima.Add(new BetaTextBlockParam { Text = falas[^1].Texto });
        mensagens.Add(new BetaUserMessageParam { Content = ultima });
        return mensagens;
    }

    private void Validar(
        PedidoAoAgente pedido
    )
    {
        if (pedido.Mensagens is not { Count: > 0 } || pedido.Mensagens[^1].Papel != "usuario")
        {
            throw new ErroEsperado(400, "A conversa deve terminar com uma fala do jogador.", "mensagens");
        }

        if (pedido.Mensagens.Any(m => m.Papel is not ("usuario" or "sistema") || m.Texto is null || m.Texto.Length > 6000))
        {
            throw new ErroEsperado(400, "Fala inválida: papel desconhecido ou texto acima de 6000 caracteres.", "mensagens");
        }

        if (string.IsNullOrWhiteSpace(pedido.Mensagens[^1].Texto) && pedido.Imagem is null)
        {
            throw new ErroEsperado(400, "Escreva uma mensagem ou envie uma foto.", "mensagens");
        }

        if (pedido.Imagem is { } imagem)
        {
            if (!TiposDeImagem.Contains(imagem.Tipo))
            {
                throw new ErroEsperado(400, "A foto deve ser JPEG, PNG ou WebP.", "imagem");
            }

            if (string.IsNullOrEmpty(imagem.Dados) || imagem.Dados.Length > 6_000_000 || !Convert.TryFromBase64String(imagem.Dados, new byte[imagem.Dados.Length], out _))
            {
                throw new ErroEsperado(400, "Foto inválida ou grande demais.", "imagem");
            }
        }

        var contexto = pedido.Contexto;
        if (contexto is null || !FerramentasDoAgente.DiaValido(contexto.Hoje) || !FerramentasDoAgente.DiaValido(contexto.IniciadoEm))
        {
            throw new ErroEsperado(400, "Contexto do jogador ausente ou com datas inválidas.", "contexto");
        }

        if (contexto.PesoKg is < 35 or > 300 || double.IsNaN(contexto.PesoKg))
        {
            throw new ErroEsperado(400, "Peso do jogador fora do intervalo aceito.", "contexto");
        }

        if (contexto.Resumo.ValueKind != JsonValueKind.Object || contexto.Resumo.GetRawText().Length > 80_000)
        {
            throw new ErroEsperado(400, "Resumo do jogador ausente ou grande demais.", "contexto");
        }

        if ((contexto.Atividades?.Count ?? 0) > 100 || (contexto.AlimentosProprios?.Count ?? 0) > 500)
        {
            throw new ErroEsperado(400, "Catálogo enviado grande demais.", "contexto");
        }
    }

    /// <summary>Erros da Anthropic viram respostas que o app sabe mostrar. A chave nunca entra na mensagem.</summary>
    private ErroEsperado Traduzir(
        AnthropicApiException erro
    )
    {
        logger.LogWarning("A Anthropic recusou a chamada: {Tipo} {Status}", erro.GetType().Name, (int)erro.StatusCode);
        return erro switch
        {
            AnthropicUnauthorizedException => new ErroEsperado(401, "A Anthropic recusou a chave informada. Confira a chave na aba Sistema.", "chave"),
            AnthropicForbiddenException => new ErroEsperado(403, "A chave informada não tem permissão para usar este modelo.", "chave"),
            AnthropicRateLimitException => new ErroEsperado(429, "Limite de uso da sua chave atingido. Aguarde um instante."),
            AnthropicBadRequestException => new ErroEsperado(502, "A Anthropic não aceitou o pedido montado pelo Sistema."),
            Anthropic5xxException => new ErroEsperado(502, "A Anthropic está indisponível no momento. Tente de novo."),
            _ => new ErroEsperado(502, "Falha ao falar com a Anthropic."),
        };
    }
}
