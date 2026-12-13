"""後端 .env 載入：標準庫小解析器；測試只用暫存檔，不碰真的 .env。"""

import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from smart_highlight.app import create_app
from smart_highlight.core import env_file
from smart_highlight.core.env_file import load_env_file, parse_env_text


class TestParse(unittest.TestCase):
    def test_skips_blank_lines_and_standalone_comments(self):
        text = "\n# 註解\n   # 縮排註解\nA=1\n\nB = two \n"
        self.assertEqual(parse_env_text(text), {"A": "1", "B": "two"})

    def test_quotes_export_prefix_and_hash_inside_value(self):
        text = 'export A="x y"\nB=\'q\'\nC=pa#ss\nD=\n'
        self.assertEqual(parse_env_text(text), {"A": "x y", "B": "q", "C": "pa#ss", "D": ""})

    def test_ignores_malformed_lines(self):
        self.assertEqual(parse_env_text("no equals\n=novalue\n1BAD=x\nOK=1"), {"OK": "1"})


class TestLoad(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / ".env"
        env = patch.dict("os.environ", {}, clear=False)
        env.start()
        self.addCleanup(env.stop)
        for key in ("TEST_ENVFILE_A", "TEST_ENVFILE_B"):
            os.environ.pop(key, None)

    def test_loads_new_variables_and_returns_only_names(self):
        self.path.write_text("# c\nTEST_ENVFILE_A=secret-value\n", encoding="utf-8")
        loaded = load_env_file(self.path)
        self.assertEqual(loaded, ["TEST_ENVFILE_A"])
        self.assertEqual(os.environ["TEST_ENVFILE_A"], "secret-value")

    def test_existing_environment_wins_even_when_empty(self):
        os.environ["TEST_ENVFILE_A"] = "from-shell"
        os.environ["TEST_ENVFILE_B"] = ""
        self.path.write_text("TEST_ENVFILE_A=from-file\nTEST_ENVFILE_B=from-file\n", encoding="utf-8")
        self.assertEqual(load_env_file(self.path), [])
        self.assertEqual(os.environ["TEST_ENVFILE_A"], "from-shell")
        self.assertEqual(os.environ["TEST_ENVFILE_B"], "")

    def test_bom_and_missing_file(self):
        self.path.write_bytes(b"\xef\xbb\xbfTEST_ENVFILE_A=1\n")
        self.assertEqual(load_env_file(self.path), ["TEST_ENVFILE_A"])
        self.assertEqual(load_env_file(self.path.with_name("missing.env")), [])

    def test_default_path_is_repo_root_env(self):
        self.assertEqual(env_file.DEFAULT_ENV_PATH.name, ".env")
        self.assertTrue((env_file.DEFAULT_ENV_PATH.parent / "backend" / "src").is_dir())

    def test_creating_the_app_never_reads_dotenv(self):
        with patch.object(env_file.Path, "read_text", side_effect=AssertionError("must not read .env")):
            create_app()


if __name__ == "__main__":
    unittest.main()
