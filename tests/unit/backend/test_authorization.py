"""授權 policy（S3、BLK-2）：判定只在 application/policies/ 這一處。"""

import unittest
from types import SimpleNamespace
from unittest.mock import patch

from smart_highlight.application.policies.authorization import (
    BACKEND_CLOUD_DISABLED, CLOUD_EMBEDDING, CLOUD_INFERENCE, CONSENT_REQUIRED,
    NotAuthorizedError, authorize_analyze, authorize_ask, is_cloud_provider, is_loopback_endpoint,
    require_sources_in_selection,
)
from smart_highlight.core.errors import ServiceError


def consent(inference=False, embedding=False):
    return SimpleNamespace(cloud_inference=inference, cloud_embedding=embedding)


def snapshots(*ids):
    return [SimpleNamespace(snapshot_id=i) for i in ids]


ON = {"SMART_HIGHLIGHT_CLOUD_ENABLED": "on"}


class TestEgressPolicy(unittest.TestCase):
    def test_local_providers_are_never_egress(self):
        for provider in ("mock", "ollama", "OLLAMA"):
            with self.subTest(provider=provider):
                self.assertFalse(is_cloud_provider(provider))
                authorize_analyze(provider, consent())  # 不拋例外

    def test_unknown_provider_is_treated_as_cloud(self):
        self.assertTrue(is_cloud_provider("openai"))
        self.assertTrue(is_cloud_provider("something-new"))

    def test_backend_switch_off_blocks_even_with_consent(self):
        with patch.dict("os.environ", {"SMART_HIGHLIGHT_CLOUD_ENABLED": "off"}):
            with self.assertRaises(NotAuthorizedError) as ctx:
                authorize_analyze("openai", consent(inference=True))
        self.assertEqual(ctx.exception.http_status, 403)
        self.assertEqual(ctx.exception.code, "NOT_AUTHORIZED")
        self.assertEqual(ctx.exception.response_fields(), {"reason": BACKEND_CLOUD_DISABLED, "retryable": False})

    def test_backend_switch_defaults_to_off(self):
        with patch.dict("os.environ", {}, clear=False) as env:
            env.pop("SMART_HIGHLIGHT_CLOUD_ENABLED", None)
            with self.assertRaises(NotAuthorizedError) as ctx:
                authorize_analyze("openai", consent(inference=True))
        self.assertEqual(ctx.exception.reason, BACKEND_CLOUD_DISABLED)

    def test_analyze_needs_inference_consent_only(self):
        with patch.dict("os.environ", ON):
            with self.assertRaises(NotAuthorizedError) as ctx:
                authorize_analyze("openai", consent(embedding=True))
            self.assertEqual((ctx.exception.reason, ctx.exception.purpose), (CONSENT_REQUIRED, CLOUD_INFERENCE))
            authorize_analyze("openai", consent(inference=True))

    def test_ask_needs_both_and_reports_embedding_first(self):
        with patch.dict("os.environ", ON):
            with self.assertRaises(NotAuthorizedError) as ctx:
                authorize_ask("openai", snapshots("a"), consent())
            self.assertEqual(ctx.exception.purpose, CLOUD_EMBEDDING)
            with self.assertRaises(NotAuthorizedError) as ctx:
                authorize_ask("openai", snapshots("a"), consent(embedding=True))
            self.assertEqual(ctx.exception.purpose, CLOUD_INFERENCE)
            authorize_ask("openai", snapshots("a"), consent(inference=True, embedding=True))

    def test_ask_with_local_provider_ignores_consent(self):
        authorize_ask("ollama", snapshots("a"), consent())

    def test_duplicate_snapshot_ids_are_rejected(self):
        with self.assertRaises(ServiceError) as ctx:
            require_sources_in_selection(snapshots("a", "b", "a"))
        self.assertEqual((ctx.exception.http_status, ctx.exception.code), (400, "INVALID_SNAPSHOTS"))
        require_sources_in_selection(snapshots("a", "b"))


class TestLoopbackEndpoint(unittest.TestCase):
    def test_loopback_hosts_are_local(self):
        for url in ("http://localhost:11434", "http://LOCALHOST./api/", "http://127.0.0.1:11434/api/",
                    "http://127.5.6.7:1", "http://[::1]:11434"):
            with self.subTest(url=url):
                self.assertTrue(is_loopback_endpoint(url))

    def test_everything_else_is_remote_or_unparseable(self):
        for url in ("http://ollama.example:11434", "http://192.168.1.20:11434", "http://10.0.0.5",
                    "http://0.0.0.0:11434", "http://127.0.0.1.evil.com", "http://localhost.evil.com",
                    "", "not a url", "http://[::1"):
                self.assertFalse(is_loopback_endpoint(url))

    def test_ambiguous_urls_are_never_local(self):
        """授權判斷與實際連線看到的主機可能不同 → 一律當遠端。"""
        for url in ("http://evil.example\\@127.0.0.1", "http://evil.example\\@127.0.0.1:11434/api",
                    "http://user@127.0.0.1:11434", "http://127.0.0.1@evil.example",
                    "http://evil.example#@127.0.0.1", "http://127.0.0.1 :11434", " http://127.0.0.1",
                    "http://127.0.0.1\t.evil.example", "http://127.0.0.1\n", "http://127.0.0.1\x00",
                    "http://localhost\\.evil.example", "http://127.0.0.1\x7f"):
            with self.subTest(url=url):
                self.assertFalse(is_loopback_endpoint(url))

    def test_ollama_on_a_remote_host_counts_as_cloud(self):
        self.assertFalse(is_cloud_provider("ollama", "http://127.0.0.1:11434"))
        self.assertTrue(is_cloud_provider("ollama", "http://gpu-box.lan:11434"))
        self.assertFalse(is_cloud_provider("mock", "http://gpu-box.lan:11434"))  # mock 不連線

    def test_remote_ollama_needs_the_same_authorization(self):
        remote = "http://gpu-box.lan:11434"
        with patch.dict("os.environ", {"SMART_HIGHLIGHT_CLOUD_ENABLED": "off"}):
            with self.assertRaises(NotAuthorizedError):
                authorize_analyze("ollama", consent(inference=True), remote)
        with patch.dict("os.environ", ON):
            with self.assertRaises(NotAuthorizedError):
                authorize_ask("ollama", snapshots("a"), consent(inference=True), remote)
            authorize_ask("ollama", snapshots("a"), consent(inference=True, embedding=True), remote)


if __name__ == "__main__":
    unittest.main()
