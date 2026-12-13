"""OpenAI provider 接到端點（R3）：標成 openai 就真的走 OpenAI、不碰 Ollama；授權沒過就 0 次外呼。假 HTTP，不打網路。"""

import json
import sqlite3
import tempfile
import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import MagicMock, patch

from smart_highlight.app import app
from smart_highlight.application.scoped_qa import ask as rag_service

KEY = "r3qa-CANARY-fake-key"   # 假值；hook 擋 sk- 開頭字面值，canary 用 CANARY 字樣
CLOUD_URLOPEN = "smart_highlight.infrastructure.providers.openai_provider.urlopen"
LOCAL_URLOPEN = "smart_highlight.infrastructure.providers.ollama_provider.urlopen"
FULL_CONSENT = {"cloud_inference": True, "cloud_embedding": True}
CARDS = {k: {"title": t, "body": "b", "extra": "e"} for k, t in (("blue", "概念"), ("pupu", "影響"), ("oji", "思考"))}
SNAPSHOT = {
    "source_id": "src_a",
    "snapshot_id": "src_a@oldid=1",
    "title": "八國聯軍",
    "url": "https://example.com/a",
    "paragraphs": [
        {"paragraph_index": 0, "section": "導言", "text": "八國聯軍攻入北京。"},
        {"paragraph_index": 1, "section": "經濟", "text": "辛丑條約規定賠款四億五千萬兩。"},
    ],
}


class FakeOpenAI:
    def __init__(self, chat_content):
        self.chat_content = chat_content
        self.requests = []

    def __call__(self, request, timeout):
        body = json.loads(request.data)
        self.requests.append((request.full_url, dict(request.header_items()), body))
        if request.full_url.endswith("/embeddings"):
            data = [{"index": i, "embedding": [1.0, float(len(t) % 3)]} for i, t in enumerate(body["input"])]
            return BytesIO(json.dumps({"data": data}).encode())
        content = self.chat_content if isinstance(self.chat_content, str) else json.dumps(self.chat_content, ensure_ascii=False)
        return BytesIO(json.dumps({"choices": [{"message": {"role": "assistant", "content": content}}]}).encode())

    def paths(self):
        return [url.rsplit("/v1", 1)[1] for url, _, _ in self.requests]


class OpenAITestCase(unittest.TestCase):
    def setUp(self):
        rag_service.clear_embedding_cache()
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.cache_path = Path(tmp.name) / "embeddings.sqlite"
        env = patch.dict("os.environ", {
            "SMART_HIGHLIGHT_CLOUD_ENABLED": "on",
            "SMART_HIGHLIGHT_CARD_MODE": "openai",
            "SMART_HIGHLIGHT_QA_PROVIDER": "openai",
            "OPENAI_API_KEY": KEY,
            "OPENAI_BASE_URL": "https://api.example/v1",
            "OPENAI_CHAT_MODEL": "chat-cloud",
            "OPENAI_EMBED_MODEL": "embed-cloud",
            "RAG_EMBED_CACHE": str(self.cache_path),
        })
        env.start()
        self.addCleanup(env.stop)
        self.local = MagicMock(side_effect=AssertionError("不應呼叫 Ollama"))
        local = patch(LOCAL_URLOPEN, self.local)
        local.start()
        self.addCleanup(local.stop)
        self.client = app.test_client()

    def post(self, fake, path, body):
        with patch(CLOUD_URLOPEN, fake):
            return self.client.post(path, json=body)


class TestAskWithOpenAI(OpenAITestCase):
    ANSWER = {"answer": "賠款四億五千萬兩。[1]", "citations": [1], "insufficient": False}

    def ask(self, fake, **body):
        return self.post(fake, "/ask", {"question": "要賠款多少？", "snapshots": [SNAPSHOT], "consent": FULL_CONSENT, **body})

    def test_kind_openai_really_uses_openai_for_embedding_and_generation(self):
        fake = FakeOpenAI(self.ANSWER)
        response = self.ask(fake)

        self.assertEqual(response.status_code, 200, response.get_json())
        data = response.get_json()
        self.assertEqual(data["models"], {"embed": "embed-cloud", "chat": "chat-cloud"})
        self.assertEqual(fake.paths(), ["/embeddings", "/chat/completions"])
        self.local.assert_not_called()
        _, _, chat = fake.requests[1]
        self.assertEqual(chat["model"], "chat-cloud")
        self.assertEqual(chat["response_format"]["json_schema"]["name"], "GeneratedAnswer")
        # gpt-6-luna 等模型只接受預設 temperature，送 0 會 HTTP 400：OpenAI 請求一律不帶 temperature
        self.assertNotIn("temperature", chat)

    def test_without_consent_openai_is_called_zero_times(self):
        for consent in ({}, {"cloud_embedding": True}, {"cloud_inference": True}):
            with self.subTest(consent=consent):
                fake = FakeOpenAI(self.ANSWER)
                response = self.ask(fake, consent=consent)
                self.assertEqual(response.status_code, 403)
                self.assertEqual(fake.requests, [])
        self.local.assert_not_called()

    def test_embedding_cache_is_keyed_by_provider_and_model(self):
        self.ask(FakeOpenAI(self.ANSWER))
        conn = sqlite3.connect(self.cache_path)
        try:
            models = {row[0] for row in conn.execute("SELECT model FROM embeddings")}
        finally:
            conn.close()
        self.assertEqual(models, {"openai:embed-cloud"})

    def test_invalid_citation_still_blocked_with_openai(self):
        response = self.ask(FakeOpenAI({"answer": "見[9]。", "citations": [9], "insufficient": False}))
        self.assertEqual(response.status_code, 502)
        self.assertEqual(response.get_json()["code"], "CITATION_INVALID")

    def test_malformed_answer_is_provider_invalid_response(self):
        response = self.ask(FakeOpenAI("not json"))
        self.assertEqual(response.status_code, 502)
        data = response.get_json()
        self.assertEqual(data["code"], "PROVIDER_INVALID_RESPONSE")
        self.assertIs(data["retryable"], True)

    def test_missing_key_after_consent_is_config_error_and_no_call(self):
        fake = FakeOpenAI(self.ANSWER)
        with patch.dict("os.environ", {"OPENAI_API_KEY": ""}):
            response = self.ask(fake)
        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.get_json()["code"], "CONFIG_ERROR")
        self.assertEqual(fake.requests, [])

    def test_unknown_provider_is_blocked_by_authorization_first(self):
        fake = FakeOpenAI(self.ANSWER)
        with patch.dict("os.environ", {"SMART_HIGHLIGHT_QA_PROVIDER": "brand-new-vendor", "SMART_HIGHLIGHT_CLOUD_ENABLED": "off"}):
            response = self.ask(fake)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(fake.requests, [])

    def test_upstream_401_does_not_leak_the_key(self):
        from urllib.error import HTTPError
        fake = MagicMock(side_effect=HTTPError("u", 401, "x", {}, BytesIO(f"Incorrect API key: {KEY}".encode())))
        response = self.ask(fake)
        self.assertEqual(response.get_json()["code"], "PROVIDER_AUTH_ERROR")
        self.assertNotIn(KEY, response.get_data(as_text=True))

    def test_canary_key_and_url_never_reach_response_or_exception(self):
        """O-6：401、429、逾時、連線失敗四條路徑，回應與例外訊息都不含金鑰、Authorization 或完整 URL。"""
        from urllib.error import HTTPError, URLError
        from smart_highlight.core.errors import ServiceError
        from smart_highlight.infrastructure.providers.openai_provider import OpenAIProvider

        def upstream(status):
            return HTTPError("https://api.example/v1/embeddings", status, "x", {},
                             BytesIO(f'{{"error": {{"message": "Incorrect API key: {KEY}"}}}}'.encode()))

        paths = {"401": upstream(401), "429": upstream(429), "timeout": TimeoutError(),
                 "connection": URLError(f"cannot reach https://api.example/v1 with {KEY}")}
        forbidden = (KEY, "CANARY", "Bearer", "Authorization", "https://api.example/v1")
        for name, error in paths.items():
            with self.subTest(path=name):
                response = self.ask(MagicMock(side_effect=error))
                with patch(CLOUD_URLOPEN, MagicMock(side_effect=error)), self.assertRaises(ServiceError) as ctx:
                    OpenAIProvider(KEY, "https://api.example/v1").embed("m", ["a"], {})
                rendered = response.get_data(as_text=True) + str(ctx.exception) + repr(ctx.exception)
                self.assertGreaterEqual(response.status_code, 500)
                for text in forbidden:
                    self.assertNotIn(text, rendered)


class TestAnalyzeWithOpenAI(OpenAITestCase):
    def analyze(self, fake, **body):
        return self.post(fake, "/analyze", {"selected_text": "賠款", "consent": {"cloud_inference": True}, **body})

    def test_card_mode_openai_calls_openai_with_card_schema(self):
        fake = FakeOpenAI(CARDS)
        response = self.analyze(fake)

        self.assertEqual(response.status_code, 200, response.get_json())
        self.assertEqual(fake.paths(), ["/chat/completions"])
        _, headers, body = fake.requests[0]
        self.assertEqual(headers["Authorization"], f"Bearer {KEY}")
        self.assertEqual(body["model"], "chat-cloud")
        self.assertEqual(body["response_format"]["json_schema"]["name"], "CardCollection")
        self.assertNotIn("temperature", body)   # 同上：送 0 會被 gpt-6-luna 以 HTTP 400 拒絕
        self.local.assert_not_called()

    def test_without_consent_cards_call_openai_zero_times(self):
        fake = FakeOpenAI(CARDS)
        response = self.analyze(fake, consent={})
        self.assertEqual(response.status_code, 403)
        self.assertEqual(fake.requests, [])

    def test_malformed_cards_are_provider_invalid_response(self):
        response = self.analyze(FakeOpenAI({"blue": {}}))
        self.assertEqual(response.status_code, 502)
        self.assertEqual(response.get_json()["code"], "PROVIDER_INVALID_RESPONSE")


if __name__ == "__main__":
    unittest.main()
