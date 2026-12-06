# NIS-IAMS One-Click Local Shutdown Script (Windows PowerShell 5.1+)
# Cleanly stops Frontend, Laravel API, Simulators, and Docker containers (preserving all data).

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

function Stop-PortListener {
    param([int]$Port)
    $pids = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
        Where-Object { $_.OwningProcess -gt 0 } |
        Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($procId in $pids) {
        Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
        Write-Host "  Stopped process $procId on port $Port" -ForegroundColor DarkGray
    }
}

$envMap = Read-DotEnv (Join-Path $RootDir ".env")
$BackendPort = if ($envMap.ContainsKey("BACKEND_UPSTREAM_PORT")) { [int]$envMap["BACKEND_UPSTREAM_PORT"] } else { 8000 }

Write-Host ""
Write-Host "Stopping NIS-IAMS local processes..." -ForegroundColor Cyan

# Stop tracked PowerShell launcher windows if present
$pidFile = Join-Path $RootDir ".nis-iams-pids.json"
if (Test-Path $pidFile) {
    try {
        $savedPids = Get-Content $pidFile -Raw | ConvertFrom-Json
        foreach ($procId in @($savedPids)) {
            if ($procId -and [int]$procId -gt 0) {
                Stop-Process -Id ([int]$procId) -Force -ErrorAction SilentlyContinue
            }
        }
    } catch { }
    Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}

# Stop only NIS-IAMS ports (never touches port 8000 if BACKEND_UPSTREAM_PORT is custom e.g. 8005)
Stop-PortListener -Port 3000
Stop-PortListener -Port $BackendPort
Stop-PortListener -Port 4101
Stop-PortListener -Port 4102

Write-Host "Stopping Docker containers (keeping all database volumes intact)..." -ForegroundColor Cyan
docker compose stop

Write-Host ""
Write-Host "NIS-IAMS stopped cleanly. Run .\start-nis-iams.bat tomorrow to resume." -ForegroundColor Green
Write-Host ""
