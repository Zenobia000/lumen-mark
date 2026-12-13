# extension-02：點連結出現「<擴充功能 ID> 遭到封鎖」＝網頁不能直接開擴充功能頁面

> 日期：2026-12-13 · 相關：S3、D1 · 修正：`fix/r3-settings-link`（合併於 7df4260）

## 症狀
在網頁的面板上點「前往設定開啟」，新分頁顯示 Chrome 的錯誤頁：

> ddmkacjfdcnklggbjnmachochbaaodmn 遭到封鎖

那串字是擴充功能的 ID。

## 根因
內容腳本在網頁裡放了一個一般連結：
```html
<a href="chrome-extension://<id>/src/dashboard/index.html#settings-consent-..." target="_blank">
```
這等於「網頁要求開啟擴充功能的頁面」。Chrome 只允許網頁開 manifest 裡 `web_accessible_resources` 有列出的檔案，而這裡只列了 `mascots.css`，所以被擋下。

自動 e2e 沒抓到，因為它用的是模擬的 `chrome` 物件（chrome stub），不會套用這條瀏覽器限制。

## 修法（實際採用）
連結改成按鈕，由 background 代開分頁，跟原本的「開啟 Dashboard」走同一條路：
```js
// content script：按鈕點下去，送訊息給 background
chrome.runtime.sendMessage({ type: MESSAGES.OPEN_DASHBOARD, hash: result.settingsHash });

// background：hash 只接受白名單裡完全相同的字串，其他一律拒絕、不開分頁
const hash = SmartHighlightConsent.allowedSettingsHash(message.hash);
if (!hash) return { ok: false, code: "INVALID_SETTINGS_HASH" };
await chrome.tabs.create({ url: chrome.runtime.getURL(DASHBOARD_PATH) + hash });
```

**刻意不採用**：把 `src/dashboard/index.html` 加進 `web_accessible_resources`。這樣雖然最快，但任何網站都能打開或嵌入使用者存放私人收藏的頁面。

## 怎麼驗（必須用真 Chrome）
Chrome 137 以後的正式版不再支援 `--load-extension`，要改用 CDP：
- 啟動參數：`--remote-debugging-pipe --enable-unsafe-extension-debugging`
- 載入：用 `Extensions.loadUnpacked` 指令載入 `extension/` 資料夾

驗證項目：按下按鈕後，Dashboard 分頁有開出來而且沒被封鎖；設定視窗自動打開，焦點落在對應的開關上；從內容腳本送出偽造的 hash（例如 `javascript:`、`/../manifest.json`、多一個空白）全部被拒絕，也沒開出分頁。

## 學到什麼
- 網頁（包括內容腳本插進網頁的 DOM）裡，**不能**用 `<a href="chrome-extension://…">` 開擴充功能頁面。要請 background 用 `chrome.tabs.create` 開。
- 使用模擬環境的 e2e，抓不到瀏覽器的安全限制。凡是牽涉權限、跨來源、開分頁的功能，都要用真 Chrome 驗一次。
- 由外部傳進來、會拼進網址的值（這裡是 hash），一律用「完全相同的白名單」檢查，不要用 `startsWith`。

## 給 AI 的處理步驟
1. 看到「<一串 32 個小寫字母> 遭到封鎖」，先確認那串字是不是擴充功能 ID（`chrome://extensions` 可以對照）。
2. `grep -rn "chrome-extension://\|getURL(" extension/src/content`，找出在網頁裡開擴充功能頁面的地方。
3. 對照 `manifest.json` 的 `web_accessible_resources`。修法優先選「送訊息給 background → `chrome.tabs.create`」，不要把私人頁面開放給網頁。
4. 改完要用真 Chrome（CDP pipe + `Extensions.loadUnpacked`）實際按一次，只跑 stub 環境的 e2e 不夠。
