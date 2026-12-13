/* 雲端外送同意（S3、docs/06 §1.2）。執行：node --test tests/unit/extension */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const consent = require("../../../extension/src/shared/api/consent.js");

/** 最小的 chrome.storage.local 替身，掛在 globalThis 上讓 consent.js 找得到。 */
function installStorage(initial = {}) {
  const data = { ...initial };
  globalThis.chrome = {
    storage: {
      local: {
        get: async (key) => (key in data ? { [key]: data[key] } : {}),
        set: async (items) => Object.assign(data, items)
      }
    }
  };
  return data;
}

test.afterEach(() => { delete globalThis.chrome; });

test("預設兩個同意都是 false（沒有 chrome 環境、沒存過、存了壞資料）", async () => {
  assert.deepEqual(await consent.get(), { cloud_inference: false, cloud_embedding: false });

  installStorage();
  assert.deepEqual(await consent.get(), { cloud_inference: false, cloud_embedding: false });

  installStorage({ consent: { cloud_inference: "true", cloud_embedding: 1 } });
  assert.deepEqual(await consent.get(), { cloud_inference: false, cloud_embedding: false });
});

test("set 只改傳入的欄位並存進 chrome.storage.local", async () => {
  const data = installStorage();
  assert.deepEqual(await consent.set({ cloud_inference: true }), { cloud_inference: true, cloud_embedding: false });
  assert.deepEqual(data.consent, { cloud_inference: true, cloud_embedding: false });

  await consent.set({ cloud_embedding: true });
  assert.deepEqual(await consent.get(), { cloud_inference: true, cloud_embedding: true });

  await consent.set({ cloud_inference: false });
  assert.deepEqual(await consent.get(), { cloud_inference: false, cloud_embedding: true });
});

test("序列化：只有契約的兩個布林欄位，多餘欄位不會送出（後端 extra=forbid）", () => {
  const body = consent.toRequest({ cloud_inference: true, cloud_embedding: false, extra: 1, other: "x" });
  assert.deepEqual(body, { cloud_inference: true, cloud_embedding: false });
  assert.deepEqual(Object.keys(body), ["cloud_inference", "cloud_embedding"]);
  assert.deepEqual(consent.toRequest(undefined), { cloud_inference: false, cloud_embedding: false });
});

test("withConsent 把 consent 加進請求 body，且不改動原物件", async () => {
  installStorage({ consent: { cloud_inference: true, cloud_embedding: true } });
  const payload = { selected_text: "碳洩漏" };
  const body = await consent.withConsent(payload);

  assert.deepEqual(body, { selected_text: "碳洩漏", consent: { cloud_inference: true, cloud_embedding: true } });
  assert.deepEqual(payload, { selected_text: "碳洩漏" });
});

test("403 NOT_AUTHORIZED 依 reason／purpose 對到不同文案，且是 blocked、不可重試", () => {
  const { t } = require("../../../extension/src/shared/i18n/zh-Hant.js");
  const disabled = consent.describeNotAuthorized({ reason: "BACKEND_CLOUD_DISABLED", error: "後端字串" });
  const needInference = consent.describeNotAuthorized({ reason: "CONSENT_REQUIRED", purpose: "cloud_inference" });
  const needEmbedding = consent.describeNotAuthorized({ reason: "CONSENT_REQUIRED", purpose: "cloud_embedding" });

  assert.equal(disabled.title, t("blocked.backend.title"));
  assert.equal(disabled.message, t("blocked.backend.body"));
  assert.equal(disabled.needsSettings, false);
  assert.equal(disabled.settingsHash, null);

  assert.equal(needInference.title, t("blocked.consent.title"));
  assert.equal(needInference.message, t("blocked.consent.inference.body"));
  assert.equal(needEmbedding.message, t("blocked.consent.embedding.body"));
  assert.match(needInference.message, /雲端生成/);
  assert.match(needEmbedding.message, /雲端嵌入/);
  assert.equal(needInference.settingsHash, "#settings-consent-cloud_inference");
  assert.equal(needEmbedding.settingsHash, "#settings-consent-cloud_embedding");

  assert.notEqual(disabled.message, needInference.message);
  assert.notEqual(needInference.message, needEmbedding.message);
  for (const d of [disabled, needInference, needEmbedding]) {
    assert.equal(d.state, "blocked");
    assert.equal(d.retryable, false);
  }
});

test("畫面不直接顯示後端的 error 字串", () => {
  const d = consent.describeNotAuthorized({ reason: "CONSENT_REQUIRED", purpose: "cloud_embedding", error: "後端字串" });
  assert.ok(!JSON.stringify(d).includes("後端字串"));
});

test("未知的 reason 當成不可自行解決的 blocked，仍不可重試", () => {
  const d = consent.describeNotAuthorized({ reason: "SOMETHING_NEW" });
  assert.equal(d.state, "blocked");
  assert.equal(d.needsSettings, false);
  assert.equal(d.retryable, false);
});

test("設定視窗的 hash：往返、未知值不開", () => {
  for (const purpose of consent.PURPOSES) {
    assert.deepEqual(consent.parseSettingsHash(consent.settingsHash(purpose)), { open: true, purpose });
  }
  assert.deepEqual(consent.parseSettingsHash("#settings"), { open: true, purpose: null });
  assert.deepEqual(consent.parseSettingsHash("#settings-consent-evil"), { open: false, purpose: null });
  assert.deepEqual(consent.parseSettingsHash(""), { open: false, purpose: null });
});

test("文案表：缺 key 會丟錯、{參數} 會代入", () => {
  const { t } = require("../../../extension/src/shared/i18n/zh-Hant.js");
  assert.throws(() => t("no.such.key"), /缺少文案/);
  assert.equal(t("consent.saved", { state: t("consent.on"), name: consent.purposeName("cloud_inference") }), "已開啟雲端生成");
});
