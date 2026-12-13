"""POST /analyze：反白 → 三張解釋卡（A1–A2）。"""

from flask import Blueprint, jsonify

from smart_highlight.application.reading.analyze_highlight import generate_cards
from smart_highlight.infrastructure.web.parsing import parse_body
from smart_highlight.infrastructure.web.schemas import AnalyzeRequest

bp = Blueprint("analyze", __name__)


@bp.post("/analyze")
def analyze():
    payload, error = parse_body(AnalyzeRequest, {
        "selected_text": ("INVALID_SELECTION", "selected_text 必須為去除前後空白後長度 1 到 500 的文字。"),
    })
    if error:
        return error
    return jsonify(generate_cards(payload).model_dump())
