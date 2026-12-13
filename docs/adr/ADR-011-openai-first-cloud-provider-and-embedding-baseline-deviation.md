# ADR-011: 第一個雲端供應商接 OpenAI；嵌入基線暫由 Google 偏離為 OpenAI

> **狀態:** 已接受 | **日期:** 2026-12-13 | **決策者:** 使用者（2026-12-13 確認）；PM 整合、架構師起草
>
> 文件狀態：草稿 · 細化 [ADR-004](ADR-004-rule-based-model-routing-and-provider-fallback.md)、[ADR-010](ADR-010-local-models-as-dev-only-provider.md)；**偏離** [ADR-005](ADR-005-google-cloud-embedding-baseline-with-versioned-index.md) 與 prd_init 第 1、8 節「Google 雲端嵌入基線」。
>
> **接受紀錄:** 2026-12-13 使用者確認嵌入偏離（建索引先用 OpenAI，偏離 prd_init 第 1、8 節的 Google 基線）；同日定 Q-001 真實呼叫上限 **USD 5**。
>
> **相關功能代號:** A2、B1、C1–C3、S1、S2、S3、DS2 | **時程:** R3（M1 W2 基線）起；W3 複評

---

> **ADR 閘門檢核**
>
> 1. **難以逆轉**：嵌入供應商決定 DS2 每筆向量格式；以 OpenAI 嵌入累積收藏後，換回 Google 要全量重建索引（約束 5）。
> 2. **沒有背景會讓人困惑**：權威來源寫 Google，程式卻是 OpenAI，未來讀者必然追問。
> 3. **真實取捨**：等 Google 金鑰、改用其他已持有金鑰的嵌入、用本機 bge-m3 撐過 W2，都是可行選項。

---

## 1. 背景與問題

- prd_init 第 1、8 節與 ADR-005／D-005：W2 以 **OpenAI 生成**、**Google 雲端嵌入**建立基線。
- 使用者目前持有的金鑰：OpenAI、OpenRouter、DeepSeek、Anthropic；**沒有 Google**（PM 2026-12-13 轉述）。
- ADR-010 已定 Ollama 只作開發 provider；展示與驗收需要雲端 provider。
- 約束 4：金鑰只在後端；約束 5：換嵌入模型要重建後再切換。

**衝突（依根目錄 CLAUDE.md，以 prd_init 為準並指出）**：prd_init 第 8 節「若缺可測候選，記錄缺口並暫沿用 Google」——權威來源預設的退路是「沿用 Google」，沒有預想「連 Google 都沒有」。本 ADR 的嵌入偏離因此需要使用者確認。

## 2. 考量的選項（嵌入）

### 選項一: OpenAI 嵌入作為暫時基線
- **優點**：已有金鑰；與生成基線同一家，金鑰與帳單集中；可立刻建立 W2 真實嵌入基線。
- **缺點**：偏離權威來源；日後換回 Google 需全量重建 DS2；W3 的「Google 基線 vs 候選」比較少了基準。

### 選項二: 等 Google 金鑰，W2 先用 mock／Ollama
- **缺點**：M2 啟動條件「真實嵌入與 SQLite 重啟檢索已複驗」（prd_init 第 5 節 M1）延後；Ollama 違反 ADR-010。

### 選項三: 用其他已持有金鑰的嵌入（例如經 OpenRouter）
- **缺點**：多一層轉接，資料授權（可傳範圍、保留、刪除）要另審；無優勢。

## 3. 決策

### 3.1 供應商選擇與介面
- 雲端 provider 實作 `infrastructure/providers/base.py` 的同一介面（`openai_provider.py`），application 層不知道供應商。
- 選擇方式（環境變數，**以此為準**，取代 06 §7 先前的 TO-BE 名稱）：

| 變數 | 值 | 管什麼 |
| --- | --- | --- |
| `SMART_HIGHLIGHT_CARD_MODE` | `mock`（預設）／`ollama`／`openai` | 三卡生成 |
| `SMART_HIGHLIGHT_QA_PROVIDER` | `ollama`（**未設定時的預設**）／`openai` | 問答生成**與**嵌入（同一 provider；分開選擇延到 W3，PM 2026-12-13 核准） |

- 預設值不得是雲端：新環境未設定時不會產生付費呼叫。`CARD_MODE` 未設定為 `mock`；`QA_PROVIDER` 未設定為 `ollama`（本機、不算外送），**不報 `CONFIG_ERROR`**（PM 2026-12-13 定案；工程開發 d1d8ecb 已實作並有測試）。
- 授權沿用 [06 §1.2](../06_api_design_specification.md)：白名單 `mock`、`ollama` 以外的 provider 名稱**一律視為雲端（fail-closed）**，需後端總開關＋當次 `consent`。

### 3.2 嵌入基線（偏離）
- 選項一：以 **OpenAI 嵌入**作為暫時基線；具體模型名稱與維度記錄在設定與量測紀錄中，不寫死在 ADR。
- 嵌入版本鍵帶 provider 與模型版本：`embed_model_version = "openai:<model>@<ver>"`（格式沿用 [ADR-009](ADR-009-utf16-paragraph-offsets-and-content-derived-ids.md)）；內容雜湊快取鍵 `(account_id, embed_model_version, text_hash)`。
- 不同 `embed_model_version` 的向量**不得同查**；換嵌入模型（含換回 Google）＝新版本索引全量重建，重建完成並驗證引用回查後才切換（約束 5、ADR-005）。

### 3.3 金鑰
- 只在後端；由本機 `.env` 載入（`core/config.py`），`.env` 已在 `.gitignore`，**不提交**；`.env.example` 只留空欄位。
- 擴充功能、請求、回應、日誌都不得出現金鑰。
- **測試不得讀真 `.env`、不得打網路**：provider 以替身注入或錄製回應（`tests/fixtures/backend/`）；CI 不配置任何金鑰。

### 3.4 付費呼叫
- 任何真實雲端呼叫（含手動試跑、eval、W3 比較）前，受預算上限約束（**Q-001：USD 5**，2026-12-13 使用者定）；累計費用達上限即停止真實呼叫，回到 mock／替身。
- 每次真實呼叫寫入量測紀錄（S4）：provider、模型、token、費用，生成與嵌入分開記。

## 4. 後果

- **正面**：W2 可建立真實生成＋嵌入基線，不卡在 Google 金鑰；供應商差異只在 `providers/`。
- **負面**：
  - 偏離權威來源，W3 比較的基準由 Google 改為 OpenAI。
  - 換回 Google 要全量重建 DS2，且期間舊版本向量要保留到切換完成。
  - 問答生成與嵌入綁同一變數，W3 想混搭（例如 Anthropic 生成＋OpenAI 嵌入）時要再拆變數。
- **影響範圍**：`backend/.../infrastructure/providers/`、`core/config.py`、`persistence/sqlite/vector_repository.py`、`.env.example`、[05 §1.4](../05_architecture_and_design_document.md)、[06 §7](../06_api_design_specification.md)。

**重評觸發**
- 取得 Google 嵌入金鑰。
- W3 嵌入複評（ADR-005、Q-003）。
- 需要問答生成與嵌入使用不同供應商時（拆 `SMART_HIGHLIGHT_EMBED_PROVIDER`）。
- OpenAI 資料授權條件（Q-001）不符。

## 5. 執行計畫

1. ✅ 2026-12-13 使用者確認嵌入偏離，本 ADR 改「已接受」，02 D-011 同步。
2. R3：`openai_provider.py`（生成＋嵌入）、`core/config.py` 載入 `.env`；測試全用替身。
3. ✅ Q-001 預算 USD 5 已定；每次真實呼叫寫入量測紀錄並累計費用。
4. 取得 Google 金鑰時：新增 `google_embedding.py`，以新 `embed_model_version` 重建索引，驗證後切換。
