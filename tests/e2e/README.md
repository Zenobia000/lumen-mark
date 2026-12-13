# 瀏覽器串接測試（e2e）

`tests/e2e/browser/e2e.html` 在真實的 Chrome 頁面裡載入 content script（三卡面板＋收藏）、背景收藏服務與 IndexedDB，檢查收藏、去重與原文回讀。Chrome 訊息與三卡回應都用替身（`chrome_stub.js`、`background_mock.js`），不需要後端。

## 執行（從 repo 根目錄）

固定資料夾：測試頁用的維基快照放在 `tests/fixtures/`（HTML 不進版控，見 `tests/fixtures/README.md`）。

PowerShell

```powershell
curl.exe -fL -o tests/fixtures/baguo_94637400.html 'https://zh.wikipedia.org/zh-tw/%E5%85%AB%E5%9C%8B%E8%81%AF%E8%BB%8D?oldid=94637400'
python -m http.server 8794 --bind 127.0.0.1
```

macOS / Linux / WSL

```bash
curl -fL -o tests/fixtures/baguo_94637400.html 'https://zh.wikipedia.org/zh-tw/%E5%85%AB%E5%9C%8B%E8%81%AF%E8%BB%8D?oldid=94637400'
python -m http.server 8794 --bind 127.0.0.1
```

開啟 <http://127.0.0.1:8794/tests/e2e/browser/e2e.html>，確認每一列都是 PASS。

- 請用未啟用 Smart Highlight 的測試用 Chrome 設定檔或無痕視窗，避免正式擴充功能跟測試程式同時掛載按鈕。
- 單獨查看 Dashboard 展示頁（示範資料只在記憶體中使用）：<http://127.0.0.1:8794/extension/src/dashboard/index.html?demo=1>

## 引用路徑

測試頁用相對路徑引用 `extension/src/...`（與 `extension/manifest.json` 的載入順序一致）與 `tests/fixtures/`；搬動這些目錄時要同步改 `e2e.html`、`e2e.js`、`chrome_stub.js`。

## 單元測試

```bash
node --test tests/unit/extension
```
