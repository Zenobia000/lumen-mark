# 本機啟動 Flask（port 5001；host 讀 SMART_HIGHLIGHT_FLASK_HOST，預設 127.0.0.1）。
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$env:PYTHONPATH = if ($env:PYTHONPATH) { "$root\backend\src;$env:PYTHONPATH" } else { "$root\backend\src" }
python -m smart_highlight.app
