"""授權先行（TG-01、BLK-2）：沒有授權就不外呼。雲端 provider 尚不存在，用替身證明「外呼 0 次」。"""

import json
import tempfile
import unittest
from io import BytesIO
from unittest.mock import MagicMock, patch

from smart_highlight.application.reading import analyze_highlight
from smart_highlight.app import app
from smart_highlight.infrastructure.providers.mock_provider import generate_mock_cards

SNAPSHOT = {
    "source_id": "src_a",
    "snapshot_id": "src_a@oldid=1",
    "title": "八國聯軍",
    "url": "https://example.com/a",
    "paragraphs": [{"paragraph_index": 0, "section": "導言", "text": "八國聯軍攻入北京。"}],
}
BACKEND_ON = {"SMART_HIGHLIGHT_CLOUD_ENABLED": "on"}
BACKEND_OFF = {"SMART_HIGHLIGHT_CLOUD_ENABLED": "off"}
CLOUD_URLOPEN = "smart_highlight.infrastructure.providers.openai_provider.urlopen"
LOCAL_URLOPEN = "smart_highlight.infrastructure.providers.ollama_provider.urlopen"


class AuthorizationTestCase(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def assert_not_authorized(self, response, reason, purpose=None):
        self.assertEqual(response.status_code, 403)
        data = response.get_json()
        self.assertEqual(data["status"], "error")
        self.assertEqual(data["code"], "NOT_AUTHORIZED")
        self.assertEqual(data["reason"], reason)
        self.assertIs(data["retryable"], False)
        if purpose:
            self.assertEqual(data["purpose"], purpose)
        else:
            self.assertNotIn("purpose", data)


class TestAnalyzeAuthorization(AuthorizationTestCase):
    def setUp(self):
        super().setUp()
        self.cloud = MagicMock(side_effect=generate_mock_cards)  # 雲端 provider 替身
        generators = patch.dict(analyze_highlight._GENERATORS, {"openai": self.cloud})
        generators.start()
        self.addCleanup(generators.stop)

    def analyze(self, env, **body):
        with patch.dict("os.environ", {"SMART_HIGHLIGHT_CARD_MODE": "openai", **env}):
            return self.client.post("/analyze", json={"selected_text": "八國聯軍", **body})

    def test_backend_switch_off_blocks_without_calling_provider(self):
        response = self.analyze(BACKEND_OFF, consent={"cloud_inference": True})
        self.assert_not_authorized(response, "BACKEND_CLOUD_DISABLED")
        self.cloud.assert_not_called()

    def test_missing_consent_blocks_without_calling_provider(self):
        for body in ({}, {"consent": {"cloud_embedding": True}}):
            with self.subTest(body=body):
                response = self.analyze(BACKEND_ON, **body)
                self.assert_not_authorized(response, "CONSENT_REQUIRED", "cloud_inference")
        self.cloud.assert_not_called()

    def test_consent_and_backend_switch_allow_the_call(self):
        response = self.analyze(BACKEND_ON, consent={"cloud_inference": True})
        self.assertEqual(response.status_code, 200)
        self.cloud.assert_called_once()

    def test_local_mock_mode_needs_no_consent(self):
        with patch.dict("os.environ", {"SMART_HIGHLIGHT_CARD_MODE": "mock", **BACKEND_OFF}):
            response = self.client.post("/analyze", json={"selected_text": "八國聯軍"})
        self.assertEqual(response.status_code, 200)

    def test_openai_card_mode_is_cloud_even_without_a_registered_generator(self):
        with patch.dict(analyze_highlight._GENERATORS, clear=False):
            analyze_highlight._GENERATORS.pop("openai")
            response = self.analyze(BACKEND_OFF)
        self.assert_not_authorized(response, "BACKEND_CLOUD_DISABLED")

    def test_unknown_consent_field_is_rejected(self):
        response = self.analyze(BACKEND_ON, consent={"cloud_inference": True, "everything": True})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.get_json()["code"], "INVALID_REQUEST")
        self.cloud.assert_not_called()


class TestAskAuthorization(AuthorizationTestCase):
    def setUp(self):
        super().setUp()
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        env = patch.dict("os.environ", {
            "SMART_HIGHLIGHT_QA_PROVIDER": "openai",   # 設定的問答 provider 是雲端
            "OPENAI_API_KEY": "sk-test-not-a-real-key",
            "OPENAI_BASE_URL": "",
            "RAG_EMBED_CACHE": "off",
        })
        env.start()
        self.addCleanup(env.stop)
        self.cloud = MagicMock(side_effect=self.fake_cloud)  # 雲端 provider 的替身（不打網路）
        network = patch(CLOUD_URLOPEN, self.cloud)
        network.start()
        self.addCleanup(network.stop)
        self.local = MagicMock(side_effect=self.fake_ollama)  # 本機 Ollama 替身（預設 provider 用）
        local = patch(LOCAL_URLOPEN, self.local)
        local.start()
        self.addCleanup(local.stop)

    @staticmethod
    def fake_cloud(request, timeout):
        """OpenAI 格式：/embeddings 與 /chat/completions。"""
        body = json.loads(request.data)
        if request.full_url.endswith("/embeddings"):
            data = [{"index": i, "embedding": [1.0, 0.0]} for i in range(len(body["input"]))]
            return BytesIO(json.dumps({"data": data}).encode())
        content = json.dumps({"answer": "八國聯軍攻入北京。[1]", "citations": [1], "insufficient": False}, ensure_ascii=False)
        return BytesIO(json.dumps({"choices": [{"message": {"role": "assistant", "content": content}}]}).encode())

    @staticmethod
    def fake_ollama(request, timeout):
        body = json.loads(request.data)
        if request.full_url.endswith("/api/embed"):
            return BytesIO(json.dumps({"embeddings": [[1.0, 0.0] for _ in body["input"]]}).encode())
        content = json.dumps({"answer": "八國聯軍攻入北京。[1]", "citations": [1], "insufficient": False}, ensure_ascii=False)
        return BytesIO(json.dumps({"message": {"role": "assistant", "content": content}}).encode())

    def ask(self, env, **body):
        with patch.dict("os.environ", env):
            return self.client.post("/ask", json={"question": "誰攻入北京？", "snapshots": [SNAPSHOT], **body})

    def test_backend_switch_off_blocks_without_any_call(self):
        response = self.ask(BACKEND_OFF, consent={"cloud_inference": True, "cloud_embedding": True})
        self.assert_not_authorized(response, "BACKEND_CLOUD_DISABLED")
        self.cloud.assert_not_called()

    def test_switch_on_but_consent_false_makes_no_call(self):
        for body in ({}, {"consent": {"cloud_inference": True, "cloud_embedding": False}}):
            with self.subTest(body=body):
                response = self.ask(BACKEND_ON, **body)
                self.assert_not_authorized(response, "CONSENT_REQUIRED", "cloud_embedding")
        response = self.ask(BACKEND_ON, consent={"cloud_embedding": True})
        self.assert_not_authorized(response, "CONSENT_REQUIRED", "cloud_inference")
        self.cloud.assert_not_called()

    def test_unknown_provider_value_is_treated_as_cloud(self):
        with patch.dict("os.environ", {"SMART_HIGHLIGHT_QA_PROVIDER": "brand-new-vendor"}):
            response = self.ask(BACKEND_OFF)
        self.assert_not_authorized(response, "BACKEND_CLOUD_DISABLED")
        self.cloud.assert_not_called()

    def test_switch_on_and_full_consent_calls_the_provider(self):
        response = self.ask(BACKEND_ON, consent={"cloud_inference": True, "cloud_embedding": True})
        self.assertEqual(response.status_code, 200)
        self.assertGreaterEqual(self.cloud.call_count, 2)  # 嵌入＋生成
        self.local.assert_not_called()

    def test_default_provider_is_local_and_needs_no_consent(self):
        with patch.dict("os.environ", {"SMART_HIGHLIGHT_QA_PROVIDER": ""}):
            response = self.ask(BACKEND_OFF)
        self.assertEqual(response.status_code, 200)
        self.cloud.assert_not_called()

    def test_duplicate_snapshots_are_rejected_before_any_call(self):
        response = self.ask(BACKEND_ON, snapshots=[SNAPSHOT, SNAPSHOT])
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.get_json()["code"], "INVALID_SNAPSHOTS")
        self.cloud.assert_not_called()


REMOTE_OLLAMA = "http://gpu-box.lan:11434"


class TestRemoteOllamaIsEgress(AuthorizationTestCase):
    """O-1：OLLAMA_BASE_URL 指到非本機主機時，ollama 要和雲端一樣先過同意。"""

    def setUp(self):
        super().setUp()
        env = patch.dict("os.environ", {
            "SMART_HIGHLIGHT_CARD_MODE": "ollama", "OLLAMA_MODEL": "m", "SMART_HIGHLIGHT_QA_PROVIDER": "ollama",
            "OLLAMA_BASE_URL": REMOTE_OLLAMA, "RAG_EMBED_CACHE": "off",
        })
        env.start()
        self.addCleanup(env.stop)
        self.ollama = MagicMock(side_effect=TestAskAuthorization.fake_ollama)  # Ollama 格式替身
        network = patch(LOCAL_URLOPEN, self.ollama)   # 遠端 Ollama 也走 ollama_provider
        network.start()
        self.addCleanup(network.stop)

    def post(self, path, env, **body):
        payload = {"selected_text": "八國聯軍"} if path == "/analyze" else {"question": "誰？", "snapshots": [SNAPSHOT]}
        with patch.dict("os.environ", env):
            return self.client.post(path, json={**payload, **body})

    def test_remote_base_url_without_consent_makes_zero_calls(self):
        for path in ("/analyze", "/ask"):
            with self.subTest(path=path, switch="off"):
                response = self.post(path, BACKEND_OFF, consent={"cloud_inference": True, "cloud_embedding": True})
                self.assert_not_authorized(response, "BACKEND_CLOUD_DISABLED")
            with self.subTest(path=path, switch="on, no consent"):
                response = self.post(path, BACKEND_ON)
                self.assertEqual(response.status_code, 403)
                self.assertEqual(response.get_json()["reason"], "CONSENT_REQUIRED")
        self.ollama.assert_not_called()

    def test_remote_base_url_with_switch_and_consent_is_allowed(self):
        response = self.post("/ask", BACKEND_ON, consent={"cloud_inference": True, "cloud_embedding": True})
        self.assertEqual(response.status_code, 200)
        self.assertGreaterEqual(self.ollama.call_count, 2)

    def test_loopback_base_url_stays_local_and_needs_no_consent(self):
        for base_url in ("http://localhost:11434", "http://127.0.0.1:11434/api/", "http://[::1]:11434"):
            with self.subTest(base_url=base_url):
                response = self.post("/ask", {**BACKEND_OFF, "OLLAMA_BASE_URL": base_url})
                self.assertEqual(response.status_code, 200)


class TestConsentIsStrictBool(AuthorizationTestCase):
    """O-4：consent 只收真的布林值；"yes"、"on"、1 不能被轉成 true。"""

    def test_non_boolean_consent_values_are_rejected_with_400(self):
        for value in ("yes", "on", "true", 1, 0, "1", None):
            for field in ("cloud_inference", "cloud_embedding"):
                for path, body in (
                    ("/analyze", {"selected_text": "八國聯軍"}),
                    ("/ask", {"question": "誰？", "snapshots": [SNAPSHOT]}),
                ):
                    with self.subTest(value=value, field=field, path=path):
                        response = self.client.post(path, json={**body, "consent": {field: value}})
                        self.assertEqual(response.status_code, 400)
                        self.assertEqual(response.get_json()["code"], "INVALID_REQUEST")


if __name__ == "__main__":
    unittest.main()
