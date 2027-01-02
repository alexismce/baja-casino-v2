#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR" && pwd)"

if [[ ! -f "$PROJECT_ROOT/package.json" || ! -d "$PROJECT_ROOT/games" ]]; then
  echo "Project root not found from script: $PROJECT_ROOT"
  exit 1
fi

cd "$PROJECT_ROOT"
mkdir -p .vscode

# 1. Create .vscode/settings.json (prevents UTF-8 BOM issues & keeps explorer clean)
cat << 'EOF' > .vscode/settings.json
{
  "files.encoding": "utf8",
  "files.eol": "\n",
  "editor.tabSize": 2,
  "editor.insertSpaces": true,
  "editor.formatOnSave": true,
  "files.watcherExclude": {
    "**/node_modules/**": true,
    "**/.git/**": true
  },
  "search.exclude": {
    "**/node_modules/**": true,
    "**/coverage/**": true,
    "**/dist/**": true
  },
  "terminal.integrated.defaultProfile.windows": "PowerShell"
}
EOF

# 2. Create .vscode/extensions.json (workspace recommendations)
cat << 'EOF' > .vscode/extensions.json
{
  "recommendations": [
    "dbaeumer.vscode-eslint",
    "esbenp.prettier-vscode",
    "ms-playwright.playwright"
  ]
}
EOF

# 3. Create .vscode/tasks.json (one-click launchers for your services)
cat << 'EOF' > .vscode/tasks.json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "baja: test",
      "type": "shell",
      "command": "npm test",
      "group": { "kind": "test", "isDefault": true }
    },
    {
      "label": "baja: check engine",
      "type": "shell",
      "command": "node --check services/game-engine/server.js && node --check services/game-engine/security/verifySignature.js && node --check services/game-engine/wallet/transaction.js"
    },
    {
      "label": "baja: gateway",
      "type": "shell",
      "command": "npm run gateway",
      "isBackground": true
    },
    {
      "label": "baja: engine",
      "type": "shell",
      "command": "npm run engine",
      "isBackground": true
    }
  ]
}
EOF

# 4. Install extensions if the `code` CLI is available
if command -v code >/dev/null 2>&1; then
  echo "Installing VS Code extensions..."
  EXTENSIONS=(
    "dbaeumer.vscode-eslint"
    "esbenp.prettier-vscode"
    "ms-playwright.playwright"
  )
  for ext in "${EXTENSIONS[@]}"; do
    code --install-extension "$ext" --force
  done
else
  echo "Warning: 'code' CLI not found in PATH. Open VS Code, run 'Shell Command: Install code command in PATH', or install from .vscode/extensions.json."
fi

echo "Done! VS Code workspace files are ready in $PROJECT_ROOT/.vscode"