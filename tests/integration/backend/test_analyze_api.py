import json
import sys
import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import patch
from urllib.error import URLError


from smart_highlight.app import app
from smart_highlight.infrastructure.web.schemas import CardCollection


OLLAMA_ENV = {
    "SMART_HIGHLIGHT_CARD_MODE": "ollama",
    "OLLAMA_BASE_URL": "http://ollama.example:11434/api/",
    "OLLAMA_MODEL": "test-model:latest",
}


class TestAnalyzeApi(unittest.TestCase):
    def setUp(self):
        mode = patch.dict("os.environ", {"SMART_HIGHLIGHT_CARD_MODE": "mock"})
        mode.start()
        self.addCleanup(mode.stop)
        self.client = app.test_client()

    def test_browser_navigation_opens_the_api_test_form(self):
        response = self.client.get("/analyze")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, "text/html")
        self.assertIn('action="/analyze" method="post"', response.get_data(as_text=True))

    def assert_api_error(self, response, http_status, code):
        self.assertEqual(response.status_code, http_status)
        data = response.get_json()
        self.assertEqual(data["status"], "error")
        self.assertEqual(data["code"], code)
        self.assertIsInstance(data["error"], str)
        self.assertTrue(data["error"])
        return data

    def test_returns_three_cards_for_the_chrome_request(self):
        response = self.client.post("/analyze", json={
            "selected_text": " 碳洩漏 ",
            "context": {"paragraph": "工廠遷往排放管制較寬鬆的地區。", "before": "", "after": ""},
            "page": {"title": "碳排放示例", "url": "https://example.com/article"},
        })

        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(data["status"], "ok")
        self.assertEqual(data["selected_text"], "碳洩漏")
        self.assertEqual(set(data["cards"]), {"blue", "pupu", "oji"})
        for card in data["cards"].values():
            self.assertEqual(set(card), {"title", "body", "extra"})
            self.assertTrue(all(isinstance(value, str) for value in card.values()))
        self.assertIn("工廠遷往", data["cards"]["blue"]["extra"])
        self.assertEqual(data["sources"], [])

    def test_accepts_only_selected_text_at_length_limit(self):
        response = self.client.post("/analyze", json={"selected_text": "字" * 500})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["cards"]["blue"]["extra"], "目前沒有提供文章語境。")

    def test_ollama_receives_selection_context_and_schema_in_one_request(self):
        payload = {
            "selected_text": "碳洩漏",
            "context": {
                "before": "各國排放管制強度不同。",
                "paragraph": "工廠遷往排放管制較寬鬆的地區。",
                "after": "全球排放量不一定下降。",
            },
        }
        cards = {
            "blue": {"title": "概念解析", "body": "排放活動轉移到其他地區。", "extra": "文中以工廠遷移為例。"},
            "pupu": {"title": "影響與案例", "body": "全球排放量可能不變。", "extra": "假設工廠搬遷後產量相同。"},
            "oji": {"title": "延伸思考", "body": "如何比較搬遷前後的排放？", "extra": "可先確認兩地的能源來源。"},
        }
        ollama_response = {"message": {"content": json.dumps(cards, ensure_ascii=False)}}
        with patch.dict("os.environ", OLLAMA_ENV), patch(
            "smart_highlight.infrastructure.providers.ollama_provider.urlopen", return_value=BytesIO(json.dumps(ollama_response).encode())
        ) as chat:
            response = self.client.post("/analyze", json=payload)

        chat.assert_called_once()
        outgoing = chat.call_args.args[0]
        self.assertEqual(outgoing.full_url, "http://ollama.example:11434/api/chat")
        self.assertEqual(outgoing.get_method(), "POST")
        self.assertEqual(outgoing.get_header("Content-type"), "application/json")
        chat_payload = json.loads(outgoing.data)
        self.assertEqual(chat_payload["model"], "test-model:latest")
        self.assertIs(chat_payload["stream"], False)
        self.assertEqual(chat_payload["format"], CardCollection.model_json_schema())
        self.assertIn("繁體中文", chat_payload["messages"][0]["content"])
        self.assertEqual(json.loads(chat_payload["messages"][1]["content"]), payload)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json(), {
            "status": "ok", "selected_text": "碳洩漏", "cards": cards, "sources": [],
        })

    def test_ollama_rejects_invalid_json_and_incomplete_cards(self):
        incomplete_cards = {"message": {"content": json.dumps({"blue": {}})}}
        invalid_responses = (b"not json", json.dumps(incomplete_cards).encode())
        for body in invalid_responses:
            with self.subTest(body=body), patch.dict("os.environ", OLLAMA_ENV), patch(
                "smart_highlight.infrastructure.providers.ollama_provider.urlopen", return_value=BytesIO(body)
            ):
                response = self.client.post("/analyze", json={"selected_text": "詞"})
                self.assert_api_error(response, 502, "OLLAMA_INVALID_RESPONSE")

    def test_ollama_runs_on_cpu_when_num_gpu_is_zero(self):
        cards = {key: {"title": "t", "body": "b", "extra": "e"} for key in ("blue", "pupu", "oji")}
        ollama_response = {"message": {"content": json.dumps(cards)}}
        with patch.dict("os.environ", {**OLLAMA_ENV, "OLLAMA_NUM_GPU": "0"}), patch(
            "smart_highlight.infrastructure.providers.ollama_provider.urlopen", return_value=BytesIO(json.dumps(ollama_response).encode())
        ) as chat:
            response = self.client.post("/analyze", json={"selected_text": "詞"})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(json.loads(chat.call_args.args[0].data)["options"], {"temperature": 0, "num_gpu": 0})

    def test_ollama_connection_error_uses_existing_error_envelope(self):
        with patch.dict("os.environ", OLLAMA_ENV), patch(
            "smart_highlight.infrastructure.providers.ollama_provider.urlopen", side_effect=URLError("connection refused")
        ):
            response = self.client.post("/analyze", json={"selected_text": "詞"})

        self.assert_api_error(response, 502, "OLLAMA_UNAVAILABLE")

    def test_invalid_selection_uses_a_stable_code_and_display_message(self):
        payloads = ({}, *({"selected_text": value} for value in ("", " \t\u3000", None, 42, "字" * 501)))
        for payload in payloads:
            with self.subTest(payload=payload):
                response = self.client.post("/analyze", json=payload)
                data = self.assert_api_error(response, 400, "INVALID_SELECTION")
                self.assertEqual(data["details"][0]["loc"], ["selected_text"])
                self.assertNotIn("input", data["details"][0])

    def test_distinguishes_invalid_json_from_invalid_request(self):
        response = self.client.post("/analyze", data="{", content_type="application/json")
        self.assert_api_error(response, 400, "INVALID_JSON")
        for payload in ([], {"selected_text": "詞", "context": {"paragraph": 42}}):
            with self.subTest(payload=payload):
                response = self.client.post("/analyze", json=payload)
                self.assert_api_error(response, 400, "INVALID_REQUEST")

    def test_rejects_non_json_content_type(self):
        response = self.client.post("/analyze", data="test", content_type="text/plain")
        self.assert_api_error(response, 415, "UNSUPPORTED_MEDIA_TYPE")

    def test_unexpected_failure_returns_json_without_exception_details(self):
        with patch("smart_highlight.infrastructure.web.blueprints.analyze.generate_cards", side_effect=RuntimeError("internal test exception")):
            with self.assertLogs(app.logger, level="ERROR"):
                response = self.client.post("/analyze", json={"selected_text": "詞"})

        data = self.assert_api_error(response, 500, "INTERNAL_ERROR")
        self.assertEqual(set(data), {"status", "code", "error"})
