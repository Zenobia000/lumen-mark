"""
Ollama（地端）供應商：HTTP 呼叫與錯誤對應。ADR-001：地端只做可行性驗證，預設模式仍是 mock。

錯誤一律轉成 ServiceError(http_status, code, message)，端點直接回成 API 錯誤格式。
OLLAMA_* 設定這輪照 POC 原樣留在這裡，之後收進 core/config。
"""

import json
import os
from http.client import HTTPException
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from smart_highlight.core.errors import ServiceError

DEFAULT_BASE_URL = "http://127.0.0.1:11434"
TIMEOUT_S = 300


def get_base_url() -> str:
    """讀 OLLAMA_BASE_URL；「http://host:11434/api/」和「http://host:11434」都可以。"""
    base_url = (os.getenv("OLLAMA_BASE_URL", "").strip() or DEFAULT_BASE_URL).rstrip("/").removesuffix("/api")
    if not base_url.startswith(("http://", "https://")):
        raise ServiceError(500, "OLLAMA_CONFIG_ERROR", "OLLAMA_BASE_URL 必須以 http:// 或 https:// 開頭。")
    return base_url


def get_options(*env_names: str) -> dict:
    """
    每次請求都帶的 Ollama options，num_gpu 取 env_names 中第一個有設定的環境變數（預設 OLLAMA_NUM_GPU）。
    0 表示只用 CPU；99 表示整個模型放進顯示卡（Ollama 自動估算偏保守，4GB 顯示卡會留一部分在 CPU）。
    """
    for name in env_names or ("OLLAMA_NUM_GPU",):
        num_gpu = os.getenv(name, "").strip()
        if num_gpu:
            try:
                return {"num_gpu": int(num_gpu)}
            except ValueError as exc:
                raise ServiceError(500, "OLLAMA_CONFIG_ERROR", f"{name} 必須是整數。") from exc
    return {}


def post_json(base_url: str, path: str, payload: dict, timeout: int = TIMEOUT_S) -> dict:
    request = Request(
        f"{base_url}{path}",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urlopen(request, timeout=timeout) as response:
            body = response.read()
    except HTTPError as exc:
        try:
            detail = json.loads(exc.read()).get("error", "")
        except (ValueError, AttributeError, OSError):
            detail = ""
        finally:
            exc.close()
        message = f"Ollama 回傳 HTTP {exc.code}，請確認模型 {payload.get('model')} 已安裝。"
        if "CUDA" in detail:
            message += "顯示卡無法執行，可設定 OLLAMA_NUM_GPU=0 改用 CPU。"
        raise ServiceError(502, "OLLAMA_HTTP_ERROR", message) from exc
    except TimeoutError as exc:
        raise ServiceError(504, "OLLAMA_TIMEOUT", "等待 Ollama 回應逾時。") from exc
    except (OSError, HTTPException) as exc:
        raise ServiceError(502, "OLLAMA_UNAVAILABLE", f"無法連線至 Ollama 服務 {base_url}。") from exc
    except ValueError as exc:
        raise ServiceError(500, "OLLAMA_CONFIG_ERROR", "Ollama 服務位址格式不正確。") from exc

    try:
        return json.loads(body)
    except ValueError as exc:
        raise ServiceError(502, "OLLAMA_INVALID_RESPONSE", "Ollama 回傳的內容不是 JSON。") from exc


class OllamaProvider:
    """實作 base.ChatProvider 與 base.EmbeddingProvider。"""

    def __init__(self, base_url: str):
        self.base_url = base_url

    def chat(self, model, messages, json_schema, options, timeout=None) -> str:
        payload = {
            "model": model,
            "messages": messages,
            "format": json_schema,
            "stream": False,
            "options": options,
        }
        data = post_json(self.base_url, "/api/chat", payload, timeout=timeout or TIMEOUT_S)
        # Ollama 把生成的 JSON 以字串放在 message.content；格式不對時由呼叫端轉成各自的錯誤訊息。
        return data["message"]["content"]

    def embed(self, model, texts, options) -> list:
        payload = {"model": model, "input": texts}
        if options:
            payload["options"] = options
        vectors = post_json(self.base_url, "/api/embed", payload).get("embeddings")
        if not isinstance(vectors, list) or len(vectors) != len(texts):
            raise ServiceError(502, "OLLAMA_INVALID_RESPONSE", "Ollama 回傳的向量數量不正確。")
        return vectors
