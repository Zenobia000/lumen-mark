#!/usr/bin/env bash
# 本機啟動 Flask（port 5001；host 讀 SMART_HIGHLIGHT_FLASK_HOST，預設 127.0.0.1）。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PYTHONPATH="$ROOT/backend/src${PYTHONPATH:+:$PYTHONPATH}"
exec python -m smart_highlight.app
