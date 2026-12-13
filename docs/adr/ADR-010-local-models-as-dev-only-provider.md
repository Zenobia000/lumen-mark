# ADR-010: 地端模型（Ollama）只作開發與測試用 provider，預設 mock

> **狀態:** 已接受 | **日期:** 2026-12-13 | **決策者:** PM（2026-12-13 定案；架構師提案）
>
> 文件狀態：草稿 · 細化 [ADR-001](ADR-001-demo-local-flask-with-cloud-model-apis.md)、[ADR-004](ADR-004-rule-based-model-routing-and-provider-fallback.md)、[ADR-005](ADR-005-google-cloud-embedding-baseline-with-versioned-index.md)。來源：prd_init 第 3.3 節；POC 盤點見 [POC 元件對照](../integration/poc-component-map.md) §4 衝突 #1。
>
> **相關功能代號:** A2、C1–C3、S1、S2、S3、DS2 | **時程:** M1 起

---

> **ADR 閘門檢核**
>
> 1. **難以逆轉**：嵌入 provider 決定 DS2 向量格式（POC bge-m3 與 Google 嵌入不相容），一旦以地端向量累積收藏，切換即全量重建。
> 2. **沒有背景會讓人困惑**：repo 裡會有 `ollama_provider` 與 POC 的 Ollama 測試，未來讀者會以為地端模型是既有方案。
> 3. **真實取捨**：保留為正式離線備援、完全移除，都是可行選項。

---

## 1. 背景與問題

- prd_init 3.3「本期不做」：在本機執行語言模型（早期 Ollama＋Qwen3 只用於可行性驗證）。D-001 同此。
- POC（842b0df）三卡、問答（`qwen3:4b-instruct`）、嵌入（`bge-m3`）全走 Ollama；後端 51 個測試以其介面為前提，錯誤碼為 `OLLAMA_*`。
- 本機 provider 的價值：免金鑰、零外送，適合開發與離線測試。

## 2. 考量的選項

### 選項一: 開發／測試用 provider，預設 mock
- **優點**：符合 prd_init 3.3；保留免金鑰的開發路徑；POC 測試改接 mock 即可延續。
- **缺點**：要維持多個 provider 輸出同一 schema。

### 選項二: 列為正式離線備援，寫進 ADR-004 路由
- **缺點**：違反 prd_init 3.3，需先改權威來源；展示機要額外承擔 GPU 與模型安裝。

### 選項三: 完全移除
- **缺點**：失去免金鑰的本機開發與整合測試路徑。

## 3. 決策

**選擇**：選項一。

- `infrastructure/providers/ollama_provider.py` 實作 `providers/base.py` 介面；**只能由開發設定啟用**，展示設定、eval 報告與 MVP 驗收不得使用。
- 三卡、問答生成、嵌入的 provider 預設皆為 `mock`；W2 起展示預設為雲端（OpenAI 生成、Google 嵌入）。
- 錯誤碼不帶 provider 名（`OLLAMA_*` → `PROVIDER_*`，見 [06 API §1.1](../06_api_design_specification.md)）。
- 嵌入版本鍵帶 provider 前綴（例如 `ollama:bge-m3`、`google:<model>@<ver>`）；不同前綴的向量不得同查。切到雲端嵌入時 DS2 全量重建（約束 5、[ADR-009](ADR-009-utf16-paragraph-offsets-and-content-derived-ids.md)）。

## 4. 後果

- **正面**：權威來源與程式碼一致；provider 差異擋在防腐層，application 層不知 Ollama。
- **負面**：POC 測試的 `OLLAMA_*` 斷言與環境變數要改名；開發者本機用 Ollama 建的 DS2 不能帶到展示機。
- **影響範圍**：`backend/.../infrastructure/providers/`、`core/config.py`、`.env.example`、`tests/integration/backend/`。

**重評觸發**
- prd_init 或 02 PRD 改變 3.3 的範圍。
- 雲端供應商資料授權（Q-001）不通過，需要離線方案。

## 5. 執行計畫

1. R2：`ollama_client.py` 改寫為 `ollama_provider.py`；新增 `mock_provider.py` 為預設。
2. R2：錯誤碼改名，測試同步。
3. W2：接 OpenAI／Google provider 後，展示設定檔不含 `ollama`。
