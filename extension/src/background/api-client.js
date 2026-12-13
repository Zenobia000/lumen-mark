/*
 * 三卡分析：把反白內容送到 W1-01 API 的 POST /analyze。
 * 改自 W1-02 的 background.js，回應格式相同；差別是 API 位址改讀設定（shared/api/api-config.js）。
 */
(function (root) {
  "use strict";

  const KEEP_ALIVE_MS = 20 * 1000;

  /** AI 分析最久要兩分鐘；定時呼叫 chrome API，避免 Chrome 在等待時關掉 service worker。 */
  async function keepAliveDuring(promise) {
    const timer = setInterval(() => chrome.runtime.getPlatformInfo(), KEEP_ALIVE_MS);
    try {
      return await promise;
    } finally {
      clearInterval(timer);
    }
  }

  async function analyze(payload) {
    const baseUrl = await root.SmartHighlightApiConfig.getBaseUrl();

    let response;
    try {
      response = await fetch(`${baseUrl}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(await root.SmartHighlightConsent.withConsent(payload))
      });
    } catch (error) {
      return {
        ok: false,
        code: "SERVICE_UNAVAILABLE",
        error: `連不到分析服務 ${baseUrl}，請確認 API 已啟動，或到 Dashboard 的「API 設定」修改位址。`,
        detail: error.message
      };
    }

    try {
      const data = await response.json();
      if (response.ok) return { ok: true, data };
      if (response.status === 403 && data.code === "NOT_AUTHORIZED") {
        console.warn("NOT_AUTHORIZED", data.reason, data.purpose, data.error); // 後端字串只給除錯，畫面用文案表
        const denied = root.SmartHighlightConsent.describeNotAuthorized(data);
        return { ok: false, code: "NOT_AUTHORIZED", error: `${denied.title}：${denied.message}`, ...denied };
      }
      return { ok: false, code: "API_ERROR", error: data.error || "API 回傳錯誤" };
    } catch (error) {
      return { ok: false, code: "RESPONSE_ERROR", error: "分析服務回應異常。", detail: error.message };
    }
  }

  /** 收藏服務補卡片時也用這個（collection_service.js）。 */
  root.SmartHighlightAnalyze = (payload) => keepAliveDuring(analyze(payload));

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "SMART_HIGHLIGHT_ANALYZE") return false;

    root.SmartHighlightAnalyze(message.payload).then(sendResponse);
    return true; // 非同步回應
  });
})(self);
