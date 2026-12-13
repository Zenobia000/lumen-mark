/*
 * W1-03 資料契約（data_contract_W1-03.md 的程式版本）
 *
 * 這個檔案是「欄位怎麼產生、怎麼核對」的唯一來源，以下四處共用：
 *   - content script（collect.js）：讀取段落規則 PARAGRAPH_RULE
 *   - background（collection_service.js）：產生快照、收藏紀錄與知識組
 *   - Dashboard：核對收藏位置
 *   - Node 測試：tests/contract.test.js
 *
 * 規則有變動時只改這裡。
 */
(function (root) {
  "use strict";

  // ─────────────────────────────────────────────
  // 常數
  // ─────────────────────────────────────────────

  const SCHEMA_VERSION = 3;   // 2：知識組（knowledge）與 highlight.knowledge_id；3：快照存完整正文（blocks、full_text）

  /** 擴充功能內部的訊息類型（W1-02 呼叫收藏時用這個）。 */
  const MESSAGES = Object.freeze({
    SAVE: "SMART_HIGHLIGHT_SAVE",
    ANALYZE: "SMART_HIGHLIGHT_ANALYZE",          // W1-01 的三卡分析
    OPEN_DASHBOARD: "SMART_HIGHLIGHT_OPEN_DASHBOARD"
  });

  /** 錯誤代碼：讓呼叫端能分辨錯誤種類，而不是只拿到一段文字。 */
  const ERROR_CODES = Object.freeze({
    INVALID_CAPTURE: "INVALID_CAPTURE",
    INVALID_LOCATOR: "INVALID_LOCATOR",
    NOT_IN_PARAGRAPH: "NOT_IN_PARAGRAPH",
    EMPTY_SELECTION: "EMPTY_SELECTION",
    STORAGE_ERROR: "STORAGE_ERROR",
    EXTENSION_ERROR: "EXTENSION_ERROR"
  });

  /**
   * 段落規則：必須與 W1-07（RAG）切段方式一致，paragraph_index 才對得上。
   * 目前依契約第 6 節第 7 項的 RAG 現況：只取 <p>，少於 10 字丟掉。
   * （待與宇翔定案；改這裡即可，collect.js 不用動。）
   */
  const PARAGRAPH_RULE = Object.freeze({
    rootSelectors: [
      "#mw-content-text .mw-parser-output",
      "article",
      "main",
      "[role='main']"
    ],
    paragraphSelector: "p",
    headingSelector: "h2, h3",
    minLength: 10
  });

  /**
   * 完整正文規則：收藏時把整篇正文依順序存進快照的 blocks（標題、段落、清單、引言、表格…）。
   * 與 PARAGRAPH_RULE 不同：PARAGRAPH_RULE 只取 <p>，給 RAG 對位置；這裡是「原文備份」，越完整越好。
   *   blockSelector：算一個區塊的元素（外層已經是區塊時，裡面的不重複算）
   *   skipSelector ：不是正文的部分（目錄、導覽框、編輯連結、腳本…）
   */
  const CONTENT_RULE = Object.freeze({
    blockSelector: "h1, h2, h3, h4, h5, h6, p, li, blockquote, pre, table, figcaption, dt, dd",
    skipSelector: [
      "script", "style", "noscript", "template", "nav",
      ".mw-editsection", ".navbox", ".metadata", ".noprint", ".mw-jump-link", "[aria-hidden='true']"
    ].join(", "),
    maxBlocks: 5000
  });

  /** 區塊類型：依 HTML 標籤決定。 */
  const BLOCK_TYPES = Object.freeze({
    H1: "heading", H2: "heading", H3: "heading", H4: "heading", H5: "heading", H6: "heading",
    P: "paragraph",
    LI: "list_item",
    BLOCKQUOTE: "quote",
    PRE: "code",
    TABLE: "table",
    FIGCAPTION: "caption",
    DT: "term",
    DD: "definition"
  });

  /** 一組知識組＝三張小卡，順序與 MVP 的 data.cards 相同。 */
  const CARD_KEYS = Object.freeze(["blue", "pupu", "oji"]);

  const CONTEXT_CHARS = 30;   // 反白前後語境各取幾個字（UTF-16 單位）
  const ID_HASH_LENGTH = 12;  // 雜湊取前幾碼

  /** 網址正規化時要去掉的參數：追蹤參數，以及維基的版本參數。 */
  const DROPPED_URL_PARAMS = /^(utm_\w+|fbclid|gclid|mc_cid|mc_eid|oldid)$/i;

  // ─────────────────────────────────────────────
  // 錯誤型別
  // ─────────────────────────────────────────────

  class ContractError extends Error {
    constructor(code, message) {
      super(message);
      this.name = "ContractError";
      this.code = code;
    }
  }

  function fail(code, message) {
    throw new ContractError(code, message);
  }

  // ─────────────────────────────────────────────
  // 小工具
  // ─────────────────────────────────────────────

  function isNonNegativeInteger(value) {
    return Number.isInteger(value) && value >= 0;
  }

  /** 雜湊：SHA-256 轉十六進位字串。 */
  async function sha256Hex(text) {
    const bytes = new TextEncoder().encode(text);
    const digest = await root.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  }

  async function shortHash(text) {
    return (await sha256Hex(text)).slice(0, ID_HASH_LENGTH);
  }

  /** 產生帶時區的 ISO 時間，例如 2026-12-01T10:30:00+08:00。 */
  function toLocalIso(date = new Date()) {
    const pad = (n) => String(Math.abs(n)).padStart(2, "0");
    const offset = -date.getTimezoneOffset();
    const sign = offset >= 0 ? "+" : "-";

    return (
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
      `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
      `${sign}${pad(Math.trunc(offset / 60))}:${pad(offset % 60)}`
    );
  }

  /**
   * 切位置時避開 UTF-16 代理對中間（emoji、罕用字占 2 個單位）。
   * direction = -1 往前退，+1 往後移。
   */
  function avoidSurrogateSplit(text, index, direction) {
    const code = text.charCodeAt(index);
    const isLowSurrogate = code >= 0xdc00 && code <= 0xdfff;
    return isLowSurrogate ? index + (direction < 0 ? -1 : 1) : index;
  }

  // ─────────────────────────────────────────────
  // 識別欄位（契約第 1 節）
  // ─────────────────────────────────────────────

  /** 去掉 #...、追蹤參數與版本參數，參數排序後輸出。 */
  function normalizeUrl(url) {
    const parsed = new URL(url);
    parsed.hash = "";

    for (const key of [...parsed.searchParams.keys()]) {
      if (DROPPED_URL_PARAMS.test(key)) parsed.searchParams.delete(key);
    }

    parsed.searchParams.sort();
    return parsed.toString();
  }

  /** source_id：同一個網址永遠得到同一個值。 */
  async function buildSourceId(url) {
    return shortHash(normalizeUrl(url));
  }

  /** 版本：維基有修訂號就用 oldid，否則用正文內容雜湊。 */
  async function buildVersion(page, paragraphTexts) {
    if (page.oldid) return `oldid=${page.oldid}`;
    return `c=${await shortHash(paragraphTexts.join("\n"))}`;
  }

  function buildSnapshotId(sourceId, version) {
    return `${sourceId}@${version}`;
  }

  /** highlight_id：同一位置一定算出同一個值，拿來當 IndexedDB 主鍵去重。 */
  function buildHighlightId(snapshotId, paragraphIndex, charStart, charEnd) {
    return `${snapshotId}#${paragraphIndex}:${charStart}-${charEnd}`;
  }

  /**
   * 知識組的「詞」正規化：全形半形統一、空白合併、英文不分大小寫。
   * 不同文章反白同一個詞 → 同一個 knowledge_id → 共用同一組知識組。
   */
  function normalizeTerm(text) {
    return String(text ?? "").normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
  }

  /** knowledge_id：同一個詞永遠得到同一個值，拿來當知識組主鍵去重。 */
  async function buildKnowledgeId(term) {
    return `k_${await shortHash(normalizeTerm(term))}`;
  }

  /** 反白前後各取 CONTEXT_CHARS 個字當語境。 */
  function sliceContext(text, charStart, charEnd, size = CONTEXT_CHARS) {
    const from = avoidSurrogateSplit(text, Math.max(0, charStart - size), +1);
    const to = avoidSurrogateSplit(text, Math.min(text.length, charEnd + size), -1);

    return {
      before: text.slice(from, charStart),
      after: text.slice(charEnd, to)
    };
  }

  // ─────────────────────────────────────────────
  // 驗證與建立紀錄
  // ─────────────────────────────────────────────

  /** 檢查 content script 送來的擷取資料是否完整。 */
  function validateCapture(capture) {
    if (!capture || typeof capture !== "object") {
      fail(ERROR_CODES.INVALID_CAPTURE, "缺少擷取資料");
    }

    const { page, paragraphs, locator } = capture;

    if (!page || typeof page.url !== "string" || !page.url) {
      fail(ERROR_CODES.INVALID_CAPTURE, "缺少來源網址 page.url");
    }
    if (!Array.isArray(paragraphs) || paragraphs.length === 0) {
      fail(ERROR_CODES.INVALID_CAPTURE, "缺少段落清單 paragraphs");
    }
    if (paragraphs.some((p) => typeof p?.text !== "string")) {
      fail(ERROR_CODES.INVALID_CAPTURE, "段落 text 必須是字串");
    }
    if (capture.blocks !== undefined
      && (!Array.isArray(capture.blocks) || capture.blocks.some((b) => typeof b?.type !== "string" || typeof b?.text !== "string"))) {
      fail(ERROR_CODES.INVALID_CAPTURE, "正文區塊 blocks 格式不對（每塊要有 type 與 text）");
    }
    if (!locator) {
      fail(ERROR_CODES.INVALID_LOCATOR, "缺少位置資訊 locator");
    }

    const { paragraph_index: index, char_start: start, char_end: end } = locator;
    const text = paragraphs[index]?.text;

    if (!isNonNegativeInteger(index) || text === undefined) {
      fail(ERROR_CODES.INVALID_LOCATOR, `段落編號 ${index} 不存在`);
    }
    if (!isNonNegativeInteger(start) || !isNonNegativeInteger(end) || start >= end || end > text.length) {
      fail(ERROR_CODES.INVALID_LOCATOR, `段內位置 ${start}-${end} 不合法（段落長度 ${text.length}）`);
    }
  }

  /** 只留區塊需要的欄位；paragraph_index 表示這塊就是 RAG 的第幾段。 */
  function pickBlock(block) {
    const picked = { type: block.type, text: block.text };
    if (isNonNegativeInteger(block.level)) picked.level = block.level;
    if (isNonNegativeInteger(block.paragraph_index)) picked.paragraph_index = block.paragraph_index;
    return picked;
  }

  /** 沒有送 blocks 時（例如其他組直接送訊息），用段落與章節標題組出最基本的正文。 */
  function blocksFromParagraphs(paragraphs) {
    const blocks = [];
    let section = "";

    paragraphs.forEach((paragraph, index) => {
      if (paragraph.section && paragraph.section !== section) {
        section = paragraph.section;
        blocks.push({ type: "heading", level: 2, text: section });
      }
      blocks.push({ type: "paragraph", text: paragraph.text, paragraph_index: index });
    });

    return blocks;
  }

  /** 完整正文：blocks（有順序、有類型）＋ full_text（純文字，區塊之間空一行）。 */
  function buildContent(capture) {
    const blocks = (capture.blocks?.length ? capture.blocks : blocksFromParagraphs(capture.paragraphs))
      .slice(0, CONTENT_RULE.maxBlocks)
      .map(pickBlock);

    return { blocks, full_text: blocks.map((b) => b.text).join("\n\n") };
  }

  /** 建立快照紀錄（契約第 2 節，另加完整正文）。 */
  function buildSnapshot(capture, sourceId, snapshotId, capturedAt) {
    const content = buildContent(capture);

    return {
      schema_version: SCHEMA_VERSION,
      source_id: sourceId,
      snapshot_id: snapshotId,
      title: capture.page.title || "",
      url: capture.page.url,
      permalink: capture.page.permalink || capture.page.url,
      captured_at: capturedAt,
      paragraphs: capture.paragraphs.map((paragraph, index) => ({
        source_id: sourceId,
        snapshot_id: snapshotId,
        paragraph_index: index,
        section: paragraph.section || "",
        text: paragraph.text
      })),
      blocks: content.blocks,
      full_text: content.full_text
    };
  }

  /** 三張小卡只留 title / body / extra 三個字串；格式不對就當作沒有卡片。 */
  function pickCards(cards) {
    if (!cards || typeof cards !== "object") return null;

    const picked = {};
    for (const key of CARD_KEYS) {
      const card = cards[key];
      if (!card || typeof card.title !== "string" || typeof card.body !== "string") return null;
      picked[key] = { title: card.title, body: card.body, extra: String(card.extra ?? "") };
    }
    return picked;
  }

  /**
   * 建立知識組紀錄：一個詞一組（三張小卡），可被多篇文章共用。
   * 文章與知識組的對應由 highlight（source_id + knowledge_id）記錄，雙向都查得到。
   */
  function buildKnowledge(capture, knowledgeId, term, createdAt) {
    return {
      schema_version: SCHEMA_VERSION,
      knowledge_id: knowledgeId,
      term,
      cards: pickCards(capture.analysis?.cards),
      analysis_source: capture.analysis?.source || "",
      created_at: createdAt
    };
  }

  /** 建立收藏紀錄（契約第 3 節）。 */
  function buildHighlight(capture, snapshot, createdAt) {
    const { paragraph_index: index, char_start: start, char_end: end } = capture.locator;
    const text = snapshot.paragraphs[index].text;
    const context = sliceContext(text, start, end);

    return {
      schema_version: SCHEMA_VERSION,
      highlight_id: buildHighlightId(snapshot.snapshot_id, index, start, end),
      selected_text: text.slice(start, end),
      context_before: context.before,
      context_after: context.after,
      source_id: snapshot.source_id,
      snapshot_id: snapshot.snapshot_id,
      paragraph_index: index,
      char_start: start,
      char_end: end,
      section: snapshot.paragraphs[index].section,
      title: snapshot.title,
      url: snapshot.url,
      capture_method: capture.capture_method || "dom_selection",
      created_at: createdAt
    };
  }

  /**
   * 主流程：擷取資料 → { snapshot, highlight, knowledge }。
   * background 收到 SMART_HIGHLIGHT_SAVE 時呼叫。
   */
  async function buildRecords(capture, now = new Date()) {
    validateCapture(capture);

    const texts = capture.paragraphs.map((p) => p.text);
    const sourceId = await buildSourceId(capture.page.url);
    const snapshotId = buildSnapshotId(sourceId, await buildVersion(capture.page, texts));
    const timestamp = toLocalIso(now);

    const snapshot = buildSnapshot(capture, sourceId, snapshotId, timestamp);
    const highlight = buildHighlight(capture, snapshot, timestamp);

    const term = highlight.selected_text;
    highlight.knowledge_id = await buildKnowledgeId(term);
    const knowledge = buildKnowledge(capture, highlight.knowledge_id, term, timestamp);

    return { snapshot, highlight, knowledge };
  }

  /**
   * 核對規則（契約第 3 節）：
   *   快照[snapshot_id].paragraphs[paragraph_index].text[char_start:char_end] == selected_text
   * 回傳 { ok, reason }。
   */
  function verifyHighlight(snapshot, highlight) {
    if (!snapshot) {
      return { ok: false, reason: "找不到對應快照" };
    }
    if (snapshot.snapshot_id !== highlight.snapshot_id) {
      return { ok: false, reason: "snapshot_id 不一致" };
    }

    const paragraph = snapshot.paragraphs[highlight.paragraph_index];
    if (!paragraph) {
      return { ok: false, reason: `快照沒有第 ${highlight.paragraph_index} 段` };
    }

    const actual = paragraph.text.slice(highlight.char_start, highlight.char_end);
    if (actual !== highlight.selected_text) {
      return { ok: false, reason: `位置文字不符：「${actual}」` };
    }

    return { ok: true, reason: "位置與快照一致" };
  }

  // ─────────────────────────────────────────────
  // 對外介面
  // ─────────────────────────────────────────────

  const api = Object.freeze({
    SCHEMA_VERSION,
    MESSAGES,
    ERROR_CODES,
    PARAGRAPH_RULE,
    CONTENT_RULE,
    BLOCK_TYPES,
    CONTEXT_CHARS,
    CARD_KEYS,
    ContractError,
    toLocalIso,
    normalizeUrl,
    buildSourceId,
    buildVersion,
    buildSnapshotId,
    buildHighlightId,
    normalizeTerm,
    buildKnowledgeId,
    pickCards,
    sliceContext,
    validateCapture,
    buildRecords,
    verifyHighlight
  });

  root.SmartHighlightContract = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : self);
