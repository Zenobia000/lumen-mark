"""
W1-03 → W1-07 交接工具

讀取 Dashboard「匯出 JSON」的檔案：
  1. 用 Python 重新核對每筆收藏的位置（契約第 3 節核對規則）
  2. （可選）把快照逐份寫成 RAG 快照檔，W1-07 可直接拿去建索引

位置欄位以 JavaScript UTF-16 單位記錄（契約第 5 節），
Python 端一律透過 utf16_slice / utf16_to_py_index 換算。

用法：
  python scripts/tools/check_export.py export.json
  python scripts/tools/check_export.py export.json --write-snapshots snapshots-export
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


# ─────────────────────────────────────────────
# UTF-16 換算（W1-07 也可以 import 這兩個函式）
# ─────────────────────────────────────────────

def utf16_slice(text: str, start: int, end: int) -> str:
    """以 UTF-16 單位切字串，等同 JavaScript 的 text.slice(start, end)。"""
    data = text.encode("utf-16-le")
    return data[start * 2 : end * 2].decode("utf-16-le")


def utf16_to_py_index(text: str, utf16_index: int) -> int:
    """UTF-16 位置 → Python 字元位置。"""
    return len(utf16_slice(text, 0, utf16_index))


# ─────────────────────────────────────────────
# 核對
# ─────────────────────────────────────────────

def verify_highlight(snapshots: dict[str, dict], highlight: dict) -> str | None:
    """核對一筆收藏；正確回傳 None，錯誤回傳原因。"""
    snapshot = snapshots.get(highlight["snapshot_id"])
    if snapshot is None:
        return "找不到對應快照"

    paragraphs = snapshot["paragraphs"]
    index = highlight["paragraph_index"]
    if not 0 <= index < len(paragraphs):
        return f"快照沒有第 {index} 段"

    try:
        actual = utf16_slice(paragraphs[index]["text"], highlight["char_start"], highlight["char_end"])
    except UnicodeDecodeError:
        return "位置切在 emoji 或罕用字中間"

    if actual != highlight["selected_text"]:
        return f"位置文字不符：「{actual}」"

    return None


def check_export(data: dict) -> list[tuple[dict, str | None]]:
    """核對整份匯出檔，回傳 [(收藏, 錯誤原因或 None)]。"""
    snapshots = {s["snapshot_id"]: s for s in data.get("snapshots", [])}
    return [(h, verify_highlight(snapshots, h)) for h in data.get("highlights", [])]


# ─────────────────────────────────────────────
# 輸出 RAG 快照檔
# ─────────────────────────────────────────────

RAG_SNAPSHOT_KEYS = ("source_id", "snapshot_id", "title", "permalink", "url", "captured_at", "paragraphs")


def safe_filename(snapshot_id: str) -> str:
    return "".join(c if c.isalnum() or c in "-_" else "_" for c in snapshot_id) + ".json"


def write_rag_snapshots(data: dict, out_dir: Path) -> list[Path]:
    """每份快照寫成一個 JSON 檔（格式同 tests/fixtures/snapshots/baguo.json）。"""
    out_dir.mkdir(parents=True, exist_ok=True)
    written = []

    for snapshot in data.get("snapshots", []):
        record = {key: snapshot[key] for key in RAG_SNAPSHOT_KEYS if key in snapshot}
        path = out_dir / safe_filename(snapshot["snapshot_id"])
        path.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
        written.append(path)

    return written


# ─────────────────────────────────────────────
# 主程式
# ─────────────────────────────────────────────

def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="核對 Smart Highlight 匯出檔")
    parser.add_argument("export_file", type=Path)
    parser.add_argument("--write-snapshots", type=Path, metavar="DIR", help="把快照寫成 RAG 快照檔")
    args = parser.parse_args(argv)

    data = json.loads(args.export_file.read_text(encoding="utf-8"))
    results = check_export(data)

    for highlight, error in results:
        mark = "✗" if error else "✓"
        detail = f"  ← {error}" if error else ""
        print(f"{mark} {highlight['highlight_id']}  「{highlight['selected_text']}」{detail}")

    failed = sum(1 for _, error in results if error)
    print(f"\n快照 {len(data.get('snapshots', []))} 份，收藏 {len(results)} 筆，核對失敗 {failed} 筆")

    if args.write_snapshots:
        for path in write_rag_snapshots(data, args.write_snapshots):
            print(f"已輸出 {path}")

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
