"""
引文校驗（C1–C3、ADR-006、衝突 #6）：全後端只在這裡判斷引用編號是否有效。

有效編號 = 1..retrieved_count，也就是「當輪檢索結果」的編號。檢索結果只來自當輪勾選的來源。
- 答案文字或 citations 出現任何無效編號 → 整則 CITATION_INVALID（可重試），不顯示答案。
- 答案文字標了、citations 漏列的有效編號 → 補上（正常化，不是放寬）。
"""

import re

from smart_highlight.core.errors import ServiceError

_CITATION_IN_TEXT = re.compile(r"\[(\d+)\]")


def validate_citations(answer: str, citations: list[int], retrieved_count: int) -> list[int]:
    """回傳排序後的有效編號；有任何無效編號時拋 ServiceError(CITATION_INVALID)。"""
    valid = range(1, retrieved_count + 1)
    in_text = {int(n) for n in _CITATION_IN_TEXT.findall(answer)}
    invalid = {n for n in (*citations, *in_text) if n not in valid}
    if invalid:
        raise ServiceError(
            502, "CITATION_INVALID", "回答引用了不存在的段落，請重新提問。", retryable=True
        )
    return sorted(set(citations) | in_text)
