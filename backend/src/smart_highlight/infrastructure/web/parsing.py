"""請求 JSON 驗證：blueprint 共用，所有錯誤碼與訊息沿用 POC。"""

from flask import request
from pydantic import ValidationError
from werkzeug.exceptions import BadRequest

from smart_highlight.core.errors import api_error


def parse_body(model, field_errors):
    """
    驗證 JSON 請求；失敗時回傳 (None, 錯誤回應)。
    field_errors：{欄位名稱: (錯誤碼, 訊息)}，該欄位驗證失敗時用指定的錯誤碼，其他欄位回 INVALID_REQUEST。
    """
    if not request.is_json:
        return None, api_error(415, "UNSUPPORTED_MEDIA_TYPE", "請使用 Content-Type: application/json。")
    try:
        data = request.get_json()
    except BadRequest:
        return None, api_error(400, "INVALID_JSON", "請求內容不是有效的 JSON。")

    try:
        return model.model_validate(data), None
    except ValidationError as exc:
        details = exc.errors(include_input=False, include_context=False, include_url=False)
        for field, (code, message) in field_errors.items():
            if any(detail["loc"][:1] == (field,) for detail in details):
                return None, api_error(400, code, message, details=details)
        return None, api_error(400, "INVALID_REQUEST", "請求欄位格式不正確。", details=details)
