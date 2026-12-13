# 手動 E2E：MVP 示範腳本與 SIT 案例

> 測試策略見 [docs/07 §7.2](../../../docs/07_test_strategy_and_plan.md)。這裡放**要人操作的步驟**；跑完的**結果是證據**，寫在 [docs/sit/results/](../../../docs/sit/results/README.md)。
>
> 來源：POC [`docs/sit/README.md`](https://github.com/Gigizzzzzzzz/SmartHighlight/blob/842b0df/docs/sit/README.md)（842b0df），已依 lumen-mark 的目錄與 [ADR-010](../../../docs/adr/ADR-010-local-models-as-dev-only-provider.md) 改寫。

| 檔案 | 內容 | 對應示範腳本 |
| --- | --- | --- |
| [w1-05-smoke-tests.md](w1-05-smoke-tests.md) | 反白三卡、收藏、API 中斷、去重、重開 Chrome | 步 1、2、4，以及 API 中斷 |
| [w1-10-selected-source-qa.md](w1-10-selected-source-qa.md) | 選材問答、引文回查、換選材後證據不足 | 步 3、5、6、8，步 7 的一部分 |
| [r3-cloud-smoke.md](r3-cloud-smoke.md) | 真金鑰雲端 SIT：同意開關、三種 403 擋下、OpenAI 三卡與問答（需先確認預算） | 步 1–8 走雲端 provider |

示範腳本 8 步本身見 [MVP 總覽](../../../docs/srs/mvp/README.md)「驗收」一節；每步對應哪個 BDD 情境、哪些已經有自動化測試，見 07 §7.2 的表。

## 哪些結果可以當 MVP 驗收證據

| provider（`SMART_HIGHLIGHT_CARD_MODE` 等設定） | 可以拿來 | **不能**拿來 |
| --- | --- | --- |
| `mock`（預設） | 驗畫面流程、狀態、去重、回讀 | 任何跟模型輸出有關的結論 |
| `ollama`（只限開發用，ADR-010） | 開發自測、重現問題 | **MVP 驗收、eval 報告、展示**（ADR-010 §3） |
| 雲端（OpenAI 生成、Google 嵌入） | MVP 驗收 | — |

> 目前（`feat/m1-r2` @ 3a39f5c）後端只有 `mock` 與 `ollama` 兩種 provider；雲端 provider 要等授權 policy（TG-01，BLK-2）併入後才准合併（PM R2 決定）。**所以目前跑出來的手動結果，都還不能當 MVP 驗收證據**，紀錄時要照實寫上 provider。

## 環境準備（展示機或開發機）

1. 在專用的 checkout 切到要驗收的 commit，用 `git rev-parse HEAD` 記下**完整 SHA**。
2. 安裝依賴：`python -m pip install -r requirements.txt`。
3. 啟動後端（port 5001）：

   ```powershell
   # Windows PowerShell
   $env:SMART_HIGHLIGHT_CARD_MODE = "mock"   # 或 ollama（只限開發用）
   .\scripts\dev-backend.ps1
   ```

   ```bash
   # macOS / Linux / WSL
   SMART_HIGHLIGHT_CARD_MODE=mock scripts/dev-backend.sh
   ```

   - 其他電腦要連進來時，設 `SMART_HIGHLIGHT_FLASK_HOST` 為展示機的區網 IP，並先確認防火牆規則。
   - 用 `ollama` 時另外設 `OLLAMA_BASE_URL`、`OLLAMA_MODEL`、`OLLAMA_RAG_MODEL`、`OLLAMA_EMBED_MODEL`，並用 `ollama list` 核對完整的模型標籤（POC 用的是 `qwen3:4b-instruct`、`bge-m3`）。
4. 瀏覽器打開 `http://<主機>:5001/`，確認回傳的 JSON 有 `project`、`mode`、`version`，並記下 `mode` 與 `version`。

## Chrome 用戶端

1. 使用**專用的 Chrome 測試設定檔**，確認裡面只啟用一個 Smart Highlight。
2. `chrome://extensions` → 開啟「開發人員模式」→「載入未封裝項目」→ 選 repo 裡的 `extension/`。
3. 從擴充功能圖示開啟 Dashboard，在「API 設定」填後端位址，按「儲存並測試」。同一台機器用預設的本機位址即可。

**更新已安裝的擴充功能時**（要保留舊收藏）：先從 Dashboard 匯出 JSON，記下 `chrome://extensions` 上的擴充功能 ID 和原本載入的絕對路徑。把新版 `extension/` 裡的檔案同步到原本的資料夾，再按「重新載入」。收藏和 API 設定是跟著「設定檔＋擴充功能 ID」存的，換了 ID 就讀不到舊資料。

## 紀錄規則

- 每跑一次，就在 [docs/sit/results/](../../../docs/sit/results/README.md) 新增一份紀錄，欄位照那份 README。
- **本機自動化結果**（`scripts/test.* --layer e2e`）和**展示機手動結果**分開記錄，不要混在同一份。
- 沒有 SHA、provider、逐案結果與證據的紀錄，只能當「曾經可以跑」的弱證據（例如 [W1-10 基線](../../../docs/sit/results/w1-10-baseline-2026-12-09.md)）。
