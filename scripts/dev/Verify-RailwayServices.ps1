param(
  [string]$GatewayUrl = "https://web-gateway-production-897b7734.up.railway.app",
  [string]$RepoRoot
)

$ErrorActionPreference = "Stop"

if (-not $RepoRoot) {
  $RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
}

Write-Host "== Checking repo files ==" -ForegroundColor Cyan
foreach ($f in @("package.json", "railway.gateway.json", "railway.engine.json", "railway.worker.json")) {
  $p = Join-Path $RepoRoot $f
  if (-not (Test-Path $p)) { throw "Missing $p" }
  $null = Get-Content $p -Raw | ConvertFrom-Json
  Write-Host "  OK: $f"
}

$pkg = Get-Content (Join-Path $RepoRoot "package.json") -Raw | ConvertFrom-Json
foreach ($s in @("gateway", "engine", "worker")) {
  if ($pkg.scripts.$s) {
    Write-Host "  script[$s]: $($pkg.scripts.$s)"
  } else {
    Write-Warning "  Missing npm script: $s"
  }
}

Write-Host "`n== Checking Railway CLI (optional) ==" -ForegroundColor Cyan
if (Get-Command railway -ErrorAction SilentlyContinue) {
  Push-Location $RepoRoot
  try {
    railway status
  } finally {
    Pop-Location
  }
} else {
  Write-Host "  railway CLI not in PATH (skipping)"
}

Write-Host "`n== Smoke-testing web-gateway /health ==" -ForegroundColor Cyan
$healthUrl = ($GatewayUrl.TrimEnd("/")) + "/health"
$resp = Invoke-RestMethod -Uri $healthUrl -Method Get -TimeoutSec 15
$resp | ConvertTo-Json -Depth 5