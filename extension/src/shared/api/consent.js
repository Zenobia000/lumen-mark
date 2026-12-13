/*
 * 雲端外送同意（S3；docs/06 §1.2）。
 *
 * 真相源是這台電腦的 chrome.storage.local；每次呼叫 POST /analyze、POST /ask 都帶上
 * consent: { cloud_inference, cloud_embedding }。後端是 extra="forbid"，多一個欄位就 400，
 * 所以送出前一律經過 toRequest() 只取這兩個布林值。預設兩者都關。
 */
(function (root) {
  "use strict";

  const STORAGE_KEY = "consent";
  const PURPOSES = Object.freeze(["cloud_inference", "cloud_embedding"]);
  const SETTINGS_HASH = "#settings";

  /** 任何輸入都整理成 { cloud_inference: bool, cloud_embedding: bool }；只有 === true 才算同意。 */
  function normalize(input) {
    const source = input && typeof input === "object" ? input : {};
    return Object.freeze({
      cloud_inference: source.cloud_inference === true,
      cloud_embedding: source.cloud_embedding === true
    });
  }

  const DEFAULTS = normalize(null);

  /** 送給後端的 consent 物件：只有契約規定的兩個欄位。 */
  function toRequest(consent) {
    const { cloud_inference, cloud_embedding } = normalize(consent);
    return { cloud_inference, cloud_embedding };
  }

  /** 沒有擴充功能環境（例如本機伺服器開 Dashboard）時回傳預設值（全關）。 */
  async function get() {
    const storage = root.chrome?.storage?.local;
    if (!storage) return DEFAULTS;
    const saved = await storage.get(STORAGE_KEY);
    return normalize(saved[STORAGE_KEY]);
  }

  /** 只改傳入的欄位，回傳整理後的完整結果。 */
  async function set(partial) {
    const next = normalize({ ...(await get()), ...(partial || {}) });
    await root.chrome.storage.local.set({ [STORAGE_KEY]: next });
    return next;
  }

  /** 加上 consent 的請求 body；不改動傳入物件。 */
  async function withConsent(payload) {
    return { ...payload, consent: toRequest(await get()) };
  }

  const i18n = root.SmartHighlightI18n || require("../i18n/zh-Hant.js");
  const t = i18n.t;

  /** consent.name.<purpose> 的文字，例如「雲端生成」。 */
  function purposeName(purpose) {
    return PURPOSES.includes(purpose) ? t(`consent.name.${purpose}`) : "";
  }

  /** 設定視窗的 hash：#settings-consent-<purpose>（內容腳本的「前往設定開啟」開新分頁用）。 */
  function settingsHash(purpose) {
    return PURPOSES.includes(purpose) ? `${SETTINGS_HASH}-consent-${purpose}` : SETTINGS_HASH;
  }

  /**
   * 白名單：只接受 #settings-consent-cloud_inference／#settings-consent-cloud_embedding 兩個完全相同的字串，
   * 其他一律回傳 null（background 收到內容腳本的 hash 時用；不用 startsWith，避免夾帶字元）。
   */
  function allowedSettingsHash(hash) {
    return typeof hash === "string" && PURPOSES.some((p) => hash === settingsHash(p)) ? hash : null;
  }

  /** 解析 hash：回傳 { open: bool, purpose: "cloud_inference" | "cloud_embedding" | null }。 */
  function parseSettingsHash(hash) {
    if (hash === SETTINGS_HASH) return { open: true, purpose: null };
    const purpose = PURPOSES.find((p) => hash === settingsHash(p));
    return purpose ? { open: true, purpose } : { open: false, purpose: null };
  }

  /**
   * 403 NOT_AUTHORIZED → blocked 狀態（不是 error：不可重試、不用紅色樣式、不顯示後端 error 字串）。
   *   BACKEND_CLOUD_DISABLED：沒有動作
   *   CONSENT_REQUIRED     ：依 purpose 選內文，附「前往設定開啟」（settings_hash 指向對應開關）
   * 後端的 error 字串只寫進 console（由呼叫端處理）。
   */
  function describeNotAuthorized(body) {
    const reason = body?.reason;
    if (reason === "CONSENT_REQUIRED") {
      const purpose = PURPOSES.includes(body?.purpose) ? body.purpose : null;
      const bodyKey = purpose === "cloud_embedding" ? "blocked.consent.embedding.body" : "blocked.consent.inference.body";
      return {
        state: "blocked", reason, purpose, retryable: false,
        title: t("blocked.consent.title"),
        message: t(bodyKey),
        needsSettings: true,
        settingsHash: settingsHash(purpose)
      };
    }
    // BACKEND_CLOUD_DISABLED 與未知的 reason 都不能靠讀者自己開同意解決，說法一致
    return {
      state: "blocked", reason: reason || "UNKNOWN", purpose: null, retryable: false,
      title: t("blocked.backend.title"),
      message: t("blocked.backend.body"),
      needsSettings: false,
      settingsHash: null
    };
  }

  const api = Object.freeze({
    STORAGE_KEY, PURPOSES, SETTINGS_HASH, DEFAULTS,
    normalize, toRequest, get, set, withConsent, purposeName, settingsHash, allowedSettingsHash, parseSettingsHash, describeNotAuthorized
  });

  root.SmartHighlightConsent = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : self);
