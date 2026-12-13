# POC 元件盤點與整合對照

> **版本:** v0.1 | **更新:** 2026-12-13 | **狀態:** 草稿（R1-ARCH） | **語域:** L2 橋接 | **負責:** 架構師（交 PM 整合）
>
> **POC 來源**：`Gigizzzzzzz/SmartHighlight` `develop` @ `842b0df`（本機唯讀 clone：`_poc/SmartHighlight`）。
> **基線證據**：PM 於 POC 原地執行 —— backend 51、tools 7、extension 25 全數通過（2026-12-13，PM 回報；本文未重跑）。
> **對照依據**：[prd_init](../archive/prd_init.md)、[SRS MVP 總覽](../srs/mvp/README.md)、[ADR 索引](../adr/README.md)、[05 架構](../05_architecture_and_design_document.md)、[08 結構](../08_project_structure_guide.md)、[06 API](../06_api_design_specification.md)。
>
> **讀法**：「POC 名詞 → 本專案名詞」逐表對照。**本文不改任何 SRS 切片狀態**；「覆蓋」只表示 POC 有可沿用的實作與測試，是否「已完成」要等本 repo 的測試跑過（PM 另派）。

---

## 0. 結論（給 PM）

1. **POC 能直接當 M1 骨架**：反白→三卡→收藏→回讀→選材問答→引文回查整條 happy path 都有；錨點（UTF-16 段內位置）與 `snapshot_id` 規則比 ADR-003 更具體，值得**固化成新 ADR**（草稿 ADR-009，見 §6）。
2. **四個結構性差距**要在搬遷時一起處理，不能只「搬檔」：
   - 模型與嵌入走地端 Ollama/bge-m3（違反 prd_init 3.3）→ 衝突 #1。
   - 沒有 `POST /index` 與 DS2 帶版本索引，`/ask` 每次把整篇段落從 DS1 帶過來即時嵌入 → 衝突 #3、#4。
   - 沒有授權開關（MVP-10、MVP-17、S-1）→ 缺口 G-1。
   - 無效引用編號被**靜默丟棄**，不是「擋下＋可重試」（MVP-15）→ 衝突 #6。
3. 原列 4 項待拍板，PM 已於 2026-12-13 定案（§5）。

---

## 1. 元件對照

欄位：**ID** 穩定 ID｜**目標路徑**依 [08](../08_project_structure_guide.md) v1.1｜**證據**＝POC 內已有的測試或紀錄｜**MVP**＝SRS 需求編號（覆蓋程度：●可沿用 ◐部分 ○無）。

### 1.1 後端（`backend/`，7 檔）

| POC 檔 | 職責 | ID | 目標路徑 | POC 證據 | MVP |
| --- | --- | --- | --- | --- | --- |
| `app.py` | Flask 入口、`/analyze` `/ask`、錯誤格式 | A2、C1、S1 | `backend/src/smart_highlight/app.py` + `infrastructure/web/blueprints/{analyze,ask}.py` | `test_analyze_api.py`(11)、`test_ask_api.py`(20) | MVP-03 ◐、MVP-11 ◐ |
| `schemas.py` | Pydantic 請求／回應 | A2、C1–C3、S2 | `infrastructure/web/schemas/`（**契約單一真相源**，拆 `analyze.py`、`ask.py`、`common.py`） | 同上 | MVP-03 ◐、MVP-14 ◐ |
| `llm_service.py` | 三卡 mock／ollama 兩模式、JSON schema 驗證 | A2、S1 | `application/reading/analyze_highlight.py` + `infrastructure/providers/mock_provider.py` | `test_analyze_api.py`、`test_context.py`(3) | MVP-03 ◐、MVP-04 ○ |
| `ollama_client.py` | Ollama HTTP、`ServiceError` | S1 | `infrastructure/providers/ollama_provider.py`（**僅開發用 provider**，見衝突 #1）；`ServiceError` → `core/errors.py` | 間接（API 測試以替身） | — |
| `rag_service.py` | 切片→嵌入→餘弦檢索→生成→引用編號核對 | C1–C3、S2 | 檢索：`application/scoped_qa/ask.py`；引文校驗：`application/scoped_qa/citation_validator.py`；嵌入呼叫改走 `providers/base.py` | `test_ask_api.py` | MVP-11 ◐、MVP-13 ◐、MVP-15 ◐、MVP-16 ◐ |
| `chunking.py` | 中文切句、長段切分、短段合併、UTF-16 spans | S2、C1 | `domain/retrieval_index/chunking.py`（純邏輯，無 I/O） | `test_chunking.py`(17) | MVP-09 ◐（只有切段） |
| `embedding_store.py` | SQLite 向量快取（key＝模型＋文字雜湊） | S2、DS2 | `infrastructure/persistence/sqlite/vector_repository.py`（**需改鍵**，見衝突 #3） | 無專屬測試 | MVP-09 ○ |
| `templates/analyze_preview.html` | `GET /analyze` 手動測試頁 | A2 | 不搬；改為 `scripts/tools/` 的開發頁或刪除（待工程開發決定） | — | — |

### 1.2 擴充功能（`extension/`，約 20 檔）

| POC 檔 | 職責 | ID | 目標路徑 | POC 證據 | MVP |
| --- | --- | --- | --- | --- | --- |
| `manifest.json` | MV3 宣告 | D1、S1 | `extension/manifest.json`（**host_permissions 要收斂**，衝突 #5） | `version.test.js`(1) | — |
| `background.js` | service worker 入口 | C3（容器） | `src/background/service-worker.js` | — | — |
| `background_analyze.js` | 呼叫 `/analyze` | A2 | `src/background/api-client.js` | e2e（`background_mock.js`） | MVP-03 ◐ |
| `content.js` | 反白偵測、語境擷取 | A1 | `src/content/index.js` + `content/selection/` | e2e | MVP-01 ●、MVP-02 ◐ |
| `mascots.js` / `mascots.css` | 三卡面板（三隻角色 blue/pupu/oji）、收藏按鈕 | A2、D1 | `src/content/cards-panel/`（**先整檔承接**，08 已註） | e2e | MVP-03 ●、MVP-04 ◐ |
| `content/collect.js` | 擷取正文區塊、反白位置、送 `SMART_HIGHLIGHT_SAVE` | A1、B1、S2 | `src/content/save/` + `content/selection/` | e2e、`contract.test.js` | MVP-01 ●、MVP-05 ● |
| `lib/contract.js` | ID 規則（source_id、snapshot_id、highlight_id、knowledge_id）、正規化、UTF-16 | S2 | `src/shared/domain/`（Anchor、SourceVersion、DedupKey） | `contract.test.js`(23) | MVP-05 ●、MVP-07 ●、MVP-08 ◐ |
| `lib/storage.js` | IndexedDB schema 與升級 | B1、DS1 | `src/shared/storage/indexeddb/` | e2e | MVP-05 ●、MVP-08 ● |
| `lib/collection_service.js` | 收藏建立、去重、知識組 | B1 | `src/background/` 或 `shared/storage/`（工程開發2 決定） | e2e | MVP-07 ● |
| `lib/api_config.js` | 後端位址設定（chrome.storage.local） | S1 | `src/shared/api/config.js`（**預設限 localhost**，衝突 #5） | `api_config.test.js`(3) | — |
| `dashboard/dashboard.{html,js,css}` | Dashboard 主頁、文章篩選、知識組 | B2、D2 | `src/dashboard/index.html`、`main.js` | e2e | MVP-08 ● |
| `dashboard/article.{js,css}` | 看原文、標出收藏／切片位置 | B2、C2 | `src/dashboard/snapshot-reader/` | e2e | MVP-08 ●、MVP-14 ● |
| `dashboard/ask.js` | 勾選文章、提問、引用編號連回原文 | C1–C3 | `src/dashboard/scoped-qa/` | 無自動測試（W1-10 SIT 手動） | MVP-11 ◐、MVP-14 ◐ |
| `dashboard/settings.js` | API 位址設定頁 | S1 | `src/dashboard/settings/`（08 新增） | — | — |
| `dashboard/dom.js` | DOM 小工具 | — | `src/dashboard/shared/dom.js` | — | — |
| `dashboard/demo_data.js` | `?demo=1` 記憶體示範資料 | — | `tests/fixtures/extension/` 或 `scripts/tools/`（不打包進正式擴充功能） | — | — |

### 1.3 工具（`tools/`，4 檔）

| POC 檔 | 職責 | ID | 目標路徑 | POC 證據 |
| --- | --- | --- | --- | --- |
| `check_export.py` | 核對匯出 JSON 的錨點（UTF-16 切片） | S2、B2 | `scripts/tools/check_export.py` | `test_check_export.py`(7) |
| `fetch_wiki.py` | 產生固定測試快照 | S4 | `scripts/tools/fetch_wiki.py` | — |
| `wiki_snapshot_fields.py` | 上者的欄位定義 | S4 | `scripts/tools/wiki_snapshot_fields.py` | — |
| `serve.py` | 本機靜態伺服器（e2e 頁） | S4 | `scripts/tools/serve.py` | — |

### 1.4 測試與 fixtures

| POC 路徑 | 目標路徑（08 v1.1） | 數量（PM 基線） |
| --- | --- | --- |
| `tests/backend/*.py` | `tests/unit/backend/`（chunking、context）＋`tests/integration/backend/`（analyze_api、ask_api） | 51 |
| `tests/extension/*.test.js` | `tests/unit/extension/` | 25 |
| `tests/tools/*.py` | `tests/unit/scripts/` | 7 |
| `tests/browser/{e2e.html,e2e.js,chrome_stub.js,background_mock.js}` | `tests/e2e/extension/`（替身放 `tests/fixtures/extension/`） | 手動開頁，未計入 |
| `tests/fixtures/snapshots/{baguo,maguan}.json` + README（授權） | `tests/fixtures/snapshots/`（**保留授權 README**） | — |

### 1.5 文件（`docs/reference/` 3 份＋SIT）

| POC 文件 | 本專案去處 |
| --- | --- |
| `reference/api.md` | 改寫為 [06 API 規格](../06_api_design_specification.md) |
| `reference/snapshot-contract.md` | 錨點與 ID 規則 → ADR-009 草稿（§6）＋06 §2；欄位表 → 05 §4.1 對齊（後續） |
| `reference/collection.md` | 收藏行為 → SRS-B 已涵蓋，不重複；Dashboard 操作與匯出 → 未來 README／交付指引 |
| `sit/cases/w1-05、w1-10` | 測試計畫（疑難排解線）引用作 BDD 對照 |
| `sit/results/w1-10-baseline-2026-12-09.md` | 只是「負責人口頭確認可跑」，**沒有 commit SHA、逐案結果、截圖**：只能當「曾可跑」的弱證據，不得當 MVP 驗收證據 |

---

## 2. MVP-01～18 覆蓋總表

| MVP | 需求 | POC | 說明 |
| --- | --- | --- | --- |
| 01 | 擷取反白與所在段落 | ● | collect.js + contract 測試 |
| 02 | 空選取／不支援頁面提示 | ◐ | 有 `EMPTY_SELECTION`、`NOT_IN_PARAGRAPH`；「`/analyze` 請求數 0」未量測 |
| 03 | 三卡在原頁呈現 | ◐ | 有；但回應形狀與 SRS-A 不同（衝突 #2） |
| 04 | 三卡失敗可重試 | ◐ | 有錯誤碼與連線錯誤提示；SRS-A 要求逐卡 `state` 與部分結果，POC 是全有全無 |
| 05 | 一鍵收藏 | ● | 不可變快照＋錨點＋三卡 |
| 06 | 收藏不被失敗卡住 | ◐ | 三卡失敗可收藏（☆ 收藏）；嵌入失敗情境不存在（沒有收藏時嵌入） |
| 07 | 去重 | ● | highlight_id 主鍵＝同版本同位置 |
| 08 | 重開回原段落 | ● | IndexedDB + 看原文 |
| 09 | 索引狀態與重試 | ○ | 無 `/index`、無 `index_status`、向量無 account/snapshot/版本欄 |
| 10 | 嵌入需授權 | ○ | 無授權開關 |
| 11 | 只用勾選來源 | ◐ | 檢索限請求帶來的段落 ✔；但範圍由前端決定，後端不知帳號與 DS2 |
| 12 | 索引未就緒列出可用範圍 | ○ | 無索引狀態 |
| 13 | 證據不足 | ◐ | 模型自報 `insufficient`；SRS 要求「證據不足時不呼叫生成」，POC 仍呼叫 |
| 14 | 引文顯示出處、回原句 | ● | spans → 看原文；`content_version` 欄缺（以 snapshot_id 內含版本代替） |
| 15 | 無效引文擋下 | ◐ | 有核對，但**丟棄後照常顯示**（衝突 #6） |
| 16 | 追問每輪重檢索、取消勾選不出現 | ◐ | 每次請求重檢索 ✔（無狀態）；`session_id`／來源清單未實作 |
| 17 | 只送必要資料 | ◐ | 生成只送 top_k 切片 ✔；授權開關與外送紀錄 ○ |
| 18 | 量測紀錄 | ◐ | 回傳 `timings_ms`、`models`；無持久化量測紀錄 |

小計：● 6、◐ 10、○ 2（MVP-09、10）＋MVP-12 依賴 09。

---

## 3. 缺口（SRS／BDD 要求、POC 沒做）

| # | 缺口 | ID／MVP | 建議落點 | 主責線 |
| --- | --- | --- | --- | --- |
| G-1 | 授權開關：關閉時 `/analyze`、`/index`、`/ask` 外呼 0 次；`NOT_AUTHORIZED` | S3、MVP-10、MVP-17、S-1 | `application/policies/authorization.py`，在 provider 呼叫**之前** | 後端 |
| G-2 | `POST /index` + DS2 帶版本向量 + `index_status` 與重試 | B1、S2、MVP-09、MVP-12 | `blueprints/index.py`、`application/collection/index_snapshot.py` | 後端＋AI科學家 |
| G-3 | 雲端 provider（OpenAI 生成、Google 嵌入）與 mock 故障注入 | S1、ADR-001/004/005 | `infrastructure/providers/` | AI科學家 |
| G-4 | 三卡回應改為 `cards[]{kind,state,content}`＋`model_id`＋`request_id`＋`error.retryable` | A2、MVP-03/04 | `schemas/analyze.py`；面板適配 | 後端＋工程開發2＋UIUX |
| G-5 | 證據不足在檢索階段判定、不呼叫生成；無效引文整則擋下可重試 | C2、MVP-13、MVP-15 | `application/scoped_qa/` | AI科學家 |
| G-6 | 追問 `session_id`／`turn_id`、當輪來源清單 `round_sources` | C3、MVP-16 | `schemas/ask.py`、`dashboard/scoped-qa/` | 後端＋工程開發2 |
| G-7 | 量測紀錄：每次 `/analyze`、`/index`、`/ask` 一筆 | S4、MVP-18、S-3 | `application/metering.py` | 後端 |
| G-8 | `account_id`（MVP 固定 `local`）貫穿 DS1、DS2 鍵 | S3、ADR-007 | 全線 | 全隊（先由契約定義） |
| G-9 | BDD 情境自動化（POC 只有單元／整合＋手動 e2e） | S4 | `tests/` | 疑難排解 |

---

## 4. 衝突與建議處置

> 「需拍板」欄：✅＝要使用者決定；—＝架構師建議直接採用，PM 可逕行。

### 衝突 #1 — 地端模型與嵌入 vs prd_init 3.3、ADR-001、ADR-005　✅

- **事實**：POC 三卡（`OLLAMA_MODEL`）、問答（`qwen3:4b-instruct`）、嵌入（`bge-m3`）全走本機 Ollama。prd_init 3.3 明列「在本機執行語言模型（早期 Ollama＋Qwen3 只用於可行性驗證）」為**本期不做**；ADR-001 定生成走雲端 API、ADR-005 定嵌入走 Google 雲端。
- **影響**：不只是換 URL——bge-m3 向量（1024 維）與 Google 嵌入不相容，DS2 既有向量全數要重建（約束 5）。另外 POC 的「可行性驗證」價值在於**完全離線、零外送**，換成雲端後 S3 授權檢查才真正變成必要。
- **選項**：
  - A（PM 暫定）：Ollama 只當 `ollama_provider`，**預設 mock**；W2 接 OpenAI／Google 後以雲端為展示預設。
  - B：Ollama 保留為「離線備援」寫進 ADR-004 路由。→ 違反 prd_init 3.3，需改權威來源，不建議。
  - C：完全移除 Ollama。→ 失去免金鑰的本機開發路徑。
- **建議**：A，並加兩條約束：(1) `ollama_provider` 只能由開發設定啟用，展示設定檔不得出現；(2) 嵌入版本鍵帶 provider 名（`ollama:bge-m3` vs `google:<model>`），兩者向量不得混查。寫進 ADR-010 草稿（§6）。

### 衝突 #2 — POC 快照／反白契約 vs ADR-003 錨點　—（形式）／✅（`/analyze` 回應形狀）

| 面向 | POC | ADR-003／05 §4.1／SRS | 判定 |
| --- | --- | --- | --- |
| 錨點組成 | `snapshot_id` + `paragraph_index` + `char_start/char_end` | 來源 + 保存版本 + 段落 + 字元位置 | **一致**，POC 更具體 |
| 位置單位 | **段內 UTF-16 code unit**，含起點排除終點 | 未規定 | ADR-003 缺口 → POC 補上；需固化（ADR-009） |
| `snapshot_id` | `<source_id>@oldid=<n>` 或 `@c=<段落文字雜湊>` | 05 有 `snapshot_id` 與另一欄 `content_version` | POC 把版本**編進 ID**；`content_version` 可由 ID 後綴導出，建議保留兩欄（後綴即 content_version） |
| `source_id` | 正規化 URL 的 SHA-256 前 12 碼（去 utm、oldid 等） | `source_id` 未定義生成方式 | 採 POC；12 碼碰撞風險在個人收藏規模可接受，記入重評觸發 |
| 跨段反白 | 截到起點段段尾 | 未規定 | 採 POC，06 記為限制 |
| 切片 `chunk_id` | `<snapshot_id>#<段>:<起>-<迄>`（跨段只記首段） | `chunk_id` PK、`valid` 欄 | 採格式；**但切片 ID 不能當引文錨點**（ADR-003 選項二被否決的理由）—— 引文以 `spans` 為準，POC 正是如此 ✔ |
| 三卡命名 | `blue`/`pupu`/`oji` 物件 | `kind`＝概念／影響與案例／延伸思考，`cards[]` | **衝突**：角色名是 UI 概念，不應進契約。建議契約用 `kind`（`concept`/`impact`/`reflection`），角色對應留在 cards-panel |
| `account_id` | 無 | 每表帶 | 缺口 G-8；MVP 固定 `local` |

- **建議**：錨點規則照 POC 固化為 ADR-009（改了就是全部引文重建，屬難以逆轉）；`/analyze` 回應改成 SRS-A 形狀（06 §3 標 TO-BE），面板端做 `kind → 角色` 映射。是否接受「三卡契約破壞性改版」需使用者確認，因為會動到 mascots.js 的資料入口。

### 衝突 #3 — 向量快取不分帳號、不帶版本 vs ADR-007、約束 5　—

- **事實**：`embeddings(model, text_hash)` 為主鍵，沒有 `account_id`、`snapshot_id`、`paragraph_index`、切段規則版本；註解明說「不論哪台 Chrome 送來都共用同一筆向量」。
- **距離**：
  - 約束 5：有「嵌入模型」維度 ✔；缺「帳號」「內容版本」✘。
  - ADR-007：M2 雙帳號驗收要求快取也分區；共享快取等於讓 B 帳號能以「命中與否」推知 A 帳號收藏過某段文字（時間側通道），屬跨帳號可見的灰色地帶。
  - MVP-09：DS2 每筆向量須帶 `account_id`、`snapshot_id`、`paragraph_idx`、`embed_model_version`，POC 缺欄 3 個。
  - 優點也要記住：內容定址（文字雜湊）讓重試天然冪等、不重複（MVP-09「重試不產生重複向量」）。
- **建議**：分兩層——
  1. **索引表**（DS2 權威）：`chunk(account_id, snapshot_id, chunk_id, spans, chunker_version, valid)` + `embedding(account_id, chunk_id, embed_model_version, vector)`，主鍵含 `account_id`。
  2. **內容定址快取**可保留為**同帳號內**的去重最佳化：鍵改 `(account_id, embed_model_version, text_hash)`。不跨帳號共享。
  
  這屬「索引版本鍵」決定（4 類之一），我已給意見；鍵格式寫進 06 與 ADR-009。

### 衝突 #4 — `/ask` 由前端攜帶整篇段落 vs SRS-C「後端依 selection 讀 DS2」　✅

- **事實**：POC `/ask` 請求帶 1–20 篇快照的全部段落（DS1 → Flask），後端當場切片、嵌入、檢索；Flask 無狀態。SRS-C 輸入是 `selection[{snapshot_id, content_version}]`，後端從 DS2 檢索。
- **評估**：POC 做法**不違反**約束 1（送的是本機 Flask，不是雲端；生成只送 top_k）。但一旦嵌入改走 Google，每次提問都會把整篇重新送雲端嵌入（快取命中才省），外送量與 MVP-17「只送必要資料」衝突，也做不出 MVP-09／12 的索引狀態。
- **選項**：A 照 SRS（`/index` 預先索引，`/ask` 只帶 selection）；B 保留 POC 攜帶段落，但後端只嵌入未命中快取的切片。
- **建議**：A。B 可當 W1–W2 過渡（`/index` 未完成前）。06 兩種請求都列，B 標「過渡、W3 移除」。

### 衝突 #5 — 後端位址可設成任意主機 vs ADR-001 localhost、約束 1　✅

- **事實**：`host_permissions: http://*:5001/*`，`api_config.js` 允許設成區網 IP（POC 用來讓多台 Chrome 共用一台 GPU 機）。
- **影響**：私人段落會經明文 HTTP 送到另一台機器——不是雲端供應商，但已出了「本機」邊界（DS1 → 非本機 DS2）。
- **選項**：A 收斂為 `http://127.0.0.1:5001/*`、`http://localhost:5001/*`；B 保留區網，但列為「開發模式」並在設定頁明示。
- **建議**：A。衝突 #1 改雲端模型後，「共用 GPU 機」的理由消失。

### 衝突 #6 — 無效引用編號靜默丟棄 vs MVP-15／ADR-006　—

- **事實**：`rag_service.generate_answer` 只留存在的編號，再把答案文字中出現的編號補進 `citations`；答案本文裡的 `[7]` 若不存在，**文字仍保留**並照常顯示。
- **ADR-006**：校驗不過 → 不顯示為可用、可重試。
- **建議**：校驗器改為「有任何無效編號 → `result_status=ERROR`、`code=CITATION_INVALID`、`retryable=true`」；保留 POC 的「補列漏列編號」行為（屬正常化，不是放寬）。AI科學家線處理。

---

## 5. 決策（PM 2026-12-13 定案）

> PM 判定 4 項均與 prd_init 及既有 ADR 一致、不屬需求取捨，直接定案，事後向使用者報備。實作排入 R2。

| # | 問題 | 定案 | 落點 |
| --- | --- | --- | --- |
| 1 | Ollama 定位（衝突 #1） | **A**：只當開發用 provider、預設 mock；嵌入版本鍵帶 provider 前綴；切到雲端時 DS2 全量重建 | [ADR-010](../adr/ADR-010-local-models-as-dev-only-provider.md) |
| 2 | `/analyze` 回應形狀（衝突 #2） | **改**為 SRS-A `cards[]{kind,state,content}`＋`model_id`＋`request_id`；角色映射移到面板端。破壞性變更，R2 第一項（工程開發、AI科學家、工程開發2、UIUX） | [06 §3](../06_api_design_specification.md) |
| 3 | `/ask` 輸入（衝突 #4） | **A**：只傳 selection `snapshot_id`，新增 `/index` 與 DS2；B（前端攜帶段落）只作 W1–W2 過渡，W3 移除 | 06 §4、§5 |
| 4 | 後端位址（衝突 #5） | **A**：host_permissions 只開 `127.0.0.1`／`localhost` | 06 §1 |
| — | 向量快取版本鍵（衝突 #3） | 照 §4 處置：DS2 加 `account_id`、`snapshot_id`、`chunker_version`、`embed_model_version`；內容雜湊快取只在同帳號共用 | [ADR-009](../adr/ADR-009-utf16-paragraph-offsets-and-content-derived-ids.md) |
| — | 無效引用（衝突 #6） | 照 §4 處置：整則 `CITATION_INVALID`、可重試；保留補列漏列編號 | 06 §5.2 |

---

## 6. ADR 判斷與草稿

| 草稿 | 要不要立 | 理由 |
| --- | --- | --- |
| ADR-009 錨點編碼與識別碼格式 | **要** | ADR-003 只說「段落＋字元位置」，未定單位與 ID 生成；改了等於全部引文、去重鍵、向量鍵重建（難以逆轉、影響面跨 DS1/DS2） |
| ADR-010 地端模型只作開發 provider | **要** | 澄清 prd_init 3.3 與 POC 的落差，防止日後被當成「既有決策」擴張；也訂嵌入版本鍵帶 provider |
| 衝突 #3（索引鍵） | 不另立 | 是 ADR-003/005/007 既有決策的落實，寫在 ADR-009「後果」與 06 |
| 衝突 #4、#5 | 不另立 | 拍板後回填 SRS-C／06；若選 B 才需 ADR（偏離既有決策） |

> 已於 2026-12-13 落檔為 [ADR-009](../adr/ADR-009-utf16-paragraph-offsets-and-content-derived-ids.md)、[ADR-010](../adr/ADR-010-local-models-as-dev-only-provider.md)（已接受），以下草稿保留作提案紀錄；以 `docs/adr/` 正式檔為準。

### ADR-009（草稿）: 錨點以段內 UTF-16 位置表示，識別碼由內容推導

- **狀態**: 提議中｜**日期**: 2026-12-13｜**細化**: ADR-003｜**影響**: B1–B2、C1–C3、S2、DS1、DS2
- **Context**: ADR-003 定錨點＝來源＋保存版本＋段落＋字元位置，但未定「字元」的單位與各 ID 生成方式。POC（842b0df）已實作並以 `contract.test.js`(23)、`test_chunking.py`(17)、`test_check_export.py`(7) 驗證一套規則。JS 的 `String.slice` 以 UTF-16 計算、Python 以 code point 計算，emoji 與罕用字會造成兩端位移。
- **選項**: (1) 段內 UTF-16 code unit（POC）；(2) Unicode code point；(3) 段內文字片段比對（無位置）。
- **決定**: 選 (1)。
  - `source_id` = SHA-256(正規化 URL) 前 12 hex；正規化去除 fragment 與 `utm_*`、`fbclid`、`gclid`、`mc_cid`、`mc_eid`、`oldid`。
  - `content_version` = `oldid=<n>`（維基有修訂號）否則 `c=<段落文字雜湊>`；`snapshot_id` = `<source_id>@<content_version>`。
  - 位置 = `paragraph_index`（快照內 0 起）+ `char_start`/`char_end`（段內 UTF-16、半開區間）。跨段反白截到起點段段尾。
  - `highlight_id` = `<snapshot_id>#<paragraph_index>:<char_start>-<char_end>`（即去重鍵）。
  - `chunk_id` 同格式取首段；**引文以 `spans[]` 為錨點，`chunk_id` 只是索引內部鍵**。
  - DS2 鍵：`(account_id, snapshot_id, chunk_id, chunker_version)`；向量另加 `embed_model_version`（含 provider 前綴）。
- **後果**: + 前端可直接 `slice` 校驗；去重與重試冪等。− Python 端一律經 `utf16_slice` 轉換（集中在 `domain/collection/anchor.py`）；12 碼 `source_id` 有理論碰撞。
- **重評觸發**: 支援非 `<p>` 段落結構（PDF、動態頁）；單帳號來源數 > 10⁵；`c=` 雜湊演算法需變更。

### ADR-010（草稿）: 地端模型（Ollama）只作開發與測試 provider

- **狀態**: 提議中｜**日期**: 2026-12-13｜**細化**: ADR-001、ADR-004、ADR-005｜**影響**: S1、S2、S3、DS2
- **Context**: prd_init 3.3 把本機語言模型列為本期不做，只承認早期可行性驗證；POC 全線使用 Ollama（qwen3、bge-m3）並有 51 個後端測試以其介面為前提。
- **選項**: (1) 開發用 provider、預設 mock；(2) 列為正式離線備援；(3) 移除。
- **決定**: (1)。`ollama_provider` 實作 `providers/base.py` 介面，只由開發設定啟用；展示設定與 eval 報告不得使用。嵌入版本鍵帶 provider 前綴，不同 provider 的向量不得同查。
- **後果**: + 保留免金鑰的本機開發與離線測試；+ POC 測試可改接 mock 延續。− 兩套 provider 要維持同一輸出 schema；切換雲端時 DS2 須全量重建。
- **重評觸發**: prd_init 或 PRD 改變 3.3；雲端供應商資料授權（Q-001）不通過。

---

## 變更紀錄

| 版本 | 日期 | 內容 |
| --- | --- | --- |
| v0.1 | 2026-12-13 | 初版（R1-ARCH）：POC 842b0df 元件盤點、MVP 覆蓋、缺口 9、衝突 6、ADR-009/010 草稿 |
| v0.2 | 2026-12-13 | §5 改為 PM 定案紀錄；ADR-009、010 落檔（R1-ARCH2） |
