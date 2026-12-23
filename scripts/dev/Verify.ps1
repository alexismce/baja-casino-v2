$ErrorActionPreference = "Stop"

. "$PSScriptRoot\BajaTools.ps1"

Push-Location $script:BajaRoot

try {

    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host " BAJA CASINO V2 - LOCAL VERIFICATION" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    Write-Host "`n[1/6] Repository" -ForegroundColor Cyan

    git status -s

    Assert-BajaCommand "Git status"

    Write-Host "`n[2/6] JavaScript syntax" -ForegroundColor Cyan

    $roots = @(
        "apps",
        "games",
        "packages",
        "services",
        "tests"
    ) | Where-Object {
        Test-Path -LiteralPath $_
    }

    if (-not $roots) {
        throw "No source directories found."
    }

    $files = @(
        Get-ChildItem `
            -Path $roots `
            -Recurse `
            -File |
        Where-Object {
            $_.FullName -notmatch '[\\/](node_modules|dist|coverage|\.git)[\\/]'
        }
    )

    $js = @(
        $files | Where-Object {
            $_.Extension -in ".js", ".mjs", ".cjs"
        }
    )

    if ($js.Count -eq 0) {
        throw "No JavaScript files found."
    }

    foreach ($file in $js) {

        node --check $file.FullName

        Assert-BajaCommand "JavaScript syntax: $($file.FullName)"
    }

    Write-Host "PASS: $($js.Count) JavaScript files" -ForegroundColor Green

    Write-Host "`n[3/6] JSON validation" -ForegroundColor Cyan

    $json = @(
        $files | Where-Object {
            $_.Extension -eq ".json"
        }
    )

    foreach ($file in $json) {

        $raw = [System.IO.File]::ReadAllText(
            $file.FullName
        )

        $parsed = $raw | ConvertFrom-Json -ErrorAction Stop

        if (
            $file.Name -eq "manifest.json" -and
            -not $parsed.id
        ) {
            throw "Missing game ID in $($file.FullName)"
        }
    }

    Write-Host "PASS: $($json.Count) JSON files" -ForegroundColor Green

    Write-Host "`n[4/6] Browser DOM security" -ForegroundColor Cyan

    $browserFiles = @(
        $js | Where-Object {
            $relative = [System.IO.Path]::GetRelativePath(
                $script:BajaRoot,
                $_.FullName
            )

            $relative -match '^apps[\\/]web-gateway[\\/]public[\\/]' -or
            $relative -match '^games[\\/]'
        }
    )

    $pattern = 'innerHTML|outerHTML|insertAdjacentHTML|document\s*\.\s*write\s*\('

    $violations = @(
        foreach ($file in $browserFiles) {

            Select-String `
                -LiteralPath $file.FullName `
                -Pattern $pattern
        }
    )

    if ($violations.Count -gt 0) {

        foreach ($violation in $violations) {

            Write-Host (
                "$($violation.Path):$($violation.LineNumber)"
            ) -ForegroundColor Red
        }

        throw "Prohibited DOM patterns detected."
    }

    Write-Host "PASS: No prohibited DOM patterns" -ForegroundColor Green

    Write-Host "`n[5/6] Automated tests" -ForegroundColor Cyan

    npm test

    Assert-BajaCommand "Automated tests"

    Write-Host "`n[6/6] Git validation" -ForegroundColor Cyan

    git diff --check

    Assert-BajaCommand "Git diff whitespace"

    git diff --cached --check

    Assert-BajaCommand "Staged git diff whitespace"

    git status -s

    Assert-BajaCommand "Final Git status"

    Write-Host ""
    Write-Host "========================================" -ForegroundColor Green
    Write-Host " LOCAL VERIFICATION PASSED" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green

    Write-Host "JavaScript files: $($js.Count)"
    Write-Host "JSON files: $($json.Count)"
    Write-Host "Browser modules: $($browserFiles.Count)"

} finally {

    Pop-Location
}
