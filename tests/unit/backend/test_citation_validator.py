"""引文校驗（ADR-006）：有效編號只限當輪檢索結果。"""

import unittest

from smart_highlight.application.scoped_qa.citation_validator import validate_citations


class TestCitationValidator(unittest.TestCase):
    def test_drops_numbers_not_in_retrieved(self):
        self.assertEqual(validate_citations("依據 [1]。", [1, 0, 4, -1], retrieved_count=3), [1])

    def test_adds_numbers_marked_in_answer_but_missing_from_citations(self):
        self.assertEqual(validate_citations("甲 [1]，乙 [3][2]。", [1], retrieved_count=3), [1, 2, 3])

    def test_does_not_add_marked_number_outside_current_retrieval(self):
        # [5] 在答案裡，但當輪只檢索出 3 片：不補，避免把未勾選來源帶回答案
        self.assertEqual(validate_citations("甲 [2]，乙 [5]。", [], retrieved_count=3), [2])

    def test_no_retrieval_means_no_citations(self):
        self.assertEqual(validate_citations("甲 [1]。", [1], retrieved_count=0), [])

    def test_deduplicates_and_sorts(self):
        self.assertEqual(validate_citations("[2][2][1]", [2, 1, 2], retrieved_count=2), [1, 2])


if __name__ == "__main__":
    unittest.main()
