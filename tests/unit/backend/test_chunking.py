import json
import sys
import unittest
from pathlib import Path

from smart_highlight.domain.retrieval_index.chunking import (
    chunk_id,
    chunk_paragraphs,
    chunk_spans_utf16,
    chunk_text,
    split_paragraph,
    split_sentences,
    utf16_index,
)

SNAPSHOT_DIR = Path(__file__).resolve().parents[2] / "fixtures" / "snapshots"


def para(index, text, section="本文"):
    return {"paragraph_index": index, "section": section, "text": text}


def indexes(chunks):
    """每片包含哪些段落，例如 [[0, 1], [2]]。"""
    return [[s.paragraph_index for s in c.spans] for c in chunks]


def sentence(n, length=40):
    """長度固定、以句號結尾的測試句。"""
    body = f"第{n}句"
    return body + "字" * (length - len(body) - 1) + "。"


class TestSentences(unittest.TestCase):
    def test_splits_on_sentence_endings_and_keeps_closing_quotes(self):
        text = "他說：「好。」然後離開！真的嗎？是；"
        parts = [text[s:e] for s, e in split_sentences(text, hard_max=100)]
        self.assertEqual(parts, ["他說：「好。」", "然後離開！", "真的嗎？", "是；"])

    def test_keeps_text_without_ending_punctuation(self):
        text = "第一句。最後沒有句號"
        parts = [text[s:e] for s, e in split_sentences(text, hard_max=100)]
        self.assertEqual(parts, ["第一句。", "最後沒有句號"])

    def test_splits_overlong_sentence_at_comma_or_hard_limit(self):
        text = "甲" * 40 + "，" + "乙" * 40 + "。"
        parts = [text[s:e] for s, e in split_sentences(text, hard_max=50)]
        self.assertEqual(parts, ["甲" * 40 + "，", "乙" * 40 + "。"])

        no_comma = "丙" * 120
        self.assertEqual([e - s for s, e in split_sentences(no_comma, hard_max=50)], [50, 50, 20])


class TestSplitParagraph(unittest.TestCase):
    def test_pieces_end_at_sentences_and_overlap_by_one_sentence(self):
        text = "".join(sentence(n) for n in range(1, 8))   # 7 句 × 40 字
        pieces = [text[s:e] for s, e in split_paragraph(text, max_chars=120)]

        self.assertEqual(pieces[0], sentence(1) + sentence(2) + sentence(3))
        self.assertEqual(pieces[1], sentence(3) + sentence(4) + sentence(5))   # 重疊第 3 句
        self.assertEqual(pieces[2], sentence(5) + sentence(6) + sentence(7))
        self.assertTrue(all(len(p) <= 120 for p in pieces))

    def test_covers_the_whole_paragraph(self):
        text = "".join(sentence(n, 33) for n in range(1, 12))
        pieces = split_paragraph(text, max_chars=100)
        self.assertEqual(pieces[0][0], 0)
        self.assertEqual(pieces[-1][1], len(text))
        for (_, end), (start, _) in zip(pieces, pieces[1:]):
            self.assertLessEqual(start, end)   # 相鄰兩片相接或重疊，沒有漏掉文字

    def test_does_not_repeat_a_sentence_that_cannot_overlap(self):
        text = sentence(1, 60) + sentence(2, 90) + sentence(3, 90)
        pieces = [text[s:e] for s, e in split_paragraph(text, max_chars=160)]
        self.assertEqual(pieces, [sentence(1, 60) + sentence(2, 90), sentence(3, 90)])


class TestChunkParagraphs(unittest.TestCase):
    def chunks(self, paragraphs, max_chars=120, min_chars=30):
        return chunk_paragraphs(paragraphs, max_chars, min_chars)

    def test_normal_paragraph_is_one_chunk(self):
        chunks = self.chunks([para(0, sentence(1, 80))])
        self.assertEqual(len(chunks), 1)
        self.assertEqual([(s.paragraph_index, s.start, s.end) for s in chunks[0].spans], [(0, 0, 80)])

    def test_long_paragraph_becomes_several_chunks(self):
        chunks = self.chunks([para(0, "".join(sentence(n) for n in range(1, 8)))])
        self.assertEqual(len(chunks), 3)
        self.assertTrue(all(c.spans[0].paragraph_index == 0 for c in chunks))

    def test_short_paragraph_merges_with_next_in_same_section(self):
        chunks = self.chunks([para(0, "短段落。"), para(1, sentence(1, 60))])
        self.assertEqual(len(chunks), 1)
        self.assertEqual([s.paragraph_index for s in chunks[0].spans], [0, 1])

    def test_several_short_paragraphs_merge_until_long_enough(self):
        chunks = self.chunks([para(0, "一二三。"), para(1, "四五六。"), para(2, sentence(1, 30)), para(3, sentence(2, 80))])
        self.assertEqual(indexes(chunks), [[0, 1, 2], [3]])

    def test_short_paragraph_is_prepended_to_first_piece_of_long_next(self):
        long_text = "".join(sentence(n) for n in range(1, 8))
        chunks = self.chunks([para(0, "短段落。"), para(1, long_text)])
        self.assertEqual([s.paragraph_index for s in chunks[0].spans], [0, 1])
        self.assertTrue(all([s.paragraph_index for s in c.spans] == [1] for c in chunks[1:]))

    def test_does_not_merge_across_sections(self):
        chunks = self.chunks([
            para(0, sentence(1, 80), "甲"),
            para(1, "甲章結尾。", "甲"),
            para(2, "乙章開頭。", "乙"),
            para(3, sentence(2, 80), "乙"),
        ])
        self.assertEqual(indexes(chunks), [[0, 1], [2, 3]])
        self.assertEqual([c.section for c in chunks], ["甲", "乙"])

    def test_lone_short_paragraph_stays_alone_when_nothing_to_merge(self):
        chunks = self.chunks([para(0, sentence(1, 80), "甲"), para(1, "只有一句。", "乙")])
        self.assertEqual(indexes(chunks), [[0], [1]])

    def test_skips_blank_paragraphs(self):
        chunks = self.chunks([para(0, "   "), para(1, sentence(1, 80))])
        self.assertEqual(indexes(chunks), [[1]])


class TestOutput(unittest.TestCase):
    def test_spans_use_utf16_positions(self):
        text = "😀表情符號在前面。" + sentence(1, 60)
        texts = {0: text}
        [chunk] = chunk_paragraphs([para(0, text)], max_chars=200, min_chars=0)
        [span] = chunk_spans_utf16(chunk, texts)
        self.assertEqual(span, {"paragraph_index": 0, "char_start": 0, "char_end": len(text) + 1})
        self.assertEqual(utf16_index(text, 1), 2)

    def test_text_and_id_follow_the_spans(self):
        texts = {0: "短段落。", 1: sentence(1, 60)}
        [chunk] = chunk_paragraphs([para(0, texts[0]), para(1, texts[1])], max_chars=120, min_chars=30)
        spans = chunk_spans_utf16(chunk, texts)
        self.assertEqual(chunk_text(chunk, texts), texts[0] + "\n" + texts[1])
        self.assertEqual(chunk_id("src@v1", spans), "src@v1#0:0-4+1:0-60")


class TestRealSnapshots(unittest.TestCase):
    """用 tests/fixtures/snapshots 的兩篇真實維基文章檢查：每片都能對回原文，長度在上限內。"""

    def test_chunks_map_back_to_snapshot_text(self):
        filenames = {path.name for path in SNAPSHOT_DIR.glob("*.json")}
        self.assertTrue({"baguo.json", "maguan.json"} <= filenames, filenames)
        for path in sorted(SNAPSHOT_DIR.glob("*.json")):
            doc = json.loads(path.read_text(encoding="utf-8"))
            texts = {p["paragraph_index"]: p["text"] for p in doc["paragraphs"]}
            chunks = chunk_paragraphs(doc["paragraphs"], max_chars=200, min_chars=50)

            with self.subTest(snapshot=path.name):
                self.assertGreater(len(chunks), len(doc["paragraphs"]) * 0.8)
                covered = {s.paragraph_index for c in chunks for s in c.spans}
                self.assertEqual(covered, {i for i, t in texts.items() if t.strip()})
                for chunk in chunks:
                    self.assertLessEqual(chunk.length, 250)   # 200 字上限，合併短段落最多再加 50 字
                    for span in chunk.spans:
                        self.assertTrue(texts[span.paragraph_index][span.start:span.end].strip())


if __name__ == "__main__":
    unittest.main()
