from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StringConstraints


class ContextData(BaseModel):
    paragraph: str = ""
    before: str = ""
    after: str = ""


class PageData(BaseModel):
    title: str = ""
    url: str = ""


class ConsentData(BaseModel):
    """使用者在擴充功能設定的雲端處理同意，每次請求都帶上；預設全部不同意。"""

    model_config = ConfigDict(extra="forbid")

    cloud_inference: StrictBool = False
    cloud_embedding: StrictBool = False


class AnalyzeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    selected_text: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
    ]
    context: ContextData = Field(default_factory=ContextData)
    page: PageData = Field(default_factory=PageData)
    consent: ConsentData = Field(default_factory=ConsentData)


class KnowledgeCard(BaseModel):
    title: str
    body: str
    extra: str


class CardCollection(BaseModel):
    blue: KnowledgeCard
    pupu: KnowledgeCard
    oji: KnowledgeCard


class AnalyzeResponse(BaseModel):
    status: str = "ok"
    selected_text: str
    cards: CardCollection
    sources: list[str] = Field(default_factory=list)


# ─────────────────────────────────────────────
# 選材問答（POST /ask）
# ─────────────────────────────────────────────

class AskParagraph(BaseModel):
    paragraph_index: int = Field(ge=0)
    section: str = ""
    text: str


class AskSnapshot(BaseModel):
    """Dashboard 從 IndexedDB 讀出的一份快照，只送 RAG 需要的欄位。"""

    source_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
    snapshot_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
    title: str = ""
    url: str = ""
    paragraphs: list[AskParagraph] = Field(min_length=1)


class AskRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
    ]
    snapshots: list[AskSnapshot] = Field(min_length=1, max_length=20)
    top_k: int = Field(default=4, ge=1, le=8)
    consent: ConsentData = Field(default_factory=ConsentData)


class GeneratedAnswer(BaseModel):
    """約束模型輸出的 JSON schema。citations 是參考段落的編號（從 1 開始）。"""

    answer: str
    citations: list[int]
    insufficient: bool


class ChunkSpan(BaseModel):
    """切片在原文的位置；char_start / char_end 以 UTF-16 單位計算（同 W1-03 契約）。"""

    paragraph_index: int
    char_start: int
    char_end: int


class RetrievedChunk(BaseModel):
    """檢索到的一個切片。paragraph_index 等於 spans[0] 的段落，只看段落的程式可以直接用。"""

    n: int
    chunk_id: str
    source_id: str
    snapshot_id: str
    paragraph_index: int
    spans: list[ChunkSpan]
    section: str
    title: str
    url: str
    text: str
    score: float
    cited: bool = False


class AskResponse(BaseModel):
    status: str = "ok"
    question: str
    answer: str
    insufficient: bool
    citations: list[int]
    retrieved: list[RetrievedChunk]
    models: dict[str, str]
    timings_ms: dict[str, int]
