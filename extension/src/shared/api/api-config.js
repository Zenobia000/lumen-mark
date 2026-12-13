/*
 * W1-01 三卡 API 的位址設定（background 與 Dashboard 共用）。
 *
 * 每台電腦各自設定一次，存在 chrome.storage.local；沒設定時用本機。
 * 埠固定 5001：manifest 的 host_permissions 只開放 http://*:5001/*。
 */
(function (root) {
  "use strict";

  const PORT = "5001";
  const DEFAULT_BASE_URL = `http://127.0.0.1:${PORT}`;
  const STORAGE_KEY = "apiBaseUrl";

  /** 「192.168.21.177」「http://192.168.21.177:5001/analyze」都轉成 http://192.168.21.177:5001。 */
  function normalizeBaseUrl(input) {
    const text = String(input ?? "").trim();
    if (!text) return DEFAULT_BASE_URL;

    let url;
    try {
      url = new URL(text.includes("://") ? text : `http://${text}`);
    } catch {
      throw new Error("位址格式不對，範例：192.168.21.177");
    }

    if (url.protocol !== "http:" || (url.port && url.port !== PORT)) {
      throw new Error(`只支援 http 和 ${PORT} 埠，範例：192.168.21.177`);
    }
    return `http://${url.hostname}:${PORT}`;
  }

  async function getBaseUrl() {
    const saved = await root.chrome.storage.local.get(STORAGE_KEY);
    return saved[STORAGE_KEY] || DEFAULT_BASE_URL;
  }

  /** 存下位址，回傳整理後的結果；格式不對時 throw。 */
  async function setBaseUrl(input) {
    const baseUrl = normalizeBaseUrl(input);
    await root.chrome.storage.local.set({ [STORAGE_KEY]: baseUrl });
    return baseUrl;
  }

  const api = Object.freeze({ DEFAULT_BASE_URL, normalizeBaseUrl, getBaseUrl, setBaseUrl });

  root.SmartHighlightApiConfig = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : self);
