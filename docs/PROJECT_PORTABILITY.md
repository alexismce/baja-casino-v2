# Project Portability

The Baja Casino v2 repository contains everything needed to reproduce the project workspace from source control, except user-specific secrets and generated local state.

## Repository-owned files

- Application, service, package, game, database migration, test, and public asset files.
- `package.json` and `package-lock.json` for reproducible dependencies.
- `.env.example` for the required environment variable names. The real `.env` stays local.
- `.vscode/settings.json`, `.vscode/tasks.json`, and `.vscode/extensions.json` for shared editor behavior and task routing.
- `AGENTS.md`, `.github/agents/`, `.clinerules/`, `memory-bank/`, and `.antigravity/extensions.json` for project-specific agent context.
- Railway service configuration and the repository automation under `.github/workflows/` and `scripts/`.
- Curated design references under `docs/brand-book/` and `docs/art-direction/`; these are documentation and are not served as runtime assets.

## Keep local or regenerate

- `.env` and service credentials.
- `node_modules/`, generated with `npm install` or `npm ci`.
- `test-results/`, `playwright-report/`, `_audit/`, logs, and other generated reports.
- `.antigravity/chats/` and `.antigravity/relay-state.json` because they contain local session state.
- VS Code's global extensions, Copilot chat database, user settings, tokens, and installation directories.
- Cloud database contents and Railway variables; only configuration and migrations belong in the repository.

## Path rule

Scripts must resolve the repository from their own location or from Git/npm working-directory APIs. Do not add machine-specific paths such as `C:\Users\...`, `/Users/...`, or `/c/Projects/...` to active configuration or code.

## Restore steps

1. Clone the repository.
2. Run `npm ci`.
3. Copy `.env.example` to `.env` and provide local values without committing them.
4. Run `npm test` and `npm run build`.
5. Optionally run `setup-vscode.sh` to recreate the shared workspace recommendations and tasks.
