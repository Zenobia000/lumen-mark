"""
RAG 切片：把快照段落切成適合建向量的片段，每片記得自己在原文的位置。

規則：
1. 段落先切成句子：以「。！？；」為句尾，後面緊跟的「」』）)】」算同一句；
   單句超過 hard_max 字時從「，」切開，沒有逗號就硬切。
2. 超過 max_chars 的段落切成多片，只在句尾切，相鄰兩片重疊一句。
3. 少於 min_chars 的段落和同章節的下一段合併，不跨章節：
   - 下一段整段放得下（合計不超過 max_chars）就整段合併；
   - 放不下時，短段落接在下一段第一片的前面。
   章節最後一段太短、後面沒有可合併的段落時，接到同章節的上一片後面。
4. 其餘段落一段一片。

位置一律以 UTF-16 單位記錄（與 W1-03 契約第 5 節、JavaScript 的 String.slice 相同），
Dashboard 可以直接拿 char_start / char_end 在原文標底色。
"""

import os
import re
from dataclasses import dataclass, field

DEFAULT_MAX_CHARS = 200
DEFAULT_MIN_CHARS = 50

_SENTENCE = re.compile(r".+?(?:[。！？；][」』）)】]*|$)", re.S)


@dataclass
class Span:
    paragraph_index: int
    start: int   # Python 字元位置（內部使用）
    end: int


@dataclass
class Chunk:
    section: str
    spans: list[Span] = field(default_factory=list)

    @property
    def length(self) -> int:
        return sum(s.end - s.start for s in self.spans)


def get_chunk_settings() -> tuple[int, int]:
    def read(name, default):
        value = os.getenv(name, "").strip()
        try:
            return int(value) if value else default
        except ValueError:
            raise ValueError(f"{name} 必須是整數") from None

    max_chars = read("RAG_CHUNK_MAX_CHARS", DEFAULT_MAX_CHARS)
    min_chars = read("RAG_CHUNK_MIN_CHARS", DEFAULT_MIN_CHARS)
    if max_chars < 20 or not 0 <= min_chars < max_chars:
        raise ValueError("RAG_CHUNK_MAX_CHARS 至少 20，RAG_CHUNK_MIN_CHARS 須介於 0 與上限之間")
    return max_chars, min_chars


# ─────────────────────────────────────────────
# 句子與單段切片
# ─────────────────────────────────────────────

def _trim(text: str, start: int, end: int) -> tuple[int, int]:
    while start < end and text[start].isspace():
        start += 1
    while end > start and text[end - 1].isspace():
        end -= 1
    return start, end


def split_sentences(text: str, hard_max: int) -> list[tuple[int, int]]:
    """回傳每句的 (start, end)；超長句從逗號或硬切成數段。"""
    sentences = []
    for match in _SENTENCE.finditer(text):
        start, end = _trim(text, match.start(), match.end())
        while end - start > hard_max:
            comma = text.rfind("，", start, start + hard_max)
            cut = comma + 1 if comma > start + hard_max // 3 else start + hard_max
            sentences.append((start, cut))
            start, _ = _trim(text, cut, end)
        if end > start:
            sentences.append((start, end))
    return sentences


def split_paragraph(text: str, max_chars: int) -> list[tuple[int, int]]:
    """長段落切成多片：只在句尾切，每片不超過 max_chars（單句本身超長時例外），相鄰兩片重疊一句。"""
    sentences = split_sentences(text, hard_max=max(max_chars * 3 // 2, max_chars))
    if not sentences:
        return []

    pieces = []
    i = 0
    while True:
        j = i
        while j + 1 < len(sentences) and sentences[j + 1][1] - sentences[i][0] <= max_chars:
            j += 1
        pieces.append((sentences[i][0], sentences[j][1]))
        if j + 1 >= len(sentences):
            return pieces
        # 下一片從這片的最後一句開始（重疊一句）；加上下一句會超過上限時就不重疊，避免重複切出同一句
        overlap_fits = j > i and sentences[j + 1][1] - sentences[j][0] <= max_chars
        i = j if overlap_fits else j + 1


# ─────────────────────────────────────────────
# 整份快照
# ─────────────────────────────────────────────

def chunk_paragraphs(paragraphs: list[dict], max_chars: int, min_chars: int) -> list[Chunk]:
    """paragraphs：[{paragraph_index, section, text}]，依原文順序。"""
    chunks: list[Chunk] = []
    pending: Chunk | None = None   # 等著和下一段合併的短段落

    def flush_pending():
        nonlocal pending
        if pending is None:
            return
        last = chunks[-1] if chunks else None
        if last and last.section == pending.section and last.length + pending.length <= max_chars + min_chars:
            last.spans.extend(pending.spans)   # 章節最後的短段落接到上一片
        else:
            chunks.append(pending)
        pending = None

    for p in paragraphs:
        text = p["text"]
        start, end = _trim(text, 0, len(text))
        if start == end:
            continue
        section = p.get("section", "")
        index = p["paragraph_index"]

        if pending is not None and pending.section != section:
            flush_pending()

        length = end - start

        if pending is not None and pending.length + length <= max_chars:
            pending.spans.append(Span(index, start, end))   # 整段併進短段落
            if pending.length >= min_chars:
                chunks.append(pending)
                pending = None
            continue
        if pending is None and length < min_chars:
            pending = Chunk(section, [Span(index, start, end)])
            continue

        # 一般段落一段一片（split_paragraph 遇到不超過上限的段落只回一片）；長段落切成多片
        pieces = [Chunk(section, [Span(index, *piece)]) for piece in split_paragraph(text, max_chars)]
        if pending is not None:   # 放不下整段時，短段落接在第一片前面
            pieces[0].spans[:0] = pending.spans
            pending = None
        chunks.extend(pieces)

    flush_pending()
    return chunks


# ─────────────────────────────────────────────
# 輸出
# ─────────────────────────────────────────────

def utf16_index(text: str, index: int) -> int:
    """Python 字元位置 → JavaScript（UTF-16）位置。"""
    return len(text[:index].encode("utf-16-le")) // 2


def chunk_text(chunk: Chunk, texts: dict[int, str]) -> str:
    return "\n".join(texts[s.paragraph_index][s.start:s.end] for s in chunk.spans)


def chunk_spans_utf16(chunk: Chunk, texts: dict[int, str]) -> list[dict]:
    return [
        {
            "paragraph_index": s.paragraph_index,
            "char_start": utf16_index(texts[s.paragraph_index], s.start),
            "char_end": utf16_index(texts[s.paragraph_index], s.end),
        }
        for s in chunk.spans
    ]


def chunk_id(snapshot_id: str, spans: list[dict]) -> str:
    """例：d217e0feaf39@oldid=94637400#21:173-333+22:0-40"""
    return snapshot_id + "#" + "+".join(f"{s['paragraph_index']}:{s['char_start']}-{s['char_end']}" for s in spans)
