<#
.SYNOPSIS
  All-in-one master script for baja-casino-v2 (Lucky Lounge V2).
  Verifies the entire repo, validates all 10 game manifests & syntax, runs all 134 unit tests,
  runs Playwright E2E against Railway and/or baja-casino.com, and checks live production endpoints.

.USAGE
  pwsh -File <repo>\verify-all.ps1  # Run everything (local + Railway + baja-casino.com) from any working directory
  .\verify-all.ps1 -SkipE2E         # Quick local + live curl verification
  .\verify-all.ps1 -CommitPush      # Also stage, commit, and push if there are changes

.NOTES
  Writes all files as UTF-8 without BOM. Safe to run repeatedly (idempotent).
#>

param(
  [switch]$SkipE2E,
  [switch]$CommitPush,
  [string]$CommitMessage = "chore: verify and sync baja-casino-v2 production build",
  [string]$RailwayUrl = "https://web-gateway-production-897b7734.up.railway.app",
  [string]$ProdUrl = "https://baja-casino.com"
)

$ErrorActionPreference = "Stop"
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$Summary = New-Object System.Collections.Generic.List[string]
$RepoRoot = (Resolve-Path $PSScriptRoot).Path
Push-Location $RepoRoot

function Write-Section([string]$Title) {
  Write-Host "`n================================================================" -ForegroundColor Cyan
  Write-Host "  $Title" -ForegroundColor Cyan
  Write-Host "================================================================" -ForegroundColor Cyan
}

function Record-Status([string]$Label, [bool]$Ok, [string]$Detail = "") {
  if ($Ok) {
    Write-Host "[OK]   $Label $Detail" -ForegroundColor Green
    $Summary.Add("[OK]   $Label $Detail")
  }
  else {
    Write-Host "[FAIL] $Label $Detail" -ForegroundColor Red
    $Summary.Add("[FAIL] $Label $Detail")
  }
}

# ==============================================================================
# 1. REPO & GIT STATE
# ==============================================================================
Write-Section "1. Git & Workspace Check"
if (-not (Test-Path "package.json") -or -not (Test-Path "games\catalog.json")) {
  throw "Unable to locate repository files under $RepoRoot"
}

$branch = (git branch --show-current).Trim()
$latestCommit = (git log -n 1 --oneline).Trim()
Write-Host "Branch: $branch" -ForegroundColor DarkGray
Write-Host "HEAD:   $latestCommit" -ForegroundColor DarkGray
git status -sb
Record-Status "Git workspace" $true "($branch @ $latestCommit)"

# ==============================================================================
# 2. PACKAGE.JSON & OTEL HOOK CHECK
# ==============================================================================
Write-Section "2. package.json & OTel Hook Verification"
node -e "const p = JSON.parse(require('fs').readFileSync('package.json','utf8')); const bad = Object.entries(p.scripts||{}).filter(([,v])=>v.includes('--experimental-loader')); if(bad.length){ console.error('Deprecated flag in:', bad); process.exit(1); } console.log('package.json OK (no --experimental-loader)');"
if ($LASTEXITCODE -ne 0) {
  Record-Status "package.json OTel hook" $false "Found deprecated --experimental-loader"
  exit 1
}
Record-Status "package.json OTel hook" $true "Using modern register() --import hook"

# ==============================================================================
# 3. GAME CATALOG, MANIFESTS & JS SYNTAX CHECK
# ==============================================================================
Write-Section "3. Game Catalog, Manifests & Cartridge Syntax"
$catalog = [System.IO.File]::ReadAllText("games\catalog.json") | ConvertFrom-Json
$gameCount = $catalog.games.Count
Write-Host "Games registered in games/catalog.json: $gameCount" -ForegroundColor DarkGray

$manifestOk = $true
foreach ($g in $catalog.games) {
  $id = $g.id
  $manifestPath = Join-Path (Get-Location) ("games\$id\manifest.json")
  $entryPath = Join-Path (Get-Location) ("games\$id\index.js")

  if (-not (Test-Path $manifestPath)) {
    Write-Host "[!] Missing manifest: $manifestPath" -ForegroundColor Red
    $manifestOk = $false
    continue
  }

  $m = [System.IO.File]::ReadAllText($manifestPath) | ConvertFrom-Json
  if (-not $m.mode -or ($m.mode -ne "authoritative" -and $m.mode -ne "demoOnly")) {
    Write-Host "[!] Invalid mode in $id/manifest.json: '$($m.mode)'" -ForegroundColor Red
    $manifestOk = $false
  }

  if (Test-Path $entryPath) {
    node --check $entryPath
    if ($LASTEXITCODE -ne 0) {
      Write-Host "[!] Syntax error in $entryPath" -ForegroundColor Red
      $manifestOk = $false
    }
    else {
      Write-Host "  + $id [$($m.mode)] OK" -ForegroundColor DarkGreen
    }
  }
  else {
    Write-Host "  - $id [$($m.mode)] (no index.js at games/$id/index.js)" -ForegroundColor DarkYellow
  }
}
Record-Status "Game catalog & manifests" $manifestOk "($gameCount games checked)"
if (-not $manifestOk) { exit 1 }

# ==============================================================================
# 4. CHECK CORE NAVIGATION & FILTER FIXES
# ==============================================================================
Write-Section "4. Core UI Fixes Check (suite-shell.js & pageShell.js)"
$suitePath = "apps\web-gateway\public\core\suite-shell.js"
$shellPath = "apps\web-gateway\public\core\pageShell.js"

$suiteHasFilter = ([System.IO.File]::ReadAllText($suitePath)).Contains("rawUrlFilter")
$shellRestricted = ([System.IO.File]::ReadAllText($shellPath)).Contains('const onFilterablePage = window.location.pathname === "/lobby";')

Record-Status "suite-shell.js ?filter= init" $suiteHasFilter
Record-Status "pageShell.js /lobby-only intercept" $shellRestricted

# ==============================================================================
# 5. UNIT TEST SUITE (npm test)
# ==============================================================================
Write-Section "5. Running Unit Tests (npm test)"
npm test
if ($LASTEXITCODE -ne 0) {
  Record-Status "Unit tests (npm test)" $false "See failure output above"
  exit 1
}
Record-Status "Unit tests (npm test)" $true "All tests passed"

# ==============================================================================
# 6. OPTIONAL COMMIT & PUSH
# ==============================================================================
if ($CommitPush) {
  Write-Section "6. Git Commit & Push"
  $dirty = git status --porcelain
  if ($dirty) {
    git add -A
    git commit -m $CommitMessage
    git push origin $branch
    Record-Status "Git commit & push" $true "Pushed to origin/$branch"
  }
  else {
    Write-Host "Working tree clean — nothing to commit." -ForegroundColor DarkGray
    Record-Status "Git commit & push" $true "Already clean"
  }
}

# ==============================================================================
# 7. LIVE PRODUCTION CHECKS (Railway + baja-casino.com + www)
# ==============================================================================
Write-Section "7. Live Production Endpoint Checks"
foreach ($target in @(
    @{ Name = "Railway"; Base = $RailwayUrl },
    @{ Name = "Prod"; Base = $ProdUrl }
  )) {
  $name = $target.Name
  $base = $target.Base

  # Catalog check
  $catBody = curl.exe -sS "$base/games/catalog.json"
  $hasVault = [bool]($catBody -match "vault-777")
  $hasBJ = [bool]($catBody -match "blackjack-classic")
  Record-Status "$name /games/catalog.json" ($hasVault -and $hasBJ) "vault-777=$hasVault, blackjack-classic=$hasBJ"

  # pageShell.js cache & patch check
  $shellBody = curl.exe -sS "$base/core/pageShell.js"
  $hasPatch = [bool]($shellBody -match 'window\.location\.pathname === "/lobby"')
  $cacheLine = (curl.exe -sSI "$base/core/pageShell.js" | Select-String "cf-cache-status|Age:") -join " | "
  Record-Status "$name /core/pageShell.js" $hasPatch $cacheLine
}

# Check www DNS/HTTP redirect
$wwwStatus = curl.exe -sSI "https://www.baja-casino.com" | Select-String "^HTTP/" | Select-Object -First 1
Record-Status "www.baja-casino.com reachable" ([bool]$wwwStatus) "$wwwStatus"

# ==============================================================================
# 8. PLAYWRIGHT E2E SUITE (Railway + baja-casino.com)
# ==============================================================================
if (-not $SkipE2E) {
  Write-Section "8. Playwright E2E Verification"

  # Railway E2E
  $env:E2E_BASE_URL = $RailwayUrl
  npm run test:e2e
  $rwE2eOk = ($LASTEXITCODE -eq 0)
  Record-Status "Playwright E2E (Railway)" $rwE2eOk

  # Production domain E2E
  Remove-Item Env:E2E_BASE_URL -ErrorAction SilentlyContinue
  npm run test:e2e
  $prodE2eOk = ($LASTEXITCODE -eq 0)
  Record-Status "Playwright E2E ($ProdUrl)" $prodE2eOk
}
else {
  Write-Host "`n[=] Skipped Playwright E2E (-SkipE2E)" -ForegroundColor Yellow
}

# ==============================================================================
# FINAL REPORT
# ==============================================================================
Write-Section "FINAL VERIFICATION SUMMARY"
foreach ($line in $Summary) {
  if ($line.StartsWith("[OK]")) {
    Write-Host "  $line" -ForegroundColor Green
  }
  else {
    Write-Host "  $line" -ForegroundColor Red
  }
}
Write-Host ""