#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="/c/Projects/baja-casino-v2"

# Fallback for WSL paths if /c/Projects doesn't exist
if [[ ! -d "$PROJECT_ROOT" && -d "/mnt/c/Projects/baja-casino-v2" ]]; then
  PROJECT_ROOT="/mnt/c/Projects/baja-casino-v2"
fi

if [[ ! -d "$PROJECT_ROOT" ]]; then
  echo "Project root not found: $PROJECT_ROOT"
  exit 1
fi

cd "$PROJECT_ROOT"
mkdir -p .vscode

# 1. Create .vscode/settings.json (prevents UTF-8 BOM issues & keeps explorer clean)
cat << 'EOF' > .vscode/settings.json
{
  "files.encoding": "utf8",
  "files.eol": "\n",
  "editor.formatOnSave": true,
  "editor.tabSize": 2,
  "files.exclude": {
    "**/node_modules": true,
    "**/dist": true,
    "**/coverage": true
  },
  "search.exclude": {
    "**/node_modules": true,
    "**/dist": true,
    "**/coverage": true,
    "**/logs": true
  }
}
EOF

# 2. Create .vscode/extensions.json (workspace recommendations)
cat << 'EOF' > .vscode/extensions.json
{
  "recommendations": [
    "dbaeumer.vscode-eslint",
    "esbenp.prettier-vscode",
    "eamodio.gitlens",
    "rangav.vscode-thunder-client",
    "GitHub.copilot"
  ]
}
EOF

# 3. Create .vscode/tasks.json (one-click launchers for your services)
cat << 'EOF' > .vscode/tasks.json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "Start: web-gateway",
      "type": "shell",
      "command": "npm start",
      "options": { "cwd": "${workspaceFolder}/apps/web-gateway" },
      "isBackground": true,
      "presentation": { "group": "services", "panel": "dedicated" }
    },
    {
      "label": "Start: game-engine",
      "type": "shell",
      "command": "npm start",
      "options": { "cwd": "${workspaceFolder}/services/game-engine" },
      "isBackground": true,
      "presentation": { "group": "services", "panel": "dedicated" }
    },
    {
      "label": "Start: worker",
      "type": "shell",
      "command": "npm start",
      "options": { "cwd": "${workspaceFolder}/services/worker" },
      "isBackground": true,
      "presentation": { "group": "services", "panel": "dedicated" }
    },
    {
      "label": "Start: All Services",
      "dependsOn": ["Start: web-gateway", "Start: game-engine", "Start: worker"],
      "dependsOrder": "parallel",
      "problemMatcher": []
    },
    {
      "label": "Test: Run npm test",
      "type": "shell",
      "command": "npm test",
      "group": { "kind": "test", "isDefault": true }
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
    "eamodio.gitlens"
    "rangav.vscode-thunder-client"
    "GitHub.copilot"
  )
  for ext in "${EXTENSIONS[@]}"; do
    code --install-extension "$ext" --force
  done
else
  echo "Warning: 'code' CLI not found in PATH. Open VS Code, run 'Shell Command: Install code command in PATH', or install from .vscode/extensions.json."
fi

echo "Done! VS Code workspace files are ready in $PROJECT_ROOT/.vscode"