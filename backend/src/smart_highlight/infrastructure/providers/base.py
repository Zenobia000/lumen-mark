"""模型供應商介面：生成（chat）與嵌入（embed）。新供應商在本目錄加一個檔實作這兩個介面。"""

from typing import Protocol


class ChatProvider(Protocol):
    def chat(self, model: str, messages: list[dict], json_schema: dict, options: dict,
             timeout: int | None = None) -> str:
        """回傳模型輸出的 JSON 字串（尚未驗證格式）。連線與 HTTP 錯誤轉成 ServiceError。"""


class EmbeddingProvider(Protocol):
    def embed(self, model: str, texts: list[str], options: dict) -> list:
        """回傳與 texts 等長、順序相同的向量；回傳數量不對時拋 ServiceError。"""
