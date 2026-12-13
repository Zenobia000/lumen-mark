/*
 * W1-03 收藏入口（content script）
 *
 * 負責「從網頁擷取」：
 *   1. 依契約的段落規則切出整頁段落（給 RAG 對位置），並擷取完整正文（標題、清單、表格…）→ 存成快照
 *   2. 把使用者的反白換算成「第幾段 + 段內起訖位置」（UTF-16）
 *   3. 附上這次反白的三張小卡（知識組），送給 background 存檔（不在這裡開 IndexedDB）
 *
 * 給 W1-02 的介面（同一個擴充功能的 content script 共用 window）：
 *   window.SmartHighlightCollect.saveLastSelection()  收藏最後一次反白
 *   window.SmartHighlightCollect.save(range)          收藏指定的 Range
 *   window.SmartHighlightCollect.buildCapture(range)  只擷取、不存檔（除錯用）
 *
 * 收藏入口：
 *   A. 三卡上的「收藏」按鈕：透過 W1-02 的 setSaveHandler 接上，不需改 W1-02 程式
 *   B. 自帶的「☆ 收藏」按鈕：備用入口，不需要時把 SHOW_OWN_BUTTON 設為 false
 */
(function (root) {
  "use strict";

  if (root.SmartHighlightCollect) return;

  const contract = root.SmartHighlightContract;
  const { PARAGRAPH_RULE: RULE, CONTENT_RULE, BLOCK_TYPES, ERROR_CODES, MESSAGES, ContractError } = contract;

  const SHOW_OWN_BUTTON = true;
  const MVP_ROOT_ID = "smart-highlight-root";   // MVP content.js 建立的 shadow host

  // ═════════════════════════════════════════════
  // 第一部分：擷取（純 DOM，不碰 chrome API，可在測試頁直接呼叫）
  // ═════════════════════════════════════════════

  /** 依規則找文章主體，找不到就用整個 body。 */
  function findArticleRoot(doc) {
    for (const selector of RULE.rootSelectors) {
      const found = doc.querySelector(selector);
      if (found) return found;
    }
    return doc.body;
  }

  /** 標題文字（維基舊版標題內含「編輯」連結，優先取 .mw-headline）。 */
  function headingText(heading) {
    const label = heading.querySelector(".mw-headline") || heading;
    return label.textContent.trim();
  }

  /**
   * 去掉頭尾空白，並記下開頭去掉幾個字，之後換算位置時要扣掉。
   * 段落內部的空白不動，位置才不會偏移。
   */
  function trimWithOffset(raw) {
    const text = raw.trim();
    const leading = raw.length - raw.trimStart().length;
    return { text, leading };
  }

  /**
   * 依段落規則切出整頁段落。
   * 回傳 [{ element, text, leading, section }]，順序就是 paragraph_index。
   */
  function extractParagraphs(doc) {
    const articleRoot = findArticleRoot(doc);
    const selector = `${RULE.paragraphSelector}, ${RULE.headingSelector}`;
    const paragraphs = [];
    let section = "";

    for (const element of articleRoot.querySelectorAll(selector)) {
      if (element.matches(RULE.headingSelector)) {
        section = headingText(element);
        continue;
      }

      const { text, leading } = trimWithOffset(element.textContent);
      if (text.length < RULE.minLength) continue;

      paragraphs.push({ element, text, leading, section });
    }

    return paragraphs;
  }

  // ── 完整正文（CONTENT_RULE）────────────────────

  /** 區塊文字：去掉不是正文的部分（編輯連結等），空白合併成一格。 */
  function cleanText(element) {
    const clone = element.cloneNode(true);
    clone.querySelectorAll(CONTENT_RULE.skipSelector).forEach((node) => node.remove());
    return clone.textContent.replace(/\s+/g, " ").trim();
  }

  /** 表格：一列一行，儲存格用「 | 」隔開。 */
  function tableText(table) {
    return [...table.rows]
      .map((row) => [...row.cells].map(cleanText).join(" | "))
      .filter((line) => line.replace(/[|\s]/g, ""))
      .join("\n");
  }

  /**
   * 擷取完整正文，回傳 [{ type, text, level?, paragraph_index? }]，依原文順序。
   *   - 外層已經是區塊（例如 li 裡的 p、表格裡的清單）→ 不重複擷取
   *   - 但外層包住 RAG 段落時改拆開，讓 RAG 段落保持自己一塊（才對得上 paragraph_index）
   *   - RAG 段落的文字直接用段落規則切出的文字，兩邊完全一致
   */
  function extractBlocks(doc, paragraphs) {
    const articleRoot = findArticleRoot(doc);
    const paragraphIndex = new Map(paragraphs.map((p, index) => [p.element, index]));
    const status = new Map();   // element → "kept" | "covered" | "split"
    const blocks = [];

    const parentBlockOf = (element) => {
      const parent = element.parentElement?.closest(CONTENT_RULE.blockSelector);
      return parent && articleRoot.contains(parent) && parent !== articleRoot ? parent : null;
    };
    const wrapsParagraph = (element) => paragraphs.some((p) => p.element !== element && element.contains(p.element));

    for (const element of articleRoot.querySelectorAll(CONTENT_RULE.blockSelector)) {
      if (blocks.length >= CONTENT_RULE.maxBlocks) break;
      if (!paragraphIndex.has(element) && element.closest(CONTENT_RULE.skipSelector)) continue;   // RAG 段落一律保留

      const parentStatus = status.get(parentBlockOf(element));
      if (parentStatus === "kept" || parentStatus === "covered") {
        status.set(element, "covered");
        continue;
      }
      if (!paragraphIndex.has(element) && wrapsParagraph(element)) {
        status.set(element, "split");
        continue;
      }
      status.set(element, "kept");

      const index = paragraphIndex.get(element);
      const type = BLOCK_TYPES[element.tagName] || "paragraph";
      const text = index !== undefined
        ? paragraphs[index].text
        : type === "table" ? tableText(element) : cleanText(element);
      if (!text) continue;

      const block = { type, text };
      if (type === "heading") block.level = Number(element.tagName.slice(1));
      if (index !== undefined) block.paragraph_index = index;
      blocks.push(block);
    }

    return blocks;
  }

  /** 從 element 開頭到 (node, offset) 共有幾個 UTF-16 單位。 */
  function offsetInside(element, node, offset) {
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(element);
    range.setEnd(node, offset);
    return range.toString().length;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  /** 找包含這個節點的段落編號，找不到回傳 -1。 */
  function indexOfParagraphContaining(paragraphs, node) {
    return paragraphs.findIndex((p) => p.element.contains(node));
  }

  /**
   * 把 Range 換算成 { paragraph_index, char_start, char_end }。
   * 反白跨段時，以起點所在段落為準並截到段尾（起點不在段落內時改用終點段落）。
   */
  function locateRange(range, paragraphs) {
    let index = indexOfParagraphContaining(paragraphs, range.startContainer);
    if (index < 0) index = indexOfParagraphContaining(paragraphs, range.endContainer);

    if (index < 0) {
      throw new ContractError(
        ERROR_CODES.NOT_IN_PARAGRAPH,
        `反白位置不在可收藏的段落內（目前只收 <${RULE.paragraphSelector}> 且至少 ${RULE.minLength} 字）`
      );
    }

    const { element, text, leading } = paragraphs[index];
    const toTextIndex = (node, offset) => clamp(offsetInside(element, node, offset) - leading, 0, text.length);

    let start = element.contains(range.startContainer)
      ? toTextIndex(range.startContainer, range.startOffset)
      : 0;
    let end = element.contains(range.endContainer)
      ? toTextIndex(range.endContainer, range.endOffset)
      : text.length;

    // 反白頭尾的空白不算
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;

    if (start >= end) {
      throw new ContractError(ERROR_CODES.EMPTY_SELECTION, "反白內容是空的");
    }

    return { paragraph_index: index, char_start: start, char_end: end };
  }

  /** 維基修訂號：從「固定連結」或網址取得，沒有就回傳空字串。 */
  function readWikiOldid(doc) {
    const permalink = doc.querySelector("#t-permalink a")?.getAttribute("href") || "";
    const fromPermalink = permalink.match(/[?&]oldid=(\d+)/);
    const fromUrl = doc.location?.search.match(/[?&]oldid=(\d+)/);
    return (fromPermalink || fromUrl)?.[1] || "";
  }

  /**
   * 擷取：Range → 送給 background 的資料（SMART_HIGHLIGHT_SAVE 的 payload）。
   * 雜湊與 ID 由 background 產生（http 頁面沒有 crypto.subtle）。
   */
  function buildCapture(range, doc = document) {
    const paragraphs = extractParagraphs(doc);
    const locator = locateRange(range, paragraphs);
    const oldid = readWikiOldid(doc);
    const url = doc.location.href;

    return {
      capture_method: "dom_selection",
      page: {
        url,
        title: doc.title,
        oldid,
        permalink: oldid ? `${url.split(/[?#]/)[0]}?oldid=${oldid}` : url
      },
      paragraphs: paragraphs.map(({ text, section }) => ({ text, section })),
      blocks: extractBlocks(doc, paragraphs),
      locator,
      selected_text: paragraphs[locator.paragraph_index].text.slice(locator.char_start, locator.char_end)
    };
  }

  // ═════════════════════════════════════════════
  // 第二部分：送出（需要 chrome.runtime）
  // ═════════════════════════════════════════════

  function hasExtensionRuntime() {
    return typeof chrome !== "undefined" && Boolean(chrome.runtime?.id);
  }

  /** chrome.runtime.sendMessage 包成 Promise，錯誤統一成 { ok:false, code, error }。 */
  function sendMessage(message) {
    return new Promise((resolve) => {
      if (!hasExtensionRuntime()) {
        resolve({ ok: false, code: ERROR_CODES.EXTENSION_ERROR, error: "擴充功能已重新載入，請重新整理此頁" });
        return;
      }

      chrome.runtime.sendMessage(message, (response) => {
        const lastError = chrome.runtime.lastError;
        resolve(lastError
          ? { ok: false, code: ERROR_CODES.EXTENSION_ERROR, error: lastError.message }
          : response);
      });
    });
  }

  // ── 知識組（三張小卡）────────────────────────

  let lastRange = null;
  let lastAnalysis = null;   // { range, data }：三卡目前顯示的分析結果，和它分析的是哪段反白

  /** 兩個 Range 是否框住同一段文字（每次 mouseup 都會 clone 出新物件，不能用 ===）。 */
  function isSameRange(a, b) {
    if (!a || !b) return false;
    try {
      return a.compareBoundaryPoints(Range.START_TO_START, b) === 0
        && a.compareBoundaryPoints(Range.END_TO_END, b) === 0;
    } catch {
      return false;   // 不同文件
    }
  }

  /** 三卡正顯示這段反白的分析 → 一起存；沒有就回傳 null，由 background 收藏後再補。 */
  function shownAnalysis(range) {
    return lastAnalysis?.data && isSameRange(lastAnalysis.range, range)
      ? { source: "mvp_cards", cards: lastAnalysis.data.cards }
      : null;
  }

  /** 收藏指定 Range。永遠 resolve，不 throw，呼叫端只要看 ok。 */
  async function save(range) {
    if (!range) {
      return { ok: false, code: ERROR_CODES.EMPTY_SELECTION, error: "沒有反白內容" };
    }

    try {
      const capture = buildCapture(range);
      capture.analysis = shownAnalysis(range);
      return await sendMessage({ type: MESSAGES.SAVE, payload: capture });
    } catch (error) {
      return { ok: false, code: error.code || ERROR_CODES.INVALID_CAPTURE, error: error.message };
    }
  }

  function rememberSelection() {
    const selection = root.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return false;
    if (!selection.toString().trim()) return false;

    lastRange = selection.getRangeAt(0).cloneRange();
    return true;
  }

  function saveLastSelection() {
    return save(lastRange);
  }

  function openDashboard() {
    return sendMessage({ type: MESSAGES.OPEN_DASHBOARD });
  }

  // ═════════════════════════════════════════════
  // 第三部分：收藏入口與提示
  //   A. 三卡上的「收藏」按鈕（W1-02 的 setSaveHandler）
  //   B. 自帶的「☆ 收藏」按鈕（不開三卡也能收藏，SHOW_OWN_BUTTON 可關）
  // ═════════════════════════════════════════════

  /** 依 background 回應組出提示文字。 */
  function describeResult(result) {
    if (result.status === "duplicate") return "這個位置已經收藏過，沒有重複新增";

    if (!result.knowledge?.cards) return "✓ 已收藏，三張小卡稍後補上";

    const term = result.knowledge?.term || result.highlight?.selected_text || "";
    if (result.knowledge_status === "linked" && result.article_count > 1) {
      return `✓ 已收藏。「${term}」的知識組已存在，已連到這篇文章（共 ${result.article_count} 篇）`;
    }
    if (result.knowledge_status === "linked") {
      return `✓ 已收藏。「${term}」的知識組這篇已經存過，只新增位置`;
    }
    return "✓ 已收藏（新知識組）";
  }

  const BUTTON_STYLE = `
    position: fixed; display: none; z-index: 2147483647; pointer-events: auto;
    border: 0; border-radius: 999px; padding: 8px 14px;
    background: #f4b63f; color: #2b2100; font: 600 13px system-ui, sans-serif;
    cursor: pointer; box-shadow: 0 4px 16px #0003;
  `;

  const TOAST_STYLE = `
    position: fixed; right: 20px; bottom: 20px; display: none; z-index: 2147483647;
    pointer-events: auto; max-width: 360px; padding: 12px 16px; border-radius: 10px;
    background: #1f2937; color: #fff; font: 14px/1.5 system-ui, sans-serif;
    box-shadow: 0 6px 24px #0004;
  `;

  /** 掛在 MVP 的 shadow root 底下，不污染網頁樣式；MVP 不在時自己建一個。 */
  function getUiRoot() {
    const mvpHost = document.getElementById(MVP_ROOT_ID);
    if (mvpHost?.shadowRoot) return mvpHost.shadowRoot;

    const host = document.createElement("div");
    host.id = "smart-highlight-collect-root";
    host.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647";
    document.documentElement.appendChild(host);
    return host.attachShadow({ mode: "open" });
  }

  function createElement(tag, style, text, role) {
    const element = document.createElement(tag);
    element.style.cssText = style;
    if (text) element.textContent = text;
    if (role) element.dataset.role = role;
    return element;
  }

  /** 建立右下角提示，回傳 show(message, withDashboardLink)。 */
  function createToast(uiRoot) {
    const toast = createElement("div", TOAST_STYLE, "", "w103-toast");
    let timer = 0;
    uiRoot.append(toast);

    return function show(message, withDashboardLink) {
      toast.replaceChildren(document.createTextNode(message));

      if (withDashboardLink) {
        const link = createElement("a", "color:#fcd34d;margin-left:8px;cursor:pointer", "開啟 Dashboard");
        link.addEventListener("click", openDashboard);
        toast.append(link);
      }

      toast.style.display = "block";
      clearTimeout(timer);
      timer = setTimeout(() => { toast.style.display = "none"; }, 4000);
    };
  }

  /** 收藏並把結果顯示在提示上。所有入口共用。 */
  async function saveAndNotify(range, showToast) {
    const result = await save(range);

    if (result?.ok) {
      showToast(describeResult(result), true);
    } else {
      showToast(`收藏失敗：${result?.error || "未知錯誤"}`, false);
    }
    return result;
  }

  /**
   * 入口 A：接上 W1-02 三卡的「收藏」按鈕（mascots.setSaveHandler）。
   * W1-02 會等回傳結果，ok 為 true 才顯示「已收藏」。
   * 包住 show / update 是為了記下「卡片在分析哪段反白」：
   * 分析完又反白別處時，按卡片的收藏仍然存卡片上那一段。
   */
  function connectCards(showToast) {
    const mascots = root.__smartHighlightMascots;
    if (!mascots?.setSaveHandler) return;

    const { show, update, blocked } = mascots;
    let analyzingRange = null;

    mascots.show = (rect) => {
      analyzingRange = lastRange;
      lastAnalysis = null;
      show(rect);
    };
    mascots.update = (data) => {
      lastAnalysis = { range: analyzingRange, data };
      update(data);
    };
    // 403 blocked：三卡沒有產生，但收藏仍可按（B-2）；沒有 data，由 background 收藏後再補
    mascots.blocked = (info) => {
      lastAnalysis = { range: analyzingRange, data: null };
      blocked(info);
    };
    mascots.setSaveHandler(() => saveAndNotify(lastAnalysis?.range, showToast));
  }

  /** 入口 B：反白後出現在「✦ Smart Highlight」正下方的「☆ 收藏」按鈕。 */
  function mountOwnButton(uiRoot, showToast) {
    const button = createElement("button", BUTTON_STYLE, "☆ 收藏", "w103-save");
    button.type = "button";
    uiRoot.append(button);

    const hide = () => { button.style.display = "none"; };

    function place() {
      const rect = lastRange.getBoundingClientRect();
      button.style.left = `${clamp(rect.right + 8, 8, innerWidth - 175)}px`;
      button.style.top = `${clamp(rect.bottom + 52, 8, innerHeight - 40)}px`;
      button.style.display = "block";
    }

    document.addEventListener("mousedown", (event) => {
      if (!event.composedPath().includes(button)) hide();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") hide();
    });

    button.addEventListener("click", async () => {
      button.disabled = true;
      await saveAndNotify(lastRange, showToast);
      button.disabled = false;
      hide();
    });

    return place;
  }

  function mountUi() {
    const uiRoot = getUiRoot();
    const showToast = createToast(uiRoot);

    connectCards(showToast);
    const placeOwnButton = SHOW_OWN_BUTTON ? mountOwnButton(uiRoot, showToast) : null;

    // 每次有新反白就記下 Range（按收藏時選取可能已被清掉，所以先存起來）
    document.addEventListener("mouseup", () => {
      if (rememberSelection()) placeOwnButton?.();
    });
  }

  // ═════════════════════════════════════════════
  // 對外介面與啟動
  // ═════════════════════════════════════════════

  root.SmartHighlightCollect = Object.freeze({
    extractParagraphs,
    extractBlocks,
    locateRange,
    buildCapture,
    save,
    saveLastSelection,
    openDashboard
  });

  if (hasExtensionRuntime() && root === root.top) {
    mountUi();
  }
})(window);
