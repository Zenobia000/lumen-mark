# Lessons Learned（除錯經驗庫）

記錄真的踩過的坑，給兩種讀者：
- **人**：複習時看「症狀 → 根因 → 學到什麼」。
- **AI**：遇到同樣的症狀，照每份文件最後的「給 AI 的處理步驟」去做，不要從頭猜。

檔名規則：`<情境類別>-<序號>-<一句話主題>.md`。同一類的坑會排在一起。

| 類別 | 意思 |
|---|---|
| `connectivity` | 連線斷掉：擴充功能 → 本機後端 → 雲端模型，其中一段不通 |
| `config` | 設定沒生效：`.env`、開關、啟動方式 |
| `extension` | Chrome 擴充功能特有的限制與載入問題 |
| `provider` | 雲端模型供應商（OpenAI 等）拒絕請求 |

## 索引

| 檔案 | 症狀（畫面上看到的） | 一句話根因 | 日期 |
|---|---|---|---|
| [connectivity-01-backend-not-running.md](connectivity-01-backend-not-running.md) | 「連不到分析服務 http://127.0.0.1:5001」 | 後端根本沒啟動 | 2026-12-13 |
| [config-01-env-cloud-switch-off.md](config-01-env-cloud-switch-off.md) | 後端起來了，卻是假卡片（mode=mock） | `.env` 的三個雲端設定沒打開 | 2026-12-13 |
| [extension-01-stale-build-after-update.md](extension-01-stale-build-after-update.md) | 「分析失敗：尚未取得雲端處理授權…」 | Chrome 還在跑舊版擴充功能 | 2026-12-13 |
| [extension-02-page-cannot-open-extension-url.md](extension-02-page-cannot-open-extension-url.md) | 點「前往設定開啟」→「<擴充功能 ID> 遭到封鎖」 | 網頁不能直接開 `chrome-extension://` 頁面 | 2026-12-13 |
| [provider-01-openai-400-unsupported-temperature.md](provider-01-openai-400-unsupported-temperature.md) | 「雲端模型服務拒絕了這次請求（HTTP 400）」 | `gpt-6-luna` 不接受 `temperature: 0` | 2026-12-13 |

## 總心法：先判斷「哪一段斷了」

一次請求會經過三段：

```
擴充功能（網頁裡的面板）──①──> 本機後端 127.0.0.1:5001 ──②──> OpenAI
```

| 錯誤訊息長什麼樣 | 斷在哪 | 先看哪份 |
|---|---|---|
| 「連不到分析服務 …:5001」 | ① 後端沒在聽 | connectivity-01 |
| 「尚未取得雲端處理授權」／「需要同意」 | ① 有通，後端的授權檢查擋下（這是正常行為） | config-01、extension-01 |
| 「遭到封鎖」，畫面是 Chrome 的錯誤頁 | Chrome 擋下，請求根本沒送出 | extension-02 |
| 「雲端模型服務…（HTTP 4xx/5xx）」 | ② 有通，OpenAI 拒絕請求內容 | provider-01 |

這次的教訓：使用者說「OpenAI 連不到」，第一個問題其實是後端沒開，連 ① 都沒通。**先照錯誤訊息定位到哪一段，再動手。**
