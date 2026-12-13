#!/usr/bin/env node
// Browser e2e: open tests/e2e/browser/e2e.html in headless Chrome and read the page's own verdict.
// Strategy: docs/07_test_strategy_and_plan.md section 7.1. Called by scripts/test.{sh,ps1} --layer e2e.
//
//   node scripts/test-e2e.mjs [--timeout 90]
//
// No dependencies: Node 22+ (built-in fetch and WebSocket), a local Chrome/Chromium.
//   CHROME=<path>   use this browser binary instead of searching the usual locations
//
// How the verdict is read: the page sets window.__e2eResult = { failures } when it finishes.
// We poll that flag over the Chrome DevTools Protocol in real time. Do NOT use --dump-dom with
// --virtual-time-budget: virtual time makes the IndexedDB checks report false positives.
//
// The page is served by a throwaway Node static server on a free port (same folder allow-list and
// no-store header as scripts/tools/serve.py), and Chrome gets a free debugging port and a temporary
// profile, so parallel runs in other worktrees cannot answer for this checkout.
//
// Exit codes: 0 every check passed; 1 a check failed, the page crashed or timed out;
//             3 a prerequisite is missing (fixture, Chrome, Node version) -> the runner reports SKIP.
// Output is ASCII except the page's own (Chinese) check names.

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGE = "tests/e2e/browser/e2e.html";
const FIXTURE = "tests/fixtures/baguo_94637400.html";
const FIXTURE_URL = "https://zh.wikipedia.org/zh-tw/%E5%85%AB%E5%9C%8B%E8%81%AF%E8%BB%8D?oldid=94637400";
const ALLOWED = ["extension", "tests/e2e", "tests/fixtures"].map((d) => path.join(ROOT, d) + path.sep);

const args = process.argv.slice(2);
const timeoutArg = args.indexOf("--timeout");
const TIMEOUT_MS = (timeoutArg >= 0 ? Number(args[timeoutArg + 1]) : 90) * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function prerequisite(message) {
  console.log(`E2E PREREQUISITE MISSING: ${message}`);
  process.exit(3);
}

// --- prerequisites -------------------------------------------------------------
if (typeof WebSocket === "undefined" || typeof fetch === "undefined") {
  prerequisite(`Node ${process.version} has no built-in WebSocket/fetch; use Node 22 or newer.`);
}
if (!fs.existsSync(path.join(ROOT, FIXTURE))) {
  prerequisite(
    `${FIXTURE} not found (Wikipedia HTML, CC BY-SA, not committed). Download it from the repo root:\n` +
    `  curl -fL -o ${FIXTURE} '${FIXTURE_URL}'\n` +
    `  (PowerShell: curl.exe -fL -o ${FIXTURE} '${FIXTURE_URL}')`);
}

function findChrome() {
  if (process.env.CHROME) return fs.existsSync(process.env.CHROME) ? process.env.CHROME : null;
  const candidates = [];
  if (process.platform === "win32") {
    for (const base of [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA]) {
      if (base) candidates.push(path.join(base, "Google", "Chrome", "Application", "chrome.exe"));
    }
  } else if (process.platform === "darwin") {
    candidates.push("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
  } else {
    for (const dir of (process.env.PATH || "").split(path.delimiter)) {
      for (const name of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]) {
        candidates.push(path.join(dir, name));
      }
    }
  }
  return candidates.find((c) => fs.existsSync(c)) || null;
}
const chromePath = findChrome();
if (!chromePath) prerequisite("Chrome/Chromium not found; set CHROME=<path to the browser binary>.");

// --- static server ---------------------------------------------------------------
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png" };

const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = path.resolve(ROOT, "." + rel);
  if (!ALLOWED.some((dir) => file.startsWith(dir)) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { "Cache-Control": "no-store" }); res.end("not found"); return;
  }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const pageUrl = `http://127.0.0.1:${server.address().port}/${PAGE}`;

// --- Chrome over CDP -------------------------------------------------------------------
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lumen-e2e-"));
const chrome = spawn(chromePath, [
  "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--disable-extensions", "about:blank",
], { stdio: "ignore" });

let code = 1;
const deadline = Date.now() + TIMEOUT_MS;
try {
  // Chrome writes the port it picked to <profile>/DevToolsActivePort.
  let port;
  while (!port && Date.now() < deadline) {
    try { port = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0].trim(); }
    catch { await sleep(100); }
  }
  if (!port) throw new Error("Chrome did not open a DevTools port");
  let targets = [];
  while (!targets.some((t) => t.type === "page") && Date.now() < deadline) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(100); }
  }
  const target = targets.find((t) => t.type === "page");
  if (!target) throw new Error("no page target in Chrome");

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error("CDP websocket failed")); });
  let id = 0;
  const pending = new Map();
  const exceptions = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      exceptions.push(`${d.text} ${d.exception && d.exception.description ? d.exception.description : ""}`.trim());
    }
  };
  const send = (method, params = {}) => new Promise((r) => {
    const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params }));
  });

  await send("Runtime.enable");
  await send("Page.enable");
  console.log(`-- e2e page: ${pageUrl}`);
  console.log(`-- browser : ${chromePath}`);
  await send("Page.navigate", { url: pageUrl });

  const probe = `JSON.stringify({ done: typeof window.__e2eResult !== "undefined", result: window.__e2eResult || null,
    status: (document.getElementById("status") || {}).textContent || "",
    items: [...document.querySelectorAll("#results li")].map((li) => li.textContent) })`;
  let state = null;
  while (Date.now() < deadline) {
    await sleep(500);
    const r = await send("Runtime.evaluate", { expression: probe, returnByValue: true });
    const value = r.result && r.result.result && r.result.result.value;
    if (value) state = JSON.parse(value);
    if (state && state.done) break;
  }
  ws.close();

  const items = (state && state.items) || [];
  for (const line of items) console.log(line);
  const pass = items.filter((l) => l.startsWith("PASS")).length;
  const fail = items.filter((l) => l.startsWith("FAIL")).length;
  for (const e of exceptions) console.log(`page exception: ${e}`);

  if (!state || !state.done) {
    console.log(`e2e TIMEOUT after ${TIMEOUT_MS / 1000}s: the page never set window.__e2eResult`);
  } else if (state.result.failures < 0) {
    console.log(`e2e page aborted: ${state.result.error || state.status}`);
  } else {
    code = state.result.failures === 0 && fail === 0 && pass > 0 ? 0 : 1;
  }
  console.log(`summary: checks=${items.length} pass=${pass} fail=${fail}`);
} catch (error) {
  console.log(`e2e driver error: ${error.message}`);
  code = 1;
} finally {
  chrome.kill();
  server.close();
  await sleep(300);  // let Chrome release the profile before deleting it
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temp dir */ }
}
process.exit(code);
