"""限定來源（約束 3）：只有當輪勾選的文章會切段、被檢索、被引用。"""

import unittest

from smart_highlight.application.scoped_qa.ask import collect_chunks
from smart_highlight.infrastructure.web.schemas import AskRequest


def snapshot(sid, text):
    return {
        "source_id": f"src-{sid}", "snapshot_id": f"snap-{sid}", "title": sid, "url": "",
        "paragraphs": [{"paragraph_index": 0, "section": "本文", "text": text}],
    }


class TestScopedSources(unittest.TestCase):
    def test_only_selected_snapshots_are_chunked(self):
        # 使用者只勾了 A；B 沒有送進請求，因此不可能拿到檢索編號
        payload = AskRequest.model_validate({"question": "什麼？", "snapshots": [snapshot("A", "甲文章的內容。" * 5)]})
        ids = {c["snapshot_id"] for c in collect_chunks(payload)}
        self.assertEqual(ids, {"snap-A"})


if __name__ == "__main__":
    unittest.main()
