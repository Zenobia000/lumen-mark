"""授權 policy（S3、BLK-2）：判定只在 application/policies/ 這一處。"""

import unittest
from types import SimpleNamespace
from unittest.mock import patch

from smart_highlight.application.policies.authorization import (
    BACKEND_CLOUD_DISABLED, CLOUD_EMBEDDING, CLOUD_INFERENCE, CONSENT_REQUIRED,
    NotAuthorizedError, authorize_analyze, authorize_ask, is_cloud_provider, require_sources_in_selection,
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


if __name__ == "__main__":
    unittest.main()
