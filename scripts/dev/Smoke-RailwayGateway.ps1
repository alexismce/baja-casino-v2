[CmdletBinding()]
param(
  [string]$BaseUrl = "https://web-gateway-production-897b7734.up.railway.app",
  [string]$SessionToken = "",
  [int]$TimeoutSec = 15,
  [int]$RetryAttempts = 12,
  [int]$RetryIntervalSec = 10,
  [switch]$SkipGitCheck
)

$ErrorActionPreference = "Stop"
$root = $BaseUrl.TrimEnd("/")
$failures = [System.Collections.Generic.List[string]]::new()

function Assert-Check([bool]$Condition, [string]$Label, [string]$Detail = "") {
  if ($Condition) {
    Write-Host "PASS  $Label" -ForegroundColor Green
  } else {
    $msg = if ($Detail) { "$Label — $Detail" } else { $Label }
    Write-Host "FAIL  $msg" -ForegroundColor Red
    $failures.Add($msg)
  }
}

# 0. Local git tracking check for games/catalog.json
if (-not $SkipGitCheck) {
  $gitCmd = Get-Command git -ErrorAction SilentlyContinue
  if ($gitCmd) {
    & git ls-files --error-unmatch -- "games/catalog.json" 2>$null | Out-Null
    $isTracked = ($LASTEXITCODE -eq 0)
    Assert-Check $isTracked "Git tracks games/catalog.json" "Run 'git add games/catalog.json && git commit && git push origin main'"
  } else {
    Write-Host "WARN  git not found in PATH; skipping local tracking check" -ForegroundColor Yellow
  }
}

# 1. /health (wait for gateway to come up before catalog/cartridge checks)
$healthResp = $null
for ($attempt = 1; $attempt -le $RetryAttempts; $attempt++) {
  try {
    $healthResp = Invoke-WebRequest -Uri "$root/health" -Method Get -TimeoutSec $TimeoutSec -SkipHttpErrorCheck
    if ($healthResp.StatusCode -eq 200) {
      break
    }
    Write-Host "WAIT  GET /health -> $($healthResp.StatusCode) (attempt $attempt/$RetryAttempts)" -ForegroundColor Yellow
  } catch {
    Write-Host "WAIT  GET /health error: $($_.Exception.Message) (attempt $attempt/$RetryAttempts)" -ForegroundColor Yellow
  }
  if ($attempt -lt $RetryAttempts) {
    Start-Sleep -Seconds $RetryIntervalSec
  }
}
Assert-Check ($healthResp -and $healthResp.StatusCode -eq 200) "GET /health -> 200" "status=$($healthResp.StatusCode)"

# 2. /games/catalog.json (retry until Railway redeploy serves 200 + application/json)
$catResp = $null
$catalog = $null
for ($attempt = 1; $attempt -le $RetryAttempts; $attempt++) {
  try {
    $resp = Invoke-WebRequest -Uri "$root/games/catalog.json" -Method Get -TimeoutSec $TimeoutSec -SkipHttpErrorCheck
    $catResp = $resp
    $ctype = [string]$resp.Headers["Content-Type"]
    if ($resp.StatusCode -eq 200 -and ($ctype -match "application/json")) {
      break
    }
    Write-Host "WAIT  /games/catalog.json -> $($resp.StatusCode) ($ctype) (attempt $attempt/$RetryAttempts)" -ForegroundColor Yellow
  } catch {
    Write-Host "WAIT  /games/catalog.json error: $($_.Exception.Message) (attempt $attempt/$RetryAttempts)" -ForegroundColor Yellow
  }
  if ($attempt -lt $RetryAttempts) {
    Start-Sleep -Seconds $RetryIntervalSec
  }
}

if ($catResp) {
  $catType = [string]$catResp.Headers["Content-Type"]
  $catNosniff = [string]$catResp.Headers["X-Content-Type-Options"]
  Assert-Check ($catResp.StatusCode -eq 200) "GET /games/catalog.json -> 200" "status=$($catResp.StatusCode)"
  Assert-Check ($catType -match "application/json") "Catalog Content-Type is JSON" "got='$catType'"
  Assert-Check ($catNosniff -eq "nosniff") "Catalog X-Content-Type-Options: nosniff" "got='$catNosniff'"

  if ($catResp.StatusCode -eq 200) {
    try {
      $catalog = $catResp.Content | ConvertFrom-Json
      $entries = if ($catalog -is [System.Array]) { $catalog } else { @($catalog.games) }
      Assert-Check ($entries.Count -gt 0) "Catalog has game entries" "count=$($entries.Count)"
    } catch {
      Assert-Check $false "GET /games/catalog.json parse" $_.Exception.Message
    }
  }
} else {
  Assert-Check $false "GET /games/catalog.json reachable" "No HTTP response"
}

# 3. Cartridge ESM MIME types
$modulePaths = @("/games/candy-cluster/index.js", "/games/poker/index.js")
if ($catalog) {
  $entries = if ($catalog -is [System.Array]) { $catalog } else { @($catalog.games) }
  $fromCatalog = @($entries | ForEach-Object { $_.entry } | Where-Object { $_ -and ($_ -like "/games/*.js") })
  if ($fromCatalog.Count -gt 0) {
    $modulePaths = @($fromCatalog | Select-Object -Unique)
  }
}

foreach ($modPath in $modulePaths) {
  try {
    $resp = Invoke-WebRequest -Uri "$root$modPath" -Method Get -TimeoutSec $TimeoutSec -SkipHttpErrorCheck
    $ctype = [string]$resp.Headers["Content-Type"]
    $nosniff = [string]$resp.Headers["X-Content-Type-Options"]
    $isJsMime = ($ctype -match "(text|application)/(javascript|ecmascript)")
    Assert-Check ($resp.StatusCode -eq 200) "GET $modPath -> 200" "status=$($resp.StatusCode)"
    Assert-Check $isJsMime "$modPath JS MIME type" "got='$ctype'"
    Assert-Check ($nosniff -eq "nosniff") "$modPath nosniff header" "got='$nosniff'"
  } catch {
    Assert-Check $false "GET $modPath reachable" $_.Exception.Message
  }
}

# 4. /api/wallet auth checks (unauthenticated 401 LOGIN_REQUIRED + optional ll_session)
try {
  $anonResp = Invoke-WebRequest -Uri "$root/api/wallet" -Method Get -TimeoutSec $TimeoutSec -SkipHttpErrorCheck
  $anonBody = $null
  try { $anonBody = $anonResp.Content | ConvertFrom-Json } catch { $anonBody = $null }
  $anonCode = [string]($anonBody.error ?? $anonBody.code ?? "")
  Assert-Check ($anonResp.StatusCode -eq 401) "GET /api/wallet without cookie -> 401" "status=$($anonResp.StatusCode)"
  Assert-Check ($anonCode -eq "LOGIN_REQUIRED") "Unauthenticated /api/wallet code is LOGIN_REQUIRED" "got='$anonCode'"
} catch {
  Assert-Check $false "GET /api/wallet unauthenticated probe" $_.Exception.Message
}

if ($SessionToken) {
  try {
    $headers = @{ Cookie = "ll_session=$SessionToken" }
    $walletResp = Invoke-WebRequest -Uri "$root/api/wallet" -Method Get -Headers $headers -TimeoutSec $TimeoutSec -SkipHttpErrorCheck
    Write-Host "INFO  GET /api/wallet (ll_session) -> $($walletResp.StatusCode)" -ForegroundColor Cyan
    Assert-Check ($walletResp.StatusCode -eq 200) "GET /api/wallet with ll_session -> 200" "status=$($walletResp.StatusCode)"
  } catch {
    Assert-Check $false "GET /api/wallet with ll_session" $_.Exception.Message
  }
}

if ($failures.Count -gt 0) {
  Write-Host "`nSmoke checks failed ($($failures.Count)):" -ForegroundColor Red
  $failures | ForEach-Object { Write-Host " - $_" -ForegroundColor Red }
  exit 1
}

Write-Host "`nALL RAILWAY GATEWAY SMOKE CHECKS PASSED" -ForegroundColor Green
