import unittest

from smart_highlight.infrastructure.web.schemas import AnalyzeRequest


class TestContextData(unittest.TestCase):

    def test_technology_context(self):
        payload = AnalyzeRequest.model_validate({
            "selected_text": "蘋果",
            "context": {
                "paragraph": "蘋果推出新一代晶片，改善 MacBook 效能。",
                "before": "科技公司正在競爭 AI 晶片市場。",
                "after": "新產品預計明年上市。"
            },
            "page": {
                "title": "科技新聞",
                "url": "https://example.com/tech"
            }
        })

        self.assertEqual(payload.selected_text, "蘋果")
        self.assertIn("MacBook", payload.context.paragraph)
        self.assertEqual(payload.page.title, "科技新聞")

    def test_agriculture_context(self):
        payload = AnalyzeRequest.model_validate({
            "selected_text": "蘋果",
            "context": {
                "paragraph": "果農擔心颱風影響蘋果採收。",
                "before": "今年農產品價格波動。",
                "after": "農民正在加強防颱準備。"
            },
            "page": {
                "title": "農業新聞",
                "url": "https://example.com/farming"
            }
        })

        self.assertEqual(payload.selected_text, "蘋果")
        self.assertIn("果農", payload.context.paragraph)
        self.assertEqual(payload.page.title, "農業新聞")

    def test_optional_context(self):
        payload = AnalyzeRequest.model_validate({
            "selected_text": "碳洩漏"
        })

        self.assertEqual(payload.context.paragraph, "")
        self.assertEqual(payload.page.url, "")


if __name__ == "__main__":
    unittest.main()
