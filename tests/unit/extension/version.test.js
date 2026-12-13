/* 擴充功能與 API 共用同一個版本號（見 README 的 Versioning）。執行：node --test tests/unit/extension */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../../..");

test("manifest 與 backend/src/smart_highlight/app.py 的版本號相同", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "extension/manifest.json"), "utf8"));
  const app = fs.readFileSync(path.join(root, "backend/src/smart_highlight/app.py"), "utf8");
  const match = app.match(/^VERSION = "([^"]+)"$/m);

  assert.ok(match, "backend/src/smart_highlight/app.py 找不到 VERSION");
  assert.equal(match[1], manifest.version);
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
});
