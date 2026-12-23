$ErrorActionPreference = "Stop"

. "$PSScriptRoot\BajaTools.ps1"

function Invoke-BajaPatch {

    param(
        [Parameter(Mandatory)]
        [string]$Name,

        [Parameter(Mandatory)]
        [string[]]$Files,

        [Parameter(Mandatory)]
        [scriptblock]$Patch
    )

    $snapshot = [ordered]@{}

    $backupRoot = Join-Path $env:TEMP (
        "baja-patches\" +
        (Get-Date -Format "yyyyMMdd-HHmmss-fff") +
        "-" +
        [guid]::NewGuid().ToString("N").Substring(0,8)
    )

    New-Item `
        -ItemType Directory `
        -Path $backupRoot `
        -Force | Out-Null

    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host " PATCH: $Name" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    Write-Host "Backup directory:"
    Write-Host $backupRoot -ForegroundColor Yellow

    Push-Location $script:BajaRoot

    try {

        foreach ($file in $Files) {

            $full = Resolve-BajaPath $file

            $backup = Join-Path $backupRoot $file

            $exists = Test-Path `
                -LiteralPath $full `
                -PathType Leaf

            if ($exists) {

                $parent = Split-Path $backup -Parent

                New-Item `
                    -ItemType Directory `
                    -Path $parent `
                    -Force | Out-Null

                Copy-Item `
                    -LiteralPath $full `
                    -Destination $backup `
                    -Force
            }

            $snapshot[$file] = @{
                FullPath = $full
                BackupPath = $backup
                Existed = $exists
            }
        }

        $snapshot |
            ConvertTo-Json -Depth 5 |
            Set-Content `
                -LiteralPath (Join-Path $backupRoot "snapshot.json") `
                -Encoding utf8NoBOM

        try {

            Write-Host "`nApplying patch..." -ForegroundColor Cyan

            & $Patch

            Write-Host "`nRunning verification..." -ForegroundColor Cyan

            pwsh -NoProfile -File (
                Join-Path $script:BajaRoot "scripts/dev/Verify.ps1"
            )

            Assert-BajaCommand "Patch verification"

            Write-Host ""
            Write-Host "PATCH PASSED: $Name" -ForegroundColor Green

            git diff --stat

            Assert-BajaCommand "Git diff"

            git status -s

            Assert-BajaCommand "Git status"

        } catch {

            $originalFailure = $_

            Write-Host ""
            Write-Host "PATCH FAILED - RESTORING FILES" -ForegroundColor Red

            $rollbackErrors = @()

            foreach ($item in $snapshot.GetEnumerator()) {

                $record = $item.Value

                try {

                    if ($record.Existed) {

                        Copy-Item `
                            -LiteralPath $record.BackupPath `
                            -Destination $record.FullPath `
                            -Force

                        Write-Host "RESTORED: $($item.Key)" -ForegroundColor Yellow

                    } elseif (
                        Test-Path `
                            -LiteralPath $record.FullPath `
                            -PathType Leaf
                    ) {

                        Remove-Item `
                            -LiteralPath $record.FullPath `
                            -Force

                        Write-Host "REMOVED NEW FILE: $($item.Key)" -ForegroundColor Yellow
                    }

                } catch {

                    $rollbackErrors += $_.Exception.Message
                }
            }

            if ($rollbackErrors.Count -gt 0) {

                Write-Host "ROLLBACK REQUIRES REVIEW" -ForegroundColor Red

                $rollbackErrors | ForEach-Object {
                    Write-Host $_ -ForegroundColor Red
                }
            }

            Write-Host "Backup retained at: $backupRoot" -ForegroundColor Yellow

            throw $originalFailure
        }

    } finally {

        Pop-Location
    }
}
