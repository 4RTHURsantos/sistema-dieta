# API do agente (Sistema — Dieta). Contexto do build: a raiz do projeto,
# porque a tabela de alimentos (src/dados) é a mesma do site.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /fonte
COPY api/src/SistemaDieta.Api/ api/src/SistemaDieta.Api/
COPY src/dados/ src/dados/
RUN dotnet publish api/src/SistemaDieta.Api -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
RUN mkdir -p /app/logs && chown $APP_UID /app/logs
ENV ASPNETCORE_HTTP_PORTS=8080
USER $APP_UID
ENTRYPOINT ["dotnet", "SistemaDieta.Api.dll"]
