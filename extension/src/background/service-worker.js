/*
 * Service worker 進入點：依序載入各模組（importScripts 的路徑相對於本檔）。
 *
 *   ../shared/api/api-config.js               W1-01 API 的位址設定
 *   ../shared/i18n/zh-Hant.js                 繁中文案
 *   ../shared/api/consent.js                  雲端外送同意（S3）
 *   api-client.js                              三卡分析：呼叫 W1-01 API（改自 W1-02）
 *   ../shared/domain/contract.js              W1-03 資料契約
 *   ../shared/storage/indexeddb/storage.js    W1-03 IndexedDB
 *   message-router.js                          W1-03 收藏訊息處理
 *
 * 兩邊各自註冊 onMessage listener，只處理自己的訊息類型，互不干擾。
 */
importScripts(
  "../shared/api/api-config.js",
  "../shared/i18n/zh-Hant.js",
  "../shared/api/consent.js",
  "api-client.js",
  "../shared/domain/contract.js",
  "../shared/storage/indexeddb/storage.js",
  "message-router.js"
);
