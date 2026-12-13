/*
 * W1-03 收藏服務（在 background service worker 執行）
 *
 * 接收 content script 的訊息：
 *   SMART_HIGHLIGHT_SAVE            → 產生文章快照、知識組與收藏位置並寫入 IndexedDB
 *   SMART_HIGHLIGHT_OPEN_DASHBOARD  → 開啟 Dashboard 分頁（可帶白名單內的 hash，例如 #settings-consent-cloud_inference）
 *
 * 回應格式（與 MVP 的 { ok, data | error } 相同風格）：
 *   成功 { ok: true,  status: "created" | "duplicate", highlight, knowledge,
 *          knowledge_status: "created" | "linked", article_count }
 *   失敗 { ok: false, code: "INVALID_LOCATOR" | ..., error: "人看得懂的訊息" }
 */
(function (root) {
  "use strict";

  const contract = root.SmartHighlightContract;
  const storage = root.SmartHighlightStorage;
  const { MESSAGES, ERROR_CODES } = contract;

  const DASHBOARD_PATH = "src/dashboard/index.html";

  function toErrorResponse(error) {
    return {
      ok: false,
      code: error?.code || ERROR_CODES.STORAGE_ERROR,
      error: error?.message || String(error)
    };
  }

  /** W1-01 API 需要的格式：反白文字、所在段落與前後段。 */
  function toAnalyzePayload({ page, paragraphs, locator }) {
    const textAt = (index) => paragraphs[index]?.text || "";
    const index = locator.paragraph_index;

    return {
      selected_text: textAt(index).slice(locator.char_start, locator.char_end),
      context: { paragraph: textAt(index), before: textAt(index - 1), after: textAt(index + 1) },
      page: { title: page.title, url: page.url }
    };
  }

  /** 收藏時沒有三張小卡：存好之後才分析，分析完補上。失敗時保留空白，再收藏一次會重試。 */
  async function fillCardsLater(knowledgeId, capture) {
    try {
      const result = await root.SmartHighlightAnalyze(toAnalyzePayload(capture));
      const cards = contract.pickCards(result.data?.cards);
      if (cards) await storage.fillCards(knowledgeId, cards, "analyze_on_save");
    } catch (error) {
      console.warn("[Smart Highlight] 補三張小卡失敗：", error);
    }
  }

  async function handleSave(message) {
    const { snapshot, highlight, knowledge } = await contract.buildRecords(message.payload);
    const result = await storage.saveHighlight(snapshot, highlight, knowledge);

    if (!result.knowledge.cards) fillCardsLater(result.knowledge.knowledge_id, message.payload);   // 不等它
    return { ok: true, ...result };
  }

  /**
   * 開 Dashboard 分頁。message.hash 可選：內容腳本在網頁裡，不能自己開 chrome-extension:// 頁面
   * （dashboard 不在 web_accessible_resources，也不該放進去），所以由這裡開。
   * hash 只接受 consent 設定的兩個固定值，其他拒絕且不開分頁。
   */
  async function openDashboard(message) {
    let hash = "";
    if (message?.hash !== undefined) {
      hash = root.SmartHighlightConsent.allowedSettingsHash(message.hash);
      if (!hash) return { ok: false, code: "INVALID_SETTINGS_HASH", error: "不接受的設定位置。" };
    }
    await chrome.tabs.create({ url: chrome.runtime.getURL(DASHBOARD_PATH) + hash });
    return { ok: true };
  }

  const HANDLERS = {
    [MESSAGES.SAVE]: handleSave,
    [MESSAGES.OPEN_DASHBOARD]: openDashboard
  };

  // 只處理自己的訊息類型；其他類型（例如 MVP 的 ANALYZE）回傳 false 交給別的 listener。
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const handler = HANDLERS[message?.type];
    if (!handler) return false;

    handler(message).then(sendResponse, (error) => sendResponse(toErrorResponse(error)));
    return true; // 非同步回應
  });

  // 點工具列上的擴充功能圖示 → 開 Dashboard
  chrome.action.onClicked.addListener(() => openDashboard());
})(self);
