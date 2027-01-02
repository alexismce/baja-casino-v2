[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [string]$RepoPath = 'C:\Projects\baja-casino-v2',
    [switch]$CommitPhase1,
    [switch]$ScaffoldPhases,
    [switch]$RunTests,
    [switch]$Push,
    [string]$CommitMessage = 'feat(compliance): complete Mexico Phase 1 identity, age/consent, RBAC and fail-closed guards'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Write-PhaseHeader([string]$Title) {
    Write-Host "`n=== $Title ===" -ForegroundColor Cyan
}

if (-not (Test-Path -LiteralPath $RepoPath)) {
    throw "Repositorio no encontrado en: $RepoPath"
}

Push-Location -LiteralPath $RepoPath
try {
    # Guarda dura: nunca habilitar dinero real desde este script
    $realMoneyMode = $env:REAL_MONEY_MODE
    if ($realMoneyMode -and $realMoneyMode -notin @('disabled', 'sandbox')) {
        throw "Bloqueado: REAL_MONEY_MODE='$realMoneyMode' no está permitido. Use 'disabled' o 'sandbox'."
    }

    Write-PhaseHeader "1. Revisión de Fase 1 (git status / diff / branch)"
    $branch = (git branch --show-current).Trim()
    Write-Host "Rama actual: $branch"
    if ($branch -ne 'feat/mexico-compliance-phase1') {
        Write-Warning "Se esperaba 'feat/mexico-compliance-phase1'. Verifica antes de hacer commit."
    }

    git status -sb
    git diff --stat

    if ($TestPath = Join-Path $RepoPath 'database\migrations\008_player_compliance.sql') {
        if (Test-Path -LiteralPath $TestPath) {
            Write-Host "Recordatorio: 008_player_compliance.sql NO se aplica a producción desde este script." -ForegroundColor Yellow
        }
    }

    if ($CommitPhase1) {
        if ($PSCmdlet.ShouldProcess($branch, "Stage and commit Phase 1 changes")) {
            git add -A
            git commit -m $CommitMessage
            if ($Push) {
                git push -u origin $branch
            }
        }
    }

    if ($ScaffoldPhases) {
        Write-PhaseHeader "2-4. Andamiaje Fases 2-6 (Sandbox / Bloqueado para dinero real)"

        $dirs = @(
            'apps\web-gateway\lib',
            'database\migrations',
            'tests',
            'docs\compliance'
        )
        foreach ($d in $dirs) {
            $full = Join-Path $RepoPath $d
            if ($PSCmdlet.ShouldProcess($full, "Create directory")) {
                New-Item -ItemType Directory -Force -Path $full | Out-Null
            }
        }

        $phaseFiles = @{
            'database\migrations\009_kyc_aml_geofencing.sql' = @"
-- Fase 2 (Sandbox): KYC, AML, Geofencing y Replay Guards (sin liquidación fiat real)
BEGIN;
CREATE TABLE IF NOT EXISTS kyc_cases (
  id UUID PRIMARY KEY,
  player_uuid UUID NOT NULL,
  provider_code TEXT NOT NULL,
  provider_ref TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('tier_0', 'tier_1_basic', 'tier_2_enhanced')),
  status TEXT NOT NULL CHECK (status IN ('unverified', 'pending', 'manual_review', 'approved', 'rejected', 'expired')),
  expires_at TIMESTAMPTZ NULL,
  reviewed_by TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_kyc_provider_ref UNIQUE (provider_code, provider_ref)
);
CREATE TABLE IF NOT EXISTS webhook_replay_guards (
  provider_code TEXT NOT NULL,
  event_id TEXT NOT NULL,
  signature_valid BOOLEAN NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ NULL,
  PRIMARY KEY (provider_code, event_id)
);
COMMIT;
"@
            'database\migrations\010_responsible_gaming.sql' = @"
-- Fase 3: Juego responsable (límites, enfriamiento, autoexclusión y bitácora inmutable)
BEGIN;
CREATE TABLE IF NOT EXISTS rg_limits (
  id UUID PRIMARY KEY,
  player_uuid UUID NOT NULL,
  limit_type TEXT NOT NULL CHECK (limit_type IN ('deposit_minor', 'loss_minor', 'wager_minor', 'session_minutes')),
  period_scope TEXT NOT NULL CHECK (period_scope IN ('daily', 'weekly', 'monthly', 'session')),
  limit_value BIGINT NOT NULL CHECK (limit_value >= 0),
  effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  pending_increase_value BIGINT NULL,
  pending_increase_after TIMESTAMPTZ NULL
);
CREATE TABLE IF NOT EXISTS rg_exclusions (
  id UUID PRIMARY KEY,
  player_uuid UUID NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('cooldown', 'self_exclusion')),
  status TEXT NOT NULL CHECK (status IN ('active', 'expired', 'revoked_review')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ NULL,
  reason_code TEXT NOT NULL
);
COMMIT;
"@
            'database\migrations\011_fiat_ledger_sandbox.sql' = @"
-- Fase 4 (Sandbox): Ledger fiat separado en unidades menores (bloqueado hasta licencia + PSP)
BEGIN;
CREATE TABLE IF NOT EXISTS fiat_accounts (
  id UUID PRIMARY KEY,
  owner_type TEXT NOT NULL CHECK (owner_type IN ('player', 'psp_clearing', 'fees', 'reserve', 'bonus_pool')),
  owner_ref TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('MXN')),
  status TEXT NOT NULL CHECK (status IN ('active', 'frozen', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS fiat_journal_entries (
  id UUID PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('deposit_intent', 'hold', 'release', 'settlement', 'withdrawal_request', 'payout', 'chargeback')),
  state TEXT NOT NULL CHECK (state IN ('pending', 'posted', 'reversed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS fiat_postings (
  id UUID PRIMARY KEY,
  journal_entry_id UUID NOT NULL REFERENCES fiat_journal_entries (id) ON DELETE RESTRICT,
  account_id UUID NOT NULL REFERENCES fiat_accounts (id) ON DELETE RESTRICT,
  amount_minor BIGINT NOT NULL CHECK (amount_minor <> 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
COMMIT;
"@
            'docs\compliance\PHASE_4_6_OPERATIONS_GATES.md' = @"
# Fases 4–6: Operación, Conciliación y Certificación (México)

- **Maker-checker:** retiros requieren iniciador y aprobador distintos + verificación de beneficiario.
- **Conciliación:** trabajo diario PSP vs. `fiat_postings` con bloqueo automático ante descuadres.
- **Resiliencia:** respaldos verificados, simulacro RPO/RTO, rotación de llaves y *kill switch*.
- **Certificación:** SAST/SCA en CI, *pentest* externo, SBOM, cadena de titularidad/IP y certificación RNG/RTP.
- **Gate duro:** prohibido abrir cobros/retiros públicos sin entidad mexicana, permiso vigente, PSP aprobado para *gaming* y dictamen legal/fiscal.
"@
        }

        foreach ($rel in $phaseFiles.Keys) {
            $target = Join-Path $RepoPath $rel
            if (-not (Test-Path -LiteralPath $target)) {
                if ($PSCmdlet.ShouldProcess($target, "Create scaffold file")) {
                    Set-Content -LiteralPath $target -Value $phaseFiles[$rel] -Encoding UTF8
                }
            } else {
                Write-Host "Omitido (ya existe): $rel"
            }
        }
    }

    if ($RunTests) {
        Write-PhaseHeader "Validación (npm test & npm run build)"
        if ($PSCmdlet.ShouldProcess($RepoPath, "Run npm test and npm run build")) {
            npm test
            npm run build
        }
    }
}
finally {
    Pop-Location
}