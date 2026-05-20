#!/usr/bin/env pwsh
<#
.SYNOPSIS
    Deploy VelocityCRM .NET API to a server (Windows or Linux).

.PARAMETER Env
    Target environment: local | dev | staging | production

.PARAMETER DeployPath
    Root folder where the app is installed.
    Windows default : C:\Services\velocity-crm-api
    Linux default   : /var/www/velocity-crm-api

.PARAMETER ServiceName
    Windows Service / systemd unit name. Default: velocity-crm-api

.PARAMETER Port
    HTTP port the API listens on. Default: 5100

.PARAMETER Migrate
    Run database migrations before (re)starting the service.

.PARAMETER SkipBuild
    Skip dotnet publish and use whatever is already in ./publish/

.PARAMETER EnvFile
    Path to a .env file containing environment variable overrides.
    Secrets should NOT be in this file for staging/production;
    use your server's real environment or a secrets manager.

.EXAMPLE
    # Local – build, migrate, run
    ./deploy.ps1 -Env local -Migrate

.EXAMPLE
    # Staging server – skip build (artifact already on box), migrate, restart
    ./deploy.ps1 -Env staging -SkipBuild -Migrate -EnvFile ./staging.env

.EXAMPLE
    # Production – explicit deploy path, no auto-migrate (run separately)
    ./deploy.ps1 -Env production -DeployPath /opt/velocity-crm -Port 5200
#>
param(
    [Parameter(Mandatory)]
    [ValidateSet('local', 'dev', 'staging', 'production')]
    [string]$Env,

    [string]$DeployPath,
    [string]$ServiceName = 'velocity-crm-api',
    [int]$Port           = 5100,
    [switch]$Migrate,
    [switch]$SkipBuild,
    [string]$EnvFile
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# ─── Helpers ──────────────────────────────────────────────────────────────────

function Write-Step([string]$msg) {
    Write-Host "`n==> $msg" -ForegroundColor Cyan
}

function Write-Ok([string]$msg) {
    Write-Host "    OK: $msg" -ForegroundColor Green
}

function Assert-Command([string]$cmd) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        throw "Required command not found: $cmd. Please install it and retry."
    }
}

function Load-EnvFile([string]$path) {
    if (-not (Test-Path $path)) { return }
    Write-Step "Loading env file: $path"
    Get-Content $path | Where-Object { $_ -match '^\s*[^#]\S+=\S' } | ForEach-Object {
        $parts = $_ -split '=', 2
        $key   = $parts[0].Trim()
        $value = $parts[1].Trim().Trim('"').Trim("'")
        [System.Environment]::SetEnvironmentVariable($key, $value, 'Process')
        Write-Host "    Set: $key"
    }
}

# ─── Platform detection ───────────────────────────────────────────────────────

$IsWin = $IsWindows -or ($PSVersionTable.PSEdition -eq 'Desktop')
$IsLin = $IsLinux

if (-not $IsWin -and -not $IsLin) {
    throw "Unsupported platform. This script supports Windows and Linux only."
}

# ─── Defaults per environment ─────────────────────────────────────────────────

$defaults = @{
    local      = @{ AspNetEnv = 'Development';  DefaultPort = 5100 }
    dev        = @{ AspNetEnv = 'Development';  DefaultPort = 5100 }
    staging    = @{ AspNetEnv = 'Staging';       DefaultPort = 5100 }
    production = @{ AspNetEnv = 'Production';    DefaultPort = 5200 }
}

$aspNetEnv = $defaults[$Env].AspNetEnv
if ($Port -eq 5100 -and $defaults[$Env].DefaultPort -ne 5100) {
    $Port = $defaults[$Env].DefaultPort
}

# ─── Paths ────────────────────────────────────────────────────────────────────

$ScriptDir    = $PSScriptRoot
$SolutionDir  = Split-Path $ScriptDir -Parent
$PublishDir   = Join-Path $SolutionDir 'publish'
$ApiProject   = Join-Path $SolutionDir 'src' 'VelocityCRM.Api' 'VelocityCRM.Api.csproj'

if (-not $DeployPath) {
    $DeployPath = if ($IsWin) { "C:\Services\$ServiceName" } else { "/var/www/$ServiceName" }
}

# ─── Load env file ────────────────────────────────────────────────────────────

if ($EnvFile) {
    Load-EnvFile $EnvFile
}

# ─── Prerequisites ────────────────────────────────────────────────────────────

Write-Step "Checking prerequisites"
Assert-Command 'dotnet'
$sdkVer = dotnet --version
Write-Ok ".NET SDK $sdkVer"

if ($IsLin) {
    $isRoot = (id -u) -eq '0'
    if (-not $isRoot) {
        throw "Linux deployment requires root (or sudo). Run: sudo pwsh ./deploy.ps1 ..."
    }
}

# ─── Build ────────────────────────────────────────────────────────────────────

if (-not $SkipBuild) {
    Write-Step "Building release artifacts"

    if (Test-Path $PublishDir) { Remove-Item $PublishDir -Recurse -Force }

    $rid = if ($IsWin) { 'win-x64' } else { 'linux-x64' }

    dotnet publish $ApiProject `
        --configuration Release `
        --runtime $rid `
        --self-contained false `
        --output $PublishDir `
        --nologo `
        2>&1 | ForEach-Object { Write-Host "    $_" }

    if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed." }
    Write-Ok "Published to $PublishDir"
}
else {
    if (-not (Test-Path $PublishDir)) {
        throw "-SkipBuild specified but publish/ directory does not exist. Run without -SkipBuild first."
    }
    Write-Step "Skipping build — using existing $PublishDir"
}

# ─── Migrations ───────────────────────────────────────────────────────────────

if ($Migrate) {
    Write-Step "Running database migrations"

    $dll = Join-Path $PublishDir 'VelocityCRM.Api.dll'
    dotnet $dll --migrate-only 2>&1 | ForEach-Object { Write-Host "    $_" }

    if ($LASTEXITCODE -ne 0) { throw "Migration failed. Deployment aborted." }
    Write-Ok "Migrations complete"
}

# ─── Stop existing service ────────────────────────────────────────────────────

if ($IsWin) {
    Write-Step "Stopping Windows Service: $ServiceName"
    $svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
    if ($svc -and $svc.Status -eq 'Running') {
        Stop-Service -Name $ServiceName -Force
        Write-Ok "Service stopped"
    }
    else {
        Write-Host "    Service not running (will install fresh)"
    }
}
elseif ($IsLin) {
    Write-Step "Stopping systemd unit: $ServiceName"
    $active = & systemctl is-active $ServiceName 2>&1
    if ($active -eq 'active') {
        systemctl stop $ServiceName
        Write-Ok "Unit stopped"
    }
    else {
        Write-Host "    Unit not active (will install fresh)"
    }
}

# ─── Deploy files ─────────────────────────────────────────────────────────────

Write-Step "Deploying to $DeployPath"

if (-not (Test-Path $DeployPath)) { New-Item -ItemType Directory -Force -Path $DeployPath | Out-Null }

if ($IsWin) {
    robocopy $PublishDir $DeployPath /MIR /NFL /NDL /NJH /NJS /nc /ns /np 2>&1 | Out-Null
    if ($LASTEXITCODE -gt 7) { throw "robocopy failed with exit code $LASTEXITCODE" }
}
else {
    rsync -a --delete "$PublishDir/" "$DeployPath/"
    if ($LASTEXITCODE -ne 0) { throw "rsync failed." }
}

Write-Ok "Files deployed"

# ─── Write env config ─────────────────────────────────────────────────────────
# On the server, set these via real environment variables (not a file).
# This only writes a local ASPNETCORE settings file for local/dev convenience.

if ($Env -in 'local', 'dev') {
    Write-Step "Writing local appsettings override for $aspNetEnv"
    $cfgFile = Join-Path $DeployPath "appsettings.$aspNetEnv.json"
    if (-not (Test-Path $cfgFile)) {
        @"
{
  "Logging": { "LogLevel": { "Default": "Debug" } }
}
"@ | Set-Content $cfgFile -Encoding utf8
        Write-Ok "Created $cfgFile (edit with real values)"
    }
    else {
        Write-Host "    $cfgFile already exists — not overwritten"
    }
}

# ─── Install / start service ──────────────────────────────────────────────────

$dll  = Join-Path $DeployPath 'VelocityCRM.Api.dll'
$urls = "http://0.0.0.0:$Port"

if ($IsWin) {
    Write-Step "Configuring Windows Service: $ServiceName"

    $svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
    if (-not $svc) {
        $binPath = "dotnet `"$dll`""
        sc.exe create $ServiceName binPath= $binPath start= auto DisplayName= "Velocity CRM API" | Out-Null
        Write-Ok "Service created"
    }

    # Pass config via service environment (sc.exe doesn't support env vars directly;
    # use the registry key for the service's environment block).
    $regPath = "HKLM:\SYSTEM\CurrentControlSet\Services\$ServiceName"
    $envVars = @(
        "ASPNETCORE_ENVIRONMENT=$aspNetEnv",
        "ASPNETCORE_URLS=$urls",
        "DOTNET_RUNNING_AS_SERVICE=1"
    )
    # Merge with any process-level vars that were loaded from the env file
    $extraKeys = @('ConnectionStrings__Velocity', 'Jwt__Secret')
    foreach ($k in $extraKeys) {
        $v = [System.Environment]::GetEnvironmentVariable($k, 'Process')
        if ($v) { $envVars += "$k=$v" }
    }
    Set-ItemProperty -Path $regPath -Name 'Environment' -Value $envVars -Type MultiString

    Start-Service -Name $ServiceName
    Start-Sleep -Seconds 2
    $status = (Get-Service -Name $ServiceName).Status
    Write-Ok "Service status: $status"
}
elseif ($IsLin) {
    Write-Step "Configuring systemd unit: $ServiceName"

    $unitPath = "/etc/systemd/system/$ServiceName.service"
    $envLine  = "Environment=ASPNETCORE_ENVIRONMENT=$aspNetEnv ASPNETCORE_URLS=$urls DOTNET_RUNNING_AS_SERVICE=1"

    # Append any secrets that were loaded from an env file
    $extraKeys = @('ConnectionStrings__Velocity', 'Jwt__Secret')
    foreach ($k in $extraKeys) {
        $v = [System.Environment]::GetEnvironmentVariable($k, 'Process')
        if ($v) { $envLine += " $k=`"$v`"" }
    }

    $unitContent = @"
[Unit]
Description=Velocity CRM API
After=network.target

[Service]
Type=notify
WorkingDirectory=$DeployPath
ExecStart=/usr/bin/dotnet $dll
Restart=always
RestartSec=10
KillSignal=SIGINT
SyslogIdentifier=$ServiceName
User=www-data
$envLine
# Secrets: add EnvironmentFile=/etc/velocity-crm/secrets.env for production

[Install]
WantedBy=multi-user.target
"@

    $unitContent | Set-Content $unitPath -Encoding utf8
    systemctl daemon-reload
    systemctl enable $ServiceName
    systemctl start  $ServiceName
    Start-Sleep -Seconds 3
    $status = & systemctl is-active $ServiceName
    Write-Ok "Unit status: $status"
}

# ─── Health check ─────────────────────────────────────────────────────────────

Write-Step "Health check"
$healthUrl  = "http://localhost:$Port/health"
$maxRetries = 10
$ok         = $false

for ($i = 1; $i -le $maxRetries; $i++) {
    try {
        $resp = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 3 -ErrorAction Stop
        Write-Ok "HTTP 200 from $healthUrl"
        Write-Host "    Response: $($resp | ConvertTo-Json -Compress)"
        $ok = $true
        break
    }
    catch {
        Write-Host "    Attempt $i/$maxRetries — waiting..."
        Start-Sleep -Seconds 2
    }
}

if (-not $ok) {
    Write-Host "`n[WARN] Health check failed after $maxRetries attempts." -ForegroundColor Yellow
    Write-Host "       Check logs:"
    if ($IsWin)  { Write-Host "         Get-EventLog -LogName Application -Source $ServiceName -Newest 20" }
    if ($IsLin)  { Write-Host "         journalctl -u $ServiceName -n 50" }
}

Write-Host "`nDeployment complete: $ServiceName @ $aspNetEnv on port $Port" -ForegroundColor Green
