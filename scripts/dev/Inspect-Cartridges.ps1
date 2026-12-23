$ErrorActionPreference = "Stop"

. "$PSScriptRoot\BajaTools.ps1"

Push-Location $script:BajaRoot

try {

    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host " BAJA CASINO - CARTRIDGE INSPECTION" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    Show-BajaStatus

    $targets = @(
        "apps/web-gateway/public/main.js",
        "apps/web-gateway/public/core/GameHost.js",
        "apps/web-gateway/public/core/GameRegistry.js",
        "apps/web-gateway/public/core/GameTemplate.js",
        "apps/web-gateway/public/core/manifestValidator.js",
        "apps/web-gateway/public/core/keyboardGuard.js"
    )

    foreach ($target in $targets) {

        Write-Host ""
        Write-Host "----------------------------------------" -ForegroundColor Cyan
        Write-Host "FILE: $target" -ForegroundColor Yellow
        Write-Host "----------------------------------------" -ForegroundColor Cyan

        if (Test-Path -LiteralPath $target) {

            Get-Content `
                -LiteralPath $target `
                -Raw `
                -Encoding UTF8

        } else {

            Write-Host "NOT FOUND" -ForegroundColor Red
        }
    }

    Write-Host "`n=== GAME FILE INVENTORY ===" -ForegroundColor Cyan

    if (Test-Path "games") {

        Get-ChildItem "games" -Recurse -File |
            Where-Object {
                $_.FullName -notmatch '[\\/](node_modules|dist|coverage)[\\/]'
            } |
            ForEach-Object {

                [System.IO.Path]::GetRelativePath(
                    $script:BajaRoot,
                    $_.FullName
                )
            }

        Write-Host "`n=== GAME MANIFESTS ===" -ForegroundColor Cyan

        Get-ChildItem `
            -Path "games" `
            -Recurse `
            -Filter "manifest.json" |
            ForEach-Object {

                Write-Host "`n$($_.FullName)" -ForegroundColor Yellow

                Get-Content `
                    -LiteralPath $_.FullName `
                    -Raw `
                    -Encoding UTF8
            }

        Write-Host "`n=== CARTRIDGE EXPORTS ===" -ForegroundColor Cyan

        Get-ChildItem `
            -Path "games" `
            -Recurse `
            -File |
            Where-Object {
                $_.Extension -in ".js", ".mjs"
            } |
            ForEach-Object {

                Write-Host "`n$($_.FullName)" -ForegroundColor Yellow

                Select-String `
                    -LiteralPath $_.FullName `
                    -Pattern 'export |constructor\(|mount\(|unmount\(|destroy\(|onAction\(' |
                    ForEach-Object {
                        "$($_.LineNumber): $($_.Line.Trim())"
                    }
            }
    }

    Write-Host "`n=== FRONTEND HTML ELEMENTS ===" -ForegroundColor Cyan

    $html = "apps/web-gateway/public/index.html"

    if (Test-Path -LiteralPath $html) {

        Select-String `
            -LiteralPath $html `
            -Pattern 'id=|data-demo|script.*src=|stylesheet' |
            ForEach-Object {
                "$($_.LineNumber): $($_.Line.Trim())"
            }

    } else {

        Write-Host "Frontend index.html not found." -ForegroundColor Yellow
    }

    Write-Host "`n=== GATEWAY STATIC ROUTES ===" -ForegroundColor Cyan

    $gateway = "apps/web-gateway/server.js"

    if (Test-Path -LiteralPath $gateway) {

        Select-String `
            -LiteralPath $gateway `
            -Pattern 'express\.static|sendFile|/games|/game-sdk' |
            ForEach-Object {
                "$($_.LineNumber): $($_.Line.Trim())"
            }
    }

    Write-Host "`n=== EXISTING HOST TESTS ===" -ForegroundColor Cyan

    foreach ($test in @(
        "tests/game-host.test.js",
        "tests/game-registry.test.js"
    )) {

        if (Test-Path -LiteralPath $test) {

            Write-Host "`n$test" -ForegroundColor Yellow

            Get-Content `
                -LiteralPath $test `
                -Raw `
                -Encoding UTF8
        }
    }

    Write-Host ""
    Write-Host "INSPECTION COMPLETE" -ForegroundColor Green

} finally {

    Pop-Location
}
