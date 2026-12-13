/*
 * 內容腳本「前往設定開啟」：網頁不能開 chrome-extension:// 頁面（dashboard 不在 web_accessible_resources），
 * 所以改送訊息給 background，由它用 chrome.tabs.create 開。執行：node --test tests/unit/extension
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const consent = require("../../../extension/src/shared/api/consent.js");

const root = path.resolve(__dirname, "../../..");
const GOOD = ["#settings-consent-cloud_inference", "#settings-consent-cloud_embedding"];

test("hash 白名單：只接受兩個固定值", () => {
  for (const hash of GOOD) assert.equal(consent.allowedSettingsHash(hash), hash);
});

test("hash 白名單：拒絕非法與注入字串", () => {
  const bad = [
    "#settings",                                          // 沒指定開關：這條路徑不開放
    "#settings-consent-evil",
    "#settings-consent-cloud_inference ",                  // 夾帶空白
    "#settings-consent-cloud_inference#x",
    "#settings-consent-cloud_inference/../../x",
    "#settings-consent-cloud_inference\"><script>alert(1)</script>",
    "settings-consent-cloud_inference",                    // 沒有 #
    "javascript:alert(1)",
    "?x=1#settings-consent-cloud_inference",
    "", null, undefined, 0, {}, [], ["#settings-consent-cloud_inference"],
    { toString: () => "#settings-consent-cloud_inference" }
  ];
  for (const hash of bad) assert.equal(consent.allowedSettingsHash(hash), null, `應拒絕：${JSON.stringify(hash)}`);
});

/** 在 vm 裡載入 background 的 message-router（含它的相依檔），回傳 { send, tabs }。 */
function loadRouter() {
  const tabs = [];
  let listener = null;
  const context = {
    console,
    indexedDB: {},
    chrome: {
      runtime: { getURL: (p) => `chrome-extension://abc/${p}`, onMessage: { addListener: (fn) => { listener = fn; } } },
      tabs: { create: async (options) => { tabs.push(options.url); } },
      action: { onClicked: { addListener() {} } },
      storage: { local: { get: async () => ({}), set: async () => {} } }
    }
  };
  context.self = context.globalThis = context;
  vm.createContext(context);
  for (const file of [
    "shared/i18n/zh-Hant.js", "shared/api/consent.js", "shared/domain/contract.js",
    "shared/storage/indexeddb/storage.js", "background/message-router.js"
  ]) {
    vm.runInContext(fs.readFileSync(path.join(root, "extension/src", file), "utf8"), context, { filename: file });
  }
  const send = (message) => new Promise((resolve) => {
    assert.equal(listener(message, {}, resolve), true);
  });
  return { send, tabs };
}

const OPEN = "SMART_HIGHLIGHT_OPEN_DASHBOARD";

test("background 收到白名單內的 hash：用 chrome.tabs.create 開 dashboard 加 hash", async () => {
  for (const hash of GOOD) {
    const { send, tabs } = loadRouter();
    assert.deepEqual({ ...(await send({ type: OPEN, hash })) }, { ok: true });
    assert.deepEqual(tabs, [`chrome-extension://abc/src/dashboard/index.html${hash}`]);
  }
});

test("background 沒帶 hash：照舊開 dashboard", async () => {
  const { send, tabs } = loadRouter();
  assert.deepEqual({ ...(await send({ type: OPEN })) }, { ok: true });
  assert.deepEqual(tabs, ["chrome-extension://abc/src/dashboard/index.html"]);
});

test("background 收到非法 hash：拒絕且不開任何分頁", async () => {
  for (const hash of ["#settings", "#x\"><script>", "javascript:alert(1)", "", null, {}]) {
    const { send, tabs } = loadRouter();
    const result = await send({ type: OPEN, hash });
    assert.equal(result.ok, false, JSON.stringify(hash));
    assert.equal(result.code, "INVALID_SETTINGS_HASH");
    assert.deepEqual(tabs, []);
  }
});

test("dashboard 不在 web_accessible_resources（否則任何網站都能開使用者的收藏頁）", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "extension/manifest.json"), "utf8"));
  const exposed = (manifest.web_accessible_resources || []).flatMap((entry) => entry.resources);
  assert.ok(exposed.length > 0);
  assert.ok(!exposed.some((r) => /dashboard|\*/.test(r)), `不該公開：${exposed.join(", ")}`);
});
