"""
共用的欄位名稱與路徑。

欄位名稱對照 issue #3 對齊；要改名時只改這裡，fetch_wiki.py 會跟著變。
"""

from pathlib import Path

SOURCE_KEY = "source_id"          # 哪篇文章
SNAPSHOT_KEY = "snapshot_id"      # 哪個版本
POSITION_KEY = "paragraph_index"  # 第幾段

# 以本檔位置為準，不管從哪個資料夾執行都指向 tests/fixtures/snapshots/
SNAPSHOT_DIR = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "snapshots"
