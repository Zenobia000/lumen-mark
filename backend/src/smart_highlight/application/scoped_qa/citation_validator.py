"""
引文校驗（C1–C3、ADR-006）：全後端只在這裡判斷引用編號是否有效。

有效編號 = 1..retrieved_count，也就是「當輪檢索結果」的編號。檢索結果只來自當輪勾選的來源，
所以這裡補回的編號不會讓未勾選的來源混進答案。
"""

import re

_CITATION_IN_TEXT = re.compile(r"\[(\d+)\]")


def validate_citations(answer: str, citations: list[int], retrieved_count: int) -> list[int]:
    """丟掉不存在的編號；答案文字標了但 citations 漏列的有效編號補上。回傳排序後的編號。"""
    valid = range(1, retrieved_count + 1)
    cited = {n for n in citations if n in valid}
    cited |= {int(n) for n in _CITATION_IN_TEXT.findall(answer) if int(n) in valid}
    return sorted(cited)
