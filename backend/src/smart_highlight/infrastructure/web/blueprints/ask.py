"""POST /ask：選材問答（C1–C3）。"""

from flask import Blueprint, jsonify

from smart_highlight.application.scoped_qa.ask import answer_question
from smart_highlight.infrastructure.web.parsing import parse_body
from smart_highlight.infrastructure.web.schemas import AskRequest

bp = Blueprint("ask", __name__)


@bp.post("/ask")
def ask():
    """選材問答：只在請求帶來的文章段落裡檢索，再由地端模型回答並附引用。"""
    payload, error = parse_body(AskRequest, {
        "question": ("INVALID_QUESTION", "question 必須為去除前後空白後長度 1 到 500 的文字。"),
        "snapshots": ("INVALID_SNAPSHOTS", "請至少選一篇有段落的文章（最多 20 篇）。"),
    })
    if error:
        return error
    return jsonify(answer_question(payload).model_dump())
