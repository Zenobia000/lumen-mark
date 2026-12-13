"""
Python 端核對測試（確認 W1-07 讀得懂 W1-03 的位置）
  執行：PYTHONPATH=backend/src python -m unittest discover -s tests/unit/scripts -t .
"""

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts" / "tools"))

from check_export import check_export, utf16_slice, utf16_to_py_index, write_rag_snapshots  # noqa: E402


BAGUO_TEXT = (
    "1901年9月7日，總理外務部事務和碩慶親王奕劻和文華殿大學士北洋大臣直隸總督李鴻章，"
    "代表清廷與八國簽訂《辛丑條約》十二款及其十九個附件。條約規定：中國賠銀四億五千萬兩；"
    "北京使館區及北京至山海關鐵路沿線交由外國駐軍；禁止中國人民組織反對洋人組織等。"
)


def make_export(text: str, start: int, end: int, selected: str) -> dict:
    snapshot_id = "abc@c=123"
    return {
        "snapshots": [{
            "source_id": "abc",
            "snapshot_id": snapshot_id,
            "title": "測試",
            "paragraphs": [{"paragraph_index": 0, "section": "", "text": text}],
        }],
        "highlights": [{
            "highlight_id": f"{snapshot_id}#0:{start}-{end}",
            "snapshot_id": snapshot_id,
            "paragraph_index": 0,
            "char_start": start,
            "char_end": end,
            "selected_text": selected,
        }],
    }


class Utf16Test(unittest.TestCase):

    def test_plain_chinese_same_as_python(self):
        self.assertEqual(utf16_slice(BAGUO_TEXT, 74, 84), "中國賠銀四億五千萬兩")
        self.assertEqual(BAGUO_TEXT[74:84], "中國賠銀四億五千萬兩")

    def test_emoji_and_rare_char(self):
        text = "開頭😀中間𠀀結尾"
        self.assertEqual(utf16_slice(text, 6, 8), "𠀀")       # JavaScript 位置
        self.assertEqual(utf16_to_py_index(text, 6), 5)         # Python 位置


class CheckExportTest(unittest.TestCase):

    def test_valid_highlight(self):
        results = check_export(make_export(BAGUO_TEXT, 74, 84, "中國賠銀四億五千萬兩"))
        self.assertIsNone(results[0][1])

    def test_valid_highlight_with_emoji(self):
        results = check_export(make_export("開頭😀中間𠀀結尾", 6, 8, "𠀀"))
        self.assertIsNone(results[0][1])

    def test_shifted_position_fails(self):
        results = check_export(make_export(BAGUO_TEXT, 75, 85, "中國賠銀四億五千萬兩"))
        self.assertIn("不符", results[0][1])

    def test_split_surrogate_fails(self):
        results = check_export(make_export("開頭😀中間", 3, 4, "x"))
        self.assertIsNotNone(results[0][1])

    def test_write_rag_snapshots(self):
        with tempfile.TemporaryDirectory() as tmp:
            paths = write_rag_snapshots(make_export(BAGUO_TEXT, 74, 84, ""), Path(tmp))
            self.assertEqual(len(paths), 1)
            self.assertTrue(paths[0].read_text(encoding="utf-8").startswith("{"))


if __name__ == "__main__":
    unittest.main()
