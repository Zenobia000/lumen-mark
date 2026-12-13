"""授權檢查（S3、BLK-2）：推論、嵌入、檢索「之前」先過這一關；判斷只放在這裡，不寫進 blueprint。

兩件事：
(a) 請求帶來的來源是否都屬於當輪勾選的範圍（MVP：snapshots[] 本身就是當輪勾選，只驗不重複）；
(b) 要外送到雲端的推論／嵌入是否取得同意。同意＝後端總開關 SMART_HIGHLIGHT_CLOUD_ENABLED
    與請求的 consent.<用途> 兩者都成立。mock 與 Ollama（本機）不算外送，直接放行。
被拒時回 403 NOT_AUTHORIZED，外呼必須是 0 次。
"""

import ipaddress
import os
from typing import Iterable
from urllib.parse import urlparse

from smart_highlight.core.errors import ServiceError

CLOUD_INFERENCE = "cloud_inference"
CLOUD_EMBEDDING = "cloud_embedding"

# 不離開本機的 provider；其他名稱一律視為雲端（未知就當外送，寧可擋下）。
LOCAL_PROVIDERS = frozenset({"mock", "ollama"})

BACKEND_CLOUD_DISABLED = "BACKEND_CLOUD_DISABLED"
CONSENT_REQUIRED = "CONSENT_REQUIRED"


class NotAuthorizedError(ServiceError):
    """403 NOT_AUTHORIZED；reason／purpose 由 app 的 error handler 帶進回應。"""

    def __init__(self, reason: str, purpose: str | None = None):
        super().__init__(403, "NOT_AUTHORIZED", "尚未取得雲端處理授權，未傳送任何資料。")
        self.reason = reason
        self.purpose = purpose

    def response_fields(self) -> dict:
        fields = {"reason": self.reason, "retryable": False}
        if self.purpose:
            fields["purpose"] = self.purpose
        return fields


def is_loopback_endpoint(url: str) -> bool:
    """localhost、127.0.0.0/8、::1 才算本機；解析不了的一律不算（fail-closed）。

    不同解析器對 `\\`、`@`、空白的看法不一致（例如 `http://evil.example\\@127.0.0.1`：urlparse 說主機是
    127.0.0.1，實際連線卻會查 evil.example\\@127.0.0.1）。所以含反斜線、空白、控制字元，
    或 netloc 帶 `@`（userinfo）的位址一律不算本機。
    """
    if any(ch == "\\" or ch.isspace() or ord(ch) < 32 or ord(ch) == 127 for ch in url):
        return False
    try:
        parsed = urlparse(url)
        if "@" in parsed.netloc:
            return False
        host = (parsed.hostname or "").rstrip(".").lower()
    except ValueError:
        return False
    if host == "localhost":
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def is_cloud_provider(provider: str, endpoint: str | None = None) -> bool:
    """endpoint：provider 實際要連的位址。ollama 的位址若不在本機，資料就離開這台機器，視同雲端（O-1）。"""
    name = provider.strip().lower()
    if name not in LOCAL_PROVIDERS:
        return True
    if name == "ollama" and endpoint is not None:
        return not is_loopback_endpoint(endpoint)
    return False


def cloud_enabled() -> bool:
    return os.getenv("SMART_HIGHLIGHT_CLOUD_ENABLED", "off").strip().lower() == "on"


def require_egress_allowed(provider: str, purposes: Iterable[str], consent, endpoint: str | None = None) -> None:
    """provider 解析之後、外呼之前呼叫。consent 是請求的 consent 物件（有 cloud_inference／cloud_embedding）。"""
    if not is_cloud_provider(provider, endpoint):
        return
    if not cloud_enabled():
        raise NotAuthorizedError(BACKEND_CLOUD_DISABLED)
    for purpose in purposes:
        if not getattr(consent, purpose, False):
            raise NotAuthorizedError(CONSENT_REQUIRED, purpose)


def require_sources_in_selection(snapshots) -> None:
    """(a) MVP：snapshots[] 就是當輪勾選，只驗 snapshot_id 不重複。"""
    ids = [snapshot.snapshot_id for snapshot in snapshots]
    if len(ids) != len(set(ids)):
        raise ServiceError(400, "INVALID_SNAPSHOTS", "選取的文章不可重複（snapshot_id 重複）。")


def authorize_analyze(provider: str, consent, endpoint: str | None = None) -> None:
    require_egress_allowed(provider, (CLOUD_INFERENCE,), consent, endpoint)


def authorize_ask(provider: str, snapshots, consent, endpoint: str | None = None) -> None:
    require_sources_in_selection(snapshots)
    require_egress_allowed(provider, (CLOUD_EMBEDDING, CLOUD_INFERENCE), consent, endpoint)
