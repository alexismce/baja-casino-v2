$ErrorActionPreference = "Stop"

$script:BajaRoot = (
    Resolve-Path (Join-Path $PSScriptRoot "..\..")
).Path

$script:BajaEncoding = [System.Text.UTF8Encoding]::new($false)

function Assert-BajaCommand {
    param(
        [Parameter(Mandatory)]
        [string]$Operation
    )

    if ($LASTEXITCODE -ne 0) {
        throw "$Operation failed with exit code $LASTEXITCODE"
    }
}

function Resolve-BajaPath {
    param(
        [Parameter(Mandatory)]
        [string]$Path
    )

    $full = [System.IO.Path]::GetFullPath(
        (Join-Path $script:BajaRoot $Path)
    )

    $prefix = $script:BajaRoot.TrimEnd('\', '/') +
        [System.IO.Path]::DirectorySeparatorChar

    if (-not $full.StartsWith(
        $prefix,
        [System.StringComparison]::OrdinalIgnoreCase
    )) {
        throw "Path outside project: $Path"
    }

    $relative = $full.Substring($prefix.Length)

    if ($relative -match '(^|[\\/])(\.git|node_modules)([\\/]|$)') {
        throw "Protected directory: $Path"
    }

    if ($relative -match '(^|[\\/])\.env($|\.)') {
        throw "Environment files are protected."
    }

    return $full
}

function Backup-BajaFile {
    param(
        [Parameter(Mandatory)]
        [string]$Path
    )

    $full = Resolve-BajaPath $Path

    if (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
        throw "Cannot back up missing file: $Path"
    }

    $backupRoot = Join-Path $env:TEMP (
        "baja-casino-backups\" +
        (Get-Date -Format "yyyyMMdd-HHmmss-fff") +
        "-" +
        [guid]::NewGuid().ToString("N").Substring(0,8)
    )

    $relative = [System.IO.Path]::GetRelativePath(
        $script:BajaRoot,
        $full
    )

    $backup = Join-Path $backupRoot $relative

    $parent = Split-Path $backup -Parent

    New-Item `
        -ItemType Directory `
        -Path $parent `
        -Force | Out-Null

    Copy-Item `
        -LiteralPath $full `
        -Destination $backup `
        -Force

    Write-Host "BACKUP: $backup" -ForegroundColor Yellow

    return $backup
}

function Write-BajaFile {
    param(
        [Parameter(Mandatory)]
        [string]$Path,

        [Parameter(Mandatory)]
        [AllowEmptyString()]
        [string]$Content,

        [switch]$AllowOverwrite
    )

    $full = Resolve-BajaPath $Path

    $normalized = (
        $Content -replace "`r`n", "`n" -replace "`r", "`n"
    ).TrimEnd([char[]]"`r`n") + "`n"

    $backup = $null

    if (Test-Path -LiteralPath $full) {

        $existing = [System.IO.File]::ReadAllText($full)

        if ($existing -ceq $normalized) {
            Write-Host "UNCHANGED: $Path" -ForegroundColor DarkGray
            return
        }

        if (-not $AllowOverwrite) {
            throw "File already exists: $Path. Explicit overwrite required."
        }

        $backup = Backup-BajaFile $Path
    }

    $parent = Split-Path $full -Parent

    New-Item `
        -ItemType Directory `
        -Path $parent `
        -Force | Out-Null

    $temporary = "$full.baja-$([guid]::NewGuid().ToString('N')).tmp"

    try {

        [System.IO.File]::WriteAllText(
            $temporary,
            $normalized,
            $script:BajaEncoding
        )

        [System.IO.File]::Move(
            $temporary,
            $full,
            $true
        )

        Write-Host "WROTE: $Path" -ForegroundColor Green

    } catch {

        if ($backup -and (Test-Path -LiteralPath $backup)) {

            Copy-Item `
                -LiteralPath $backup `
                -Destination $full `
                -Force
        }

        throw

    } finally {

        if (Test-Path -LiteralPath $temporary) {

            Remove-Item `
                -LiteralPath $temporary `
                -Force
        }
    }
}

function Replace-BajaText {
    param(
        [Parameter(Mandatory)]
        [string]$Path,

        [Parameter(Mandatory)]
        [string]$Find,

        [Parameter(Mandatory)]
        [AllowEmptyString()]
        [string]$Replacement
    )

    $full = Resolve-BajaPath $Path

    if (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
        throw "Missing file: $Path"
    }

    $content = [System.IO.File]::ReadAllText($full)

    $content = $content -replace "`r`n", "`n"

    $Find = $Find -replace "`r`n", "`n"

    $Replacement = $Replacement -replace "`r`n", "`n"

    $count = [regex]::Matches(
        $content,
        [regex]::Escape($Find)
    ).Count

    if ($count -ne 1) {
        throw "Expected exactly one match in $Path. Found: $count"
    }

    $updated = $content.Replace(
        $Find,
        $Replacement
    )

    Write-BajaFile `
        -Path $Path `
        -Content $updated `
        -AllowOverwrite
}

function Show-BajaStatus {

    Push-Location $script:BajaRoot

    try {

        Write-Host "`n=== BRANCH ===" -ForegroundColor Cyan

        git branch --show-current

        Assert-BajaCommand "Git branch"

        Write-Host "`n=== RECENT COMMITS ===" -ForegroundColor Cyan

        git log -n 5 --oneline

        Assert-BajaCommand "Git log"

        Write-Host "`n=== WORKING TREE ===" -ForegroundColor Cyan

        git status -s

        Assert-BajaCommand "Git status"

        Write-Host "`n=== DIFF STATISTICS ===" -ForegroundColor Cyan

        git diff --stat

        Assert-BajaCommand "Git diff statistics"

    } finally {

        Pop-Location
    }
}
