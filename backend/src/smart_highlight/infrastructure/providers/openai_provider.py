"""
OpenAI（雲端）供應商：Chat Completions（Structured Outputs）與 Embeddings，只用標準庫 urllib。

授權不在這裡判斷：use case 呼叫前已過 application/policies/authorization.py（S3）。
錯誤一律轉成 ServiceError，並標好 retryable。錯誤訊息只用固定文字，不帶上游回應內容，
因為上游的 401 訊息會回顯部分金鑰；例外鏈也切斷（from None），避免 Request 標頭裡的金鑰跟著 traceback 走。
"""

import copy
import json
import os
from http.client import HTTPException
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from smart_highlight.core.errors import ServiceError

PROVIDER_KIND = "openai"
DEFAULT_BASE_URL = "https://api.openai.com/v1"
DEFAULT_CHAT_MODEL = "gpt-6-luna"
DEFAULT_EMBED_MODEL = "text-embedding-3-small"
TIMEOUT_S = 60


def get_settings() -> dict:
    """讀 OPENAI_*；缺金鑰回 500 CONFIG_ERROR（不可重試）。金鑰只放在回傳的 dict，不寫進任何訊息。"""
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise ServiceError(500, "CONFIG_ERROR", "後端尚未設定 OpenAI 金鑰。")
    base_url = (os.getenv("OPENAI_BASE_URL", "").strip() or DEFAULT_BASE_URL).rstrip("/")
    if not base_url.startswith(("http://", "https://")):
        raise ServiceError(500, "CONFIG_ERROR", "OPENAI_BASE_URL 必須以 http:// 或 https:// 開頭。")
    return {
        "api_key": api_key,
        "base_url": base_url,
        "chat_model": os.getenv("OPENAI_CHAT_MODEL", "").strip() or DEFAULT_CHAT_MODEL,
        "embed_model": os.getenv("OPENAI_EMBED_MODEL", "").strip() or DEFAULT_EMBED_MODEL,
    }


def strict_schema(schema: dict) -> dict:
    """Structured Outputs 的 strict 模式要求每個 object 都 additionalProperties=false、所有欄位必填。"""
    schema = copy.deepcopy(schema)

    def visit(node):
        if isinstance(node, dict):
            if node.get("type") == "object" and "properties" in node:
                node["additionalProperties"] = False
                node["required"] = list(node["properties"])
            for value in node.values():
                visit(value)
        elif isinstance(node, list):
            for value in node:
                visit(value)

    visit(schema)
    return schema


def _http_error(status: int) -> ServiceError:
    if status in (401, 403):
        return ServiceError(502, "PROVIDER_AUTH_ERROR", "雲端模型服務拒絕了後端的金鑰，請檢查後端設定。", retryable=False)
    if status == 429:
        return ServiceError(502, "PROVIDER_RATE_LIMITED", "雲端模型服務目前請求過多或額度不足，請稍後再試。", retryable=True)
    if status >= 500:
        return ServiceError(502, "PROVIDER_HTTP_ERROR", f"雲端模型服務暫時無法使用（HTTP {status}），請稍後再試。", retryable=True)
    return ServiceError(502, "PROVIDER_HTTP_ERROR", f"雲端模型服務拒絕了這次請求（HTTP {status}）。", retryable=False)


def post_json(base_url: str, api_key: str, path: str, payload: dict, timeout: int = TIMEOUT_S) -> dict:
    request = Request(
        f"{base_url}{path}",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
        method="POST",
    )
    error = None
    try:
        with urlopen(request, timeout=timeout) as response:
            body = response.read()
    except HTTPError as exc:
        exc.close()
        error = _http_error(exc.code)
    except TimeoutError:
        error = ServiceError(504, "PROVIDER_TIMEOUT", "等待雲端模型服務回應逾時。", retryable=True)
    except (OSError, HTTPException):
        error = ServiceError(502, "PROVIDER_UNAVAILABLE", "無法連線至雲端模型服務。", retryable=True)
    except ValueError:
        error = ServiceError(500, "CONFIG_ERROR", "雲端模型服務位址格式不正確。")
    if error is not None:
        raise error from None   # 不保留原例外：它的 request 帶著 Authorization 標頭

    try:
        return json.loads(body)
    except ValueError:
        raise ServiceError(502, "PROVIDER_INVALID_RESPONSE", "雲端模型服務回傳的內容不是 JSON。", retryable=True) from None


class OpenAIProvider:
    """實作 base.ChatProvider 與 base.EmbeddingProvider。"""

    kind = PROVIDER_KIND

    def __init__(self, api_key: str, base_url: str = DEFAULT_BASE_URL):
        self._api_key = api_key
        self.base_url = base_url

    def __repr__(self) -> str:   # 不讓金鑰出現在任何 repr／log
        return f"OpenAIProvider(base_url={self.base_url!r})"

    def chat(self, model, messages, json_schema, options, timeout=None) -> str:
        payload = {
            "model": model,
            "messages": messages,
            "response_format": {
                "type": "json_schema",
                "json_schema": {
                    "name": json_schema.get("title", "response"),
                    "strict": True,
                    "schema": strict_schema(json_schema),
                },
            },
            **options,
        }
        data = post_json(self.base_url, self._api_key, "/chat/completions", payload, timeout or TIMEOUT_S)
        message = data["choices"][0]["message"]
        if message.get("refusal"):
            raise ServiceError(502, "PROVIDER_INVALID_RESPONSE", "雲端模型拒絕產生這次的內容。", retryable=False)
        # 格式不對（KeyError／TypeError／ValueError）由呼叫端轉成各自的錯誤訊息，與 Ollama 一致。
        return message["content"]

    def embed(self, model, texts, options) -> list:
        payload = {"model": model, "input": texts, **(options or {})}
        data = post_json(self.base_url, self._api_key, "/embeddings", payload)
        items = data.get("data") if isinstance(data, dict) else None
        if not isinstance(items, list) or len(items) != len(texts):
            raise ServiceError(502, "PROVIDER_INVALID_RESPONSE", "雲端模型服務回傳的向量數量不正確。", retryable=True)
        try:
            ordered = sorted(items, key=lambda item: item["index"])
            return [item["embedding"] for item in ordered]
        except (KeyError, TypeError):
            raise ServiceError(502, "PROVIDER_INVALID_RESPONSE", "雲端模型服務回傳的向量格式不正確。", retryable=True) from None
