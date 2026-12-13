# R3 雲端 SIT（真金鑰；**未執行**，等使用者確認預算）

基準：`feat/m1-r3-cloud` @ 66389b2，或之後要驗收的 SHA。依 ADR-010，只有這一筆真實雲端紀錄能當 MVP 驗收證據。

## 使用者事前要做的事（QA 不代勞、不讀 .env）
1. 在 repo 根目錄的 `.env` 填入 `OPENAI_API_KEY`，並設定：
   - `SMART_HIGHLIGHT_CLOUD_ENABLED=on`
   - `SMART_HIGHLIGHT_CARD_MODE=openai`
   - `SMART_HIGHLIGHT_QA_PROVIDER=openai`
   - 模型不設就用預設：`gpt-6-luna`、`text-embedding-3-small`
2. 在 OpenAI 後台設定 usage limit，並記下跑之前的用量。
3. 用 `bash scripts/dev-backend.sh` 啟動（等於 `python -m smart_highlight.app`）。不要用 `flask run`，那樣不會載入 .env，雲端開關會維持關閉。
4. 擴充功能用「載入未封裝」載入同一個 SHA 的 `extension/`。

## 步驟
| # | 動作 | 預期 | 估計雲端呼叫 |
|---|---|---|---|
| 0 | `GET http://127.0.0.1:5001/` | `mode=openai`；回應不含金鑰 | 0 |
| 1 | 設定頁兩個同意開關都關，在測試頁反白一段 | 三卡面板顯示 blocked 狀態「需要同意」，附「前往設定開啟」；後端回 403 CONSENT_REQUIRED（purpose=cloud_inference） | 0 |
| 2 | 只開「雲端生成」，反白同一段 | 三卡出現（概念／影響與案例／延伸思考），繁中 | 生成 1 次 |
| 3 | 收藏該文，到 Dashboard 回讀 | 快照與段落都在 | 0 |
| 4 | 維持只開生成，勾選 1 篇提問 | blocked：403 CONSENT_REQUIRED，purpose=cloud_embedding | 0（嵌入也是 0） |
| 5 | 打開「雲端嵌入」，同一題再問一次 | 答案附 [n] 引文；點引文跳到保存版本的段落 | 嵌入 1 批（切段數＋問題）＋生成 1 次 |
| 6 | 停掉後端，`.env` 改成 `SMART_HIGHLIGHT_CLOUD_ENABLED=off`，重啟後提問 | blocked：403 BACKEND_CLOUD_DISABLED | 0 |
| 7 | 跑完後關閉兩個同意開關，`.env` 的雲端開關改回 off | | 0 |

預估花費：生成 2 次、嵌入 1 批。以八國聯軍那一篇來說大約是數十個切段，實際以後台差額為準。

## 證據（依 docs/sit/results/README.md）
- SHA、provider=openai、模型 ID、執行時間
- 每一步的截圖，特別是步驟 1、4、6 的 blocked 畫面
- 後台用量：跑前、跑後、差額，由使用者提供；步驟 1、4、6 前後的差額必須是 0
- 後端終端機 log：由使用者自己搜尋金鑰的前 8 個字元，應為 0 筆（QA 不看金鑰）
