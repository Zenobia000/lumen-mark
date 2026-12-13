"""引文校驗（ADR-006、衝突 #6）：有效編號只限當輪檢索結果；任何無效編號整則擋下。"""

import unittest

from smart_highlight.application.scoped_qa.citation_validator import validate_citations
from smart_highlight.core.errors import ServiceError


class TestCitationValidator(unittest.TestCase):
    def assert_invalid(self, answer, citations, retrieved_count):
        with self.assertRaises(ServiceError) as ctx:
            validate_citations(answer, citations, retrieved_count)
        self.assertEqual(ctx.exception.http_status, 502)
        self.assertEqual(ctx.exception.code, "CITATION_INVALID")
        self.assertTrue(ctx.exception.retryable)

    def test_keeps_valid_citations(self):
        self.assertEqual(validate_citations("依據 [1]。", [1], retrieved_count=3), [1])

    def test_adds_numbers_marked_in_answer_but_missing_from_citations(self):
        self.assertEqual(validate_citations("甲 [1]，乙 [3][2]。", [1], retrieved_count=3), [1, 2, 3])

    def test_rejects_invalid_number_in_answer_text(self):
        # [5] 超出當輪檢索的 3 片：不補，也不能讓答案照常顯示
        self.assert_invalid("甲 [2]，乙 [5]。", [2], retrieved_count=3)

    def test_rejects_invalid_number_in_citations_list(self):
        for bad in (0, -1, 4):
            with self.subTest(bad=bad):
                self.assert_invalid("甲 [1]。", [1, bad], retrieved_count=3)

    def test_any_citation_is_invalid_without_retrieval(self):
        self.assert_invalid("甲 [1]。", [], retrieved_count=0)

    def test_no_citations_is_valid(self):
        self.assertEqual(validate_citations("選定的文章中沒有足夠依據。", [], retrieved_count=3), [])

    def test_deduplicates_and_sorts(self):
        self.assertEqual(validate_citations("[2][2][1]", [2, 1, 2], retrieved_count=2), [1, 2])


if __name__ == "__main__":
    unittest.main()
