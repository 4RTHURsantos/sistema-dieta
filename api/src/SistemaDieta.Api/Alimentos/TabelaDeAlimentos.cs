using System.Globalization;
using System.Text;
using System.Text.Json;

namespace SistemaDieta.Api.Alimentos;

/// <summary>Valores por 100 g.</summary>
public sealed record Alimento(
    string Id,
    string Nome,
    string Categoria,
    double Kcal,
    double Proteina,
    double Carboidrato,
    double Gordura
);

/// <summary>
/// Tabela de alimentos do app (TACO + complemento), lida dos mesmos arquivos que o site usa.
/// </summary>
public sealed class TabelaDeAlimentos(
    IReadOnlyList<Alimento> alimentos
)
{
    private static readonly JsonSerializerOptions Leitura = new(JsonSerializerDefaults.Web);

    public IReadOnlyList<Alimento> Alimentos { get; } = alimentos;

    public static TabelaDeAlimentos Carregar(
        string pasta
    )
    {
        var alimentos = new List<Alimento>();

        using (var taco = JsonDocument.Parse(File.ReadAllText(Path.Combine(pasta, "taco.json"))))
        {
            var categorias = taco.RootElement.GetProperty("categorias").EnumerateArray().Select(c => c.GetString()!).ToList();
            foreach (var linha in taco.RootElement.GetProperty("alimentos").EnumerateArray())
            {
                alimentos.Add(new Alimento(
                    $"taco-{linha[0].GetInt32()}",
                    linha[1].GetString()!,
                    categorias[linha[2].GetInt32()],
                    linha[3].GetDouble(),
                    linha[4].GetDouble(),
                    linha[5].GetDouble(),
                    linha[6].GetDouble()));
            }
        }

        var complemento = JsonSerializer.Deserialize<List<Alimento>>(
            File.ReadAllText(Path.Combine(pasta, "complemento.json")), Leitura) ?? [];
        alimentos.AddRange(complemento);

        return new TabelaDeAlimentos(alimentos);
    }

    /// <summary>Minúsculas e sem acento, igual à busca do app.</summary>
    public static string Normalizar(
        string texto
    )
    {
        var decomposto = texto.Normalize(NormalizationForm.FormD);
        var limpo = new StringBuilder(decomposto.Length);
        foreach (var letra in decomposto)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(letra) != UnicodeCategory.NonSpacingMark)
            {
                limpo.Append(letra);
            }
        }

        return limpo.ToString().ToLowerInvariant().Trim();
    }

    /// <summary>
    /// Todas as palavras do termo, em qualquer ordem. Primeiro o que começa com o termo, depois nomes mais curtos.
    /// </summary>
    public static IReadOnlyList<Alimento> Buscar(
        IEnumerable<Alimento> alimentos,
        string termo,
        int limite = 8
    )
    {
        var palavras = Normalizar(termo).Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
        if (palavras.Length == 0)
        {
            return [];
        }

        return alimentos
            .Select(alimento => (alimento, nome: Normalizar(alimento.Nome)))
            .Where(par => palavras.All(par.nome.Contains))
            .OrderBy(par => (par.nome.StartsWith(palavras[0], StringComparison.Ordinal) ? 0 : 1000) + par.nome.Length)
            .Take(limite)
            .Select(par => par.alimento)
            .ToList();
    }
}
