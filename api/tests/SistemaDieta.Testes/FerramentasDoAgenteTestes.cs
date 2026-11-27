using System.Text.Json;
using SistemaDieta.Api.Agente;
using SistemaDieta.Api.Alimentos;

namespace SistemaDieta.Testes;

public sealed class FerramentasDoAgenteTestes
{
    private static readonly TabelaDeAlimentos Tabela = new(
    [
        new Alimento("taco-3", "Arroz, tipo 1, cozido", "Cereais e derivados", 128, 2.5, 28.1, 0.2),
        new Alimento("taco-4", "Arroz, tipo 1, cru", "Cereais e derivados", 358, 7.2, 78.8, 0.3),
        new Alimento("taco-561", "Feijão, carioca, cozido", "Leguminosas e derivados", 76, 4.8, 13.6, 0.5),
        new Alimento("taco-70", "Pão, de queijo, assado", "Cereais e derivados", 363, 5.1, 34.2, 24.6),
    ]);

    private static FerramentasDoAgente Criar(
        List<Alimento>? proprios = null
    ) => new(Tabela, new ContextoDoJogador(
        Hoje: "2026-11-27",
        IniciadoEm: "2026-11-15",
        PesoKg: 80,
        Resumo: JsonSerializer.SerializeToElement(new { }),
        Atividades: [new AtividadeDoCatalogo("musculacao", "Musculação", "forca", 5)],
        AlimentosProprios: proprios));

    private static IReadOnlyDictionary<string, JsonElement> Entrada(
        object valor
    ) => JsonSerializer.SerializeToElement(valor).EnumerateObject().ToDictionary(p => p.Name, p => p.Value);

    private static object Item(
        string nome = "Arroz, tipo 1, cozido",
        double gramas = 150,
        double kcal = 128
    ) => new { nome, gramas, kcal_por_100g = kcal, proteina_por_100g = 2.5, carboidrato_por_100g = 28.1, gordura_por_100g = 0.2 };

    [Fact]
    public void Busca_ignora_acento_e_ordem_das_palavras()
    {
        Assert.Equal("Feijão, carioca, cozido", TabelaDeAlimentos.Buscar(Tabela.Alimentos, "feijao").Single().Nome);
        Assert.Equal("Arroz, tipo 1, cozido", TabelaDeAlimentos.Buscar(Tabela.Alimentos, "cozido ARROZ").Single().Nome);
        Assert.Equal("Pão, de queijo, assado", TabelaDeAlimentos.Buscar(Tabela.Alimentos, "pao queijo").Single().Nome);
        Assert.Empty(TabelaDeAlimentos.Buscar(Tabela.Alimentos, "   "));
        Assert.Equal(["taco-3", "taco-561"], TabelaDeAlimentos.Buscar(Tabela.Alimentos, "cozido").Select(a => a.Id));
    }

    [Fact]
    public void Tabela_de_verdade_carrega_a_taco_e_o_complemento()
    {
        var tabela = TabelaDeAlimentos.Carregar(Path.Combine(AppContext.BaseDirectory, "Dados"));

        Assert.True(tabela.Alimentos.Count > 590);
        var arroz = tabela.Alimentos.Single(a => a.Nome == "Arroz, tipo 1, cozido");
        Assert.Equal(128, arroz.Kcal);
        Assert.Contains(tabela.Alimentos, a => a.Id == "extra-whey");
    }

    [Fact]
    public void Buscar_alimentos_inclui_os_do_jogador_e_responde_por_termo()
    {
        var ferramentas = Criar([new Alimento("proprio-1", "Arroz da vó", "Meus alimentos", 140, 3, 30, 1)]);

        var resultado = ferramentas.Executar("buscar_alimentos", Entrada(new { termos = new[] { "arroz", "inexistente" } }));

        Assert.False(resultado.Erro);
        using var json = JsonDocument.Parse(resultado.Texto);
        var arroz = json.RootElement.GetProperty("arroz").EnumerateArray().Select(a => a.GetProperty("nome").GetString()).ToList();
        Assert.Equal("Arroz da vó", arroz[0]);
        Assert.Contains("Arroz, tipo 1, cozido", arroz);
        Assert.Equal(0, json.RootElement.GetProperty("inexistente").GetArrayLength());
        Assert.Empty(ferramentas.Acoes);
    }

    [Fact]
    public void Registrar_refeicao_calcula_a_porcao_como_o_app()
    {
        var ferramentas = Criar();

        var resultado = ferramentas.Executar("registrar_refeicao", Entrada(new { refeicao = "almoco", itens = new[] { Item() } }));

        Assert.False(resultado.Erro);
        var acao = Assert.Single(ferramentas.Acoes);
        Assert.Equal("refeicao", acao.Tipo);
        Assert.Equal("2026-11-27", acao.Dia);
        Assert.Equal("almoco", acao.Refeicao);
        Assert.Equal(150, acao.Gramas);
        Assert.Equal(192, acao.Kcal);
        Assert.Equal(3.8, acao.Proteina);
        Assert.Equal(42.2, acao.Carboidrato);
        Assert.Equal(0.3, acao.Gordura);
        Assert.False(acao.Estimado);
    }

    [Fact]
    public void Refeicao_com_um_item_invalido_nao_registra_nenhum()
    {
        var ferramentas = Criar();

        var resultado = ferramentas.Executar(
            "registrar_refeicao",
            Entrada(new { refeicao = "almoco", itens = new[] { Item(), Item("Feijão", gramas: 90000) } }));

        Assert.True(resultado.Erro);
        Assert.Empty(ferramentas.Acoes);
    }

    [Theory]
    [InlineData("2026-11-28")] // futuro
    [InlineData("2026-11-14")] // antes de o jogador começar
    [InlineData("27/11/2026")]
    public void Dia_fora_do_periodo_do_jogador_e_recusado(
        string dia
    )
    {
        var ferramentas = Criar();

        var resultado = ferramentas.Executar("registrar_agua", Entrada(new { ml = 500, dia }));

        Assert.True(resultado.Erro);
        Assert.Empty(ferramentas.Acoes);
    }

    [Fact]
    public void Dia_anterior_valido_e_aceito()
    {
        var ferramentas = Criar();

        ferramentas.Executar("registrar_refeicao", Entrada(new { refeicao = "jantar", dia = "2026-11-26", itens = new[] { Item() } }));

        Assert.Equal("2026-11-26", Assert.Single(ferramentas.Acoes).Dia);
    }

    [Fact]
    public void Atividade_do_catalogo_usa_a_conta_do_app()
    {
        var ferramentas = Criar();

        ferramentas.Executar("registrar_atividade", Entrada(new { atividade_id = "musculacao", nome = "musculação", tipo = "cardio", minutos = 45 }));

        var acao = Assert.Single(ferramentas.Acoes);
        Assert.Equal("Musculação", acao.Nome);
        Assert.Equal("forca", acao.TipoDeAtividade);
        Assert.Equal(240, acao.Kcal); // (5 - 1) x 80 kg x 0,75 h
    }

    [Fact]
    public void Kcal_do_relogio_vale_mais_que_a_estimativa()
    {
        var ferramentas = Criar();

        ferramentas.Executar("registrar_atividade", Entrada(new { atividade_id = "musculacao", nome = "Musculação", tipo = "forca", minutos = 45, kcal = 310 }));

        Assert.Equal(310, Assert.Single(ferramentas.Acoes).Kcal);
    }

    [Fact]
    public void Atividade_fora_do_catalogo_exige_kcal()
    {
        var ferramentas = Criar();

        var semKcal = ferramentas.Executar("registrar_atividade", Entrada(new { nome = "Escalada", tipo = "forca", minutos = 60 }));
        var comKcal = ferramentas.Executar("registrar_atividade", Entrada(new { nome = "Escalada", tipo = "forca", minutos = 60, kcal = 400 }));

        Assert.True(semKcal.Erro);
        Assert.False(comKcal.Erro);
        Assert.Equal("Escalada", Assert.Single(ferramentas.Acoes).Nome);
    }

    [Fact]
    public void Peso_e_ferramenta_desconhecida()
    {
        var ferramentas = Criar();

        Assert.False(ferramentas.Executar("registrar_peso", Entrada(new { kg = 79.64 })).Erro);
        Assert.True(ferramentas.Executar("registrar_peso", Entrada(new { kg = 5 })).Erro);
        Assert.True(ferramentas.Executar("apagar_tudo", Entrada(new { })).Erro);

        Assert.Equal(79.6, Assert.Single(ferramentas.Acoes).Kg);
    }

    [Fact]
    public void Exibir_janela_guarda_o_que_e_valido_e_descarta_o_resto()
    {
        var ferramentas = Criar();

        var resultado = ferramentas.Executar("exibir_janela", Entrada(new
        {
            variante = "alerta",
            titulo = "Alerta de proteína",
            texto = "Faltam 134 g.",
            medidores = new object[] { new { rotulo = "Proteína", atual = 26, alvo = 160, unidade = "g" }, new { rotulo = "Sem números" } },
            numeros = new object[] { new { rotulo = "Restam", valor = "1.385 kcal" }, new { rotulo = "Sem valor" } },
            itens = new object[] { new { texto = "200 g de frango", detalhe = "64 g", marca = "mais" }, new { texto = "Marca estranha", marca = "talvez" } },
        }));

        Assert.False(resultado.Erro);
        var janela = Assert.Single(ferramentas.Janelas);
        Assert.Equal("alerta", janela.Variante);
        Assert.Equal("Alerta de proteína", janela.Titulo);
        Assert.Equal(new MedidorDaJanela("Proteína", 26, 160, "g"), Assert.Single(janela.Medidores));
        Assert.Equal(new NumeroDaJanela("Restam", "1.385 kcal"), Assert.Single(janela.Numeros));
        Assert.Equal([new ItemDaJanela("200 g de frango", "64 g", "mais"), new ItemDaJanela("Marca estranha", null, null)], janela.Itens);
        Assert.Empty(ferramentas.Acoes);
    }

    [Fact]
    public void Janela_sem_titulo_ou_sem_conteudo_e_recusada_e_ha_limite_por_resposta()
    {
        var ferramentas = Criar();

        Assert.True(ferramentas.Executar("exibir_janela", Entrada(new { texto = "sem título" })).Erro);
        Assert.True(ferramentas.Executar("exibir_janela", Entrada(new { titulo = "Vazia" })).Erro);
        Assert.Empty(ferramentas.Janelas);

        for (var i = 0; i < 5; i++)
        {
            Assert.False(ferramentas.Executar("exibir_janela", Entrada(new { titulo = $"Janela {i}", variante = "neon", texto = "ok" })).Erro);
        }

        Assert.True(ferramentas.Executar("exibir_janela", Entrada(new { titulo = "A sexta", texto = "ok" })).Erro);
        Assert.Equal(5, ferramentas.Janelas.Count);
        Assert.All(ferramentas.Janelas, janela => Assert.Equal("padrao", janela.Variante));
    }

    [Fact]
    public void Toda_ferramenta_definida_e_executavel()
    {
        var ferramentas = Criar();

        foreach (var definicao in FerramentasDoAgente.Definicoes)
        {
            var resultado = ferramentas.Executar(definicao.Nome, Entrada(new { }));
            Assert.DoesNotContain("desconhecida", resultado.Texto);
            Assert.All(definicao.Obrigatorios, campo => Assert.Contains(campo, definicao.Propriedades.Keys));
        }
    }
}
