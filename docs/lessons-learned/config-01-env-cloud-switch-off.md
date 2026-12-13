# config-01：後端起來了卻是假卡片＝`.env` 的雲端設定沒打開

> 日期：2026-12-13 · 相關：S1、S3 · 版本：`feat/m1-r3-cloud`

## 症狀
後端已經在跑，但三卡是固定的範例內容。`GET /` 回 `"mode":"mock"`。

## 根因
`.env` 裡要用 OpenAI 的三個設定都還是預設值：

| 設定 | 當時的值 | 要用 OpenAI 應改成 |
|---|---|---|
| `SMART_HIGHLIGHT_CLOUD_ENABLED` | `off` | `on` |
| `SMART_HIGHLIGHT_CARD_MODE` | `mock` | `openai` |
| `SMART_HIGHLIGHT_QA_PROVIDER` | `ollama` | `openai` |

另外兩個容易忽略的規則：
- `.env` **只在啟動時讀一次**（`app.py` 的 `main()` 呼叫 `load_env_file()`）。改完一定要重啟後端。
- 用 `flask run` 啟動**不會**讀 `.env`，一定要用 `scripts/dev-backend.sh`。
- 終端機裡已經設定的同名環境變數會優先，`.env` 不會覆蓋它。

## 怎麼查
```bash
curl -s http://127.0.0.1:5001/            # 看 mode
env | grep -E "^SMART_HIGHLIGHT_"         # 確認終端機沒有同名變數蓋掉 .env
```
沒帶同意送一次請求，可以免費確認雲端開關有沒有打開：
```bash
curl -s -X POST http://127.0.0.1:5001/analyze -H 'Content-Type: application/json' -d '{"selected_text":"test"}'
# reason=BACKEND_CLOUD_DISABLED → 開關還是 off
# reason=CONSENT_REQUIRED       → 開關已經 on，只差使用者同意（正確）
```
注意：在 Git Bash 用 curl 送中文會變成 `INVALID_JSON`，測試字串請用英文。

## 修法
改 `.env` 的三行，重啟後端，確認 `mode=openai`。接著到 Dashboard「API 設定」打開「雲端生成」；問答還要打開「雲端嵌入」。

## 學到什麼
- 雲端外送要**兩道鎖都開**才會呼叫：後端開關（`.env`）加上使用者同意（擴充功能設定頁）。少一道就是 403，而且不會送出任何資料、不會花錢。
- `.env` 有真金鑰，查看時只印設定名稱，金鑰值要遮掉。

## 給 AI 的處理步驟
1. `curl /` 看 `mode`。不是 `openai`，就是設定問題。
2. 先查終端機的環境變數有沒有蓋掉 `.env`（`env | grep`）。
3. 要看 `.env`：只在使用者明確要求時才看，而且只印 key 名稱和非機密的值；`*_KEY` 只回報「有填／長度」。**金鑰值不要印出來。**
4. 改 `.env` 會開始產生費用，先問使用者，由使用者改或由使用者授權後再改。
5. 重啟後用「不帶同意的 POST」免費驗證，預期看到 `CONSENT_REQUIRED`。
