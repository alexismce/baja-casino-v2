[CmdletBinding()]
param(
  [string]$SourceDir,
  [switch]$Apply
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
if (-not $SourceDir) {
  $SourceDir = Join-Path $repoRoot "docs\art-direction\source-archive\desktop-assets"
}
$toolsPath = Join-Path $repoRoot "scripts\dev\BajaTools.ps1"
if (Test-Path -LiteralPath $toolsPath) {
  . $toolsPath
}

if (-not (Test-Path -LiteralPath $SourceDir)) {
  throw "Source folder not found: $SourceDir"
}

$allowedExt = @(".png", ".jpg", ".jpeg", ".webp", ".svg", ".mp3", ".ogg", ".wav", ".ttf", ".woff2", ".json")
$auditDir = Join-Path $repoRoot "apps\web-gateway\_audit"
New-Item -ItemType Directory -Force -Path $auditDir | Out-Null

$sourceRoot = (Resolve-Path -LiteralPath $SourceDir).Path
$files = Get-ChildItem -LiteralPath $sourceRoot -Recurse -File | Sort-Object FullName

$inventory = foreach ($f in $files) {
  $ext = $f.Extension.ToLowerInvariant()
  $rel = $f.FullName.Substring($sourceRoot.Length).TrimStart('\', '/') -replace '\\', '/'
  $nameLower = [System.IO.Path]::GetFileNameWithoutExtension($f.Name).ToLowerInvariant()

  $bucket = "inbox-review"
  $targetRel = "apps/web-gateway/public/assets/artwork-inbox/$rel"
  $flags = @()

  if ($ext -notin $allowedExt) {
    $flags += "unsupported-ext"
  }
  if ($f.Length -gt 8MB) {
    $flags += "large-file(>8MB)"
  }
  if ($nameLower -match '(usd|deposit|cashout|withdraw|promo|banner|typo|draft|raw)') {
    $flags += "needs-text-or-overlay-check"
  }

  if ($nameLower -match '(sun[-_]?stone|tenochtitlan|aztec|temple|solar)') {
    $bucket = "sun-stone"
    $targetRel = "games/sun-stone/assets/$($f.Name)"
  }
  elseif ($nameLower -match '(candy|cluster|sweet|gem)') {
    $bucket = "candy-cluster"
    $targetRel = "games/candy-cluster/assets/$($f.Name)"
  }
  elseif ($nameLower -match '(poker|blackjack|felt|card|chip|table)') {
    $bucket = "tables-lounge"
    $targetRel = "apps/web-gateway/public/assets/lounge-kit/tables/$($f.Name)"
  }
  elseif ($nameLower -match '(vault|777|lounge|bg_|font|spectral|spacemono|bgm|sfx)') {
    $bucket = "lounge-kit"
    $targetRel = "apps/web-gateway/public/assets/lounge-kit/$rel"
  }

  $hash = (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash.Substring(0, 12)

  [pscustomobject]@{
    SourceRel = $rel
    Ext       = $ext
    SizeKB    = [math]::Round($f.Length / 1KB, 1)
    Sha12     = $hash
    Bucket    = $bucket
    Target    = $targetRel
    Flags     = ($flags -join ",")
  }
}

$reportPath = Join-Path $auditDir "artwork-intake.json"
$inventory | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $reportPath -Encoding UTF8

Write-Host "Found $($inventory.Count) files. Report: $reportPath"
$inventory | Format-Table SourceRel, SizeKB, Bucket, Flags -AutoSize

if ($Apply) {
  $copied = 0
  foreach ($item in $inventory) {
    if ($item.Flags -match "unsupported-ext") { continue }
    $srcFull = Join-Path $sourceRoot ($item.SourceRel -replace '/', '\')
    $dstFull = Join-Path $repoRoot ($item.Target -replace '/', '\')
    $dstDir = Split-Path -Parent $dstFull
    New-Item -ItemType Directory -Force -Path $dstDir | Out-Null

    $needsCopy = $true
    if (Test-Path -LiteralPath $dstFull) {
      $srcHash = (Get-FileHash -LiteralPath $srcFull -Algorithm SHA256).Hash
      $dstHash = (Get-FileHash -LiteralPath $dstFull -Algorithm SHA256).Hash
      if ($srcHash -eq $dstHash) { $needsCopy = $false }
    }

    if ($needsCopy) {
      Copy-Item -LiteralPath $srcFull -Destination $dstFull -Force
      $copied++
    }
  }
  Write-Host "Copied/updated $copied files."
}
