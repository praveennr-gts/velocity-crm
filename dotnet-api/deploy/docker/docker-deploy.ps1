#!/usr/bin/env pwsh
<#
.SYNOPSIS
    Build, push, and run the Velocity CRM API Docker image.

.PARAMETER Env
    Target environment: dev | staging | production

.PARAMETER Version
    Image tag. Defaults to current git short SHA.

.PARAMETER Registry
    Docker registry prefix, e.g. "123456789.dkr.ecr.us-east-1.amazonaws.com".
    Omit to keep images local only (no push).

.PARAMETER Migrate
    Run database migrations inside a one-off container before restarting the app.

.PARAMETER SkipBuild
    Pull the image from the registry instead of building locally.

.PARAMETER EnvFile
    Path to a .env file containing DB_CONNECTION_STRING, JWT_SECRET, etc.
    For production: set these as real environment variables instead.

.EXAMPLE
    # Dev — build and run locally
    ./docker-deploy.ps1 -Env dev -EnvFile ../../dev.env

.EXAMPLE
    # Staging — build, tag, push, deploy
    ./docker-deploy.ps1 -Env staging -Registry 123456789.dkr.ecr.us-east-1.amazonaws.com -Migrate -EnvFile ../../staging.env

.EXAMPLE
    # Production — pull existing image and restart
    ./docker-deploy.ps1 -Env production -SkipBuild -Version v1.2.3 -Migrate
#>
param(
    [Parameter(Mandatory)]
    [ValidateSet('dev', 'staging', 'production')]
    [string]$Env,

    [string]$Version,
    [string]$Registry,
    [switch]$Migrate,
    [switch]$SkipBuild,
    [string]$EnvFile
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Write-Step([string]$msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }
function Write-Ok([string]$msg)   { Write-Host "    OK: $msg" -ForegroundColor Green }

function Assert-Command([string]$cmd) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        throw "Required command not found: $cmd"
    }
}

# ─── Prerequisites ────────────────────────────────────────────────────────────

Assert-Command 'docker'

$hasDC = Get-Command 'docker-compose' -ErrorAction SilentlyContinue
if (-not $hasDC) {
    # docker compose (V2 plugin) is fine too
    docker compose version *> $null
    if ($LASTEXITCODE -ne 0) { throw "docker-compose or 'docker compose' plugin required." }
    function Invoke-Compose { docker compose @args }
}
else {
    function Invoke-Compose { docker-compose @args }
}

# ─── Version ──────────────────────────────────────────────────────────────────

if (-not $Version) {
    $Version = (git rev-parse --short HEAD 2>$null) ?? 'latest'
}

Write-Host "Deploying version: $Version to $Env" -ForegroundColor Yellow

# ─── Image name ───────────────────────────────────────────────────────────────

$ImageBase = 'velocity-crm-api'
$FullImage = if ($Registry) { "$Registry/$ImageBase`:$Version" } else { "$ImageBase`:$Version" }

# ─── Env file ─────────────────────────────────────────────────────────────────

$envArgs = @()
if ($EnvFile) {
    if (-not (Test-Path $EnvFile)) { throw "Env file not found: $EnvFile" }
    $envArgs = @('--env-file', $EnvFile)
    Write-Step "Using env file: $EnvFile"
}

# ─── Compose files ────────────────────────────────────────────────────────────

$ScriptDir   = $PSScriptRoot
$ComposeBase = Join-Path $ScriptDir 'docker-compose.yml'
$ComposeEnv  = Join-Path $ScriptDir "docker-compose.$Env.yml"

$composeFiles = "-f `"$ComposeBase`" -f `"$ComposeEnv`""

# ─── Build ────────────────────────────────────────────────────────────────────

if (-not $SkipBuild) {
    Write-Step "Building Docker image: $FullImage"

    $buildContext = Split-Path $ScriptDir -Parent | Split-Path -Parent

    docker build `
        --file (Join-Path $ScriptDir 'Dockerfile') `
        --tag "$ImageBase`:$Version" `
        --tag "$ImageBase`:latest" `
        $buildContext

    if ($LASTEXITCODE -ne 0) { throw "docker build failed." }
    Write-Ok "Image built: $ImageBase`:$Version"

    if ($Registry) {
        Write-Step "Pushing to registry: $Registry"
        docker tag "$ImageBase`:$Version" $FullImage
        docker push $FullImage
        if ($LASTEXITCODE -ne 0) { throw "docker push failed." }
        Write-Ok "Pushed: $FullImage"
    }
}
else {
    Write-Step "Skipping build — pulling $FullImage"
    docker pull $FullImage
    if ($LASTEXITCODE -ne 0) { throw "docker pull failed." }
    docker tag $FullImage "$ImageBase`:$Version"
    docker tag $FullImage "$ImageBase`:latest"
}

# ─── Migrations ───────────────────────────────────────────────────────────────

if ($Migrate) {
    Write-Step "Running migrations (one-off container)"

    $migrateCmd = "dotnet VelocityCRM.Api.dll --migrate-only"

    $envArgStr = if ($envArgs.Count -gt 0) { $envArgs -join ' ' } else { '' }

    $result = Invoke-Expression "docker run --rm $envArgStr `
        -e VERSION=$Version `
        $FullImage `
        dotnet VelocityCRM.Api.dll --migrate-only"

    if ($LASTEXITCODE -ne 0) { throw "Migration container failed. Deployment aborted." }
    Write-Ok "Migrations complete"
}

# ─── Deploy ───────────────────────────────────────────────────────────────────

Write-Step "Deploying via docker compose ($Env)"

$envVarExport = "VERSION=$Version"

if ($IsWindows) {
    $env:VERSION = $Version
}
else {
    $envVarExport | Set-Content /tmp/.velocity-crm-deploy-env -Encoding utf8
}

$dcArgs = @('-f', $ComposeBase, '-f', $ComposeEnv)
if ($envArgs.Count -gt 0) { $dcArgs += $envArgs }

& docker compose @dcArgs up --detach --remove-orphans

if ($LASTEXITCODE -ne 0) { throw "docker compose up failed." }
Write-Ok "Container started"

# ─── Health check ─────────────────────────────────────────────────────────────

$portMap = @{ dev = 5100; staging = 5100; production = 5200 }
$port    = $portMap[$Env]

Write-Step "Health check (http://localhost:$port/health)"
$ok = $false
for ($i = 1; $i -le 12; $i++) {
    try {
        $resp = Invoke-RestMethod -Uri "http://localhost:$port/health" -TimeoutSec 3 -ErrorAction Stop
        Write-Ok "HTTP 200 — $($resp | ConvertTo-Json -Compress)"
        $ok = $true
        break
    }
    catch {
        Write-Host "    Attempt $i/12 — waiting 5s..."
        Start-Sleep -Seconds 5
    }
}

if (-not $ok) {
    Write-Host "`n[WARN] Health check failed. Check logs:" -ForegroundColor Yellow
    Write-Host "         docker compose -f $ComposeBase -f $ComposeEnv logs --tail 50"
}

Write-Host "`nDone — $ImageBase`:$Version deployed to $Env" -ForegroundColor Green
