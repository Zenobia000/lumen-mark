"""跨層共用的錯誤型別與 API 錯誤回應格式。"""

from flask import jsonify


class ServiceError(Exception):
    def __init__(self, http_status: int, code: str, message: str, *, retryable: bool = False):
        super().__init__(message)
        self.http_status = http_status
        self.code = code
        self.retryable = retryable


def api_error(http_status, code, message, **fields):
    return jsonify(status="error", code=code, error=message, **fields), http_status
