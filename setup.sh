#!/usr/bin/env bash
set -euo pipefail

echo "================================================================"
echo "  Video Studio Local Backend Setup (Linux / macOS)"
echo "================================================================"

if command -v python3 >/dev/null 2>&1; then
  PY_CMD="python3"
elif command -v python >/dev/null 2>&1; then
  PY_CMD="python"
else
  echo "[ERROR] Python 3.10+ not found. Please install Python 3.10 or newer."
  exit 1
fi

"$PY_CMD" install.py "$@"
