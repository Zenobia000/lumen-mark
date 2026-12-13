/*
 * 資料契約測試（Node 18 以上）
 *   執行：node --test tests/unit/extension
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const contract = require("../../../extension/src/shared/domain/contract.js");

// ─────────────────────────────────────────────
// 測試資料：契約文件的八國聯軍範例（tests/fixtures/snapshots/baguo.json 第 19 段）
// ─────────────────────────────────────────────

const BAGUO_TEXT =
  "1901年9月7日，總理外務部事務和碩慶親王奕劻和文華殿大學士北洋大臣直隸總督李鴻章，" +
  "代表清廷與八國簽訂《辛丑條約》十二款及其十九個附件。條約規定：中國賠銀四億五千萬兩；" +
  "北京使館區及北京至山海關鐵路沿線交由外國駐軍；禁止中國人民組織反對洋人組織等。";

const BAGUO_SNAPSHOT_ID = "baguo@oldid=94637400";

/** 建一份擷取資料：第 index 段反白 [start, end)。 */
function makeCapture(texts, index, start, end, page = {}) {
  return {
    page: { url: "https://example.com/article", title: "測試文章", ...page },
    paragraphs: texts.map((text) => ({ text, section: "過程" })),
    locator: { paragraph_index: index, char_start: start, char_end: end }
  };
}

/** 把 RAG 範例的第 19 段放到第 19 個位置。 */
function baguoParagraphs() {
  const filler = Array.from({ length: 19 }, (_, i) => `第 ${i} 段的佔位文字內容`);
  return [...filler, BAGUO_TEXT];
}

async function expectContractError(promise, code) {
  await assert.rejects(promise, (error) => error.code === code);
}

// ─────────────────────────────────────────────
// 契約文件範例
// ─────────────────────────────────────────────

test("highlight_id 與契約範例一致", () => {
  assert.equal(
    contract.buildHighlightId(BAGUO_SNAPSHOT_ID, 19, 74, 84),
    "baguo@oldid=94637400#19:74-84"
  );
});

test("text[74:84] 為契約範例的反白文字", () => {
  assert.equal(BAGUO_TEXT.slice(74, 84), "中國賠銀四億五千萬兩");
});

test("前後語境與契約範例一致（各 30 字）", () => {
  const context = contract.sliceContext(BAGUO_TEXT, 74, 84);
  assert.equal(context.before, "表清廷與八國簽訂《辛丑條約》十二款及其十九個附件。條約規定：");
  assert.equal(context.after, "；北京使館區及北京至山海關鐵路沿線交由外國駐軍；禁止中國人民");
});

test("維基頁面有 oldid 時，版本使用 oldid", async () => {
  const capture = makeCapture(baguoParagraphs(), 19, 74, 84, { oldid: "94637400" });
  const { snapshot, highlight } = await contract.buildRecords(capture);

  assert.match(snapshot.snapshot_id, /@oldid=94637400$/);
  assert.equal(highlight.paragraph_index, 19);
  assert.equal(highlight.selected_text, "中國賠銀四億五千萬兩");
  assert.equal(contract.verifyHighlight(snapshot, highlight).ok, true);
});

// ─────────────────────────────────────────────
// 識別欄位
// ─────────────────────────────────────────────

test("網址正規化：去掉 #、追蹤參數與 oldid，參數排序", () => {
  assert.equal(
    contract.normalizeUrl("https://a.com/p?b=2&utm_source=x&a=1&oldid=9#sec"),
    "https://a.com/p?a=1&b=2"
  );
});

test("同一篇文章不同網址寫法得到同一個 source_id", async () => {
  const a = await contract.buildSourceId("https://a.com/p?x=1#top");
  const b = await contract.buildSourceId("https://a.com/p?x=1&fbclid=abc");
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{12}$/);
});

test("內容不變版本不變；內容改變產生新版本", async () => {
  const v1 = await contract.buildVersion({}, ["甲段內容", "乙段內容"]);
  const v2 = await contract.buildVersion({}, ["甲段內容", "乙段內容"]);
  const v3 = await contract.buildVersion({}, ["甲段內容", "乙段內容（已修改）"]);

  assert.equal(v1, v2);
  assert.notEqual(v1, v3);
  assert.match(v1, /^c=[0-9a-f]{12}$/);
});

test("同一位置收藏兩次得到同一個 highlight_id（去重的基礎）", async () => {
  const capture = makeCapture(["這是一段用來測試去重的文字內容"], 0, 2, 4);
  const first = await contract.buildRecords(capture, new Date("2026-12-01T10:00:00Z"));
  const second = await contract.buildRecords(capture, new Date("2026-12-01T10:05:00Z"));

  assert.equal(first.highlight.highlight_id, second.highlight.highlight_id);
});

// ─────────────────────────────────────────────
// UTF-16 位置（契約第 5 節）
// ─────────────────────────────────────────────

test("emoji 與罕用字以 UTF-16 計算位置", async () => {
  const text = "開頭😀中間𠀀結尾還有一些文字";
  const start = text.indexOf("𠀀");

  assert.equal(start, 6);                    // 開頭 2 + 😀 2 + 中間 2（Python 算法會是 5）
  const capture = makeCapture([text], 0, start, start + 2);
  const { snapshot, highlight } = await contract.buildRecords(capture);

  assert.equal(highlight.selected_text, "𠀀");
  assert.equal(contract.verifyHighlight(snapshot, highlight).ok, true);
});

test("語境不會切在 emoji 中間", () => {
  const text = "😀".repeat(20) + "目標" + "😀".repeat(20);
  const start = text.indexOf("目標");
  const context = contract.sliceContext(text, start, start + 2, 5);

  assert.ok(!/[\uDC00-\uDFFF]/.test(context.before[0]));
  assert.ok(!/[\uD800-\uDBFF]$/.test(context.after));
});

// ─────────────────────────────────────────────
// 錯誤處理與核對規則
// ─────────────────────────────────────────────

test("位置超出段落長度時拒絕", async () => {
  await expectContractError(
    contract.buildRecords(makeCapture(["短段落內容十個字以上"], 0, 3, 999)),
    contract.ERROR_CODES.INVALID_LOCATOR
  );
});

test("段落編號不存在時拒絕", async () => {
  await expectContractError(
    contract.buildRecords(makeCapture(["只有一段的文章內容"], 5, 0, 2)),
    contract.ERROR_CODES.INVALID_LOCATOR
  );
});

test("缺少網址時拒絕", async () => {
  const capture = makeCapture(["內容內容內容內容內容"], 0, 0, 2);
  capture.page.url = "";
  await expectContractError(contract.buildRecords(capture), contract.ERROR_CODES.INVALID_CAPTURE);
});

test("核對規則能抓出位置錯誤", async () => {
  const { snapshot, highlight } = await contract.buildRecords(makeCapture([BAGUO_TEXT], 0, 74, 84));
  const shifted = { ...highlight, char_start: 75, char_end: 85 };

  assert.equal(contract.verifyHighlight(snapshot, shifted).ok, false);
  assert.equal(contract.verifyHighlight(null, highlight).ok, false);
});

test("時間格式帶時區", () => {
  assert.match(contract.toLocalIso(new Date()), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
});

// ─────────────────────────────────────────────
// 知識組（一個詞一組三張小卡，多篇文章共用）
// ─────────────────────────────────────────────

const SAMPLE_CARDS = {
  blue: { title: "概念", body: "內容", extra: "補充" },
  pupu: { title: "案例", body: "內容", extra: "" },
  oji: { title: "延伸", body: "內容" }
};

test("不同文章反白同一個詞，得到同一個 knowledge_id", async () => {
  const a = await contract.buildRecords(makeCapture(baguoParagraphs(), 19, 74, 84));
  const b = await contract.buildRecords(makeCapture(
    ["條約內容：中國賠銀四億五千萬兩，分三十九年付清。"], 0, 5, 15,
    { url: "https://example.org/other" }
  ));

  assert.notEqual(a.highlight.source_id, b.highlight.source_id);
  assert.equal(a.highlight.knowledge_id, b.highlight.knowledge_id);
  assert.match(a.knowledge.knowledge_id, /^k_[0-9a-f]{12}$/);
});

test("詞的正規化：全形半形、空白、英文大小寫視為同一個詞", async () => {
  assert.equal(
    await contract.buildKnowledgeId("Boxer  Rebellion"),
    await contract.buildKnowledgeId("ｂｏｘｅｒ rebellion")
  );
});

test("知識組保存三張小卡；卡片格式不對時當作沒有卡片", async () => {
  const capture = makeCapture(baguoParagraphs(), 19, 74, 84);
  capture.analysis = { source: "mvp_cards", cards: SAMPLE_CARDS };
  const { knowledge } = await contract.buildRecords(capture);

  assert.equal(knowledge.term, "中國賠銀四億五千萬兩");
  assert.deepEqual(Object.keys(knowledge.cards), contract.CARD_KEYS);
  assert.equal(knowledge.cards.oji.extra, "");
  assert.equal(contract.pickCards({ blue: SAMPLE_CARDS.blue }), null);
});

// ─────────────────────────────────────────────
// 完整正文（snapshot.blocks / full_text）
// ─────────────────────────────────────────────

test("快照保存完整正文：清單、標題等區塊依順序存下", async () => {
  const capture = makeCapture(["第一段的正文內容很長", "第二段的正文內容很長"], 1, 0, 3);
  capture.blocks = [
    { type: "heading", level: 2, text: "背景" },
    { type: "paragraph", text: "第一段的正文內容很長", paragraph_index: 0 },
    { type: "list_item", text: "清單項目", extra: "不保存" },
    { type: "paragraph", text: "第二段的正文內容很長", paragraph_index: 1 }
  ];
  const { snapshot } = await contract.buildRecords(capture);

  assert.deepEqual(snapshot.blocks.map((b) => b.type), ["heading", "paragraph", "list_item", "paragraph"]);
  assert.equal(snapshot.blocks[2].extra, undefined);
  assert.equal(snapshot.full_text, "背景\n\n第一段的正文內容很長\n\n清單項目\n\n第二段的正文內容很長");
});

test("沒有送 blocks 時，用段落與章節組出正文", async () => {
  const { snapshot } = await contract.buildRecords(makeCapture(["第一段的正文內容很長"], 0, 0, 3));
  assert.deepEqual(snapshot.blocks, [
    { type: "heading", level: 2, text: "過程" },
    { type: "paragraph", text: "第一段的正文內容很長", paragraph_index: 0 }
  ]);
});

test("blocks 格式不對時回傳 INVALID_CAPTURE", async () => {
  const capture = makeCapture(["第一段的正文內容很長"], 0, 0, 3);
  capture.blocks = [{ type: "paragraph" }];
  await expectContractError(contract.buildRecords(capture), contract.ERROR_CODES.INVALID_CAPTURE);
});
