# NIS-IAMS One-Click Local Startup Script (Windows PowerShell 5.1+)
# Starts Docker services, Laravel API, OIDC/REST simulators, and Next.js Portal.

$ErrorActionPreference = "Continue"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RootDir

function Read-DotEnv {
    param([string]$Path)
    $map = @{}
    if (Test-Path $Path) {
        Get-Content $Path | ForEach-Object {
            $line = $_.Trim()
            if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
                $parts = $line.Split("=", 2)
                $key = $parts[0].Trim().TrimStart([char]0xFEFF)
                $val = $parts[1].Trim().Trim('"').Trim("'")
                if ($key) { $map[$key] = $val }
            }
        }
    }
    return $map
}

function Test-PortListening {
    param([int]$Port)
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    return ($null -ne $conn)
}

function Wait-HttpOk {
    param(
        [string]$Name,
        [string]$Url,
        [int]$TimeoutSeconds = 45
    )
    Write-Host -NoNewline "  Waiting for $Name ($Url)..."
    for ($i = 0; $i -lt $TimeoutSeconds; $i++) {
        try {
            $res = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
            if ($res.StatusCode -ge 200 -and $res.StatusCode -lt 400) {
                Write-Host " READY" -ForegroundColor Green
                return $true
            }
        } catch {
            Start-Sleep -Seconds 1
        }
    }
    Write-Host " TIMED OUT (still starting in background)" -ForegroundColor Yellow
    return $false
}

$envMap = Read-DotEnv (Join-Path $RootDir ".env")
$KeycloakPort = if ($envMap.ContainsKey("KEYCLOAK_HOST_PORT")) { [int]$envMap["KEYCLOAK_HOST_PORT"] } else { 8080 }
$ApisixPort   = if ($envMap.ContainsKey("APISIX_HOST_PORT"))   { [int]$envMap["APISIX_HOST_PORT"] }   else { 9080 }
$BackendPort  = if ($envMap.ContainsKey("BACKEND_UPSTREAM_PORT")) { [int]$envMap["BACKEND_UPSTREAM_PORT"] } else { 8000 }
$FrontendPort = 3000

Write-Host ""
Write-Host "=====================================================" -ForegroundColor Green
Write-Host "  NIS-IAMS — Starting Local Stack" -ForegroundColor Green
Write-Host "  Backend: :$BackendPort | APISIX: :$ApisixPort | Keycloak: :$KeycloakPort | Web: :$FrontendPort" -ForegroundColor Gray
Write-Host "=====================================================" -ForegroundColor Green
Write-Host ""

# 1. Verify Docker Desktop is running
docker info >$null 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Docker Desktop is not running. Open Docker Desktop first, then re-run this script." -ForegroundColor Red
    exit 1
}

# 2. Start Docker infrastructure (preserves all existing database & Keycloak volumes)
Write-Host "[1/4] Starting Docker services (MySQL, Keycloak, Redis, APISIX)..." -ForegroundColor Cyan
docker compose up -d mysql keycloak-db keycloak redis apisix

$startedPids = @()

# 3. Start Laravel Backend API
Write-Host "[2/4] Starting Laravel API on port $BackendPort..." -ForegroundColor Cyan
if (Test-PortListening -Port $BackendPort) {
    Write-Host "  Port $BackendPort is already listening — skipping." -ForegroundColor DarkGray
} else {
    $backendDir = Join-Path $RootDir "backend"
    $p = Start-Process powershell -WindowStyle Minimized -PassThru -ArgumentList @(
        "-NoExit",
        "-Command",
        "Set-Location '$backendDir'; `$Host.UI.RawUI.WindowTitle = 'NIS-IAMS Laravel API (:$BackendPort)'; php artisan serve --host=0.0.0.0 --port=$BackendPort"
    )
    $startedPids += $p.Id
}

# 4. Start Integration Simulators (PIAP-SIM :4101 and PNRS-SIM :4102)
Write-Host "[3/4] Starting Integration Simulators (4101, 4102)..." -ForegroundColor Cyan
if (-not (Test-PortListening -Port 4101)) {
    $p1 = Start-Process powershell -WindowStyle Minimized -PassThru -ArgumentList @(
        "-NoExit",
        "-Command",
        "Set-Location '$RootDir'; `$Host.UI.RawUI.WindowTitle = 'NIS-IAMS OIDC Simulator (:4101)'; `$env:KEYCLOAK_PUBLIC_URL='http://localhost:$KeycloakPort'; `$env:KEYCLOAK_INTERNAL_URL='http://127.0.0.1:$KeycloakPort'; node simulators/oidc-passport-sim/server.mjs"
    )
    $startedPids += $p1.Id
} else {
    Write-Host "  Simulator 4101 already listening — skipping." -ForegroundColor DarkGray
}

if (-not (Test-PortListening -Port 4102)) {
    $p2 = Start-Process powershell -WindowStyle Minimized -PassThru -ArgumentList @(
        "-NoExit",
        "-Command",
        "Set-Location '$RootDir'; `$Host.UI.RawUI.WindowTitle = 'NIS-IAMS HR API Simulator (:4102)'; node simulators/api-hr-sim/server.mjs"
    )
    $startedPids += $p2.Id
} else {
    Write-Host "  Simulator 4102 already listening — skipping." -ForegroundColor DarkGray
}

# 5. Start Next.js Frontend Portal
Write-Host "[4/4] Starting Next.js Frontend on port $FrontendPort..." -ForegroundColor Cyan
if (Test-PortListening -Port $FrontendPort) {
    Write-Host "  Port $FrontendPort is already listening — skipping." -ForegroundColor DarkGray
} else {
    $frontendDir = Join-Path $RootDir "frontend"
    $p3 = Start-Process powershell -WindowStyle Minimized -PassThru -ArgumentList @(
        "-NoExit",
        "-Command",
        "Set-Location '$frontendDir'; `$Host.UI.RawUI.WindowTitle = 'NIS-IAMS Frontend Portal (:$FrontendPort)'; npm run dev"
    )
    $startedPids += $p3.Id
}

if ($startedPids.Count -gt 0) {
    $pidFile = Join-Path $RootDir ".nis-iams-pids.json"
    $startedPids | ConvertTo-Json | Set-Content -Encoding ASCII $pidFile
}

Write-Host ""
Write-Host "Checking service readiness..." -ForegroundColor Cyan
Wait-HttpOk -Name "Laravel API"     -Url "http://127.0.0.1:$BackendPort/api/v1/health" -TimeoutSeconds 25 | Out-Null
Wait-HttpOk -Name "Keycloak SSO"    -Url "http://127.0.0.1:$KeycloakPort/realms/nis-iams/.well-known/openid-configuration" -TimeoutSeconds 45 | Out-Null
Wait-HttpOk -Name "Next.js Portal"  -Url "http://127.0.0.1:$FrontendPort/login" -TimeoutSeconds 30 | Out-Null

Write-Host ""
Write-Host "=====================================================" -ForegroundColor Green
Write-Host "  NIS-IAMS is READY!" -ForegroundColor Green
Write-Host "  Portal:   http://localhost:$FrontendPort/login" -ForegroundColor White
Write-Host "  Admin:    Service No 00101 / NisAdmin@2026!Secure" -ForegroundColor White
Write-Host "  Stop all: .\stop-nis-iams.bat (or .\stop-nis-iams.ps1)" -ForegroundColor Gray
Write-Host "=====================================================" -ForegroundColor Green
Write-Host ""

Start-Process "http://localhost:$FrontendPort/login"
