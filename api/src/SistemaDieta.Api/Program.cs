using Serilog;
using SistemaDieta.Api.Configurations;

Log.Logger = new LoggerConfiguration().WriteTo.Console().CreateBootstrapLogger();

try
{
    var builder = WebApplication.CreateBuilder(args);
    builder.Services.AddApplication();

    var app = builder.Build();
    app.UseApplication();

    app.Run();
}
catch (Exception ex)
{
    Log.Fatal(ex, "A aplicação encerrou inesperadamente");
}
finally
{
    Log.CloseAndFlush();
}

public partial class Program;
