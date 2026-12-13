"""
向量快取：存在 Flask 這台電腦的 SQLite 檔，Flask 重開後不用重算。

- key 是「embedding 模型名稱＋文字的 SHA-256」。切片文字或模型一變，key 就不同，
  舊向量自然用不到，不會拿錯；同一段文字不論哪台 Chrome 送來都共用。
- 向量以 float64 位元組存放，讀回來和 Ollama 原本回傳的數值完全相同。
- 位置由環境變數 RAG_EMBED_CACHE 決定，預設 .cache/embeddings.sqlite；
  設成 off 只用記憶體。檔案可以直接刪掉，下次提問會重新計算。
- 只存切片的雜湊值與向量，不存原文；問題的向量不存。
"""

import hashlib
import os
import sqlite3
import threading
from array import array
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

DEFAULT_PATH = Path(__file__).resolve().parents[6] / ".cache" / "embeddings.sqlite"

# dim 只給人檢查檔案用（例如確認換了模型），程式不讀
_SCHEMA = """
CREATE TABLE IF NOT EXISTS embeddings (
    model      TEXT NOT NULL,
    text_hash  TEXT NOT NULL,
    dim        INTEGER NOT NULL,
    vector     BLOB NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (model, text_hash)
)
"""


def text_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def get_store_path() -> Path | None:
    value = os.getenv("RAG_EMBED_CACHE", "").strip()
    if value.lower() == "off":
        return None
    return Path(value) if value else DEFAULT_PATH


class EmbeddingStore:
    """記憶體快取在前、SQLite 在後。每次存取各自開連線，Flask 多執行緒也安全。"""

    def __init__(self):
        self._memory: dict[tuple[str, str], array] = {}
        self._lock = threading.Lock()
        self._ready: set[Path] = set()   # 已經建好資料表的檔案

    @contextmanager
    def _open(self, path: Path):
        with self._lock:
            path.parent.mkdir(parents=True, exist_ok=True)
            conn = sqlite3.connect(path, timeout=10)
            try:   # 檔案壞掉、例外時也一定關閉，否則 Windows 上檔案會被鎖住
                if path not in self._ready:
                    conn.execute(_SCHEMA)
                    self._ready.add(path)
                with conn:
                    yield conn
            finally:
                conn.close()

    def get_many(self, model: str, texts: list[str]) -> dict[str, array]:
        """回傳 {文字: 向量}，只含已經算過的。"""
        found = {}
        to_load = {}
        for text in texts:
            key = (model, text_hash(text))
            if key in self._memory:
                found[text] = self._memory[key]
            else:
                to_load[key[1]] = text

        path = get_store_path()
        if not to_load or path is None or not path.exists():
            return found

        hashes = list(to_load)
        with self._open(path) as conn:
            for i in range(0, len(hashes), 500):   # SQLite 參數數量有上限，分批查
                batch = hashes[i:i + 500]
                rows = conn.execute(
                    f"SELECT text_hash, vector FROM embeddings WHERE model = ? AND text_hash IN ({','.join('?' * len(batch))})",
                    [model, *batch],
                )
                for digest, blob in rows:
                    vector = array("d", blob)
                    self._memory[(model, digest)] = vector
                    found[to_load[digest]] = vector
        return found

    def put_many(self, model: str, items: dict[str, array]) -> None:
        now = datetime.now().astimezone().isoformat(timespec="seconds")
        rows = []
        for text, vector in items.items():
            digest = text_hash(text)
            self._memory[(model, digest)] = vector
            rows.append((model, digest, len(vector), vector.tobytes(), now))

        path = get_store_path()
        if rows and path is not None:
            with self._open(path) as conn:
                conn.executemany("INSERT OR REPLACE INTO embeddings VALUES (?, ?, ?, ?, ?)", rows)

    def clear_memory(self) -> None:
        """只清記憶體（模擬 Flask 重開）；SQLite 檔不動。"""
        self._memory.clear()
