import json
import sqlite3
import sys
import tempfile
import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import patch
from urllib.error import URLError


from smart_highlight.application.scoped_qa import ask as rag_service
from smart_highlight.app import app


# 假向量：每個維度代表一個關鍵詞，有出現就是 1
KEYWORDS = ["賠款", "割讓", "臺灣", "聯軍", "北京"]


def fake_vector(text):
    return [1.0 if word in text else 0.0 for word in KEYWORDS] + [0.1]


SNAPSHOT_A = {
    "source_id": "src_a",
    "snapshot_id": "src_a@oldid=1",
    "title": "八國聯軍",
    "url": "https://example.com/a",
    "paragraphs": [
        {"paragraph_index": 0, "section": "導言", "text": "八國聯軍攻入北京。"},
        {"paragraph_index": 1, "section": "經濟", "text": "辛丑條約規定賠款四億五千萬兩。"},
    ],
}
SNAPSHOT_B = {
    "source_id": "src_b",
    "snapshot_id": "src_b@oldid=2",
    "title": "馬關條約",
    "url": "https://example.com/b",
    "paragraphs": [
        {"paragraph_index": 0, "section": "導言", "text": "清朝割讓臺灣與澎湖。"},
        {"paragraph_index": 1, "section": "內容", "text": "清朝向日本賠款二億兩。"},
    ],
}


class FakeOllama:
    """依網址回應 /api/embed 與 /api/chat，並記下收到的請求。"""

    def __init__(self, answer=None):
        self.answer = answer or {"answer": "賠款四億五千萬兩。[1]", "citations": [1], "insufficient": False}
        self.requests = []

    def __call__(self, request, timeout):
        body = json.loads(request.data)
        self.requests.append((request.full_url, body))
        if request.full_url.endswith("/api/embed"):
            return BytesIO(json.dumps({"embeddings": [fake_vector(t) for t in body["input"]]}).encode())
        content = json.dumps(self.answer, ensure_ascii=False)
        return BytesIO(json.dumps({"message": {"role": "assistant", "content": content}}).encode())

    def calls(self, path):
        return [body for url, body in self.requests if url.endswith(path)]


class TestAskApi(unittest.TestCase):
    def setUp(self):
        rag_service.clear_embedding_cache()
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.cache_path = Path(tmp.name) / "embeddings.sqlite"
        env = patch.dict("os.environ", {
            "RAG_EMBED_CACHE": str(self.cache_path),
            "OLLAMA_BASE_URL": "http://localhost:11434/api/",
            "OLLAMA_EMBED_MODEL": "embed-test",
            "OLLAMA_RAG_MODEL": "chat-test",
            "OLLAMA_NUM_GPU": "",
            "OLLAMA_EMBED_NUM_GPU": "",
            "RAG_CHUNK_MAX_CHARS": "",
            "RAG_CHUNK_MIN_CHARS": "",
        })
        env.start()
        self.addCleanup(env.stop)
        self.client = app.test_client()

    def ask(self, fake, **body):
        """fake：FakeOllama，或任何可當 urlopen side_effect 的函式／例外。"""
        payload = {"question": "要賠款多少？", "snapshots": [SNAPSHOT_A, SNAPSHOT_B], **body}
        with patch("smart_highlight.infrastructure.providers.ollama_provider.urlopen", side_effect=fake):
            return self.client.post("/ask", json=payload)

    def assert_api_error(self, response, http_status, code):
        self.assertEqual(response.status_code, http_status)
        data = response.get_json()
        self.assertEqual(data["status"], "error")
        self.assertEqual(data["code"], code)
        self.assertIsInstance(data["error"], str)
        self.assertTrue(data["error"])
        return data

    def test_answers_with_citations_that_point_back_to_the_snapshot(self):
        fake = FakeOllama()
        response = self.ask(fake, top_k=2)

        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(data["status"], "ok")
        self.assertEqual(data["answer"], "賠款四億五千萬兩。[1]")
        self.assertFalse(data["insufficient"])
        self.assertEqual(data["citations"], [1])
        self.assertEqual(data["models"], {"embed": "embed-test", "chat": "chat-test"})
        self.assertEqual(set(data["timings_ms"]), {"retrieve", "generate"})

        self.assertEqual(len(data["retrieved"]), 2)
        first = data["retrieved"][0]
        self.assertEqual(first["n"], 1)
        self.assertTrue(first["cited"])
        self.assertIn("賠款", first["text"])
        self.assertIn((first["snapshot_id"], first["paragraph_index"]), {("src_a@oldid=1", 1), ("src_b@oldid=2", 1)})
        self.assertFalse(data["retrieved"][1]["cited"])

    def test_long_paragraphs_are_chunked_and_spans_point_back_to_the_text(self):
        sentences = ["辛丑條約規定賠款四億五千萬兩。", "分三十九年付清。", "本息合計約九億八千萬兩。", "以海關稅與鹽稅作抵押。"]
        long_text = "".join(sentences) * 6   # 約 330 字，超過 200 字上限
        snapshot = {**SNAPSHOT_A, "paragraphs": [{"paragraph_index": 7, "section": "經濟", "text": long_text}]}

        fake = FakeOllama()
        data = self.ask(fake, snapshots=[snapshot], top_k=8).get_json()

        retrieved = data["retrieved"]
        self.assertGreater(len(retrieved), 1)
        self.assertEqual(len(fake.calls("/api/embed")[0]["input"]), len(retrieved) + 1)
        for p in retrieved:
            [span] = p["spans"]
            self.assertEqual(span["paragraph_index"], 7)
            self.assertEqual(p["paragraph_index"], 7)
            self.assertEqual(p["text"], long_text[span["char_start"]:span["char_end"]])
            self.assertLessEqual(len(p["text"]), 200)
            self.assertEqual(p["chunk_id"], f"src_a@oldid=1#7:{span['char_start']}-{span['char_end']}")

    def test_short_paragraphs_are_merged_into_one_chunk(self):
        snapshot = {**SNAPSHOT_A, "paragraphs": [
            {"paragraph_index": 0, "section": "經濟", "text": "賠款。"},
            {"paragraph_index": 1, "section": "經濟", "text": "辛丑條約規定賠款四億五千萬兩，分三十九年付清，以海關稅與鹽稅作抵押。"},
        ]}
        data = self.ask(FakeOllama(), snapshots=[snapshot]).get_json()

        [chunk] = data["retrieved"]
        self.assertEqual([s["paragraph_index"] for s in chunk["spans"]], [0, 1])
        self.assertEqual(chunk["text"], "賠款。\n" + snapshot["paragraphs"][1]["text"])

    def test_rejects_invalid_chunk_settings(self):
        with patch.dict("os.environ", {"RAG_CHUNK_MAX_CHARS": "abc"}):
            response = self.ask(FakeOllama())
        self.assert_api_error(response, 500, "RAG_CONFIG_ERROR")

    def test_only_selected_snapshots_are_searched(self):
        fake = FakeOllama()
        response = self.ask(fake, snapshots=[SNAPSHOT_B], top_k=8)

        self.assertEqual(response.status_code, 200)
        retrieved = response.get_json()["retrieved"]
        self.assertEqual({p["source_id"] for p in retrieved}, {"src_b"})
        embedded = fake.calls("/api/embed")[0]["input"]
        self.assertFalse(any("八國聯軍" in text for text in embedded))

    def test_sends_numbered_passages_and_schema_to_the_chat_model(self):
        fake = FakeOllama()
        self.ask(fake, top_k=2)

        chat = fake.calls("/api/chat")[0]
        self.assertEqual(chat["model"], "chat-test")
        self.assertFalse(chat["stream"])
        self.assertEqual(set(chat["format"]["properties"]), {"answer", "citations", "insufficient"})
        user_message = chat["messages"][1]["content"]
        self.assertIn("[1]", user_message)
        self.assertIn("[2]", user_message)
        self.assertIn("問題：要賠款多少？", user_message)
        self.assertEqual(fake.requests[0][0], "http://localhost:11434/api/embed")

    def test_reuses_cached_paragraph_vectors(self):
        fake = FakeOllama()
        self.ask(fake)
        self.ask(fake, question="割讓了哪裡？")

        first, second = fake.calls("/api/embed")
        self.assertEqual(len(first["input"]), 5)          # 4 段 + 問題
        self.assertEqual(second["input"], ["割讓了哪裡？"])  # 段落已快取，只算新問題

    def test_vectors_survive_a_restart_through_the_sqlite_cache(self):
        fake = FakeOllama()
        first = self.ask(fake).get_json()
        rag_service.clear_embedding_cache()   # 模擬 Flask 重開：記憶體清空，SQLite 檔還在
        second = self.ask(fake).get_json()

        _, second_embed = fake.calls("/api/embed")
        self.assertEqual(second_embed["input"], ["要賠款多少？"])   # 切片都從檔案讀，只重算問題
        self.assertEqual([p["score"] for p in first["retrieved"]], [p["score"] for p in second["retrieved"]])
        conn = sqlite3.connect(self.cache_path)
        try:
            rows = conn.execute("SELECT model, dim FROM embeddings").fetchall()
        finally:
            conn.close()
        self.assertEqual(len(rows), 4)   # 只存 4 片，問題的向量不存
        self.assertEqual(set(rows), {("ollama:embed-test", 6)})   # 快取鍵＝provider:嵌入模型（約束 5）

    def test_cache_is_per_embedding_model(self):
        fake = FakeOllama()
        self.ask(fake)
        rag_service.clear_embedding_cache()
        with patch.dict("os.environ", {"OLLAMA_EMBED_MODEL": "other-embed"}):
            self.ask(fake)

        _, second = fake.calls("/api/embed")
        self.assertEqual(len(second["input"]), 5)   # 換模型要全部重算，不會拿到別的模型的向量
        self.assertEqual(second["model"], "other-embed")

    def test_cache_can_be_turned_off(self):
        fake = FakeOllama()
        with patch.dict("os.environ", {"RAG_EMBED_CACHE": "off"}):
            self.ask(fake)
            rag_service.clear_embedding_cache()
            self.ask(fake)

        self.assertEqual(len(fake.calls("/api/embed")), 2)
        self.assertFalse(self.cache_path.exists())

    def test_broken_cache_file_does_not_break_answers(self):
        self.cache_path.write_bytes(b"this is not a sqlite database")
        response = self.ask(FakeOllama())
        self.assertEqual(response.status_code, 200)

    def test_reports_insufficient_evidence(self):
        fake = FakeOllama({"answer": "選定的文章中沒有足夠依據。", "citations": [], "insufficient": True})
        data = self.ask(fake, question="台積電的創辦人是誰？").get_json()

        self.assertTrue(data["insufficient"])
        self.assertEqual(data["citations"], [])
        self.assertFalse(any(p["cited"] for p in data["retrieved"]))

    def test_rejects_answer_with_citation_numbers_that_do_not_exist(self):
        # 衝突 #6／ADR-006：任何無效編號 → 整則 CITATION_INVALID、可重試，不回答案
        fake = FakeOllama({"answer": "賠款[2]，另見[9]。", "citations": [0, 7], "insufficient": False})
        response = self.ask(fake, top_k=2)

        self.assert_api_error(response, 502, "CITATION_INVALID")
        data = response.get_json()
        self.assertIs(data["retryable"], True)
        self.assertNotIn("answer", data)

    def test_adds_valid_citation_marked_in_answer_but_missing_from_list(self):
        fake = FakeOllama({"answer": "賠款[2]，另見[1]。", "citations": [2], "insufficient": False})
        data = self.ask(fake, top_k=2).get_json()

        self.assertEqual(data["citations"], [1, 2])
        self.assertEqual([p["cited"] for p in data["retrieved"]], [True, True])

    def test_follow_up_after_unselecting_a_source_never_returns_it(self):
        # TG-03／示範腳本第 7 步：第一輪勾 A＋B，第二輪取消 A 再追問（/ask 無狀態，每輪由請求帶來源）
        answer = {"answer": "賠款[1][2]。", "citations": [1, 2], "insufficient": False}
        first = self.ask(FakeOllama(answer), top_k=4).get_json()
        self.assertEqual({p["snapshot_id"] for p in first["retrieved"]}, {"src_a@oldid=1", "src_b@oldid=2"})

        fake = FakeOllama(answer)
        second = self.ask(fake, question="那另一篇怎麼說？", snapshots=[SNAPSHOT_B], top_k=4).get_json()

        self.assertEqual(second["status"], "ok")
        self.assertEqual({p["snapshot_id"] for p in second["retrieved"]}, {"src_b@oldid=2"})
        cited = {p["snapshot_id"] for p in second["retrieved"] if p["n"] in second["citations"]}
        self.assertEqual(cited, {"src_b@oldid=2"})
        # A 的每一段原文與識別都不能外送：逐段、逐次呼叫檢查（只查標題會漏掉不含標題字樣的段落）
        outbound = {
            "embed": [json.dumps(body["input"], ensure_ascii=False) for body in fake.calls("/api/embed")],
            "chat": [json.dumps(body["messages"], ensure_ascii=False) for body in fake.calls("/api/chat")],
        }
        self.assertTrue(outbound["embed"] and outbound["chat"])
        forbidden = [p["text"] for p in SNAPSHOT_A["paragraphs"]] + [
            SNAPSHOT_A["source_id"], SNAPSHOT_A["snapshot_id"], SNAPSHOT_A["title"], SNAPSHOT_A["url"],
        ]
        for task, bodies in outbound.items():
            for i, body in enumerate(bodies):
                for text in forbidden:
                    with self.subTest(task=task, call=i, forbidden=text):
                        self.assertNotIn(text, body)

    def test_passes_num_gpu_to_ollama_when_set(self):
        fake = FakeOllama()
        with patch.dict("os.environ", {"OLLAMA_NUM_GPU": "0"}):
            self.ask(fake)

        self.assertEqual(fake.calls("/api/embed")[0]["options"], {"num_gpu": 0})
        self.assertEqual(fake.calls("/api/chat")[0]["options"], {"temperature": 0, "num_gpu": 0})

    def test_embedding_can_stay_on_cpu_while_chat_uses_the_gpu(self):
        fake = FakeOllama()
        with patch.dict("os.environ", {"OLLAMA_NUM_GPU": "99", "OLLAMA_EMBED_NUM_GPU": "0"}):
            self.ask(fake)

        self.assertEqual(fake.calls("/api/embed")[0]["options"], {"num_gpu": 0})
        self.assertEqual(fake.calls("/api/chat")[0]["options"], {"temperature": 0, "num_gpu": 99})

    def test_rejects_non_integer_embed_num_gpu(self):
        with patch.dict("os.environ", {"OLLAMA_EMBED_NUM_GPU": "cpu"}):
            data = self.assert_api_error(self.ask(FakeOllama()), 500, "OLLAMA_CONFIG_ERROR")
        self.assertIn("OLLAMA_EMBED_NUM_GPU", data["error"])

    def test_rejects_invalid_requests(self):
        cases = [
            ({"question": "   ", "snapshots": [SNAPSHOT_A]}, "INVALID_QUESTION"),
            ({"question": "賠款？", "snapshots": []}, "INVALID_SNAPSHOTS"),
            ({"question": "賠款？", "snapshots": [{**SNAPSHOT_A, "paragraphs": []}]}, "INVALID_SNAPSHOTS"),
            ({"question": "賠款？", "snapshots": [SNAPSHOT_A], "top_k": 0}, "INVALID_REQUEST"),
        ]
        for body, code in cases:
            with self.subTest(code=code):
                self.assert_api_error(self.client.post("/ask", json=body), 400, code)

        self.assert_api_error(self.client.post("/ask", data="x", content_type="text/plain"), 415, "UNSUPPORTED_MEDIA_TYPE")

    def test_rejects_snapshots_whose_paragraphs_are_all_blank(self):
        blank = {**SNAPSHOT_A, "paragraphs": [{"paragraph_index": 0, "text": "  "}]}
        response = self.ask(FakeOllama(), snapshots=[blank])
        self.assert_api_error(response, 400, "NO_PARAGRAPHS")

    def test_reports_ollama_unavailable(self):
        response = self.ask(URLError("connection refused"))
        self.assert_api_error(response, 502, "OLLAMA_UNAVAILABLE")

    def test_reports_invalid_model_output(self):
        def broken_chat(request, timeout):
            if request.full_url.endswith("/api/embed"):
                return FakeOllama()(request, timeout)
            return BytesIO(json.dumps({"message": {"content": "不是 JSON"}}).encode())

        self.assert_api_error(self.ask(broken_chat), 502, "OLLAMA_INVALID_RESPONSE")


if __name__ == "__main__":
    unittest.main()
