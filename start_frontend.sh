#!/usr/bin/env bash
# ================================================
# VisionAid — Frontend startup script
# ================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND_DIR="$SCRIPT_DIR/frontend"

echo ""
echo "╔══════════════════════════════════════╗"
echo "║         VisionAid Frontend           ║"
echo "╚══════════════════════════════════════╝"
echo ""

cd "$FRONTEND_DIR"

if [ ! -d "node_modules" ]; then
  echo "→ Installing npm dependencies..."
  npm install
fi

echo "→ Starting VisionAid frontend on http://localhost:5173"
echo ""

npm run dev
