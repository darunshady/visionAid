#!/usr/bin/env bash
# ================================================
# VisionAid — Backend startup script
# ================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$SCRIPT_DIR/backend"

echo ""
echo "╔══════════════════════════════════════╗"
echo "║         VisionAid Backend            ║"
echo "╚══════════════════════════════════════╝"
echo ""

# Create virtual env if needed
if [ ! -d "$BACKEND_DIR/.venv" ]; then
  echo "→ Creating Python virtual environment..."
  python3 -m venv "$BACKEND_DIR/.venv"
fi

source "$BACKEND_DIR/.venv/bin/activate"

echo "→ Installing dependencies (this may take a few minutes on first run)..."
pip install -q --upgrade pip
pip install -q -r "$BACKEND_DIR/requirements.txt"

echo ""
echo "→ Starting VisionAid backend on http://localhost:8000"
echo ""

cd "$BACKEND_DIR"
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
