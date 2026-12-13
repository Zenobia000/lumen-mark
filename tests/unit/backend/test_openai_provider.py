"""OpenAI provider（R3）：假 HTTP 驗證請求格式、錯誤轉換與 retryable、金鑰不外露。不打網路。"""

import json
import traceback
import unittest
from io import BytesIO
from unittest.mock import patch
from urllib.error import HTTPError, URLError

from smart_highlight.core.errors import ServiceError
from smart_highlight.infrastructure.providers import openai_provider
from smart_highlight.infrastructure.providers.openai_provider import OpenAIProvider, strict_schema
from smart_highlight.infrastructure.web.schemas import CardCollection, GeneratedAnswer

KEY = "r3qa-CANARY-fake-key"   # 假值；hook 擋 sk- 開頭字面值，canary 用 CANARY 字樣
URLOPEN = "smart_highlight.infrastructure.providers.openai_provider.urlopen"


class FakeHTTP:
    """記下請求；回應可以是 dict（200 JSON）、bytes 或要拋出的例外。"""

    def __init__(self, reply):
        self.reply = reply
        self.requests = []

    def __call__(self, request, timeout):
        self.requests.append({
            "url": request.full_url,
            "headers": dict(request.header_items()),
            "body": json.loads(request.data),
            "timeout": timeout,
        })
        if isinstance(self.reply, Exception):
            raise self.reply
        if isinstance(self.reply, bytes):
            return BytesIO(self.reply)
        return BytesIO(json.dumps(self.reply, ensure_ascii=False).encode())


def http_error(status, body=b""):
    # 上游 401 會回顯部分金鑰：故意放進 body，驗證不會被帶出
    return HTTPError("https://api.example/v1", status, "error", {}, BytesIO(body or KEY.encode()))


def chat_reply(content):
    return {"choices": [{"message": {"role": "assistant", "content": content}}]}


class TestRequestFormat(unittest.TestCase):
    def setUp(self):
        self.provider = OpenAIProvider(KEY, "https://api.example/v1")

    def test_chat_uses_structured_outputs_and_bearer_key(self):
        fake = FakeHTTP(chat_reply('{"answer": "a", "citations": [], "insufficient": false}'))
        with patch(URLOPEN, fake):
            content = self.provider.chat("chat-x", [{"role": "user", "content": "q"}],
                                         GeneratedAnswer.model_json_schema(), {"temperature": 0}, timeout=7)

        self.assertEqual(content, '{"answer": "a", "citations": [], "insufficient": false}')
        [req] = fake.requests
        self.assertEqual(req["url"], "https://api.example/v1/chat/completions")
        self.assertEqual(req["headers"]["Authorization"], f"Bearer {KEY}")
        self.assertEqual(req["timeout"], 7)
        body = req["body"]
        self.assertEqual(body["model"], "chat-x")
        self.assertEqual(body["temperature"], 0)
        fmt = body["response_format"]
        self.assertEqual(fmt["type"], "json_schema")
        self.assertIs(fmt["json_schema"]["strict"], True)
        self.assertEqual(fmt["json_schema"]["name"], "GeneratedAnswer")
        self.assertIs(fmt["json_schema"]["schema"]["additionalProperties"], False)

    def test_strict_schema_closes_every_object_including_defs(self):
        schema = strict_schema(CardCollection.model_json_schema())
        self.assertIs(schema["additionalProperties"], False)
        card = schema["$defs"]["KnowledgeCard"]
        self.assertIs(card["additionalProperties"], False)
        self.assertEqual(card["required"], ["title", "body", "extra"])
        self.assertNotIn("additionalProperties", CardCollection.model_json_schema())  # 不改到原 schema

    def test_embed_returns_vectors_in_input_order(self):
        fake = FakeHTTP({"data": [{"index": 1, "embedding": [0.0, 1.0]}, {"index": 0, "embedding": [1.0, 0.0]}]})
        with patch(URLOPEN, fake):
            vectors = self.provider.embed("embed-x", ["a", "b"], {})
        self.assertEqual(vectors, [[1.0, 0.0], [0.0, 1.0]])
        [req] = fake.requests
        self.assertEqual(req["url"], "https://api.example/v1/embeddings")
        self.assertEqual(req["body"], {"model": "embed-x", "input": ["a", "b"]})

    def test_embed_count_mismatch_is_an_error(self):
        fake = FakeHTTP({"data": [{"index": 0, "embedding": [1.0]}]})
        with patch(URLOPEN, fake), self.assertRaises(ServiceError) as ctx:
            self.provider.embed("embed-x", ["a", "b"], {})
        self.assertEqual(ctx.exception.code, "PROVIDER_INVALID_RESPONSE")
        self.assertTrue(ctx.exception.retryable)

    def test_refusal_is_not_returned_as_content(self):
        fake = FakeHTTP({"choices": [{"message": {"role": "assistant", "content": None, "refusal": "no"}}]})
        with patch(URLOPEN, fake), self.assertRaises(ServiceError) as ctx:
            self.provider.chat("chat-x", [], GeneratedAnswer.model_json_schema(), {})
        self.assertEqual(ctx.exception.code, "PROVIDER_INVALID_RESPONSE")
        self.assertFalse(ctx.exception.retryable)


class TestErrorMapping(unittest.TestCase):
    CASES = [
        # (上游行為, http_status, code, retryable)
        (http_error(401), 502, "PROVIDER_AUTH_ERROR", False),
        (http_error(403), 502, "PROVIDER_AUTH_ERROR", False),
        (http_error(429), 502, "PROVIDER_RATE_LIMITED", True),
        (http_error(400), 502, "PROVIDER_HTTP_ERROR", False),
        (http_error(404), 502, "PROVIDER_HTTP_ERROR", False),
        (http_error(500), 502, "PROVIDER_HTTP_ERROR", True),
        (http_error(503), 502, "PROVIDER_HTTP_ERROR", True),
        (TimeoutError(), 504, "PROVIDER_TIMEOUT", True),
        (URLError("connection refused"), 502, "PROVIDER_UNAVAILABLE", True),
        (ConnectionResetError(), 502, "PROVIDER_UNAVAILABLE", True),
        (b"<html>not json</html>", 502, "PROVIDER_INVALID_RESPONSE", True),
    ]

    def test_errors_map_to_service_error_with_retryable(self):
        provider = OpenAIProvider(KEY, "https://api.example/v1")
        for reply, status, code, retryable in self.CASES:
            for call in ("chat", "embed"):
                with self.subTest(reply=reply, call=call):
                    fake = FakeHTTP(reply)
                    with patch(URLOPEN, fake), self.assertRaises(ServiceError) as ctx:
                        if call == "chat":
                            provider.chat("m", [], GeneratedAnswer.model_json_schema(), {})
                        else:
                            provider.embed("m", ["a"], {})
                    exc = ctx.exception
                    self.assertEqual((exc.http_status, exc.code, exc.retryable), (status, code, retryable))
                    self.assert_no_key(exc)

    def assert_no_key(self, exc):
        """金鑰不在訊息、repr，也不在例外鏈或 traceback 裡。"""
        self.assertIsNone(exc.__cause__)
        self.assertTrue(exc.__suppress_context__)
        rendered = "".join(traceback.format_exception(exc)) + str(exc) + repr(exc)
        self.assertNotIn(KEY, rendered)
        self.assertNotIn("CANARY", rendered)

    def test_provider_repr_hides_key(self):
        self.assertNotIn(KEY, repr(OpenAIProvider(KEY)))


class TestSettings(unittest.TestCase):
    def test_missing_key_is_config_error_and_not_retryable(self):
        with patch.dict("os.environ", {"OPENAI_API_KEY": ""}), self.assertRaises(ServiceError) as ctx:
            openai_provider.get_settings()
        self.assertEqual((ctx.exception.http_status, ctx.exception.code), (500, "CONFIG_ERROR"))
        self.assertFalse(ctx.exception.retryable)

    def test_defaults(self):
        env = {"OPENAI_API_KEY": KEY, "OPENAI_BASE_URL": "", "OPENAI_CHAT_MODEL": "", "OPENAI_EMBED_MODEL": ""}
        with patch.dict("os.environ", env):
            settings = openai_provider.get_settings()
        self.assertEqual(settings["base_url"], "https://api.openai.com/v1")
        self.assertEqual(settings["chat_model"], openai_provider.DEFAULT_CHAT_MODEL)
        self.assertEqual(settings["embed_model"], openai_provider.DEFAULT_EMBED_MODEL)

    def test_overrides_and_trailing_slash(self):
        env = {"OPENAI_API_KEY": KEY, "OPENAI_BASE_URL": "https://proxy.example/v1/",
               "OPENAI_CHAT_MODEL": "c", "OPENAI_EMBED_MODEL": "e"}
        with patch.dict("os.environ", env):
            settings = openai_provider.get_settings()
        self.assertEqual((settings["base_url"], settings["chat_model"], settings["embed_model"]),
                         ("https://proxy.example/v1", "c", "e"))

    def test_rejects_non_http_base_url_without_echoing_key(self):
        with patch.dict("os.environ", {"OPENAI_API_KEY": KEY, "OPENAI_BASE_URL": "ftp://x"}), \
                self.assertRaises(ServiceError) as ctx:
            openai_provider.get_settings()
        self.assertEqual(ctx.exception.code, "CONFIG_ERROR")
        self.assertNotIn(KEY, str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
