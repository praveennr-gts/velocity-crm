# ─── Build stage ──────────────────────────────────────────────────────────────
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY VelocityCRM.slnx ./
COPY src/VelocityCRM.Core/VelocityCRM.Core.csproj   src/VelocityCRM.Core/
COPY src/VelocityCRM.Data/VelocityCRM.Data.csproj   src/VelocityCRM.Data/
COPY src/VelocityCRM.Api/VelocityCRM.Api.csproj     src/VelocityCRM.Api/
COPY tests/VelocityCRM.Tests/VelocityCRM.Tests.csproj tests/VelocityCRM.Tests/

RUN dotnet restore

COPY . .

RUN dotnet publish src/VelocityCRM.Api/VelocityCRM.Api.csproj \
    --configuration Release \
    --no-restore \
    --output /app/publish

# ─── Runtime stage ────────────────────────────────────────────────────────────
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

# Non-root user for security: the .NET runtime image ships a pre-created
# non-root user 'app' (UID/GID 1654) — no need to create one (the Debian-based
# aspnet image has no addgroup/adduser).
COPY --from=build --chown=app:app /app/publish .

USER app

ENV ASPNETCORE_URLS=http://+:8080
ENV DOTNET_RUNNING_IN_CONTAINER=true

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
    CMD wget -qO- http://localhost:8080/health || exit 1

ENTRYPOINT ["dotnet", "VelocityCRM.Api.dll"]
