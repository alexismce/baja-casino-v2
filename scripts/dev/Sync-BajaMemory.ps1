param(
  [Parameter(Mandatory = $true)]
  [string]$Note
)

$stamp = Get-Date -Format "yyyy-MM-dd HH:mm"
$entry = "`n- [$stamp] $Note"
Add-Content -Path "memory-bank\activeContext.md" -Value $entry -Encoding utf8
Write-Host "Updated memory-bank\activeContext.md" -ForegroundColor Green