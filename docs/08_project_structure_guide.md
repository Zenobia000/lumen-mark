# 專案結構指南 - Smart Highlight

> **版本:** v1.8 | **更新:** 2026-12-13 | **狀態:** 草稿（M1 骨架已建，MVP-STRUCT） | **負責人:** 待團隊指派
>
> **上游**：技術選型與元件切分見 [`05_architecture_and_design_document.md`](05_architecture_and_design_document.md)（§1.1 Container 清單、§1.1 Component「Flask API」、§1.2 限界上下文、§1.2.5 戰術設計、§1.3 分層）；決策見 [`adr/README.md`](adr/README.md)；驗收情境見 [`bdd/README.md`](bdd/README.md)。
>
> **讀法**：每個目錄標出**啟用里程碑**（M1／M2／M3／M4／條件式）。**到該里程碑才建立**，不要一次建出空殼。標「TO-BE」的目錄跟著 05 裡的 TO-BE 假設走，假設被推翻時一起改。

---

## 設計原則

- **一個 runtime 一個頂層目錄**：Chrome 擴充功能（C1／C2／C3）放 `extension/`，Flask API（C6）放 `backend/`。兩邊語言、工具鏈、測試方式都不同，不混在同一個 `src/`。
- **後端按限界上下文組織，再分層**：`domain/`、`application/`、`infrastructure/` 底下用同一組上下文名稱（05 §1.2），找一個功能時三層的路徑一致。
- **前端按畫面與 runtime 組織**：content script、背景 service worker、Dashboard 各一個目錄；跨 runtime 共用的錨點、去重鍵、儲存存取放 `shared/`。
- **私人資料不進版控**：本機 SQLite（DS2）、`.env`、題組原始語料與量測報告都在 `.gitignore`（ADR-002、PRD S3）。
- **穩定 ID 進檔名或註解**：測試與程式碼註解寫功能代號（`A1`、`C2`、`S1`…），讓 BDD → 程式 → 測試可以 grep 串起來。

### 命名

| 對象 | 規則 | 例 |
| :--- | :--- | :--- |
| 一般目錄、前端檔案 | `kebab-case` | `extension/src/dashboard/research-workspace/`、`citation-preview.js` |
| Python package／module | `snake_case`（Python 不能用連字號，這是唯一例外） | `backend/src/smart_highlight/scoped_qa/` |
| Python 測試 | `test_<對象>.py` | `test_citation_validator.py` |
| 前端測試 | `<對象>.test.js` | `anchor.test.js` |
| BDD 情境 | `<epic 字母>_<主題>.feature`（沿用 `docs/bdd/features/`） | `c_scoped_qa_citation.feature` |

---

## 頂層結構

```plaintext
lumen-mark/
├── .claude/                      # Claude Code harness（既有，不動）
├── VibeCoding_Workflow_Templates/# 文件模板（既有，不動）
├── .github/workflows/            # CI — 待確認（05 §5.2）；目前只有 README
├── docs/                         # 專案文件（見「文件結構」）
├── extension/                    # C1/C2/C3：Chrome MV3 擴充功能（JavaScript）          M1
├── backend/                      # C6：Flask API（Python，展示期 localhost）              M1
├── tests/                        # 全專案測試（unit／integration／e2e／fixtures，各層再分 backend／extension／scripts） M1
├── eval/                         # S4：固定題組量測與供應商比較（W2 基線、W3 三家比較） M1
├── scripts/                      # 開發與展示機腳本（啟動、重置本機資料、W6 重裝複驗）   M1
├── .env.example                  # 後端設定範本（金鑰欄位留空；真正的 .env 不提交）      M1
├── .gitignore
├── CLAUDE.md
└── README.md
```

> 根目錄的 `assets/`、`LICENSE`、`MCP_SETUP_GUIDE.md`、`PROJECT_STRUCTURE.md`、`.mcp.json.*.example` 屬 harness 既有檔案；README 目前仍是 harness 的介紹，改寫成 Smart Highlight 的 README 時再一起整理。

---

## 擴充功能結構（`extension/`）

> 技術：Chrome MV3 + JavaScript；關聯圖 Cytoscape.js（M3）。**打包工具（是否用 bundler）待確認**——下面的結構兩種都適用；不用 bundler 時 `src/` 直接被 `manifest.json` 引用。

```plaintext
extension/
├── manifest.json                     # MV3 宣告：content script、service worker、Dashboard 頁、權限
├── package.json                      # 開發依賴與測試指令（Cytoscape.js 於 M3 加入）
├── assets/icons/                     # 未建：manifest 尚未宣告圖示，需要時再建
├── src/
│   ├── content/                      # C1 內容腳本：注入原文章頁                          M1
│   │   ├── index.js                  # 進入點：監聽選取、掛載面板
│   │   ├── selection/                # A1 反白與語境擷取：選取文字、所在段落、最少來源資訊、原文位置
│   │   ├── cards-panel/              # A2/D1 三卡面板：載入、重試、部分結果、已收藏狀態、鍵盤操作
│   │   │                             #   M1 先整檔承接 POC 的 mascots.js／mascots.css，再拆；kind→角色映射放這裡
│   │   ├── save/                     # B1 收藏觸發（快照交給背景程式寫入 DS1）
│   │   └── image-pick/               # H1 選圖                                             M3
│   ├── background/                   # C3 背景 service worker（TO-BE 假設，05 §1.1）       M1
│   │   ├── service-worker.js         # 進入點
│   │   ├── message-router.js         # content script / Dashboard 訊息分派
│   │   ├── api-client.js             # 呼叫 Flask：POST /analyze、POST /ask、索引端點
│   │   └── index-jobs.js             # B1 收藏後索引狀態與失敗重試
│   ├── dashboard/                    # C2 Dashboard 擴充功能內頁（chrome-extension://）    M1 起
│   │   ├── index.html
│   │   ├── main.js
│   │   ├── snapshot-reader/          # B2/C2 快照回讀、跳回原句、複製出處                M1
│   │   ├── scoped-qa/                # C1/C3 勾選來源、提問、追問、引文列表               M1
│   │   ├── settings.js               # 後端位址等本機設定（承接 POC，單檔留在 dashboard 根目錄） M1
│   │   │                             #   拆成多檔（例如加入 R2 雲端同意開關）時再建 settings/
│   │   ├── library/                  # D2 收藏庫：瀏覽、關鍵字搜尋、標籤篩選、管理         M2
│   │   ├── research-workspace/       # D3 收藏＋勾選＋問答＋引文預覽同一畫面               M2
│   │   ├── tags/                     # F1/F2 建議標籤確認、手動修正                        M2
│   │   ├── preferences/              # F3 問卷、F4 閱讀偏好                                M2
│   │   ├── account/                  # E1 登入、會話恢復、登出、帳號設定                   M2
│   │   ├── long-article/             # G1 長文摘要、G2 段落導讀                            M2
│   │   ├── image-insight/            # H1–H3 圖像解讀、背景、延伸閱讀                      M3
│   │   ├── relation-graph/           # I2 關聯圖（Cytoscape.js）、I3 跨文閱讀指引           M3
│   │   └── writing/                  # J3 寫作工作區                                       M4
│   └── shared/                       # 跨 runtime 共用                                     M1
│       ├── domain/                   # 前端需要的領域值：Anchor、SourceVersion、DedupKey、CitationRef
│       ├── storage/                  # DS1 存取
│       │   ├── indexeddb/            # 收藏、快照、卡片（M1）、成稿（M4）；schema 版本與升級
│       │   ├── preferences-store.js  # chrome.storage.local 閱讀偏好                       M2
│       │   └── account-partition.js  # 依活動帳號分區（ADR-007，提議中）                  M2
│       ├── api/                      # 與 Flask 的請求／回應形狀（對應後端 Pydantic schema）
│       ├── a11y/                     # 焦點管理、可讀名稱（S4、D1）                        M2（S4-7、A-8）
│       └── i18n/                     # 繁中文案；錯誤提示文案待 UX 確定
                                      # 測試不放這裡，見根目錄 tests/
```

**邊界規則**
- `content/` 不直接開 IndexedDB——content script 跑在原網頁的 origin，經 `background/` 轉送（這是 C3 存在的理由；假設被推翻就把 `background/` 縮到只剩 API 轉送）。
- 金鑰不出現在 `extension/` 任何檔案；擴充功能只認得 Flask 的位址（ADR-001、PRD S1）。
- 前端不自己判斷引文是否有效——只顯示後端校驗過的結果（ADR-006）。

---

## 後端結構（`backend/`）

> 技術：Flask + Pydantic + 規則式路由；本機 SQLite（DS2）。分層與元件對應 05 §1.1「Component（zoom: Flask API）」與 §1.3。

```plaintext
backend/
├── pyproject.toml
├── src/smart_highlight/
│   ├── app.py                        # create_app()：註冊 blueprint、載入設定
│   ├── core/                         # 跨上下文共用                                      M1
│   │   ├── config.py                 # 本機設定載入；API 金鑰只在後端（S1）
│   │   ├── errors.py                 # 可恢復狀態、證據不足等錯誤型別
│   │   └── ids.py                    # 識別碼與時間來源（方便測試注入）
│   │
│   ├── domain/                       # Domain 層：規則與不變量，不 import Flask／SQLite／SDK
│   │   ├── reading/                  # 閱讀理解：三卡、長文、圖像的輸出規則（A2、G、H）
│   │   ├── collection/               # 收藏與快照：Snapshot、Anchor、DedupKey（B、S2）
│   │   ├── scoped_qa/                # 選材問答：SelectionSession、QATurn、CitationRef、EvidenceSufficiency（C）
│   │   ├── retrieval_index/          # 檢索索引：Chunk、EmbeddingVersion（S2）
│   │   ├── model_gateway/            # 模型閘道：Budget、路由規則、備援條件（S1）
│   │   ├── identity_consent/         # 帳號與同意：Account、ConsentRecord（S3；E1 於 M2）    M2
│   │   │                             #   M1 的雲端外送同意是請求欄位，檢查在 application/policies/（06 §1.2）
│   │   ├── preference/               # 讀者偏好：ReadingMode（F3/F4）                    M2
│   │   ├── knowledge_graph/          # 關係圖譜：Relation、Evidence（I）                  M3
│   │   ├── authoring/                # 寫作與發布：Draft、PublishedVersion（J3）          M4
│   │   └── public_catalog/           # 公共目錄與推薦（E2/J2）                            條件式
│   │
│   ├── application/                  # Application 層：use case 與政策
│   │   ├── policies/
│   │   │   ├── authorization.py      # 授權檢查：會話、當次選材、雲端推論／嵌入授權（S3）
│   │   │   └── budget.py             # 累計時間、token、費用上限（S1）
│   │   ├── routing/
│   │   │   ├── model_router.py       # 規則式路由：任務類型、模態、來源數、輸入長度（S1）
│   │   │   └── fallback.py           # 逾時、限流、格式錯誤才評估切換（ADR-004）
│   │   ├── reading/                  # analyze_highlight（A2）；summarize、guide（G, M2）；interpret_image（H, M3）
│   │   ├── collection/               # index_snapshot：切段 → 嵌入 → 寫入 DS2；重建（B1、S2）
│   │   ├── scoped_qa/                # ask、follow_up：選材檢索 → 生成 → 引文校驗（C1–C3）
│   │   ├── knowledge_graph/          # extract_relations、query_graph、reading_path（I1–I3）  M3
│   │   ├── authoring/                # J3                                                  M4
│   │   └── metering.py               # S4 量測紀錄：主備模型、觸發原因、延遲、token、成本
│   │
│   └── infrastructure/               # Infrastructure 層：外部實作
│       ├── web/
│       │   ├── blueprints/
│       │   │   ├── analyze.py        # POST /analyze（三卡；M3 圖像）
│       │   │   ├── ask.py            # POST /ask（選材問答、追問）
│       │   │   └── index.py          # 索引端點（名稱 TO-BE）
│       │   └── schemas/              # Pydantic 請求／回應模型；供應商回應先過這裡再進應用層
│       ├── providers/                # 防腐層：各家 API 差異擋在這裡（ADR-004、ADR-005）
│       │   ├── base.py               # 生成／嵌入 adapter 介面
│       │   ├── openai_provider.py    # W2 生成基線
│       │   ├── google_embedding.py   # W2 嵌入基線
│       │   ├── mock_provider.py      # W2 切換驗證：注入逾時、限流、錯誤格式
│       │   ├── anthropic_provider.py # W3
│       │   └── gemini_provider.py    # W3
│       ├── persistence/sqlite/
│       │   ├── connection.py         # 每個查詢都必須帶活動帳號（ADR-007）
│       │   ├── migrations/           # 表結構版本（05 §4.1 ER）；已建（README），W2 隨 /index 寫第一支
│       │   ├── vector_repository.py  # 切段、向量（含嵌入版本）、段落定位
│       │   └── relation_repository.py# 私人關係與證據                                     M3
│       └── auth/                     # 帳號服務 adapter（Supabase Auth 候選，Q-004）       M2
└── instance/                         # 本機 SQLite 檔與執行期資料 —— 不提交（.gitignore）；執行期自動建立，不預建
                                      # 測試不放這裡，見根目錄 tests/
```

**邊界規則**
- `domain/` 不 import `flask`、`sqlite3`、任何供應商 SDK；`application/` 只透過 `infrastructure/providers/base.py` 的介面呼叫模型（05 §1.1 Component 檢查清單）。
- 授權檢查放在 `application/policies/`，推論、嵌入、檢索的 use case **都先呼叫它**，不能在 blueprint 裡各寫一份（PRD S3、BLK 阻擋缺陷）。
- 引文校驗只有一處：`application/scoped_qa/`；`reading/`、`knowledge_graph/` 要引用時呼叫同一個校驗器（ADR-006）。
- 新供應商只加 `infrastructure/providers/` 一個檔，不改 `application/`。

---

## 測試結構（`tests/`）

> 使用者要求（2026-12-13）：測試集中在根目錄，依層級分，再依 runtime 分。POC 測試的搬遷對照見 [POC 元件對照](integration/poc-component-map.md) §1.4。

```plaintext
tests/
├── unit/                             # 純邏輯，無網路、無真實 provider
│   ├── backend/                      # domain/、application/（切片、錨點、引文校驗、路由）    ← POC test_chunking、test_context
│   ├── extension/                    # 錨點還原、去重鍵、ID 規則、帳號分區（*.test.js）      ← POC tests/extension/
│   └── scripts/                      # scripts/tools/ 的工具                                 ← POC tests/tools/
├── integration/                      # 跨元件，但外部服務用替身
│   ├── backend/                      # Flask test client + 暫存 SQLite + mock provider        ← POC test_analyze_api、test_ask_api
│   ├── extension/                    # background ↔ IndexedDB ↔ Dashboard（chrome 替身）；已建，W2
│   └── scripts/                      # 未建：M1 沒有跨元件的工具測試
├── e2e/                              # 使用者旅程；BDD 步驟定義也放這層（框架待確認）
│   ├── backend/                      # docs/bdd/features/*.feature 的後端步驟；已建，W3–W4（test.sh 尚未掃此層）
│   ├── browser/                      # 瀏覽器串接頁 e2e.html／e2e.js＋替身 chrome_stub.js、background_mock.js ← POC tests/browser/
│   ├── manual/                       # 手動 E2E：示範腳本對照與 SIT 案例（結果寫 docs/sit/results/） ← POC docs/sit/cases/
│   └── scripts/                      # 未建：展示機重裝重跑放 scripts/demo-machine/
├── fixtures/                         # 共用測試資料
│   ├── snapshots/                    # 固定快照（保留授權 README）                           ← POC tests/fixtures/snapshots/
│   ├── backend/                      # 已建：provider 錄製回應等後端共用資料（ADR-011：測試不打網路）；替身目前寫在各測試檔（例如 test_ask_api.py 的 FakeOllama）
│   └── extension/                    # 未建：擴充功能共用測試資料；e2e 替身目前在 e2e/browser/，demo_data.js 在 extension/src/dashboard/
└── __init__.py                       # 放 Python 測試的資料夾一路都是 package（子資料夾沒有 __init__.py，unittest 會略過）；沒有 conftest，框架是 unittest＋node --test
```

**規則**
- 框架：Python 用 stdlib `unittest`、JS 用 `node --test`，不用 pytest（PM 決定，見 [07](07_test_strategy_and_plan.md) QA-Q6）。統一入口是 `scripts/test.sh`／`scripts/test.ps1`，以 `PYTHONPATH=backend/src` 執行；暫存 SQLite、假 provider 等由各測試檔自己在 `setUp` 建立。
- 測試標註真實服務或測試替身（MVP 驗收要求）；`unit/` 一律替身。
- 檔名帶穩定 ID 或對象：`test_citation_validator.py`、`anchor.test.js`；情境測試在 docstring／describe 寫 `C2`、`MVP-15`。
- 大型 HTML fixture（例如維基頁面）下載後不提交，由 `scripts/tools/` 抓取。

---

## 量測結構（`eval/`）

> S4 固定題組，以及 W2 基線、W3 三家比較與嵌入複評（PRD 3.2、ADR-004、ADR-005）。

```plaintext
eval/
├── question-sets/                    # 題組定義（版本號、任務別、分母）；授權語料本身不提交，只放索引或雜湊
├── runners/                          # 呼叫後端跑題組，記錄環境、模型、設定、真實服務或測試替身
├── rubrics/                          # 人工核對準則：三卡原意、引文定位、證據涵蓋
└── reports/                          # 產出的量測報告 —— 不提交（.gitignore），要保存的結果寫進 docs
```

> 題組與語料的授權與存放方式待 Q-001。在定案前，`question-sets/` 只放結構與版本紀錄。

---

## 腳本（`scripts/`）

```plaintext
scripts/
├── dev-backend.(sh|ps1)              # 本機啟動 Flask
├── reset-local-data.(sh|ps1)         # 清空 backend/instance/ 的 SQLite（不碰瀏覽器 DS1）
├── tools/                            # 開發與核對工具（承接 POC tools/）                    M1
│   ├── check_export.py               # 核對 Dashboard 匯出的錨點（UTF-16 切片）
│   ├── fetch_wiki.py                 # 產生固定測試快照
│   ├── wiki_snapshot_fields.py       # 上者的欄位定義
│   └── serve.py                      # 本機靜態伺服器，開 tests/e2e/browser/ 串接頁（自動化改用 scripts/test-e2e.mjs）
├── demo-machine/                     # 展示機重裝複驗步驟；已建（README）                 W4（MVP）
└── task-dag/                         # 由 WBS＋SRS 產生任務相依圖與開票清單（PM 工具）     已建
```

> 展示機是 Windows 還是其他系統待確認（05 §5.1.1），所以腳本先兩種副檔名都列。

---

## 文件結構（`docs/`）

```plaintext
docs/
├── archive/
│   ├── prd_init.md                       # 權威來源（不改寫）
│   └── Smart Highlight 功能架構圖.pdf      # 權威來源
├── 02_project_brief_and_prd.md
├── 05_architecture_and_design_document.md
├── 06_api_design_specification.md        # API 契約說明（欄位以 backend/.../schemas/ 為準）
├── 07_test_strategy_and_plan.md          # 測試策略、分層與入口 scripts/test.*
├── 08_project_structure_guide.md         # 本文件
├── 16_wbs_development_plan.md            # MVP 四週 WBS 與工作包
├── 16_wbs_task_dag.html                  # 任務相依圖（由 scripts/task-dag/ 產生，含 GitHub 票號）
├── adr/                                  # 一決策一檔，索引 README.md
├── bdd/
│   ├── README.md                         # 標籤約定、Feature↔US 對照、統計
│   └── features/*.feature                # 情境本體；tests/e2e/ 的步驟定義指向這裡
├── integration/                          # 外部來源（POC 等）的盤點與對照
├── lessons-learned/                      # 除錯經驗庫：<類別>-<序號>-<主題>.md，索引 README.md；每份附「給 AI 的處理步驟」
├── sit/
│   └── results/                          # SIT 實跑結果（一次一份，附 commit SHA）；案例本體在 tests/e2e/manual/
├── srs/                                  # 模組 SRS（SRS-A～J、S），索引 README.md
│   ├── mvp/                              # MVP 總覽：排程、示範腳本、驗收
│   └── full/                             # 完整版 SRS
└── ux/                                   # 畫面狀態與缺口稽核（UIUX）
```

> 模板資料夾 `VibeCoding_Workflow_Templates/` 裡的編號沿用到 `docs/`（02、05、08…）；ADR 與 BDD 因為是一檔多份，改用資料夾。

---

## 功能代號 → 路徑速查

| 代號 | 擴充功能 | 後端 |
| :--- | :--- | :--- |
| A1 | `extension/src/content/selection/` | — |
| A2 | `content/cards-panel/` | `application/reading/`、`blueprints/analyze.py` |
| B1／B2 | `content/save/`、`background/index-jobs.js`、`shared/storage/indexeddb/`、`dashboard/snapshot-reader/` | `application/collection/`、`blueprints/index.py` |
| C1／C3 | `dashboard/scoped-qa/` | `application/scoped_qa/`、`blueprints/ask.py` |
| C2 | `dashboard/snapshot-reader/` | `application/scoped_qa/`（引文校驗） |
| D1–D3 | `content/cards-panel/`、`dashboard/library/`、`dashboard/research-workspace/` | — |
| E1 | `dashboard/account/`、`shared/storage/account-partition.js` | `domain/identity_consent/`、`infrastructure/auth/` |
| F1–F4 | `dashboard/tags/`、`dashboard/preferences/`、`shared/storage/preferences-store.js` | `domain/preference/`；F1 分類於 `application/collection/` |
| G1–G2 | `dashboard/long-article/` | `application/reading/` |
| H1–H3 | `content/image-pick/`、`dashboard/image-insight/` | `application/reading/` |
| I1–I3 | `dashboard/relation-graph/` | `application/knowledge_graph/`、`persistence/sqlite/relation_repository.py` |
| J3 | `dashboard/writing/` | `application/authoring/`；DS4／公開文章頁技術待確認 |
| E2／J1／J2 | — | `domain/public_catalog/`；位置在啟動前另定（Q-006～Q-008） |
| S1 | — | `application/routing/`、`application/policies/budget.py`、`infrastructure/providers/` |
| S2 | `shared/domain/`（Anchor） | `domain/collection/`、`domain/retrieval_index/`、`persistence/sqlite/` |
| S3 | `shared/storage/account-partition.js` | `application/policies/authorization.py` |
| S4 | `shared/a11y/` | `application/metering.py`、`eval/` |

---

## `.gitignore` 需新增

現有 `.gitignore` 已含 `.env`、`node_modules/`、`__pycache__/`、`venv/`。開始寫程式時補上：

```gitignore
# Smart Highlight 本機私人資料（DS2）與量測輸出
backend/instance/
*.sqlite
*.sqlite3
eval/reports/
# 擴充功能打包輸出（若採 bundler）
extension/dist/
```

---

## 待確認（影響結構）

| 項目 | 影響的目錄 | 對應 |
| :--- | :--- | :--- |
| 背景 service worker 是否採用、職責切分 | `extension/src/background/` | 05 §1.1 C3（TO-BE 假設） |
| 擴充功能是否用 bundler | `extension/package.json`、`extension/dist/` | 本文件新增，未有 Q-ID |
| BDD 執行框架待定；若選 pytest 系需另開 ADR（現行測試只用 unittest＋`node --test`） | `tests/e2e/` | 本文件新增，未有 Q-ID |
| 快取位置與技術 | 可能新增 `infrastructure/cache/` | Q-004 |
| SQLite 向量檢索方式 | `persistence/sqlite/vector_repository.py` | 05 §1.4 |
| 帳號服務 | `infrastructure/auth/` | Q-004、ADR-007（提議中） |
| DS3、DS4、公開文章頁、J1 MCP 的落點 | 可能新增頂層目錄（例如 `public-site/`） | Q-005～Q-008 |
| CI | `.github/workflows/` | 05 §5.2 |

---

## 演進原則

- 這是起點：到該里程碑才建目錄，沒用到的目錄不先建。
- 新增**頂層**目錄（例如條件式功能需要獨立部署的服務、公開文章頁）時，寫一份 ADR 並更新本文件。
- `domain/` 下的上下文名稱跟 05 §1.2 保持一致；05 改上下文劃分時，本文件與程式目錄同步改。

---

## 變更紀錄

| 版本 | 日期 | 內容 |
| :--- | :--- | :--- |
| v1.0 | 2026-12-12 | 初版：依 05 技術選型與元件切分提出 monorepo 結構（`extension/`、`backend/`、`eval/`、`scripts/`） |
| v1.1 | 2026-12-13 | 承接 POC 842b0df：測試移到根目錄 `tests/{unit,integration,e2e,fixtures}`、各層再分 backend／extension／scripts（使用者要求）；新增 `scripts/tools/`；`cards-panel/` 先承接 `mascots.js`；新增 `dashboard/settings/`；文件結構補 06 與 `integration/` |
| v1.3 | 2026-12-13 | 測試結構改成符合現況（QA-Q6）：拿掉 `conftest.py`／pytest 的寫法，改寫成 unittest＋`node --test`、Python 測試資料夾的 `__init__.py`、統一入口 `scripts/test.*`；`fixtures/backend/` 標為預留 |
| v1.2 | 2026-12-13 | 測試結構的 e2e 路徑對齊實際目錄（R2-QA）：`e2e/extension/` → `e2e/browser/`（替身 `chrome_stub.js`、`background_mock.js` 一起放這裡）；新增 `e2e/manual/`（POC `docs/sit/cases/`）；`serve.py` 說明改指 `tests/e2e/browser/` |
| v1.4 | 2026-12-13 | 待確認表的 BDD 執行框架列不再舉 pytest-bdd 為例：框架待定，選 pytest 系要另開 ADR（不引入新依賴） |
| v1.5 | 2026-12-13 | MVP-STRUCT：建出 M1 目錄（各附 README）：`persistence/sqlite/migrations/`、`tests/integration/extension/`、`tests/e2e/backend/`、`tests/fixtures/backend/`、`scripts/demo-machine/`、`.github/workflows/`。不建：`assets/icons/`、`shared/a11y/`、`domain/identity_consent/`（M2）、`instance/`（執行期建立）、`tests/integration/scripts/`、`tests/e2e/scripts/`、`tests/fixtures/extension/`；`settings.js` 留在 dashboard 根目錄。樹狀圖逐項標註已建／未建 |
| v1.6 | 2026-12-13 | 文件結構補 `lessons-learned/`（R3 除錯經驗庫，檔名依情境分類 connectivity／config／extension／provider） |
| v1.7 | 2026-12-13 | 文件結構樹對齊 main 3de7c83 的實際追蹤檔：補 `07`、`16`、`sit/`、`srs/`、`ux/`；檔案依編號、資料夾依字母排序，修正 `bdd/` 提前以 `└──` 收尾；本機截圖 `docs/測試畫面/` 未追蹤，不列 |
| v1.8 | 2026-12-13 | 補 `scripts/task-dag/`（相依圖與開票清單產生器）與 `docs/16_wbs_task_dag.html` |
