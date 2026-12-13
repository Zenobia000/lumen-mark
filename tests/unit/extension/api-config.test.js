/* API 位址設定測試。執行：node --test tests/unit/extension */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeBaseUrl, DEFAULT_BASE_URL } = require("../../../extension/src/shared/api/api-config.js");

test("各種寫法都整理成同一個 API 位址", () => {
  for (const input of [
    "192.168.21.177",
    " 192.168.21.177:5001 ",
    "http://192.168.21.177:5001/",
    "http://192.168.21.177:5001/analyze"
  ]) {
    assert.equal(normalizeBaseUrl(input), "http://192.168.21.177:5001");
  }
});

test("清空時回到本機位址", () => {
  assert.equal(normalizeBaseUrl(""), DEFAULT_BASE_URL);
});

test("權限沒開放的位址直接擋下", () => {
  for (const input of ["https://192.168.21.177:5001", "192.168.21.177:8080", "http://"]) {
    assert.throws(() => normalizeBaseUrl(input));
  }
});
