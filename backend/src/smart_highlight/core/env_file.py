"""讀 repo 根目錄 .env 的小解析器（標準庫，不加 python-dotenv）。

規則：空行與單獨一行的 # 註解略過；`KEY=VALUE`（可有 `export ` 前綴、值可用成對引號包起來）；
已存在的環境變數不覆蓋；不印、不記錄任何值。
"""

import os
import re
from pathlib import Path

_KEY = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")

# backend/src/smart_highlight/core/env_file.py → repo 根
DEFAULT_ENV_PATH = Path(__file__).resolve().parents[4] / ".env"


def parse_env_text(text: str) -> dict[str, str]:
    values: dict[str, str] = {}
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[len("export "):].lstrip()
        key, sep, value = line.partition("=")
        key, value = key.strip(), value.strip()
        if not sep or not _KEY.fullmatch(key):
            continue
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        values[key] = value
    return values


def load_env_file(path: Path | str | None = None) -> list[str]:
    """把檔案裡「尚未存在」的變數放進 os.environ，回傳實際載入的變數名稱（不含值）。檔案不存在就什麼都不做。"""
    env_path = Path(path) if path is not None else DEFAULT_ENV_PATH
    try:
        text = env_path.read_text(encoding="utf-8-sig")
    except (FileNotFoundError, NotADirectoryError):
        return []
    loaded = []
    for key, value in parse_env_text(text).items():
        if key not in os.environ:
            os.environ[key] = value
            loaded.append(key)
    return loaded
