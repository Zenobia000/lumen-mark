# 測試策略與計畫（M1）

> **版本:** v0.3 | **更新:** 2026-12-13 | **狀態:** 草稿（R1-QA、R2-QA）
>
> **讀者**：工程開發、AI科學家、之後接 CI 的人。這份是 L3 工程文件。
> **來源**：[PRD](02_project_brief_and_prd.md)（BLK-1～4、S1–S4）、[BDD](bdd/README.md)、[MVP 總覽](srs/mvp/README.md)、[SRS-A／B／C／S](srs/README.md)、[UX 缺口稽核](ux/m1-ui-states-and-gaps.md)、模板 [`07_module_specification_and_tests`](../VibeCoding_Workflow_Templates/07_module_specification_and_tests.md)（TDD 循環與 TC 格式沿用模板，本文件不重抄）。
> **基準 commit**：v0.1 為 `feat/poc-integration` @ `81d9326`；v0.2 為 `feat/m1-r2` @ `3a39f5c`。POC 基線 `Gigizzzzzzz/SmartHighlight` develop @ `842b0df`。

---

## 1. 範圍與原則

- 範圍：M1 功能 `A1 A2 B1 B2 C1 C2 C3` 與共用能力 `S1 S2 S3 S4`。D／E／F／G 以後不在本輪。
- **tests/ 只驗確定性行為**，模型品質放 `eval/`（§8），不進 CI 綠燈。
- 一律用測試替身取代外部服務（模型、嵌入、Chrome API）。**真實服務只出現在手動 E2E 與 eval**，報告必須標明用的是真實服務還是替身。
- 阻擋缺陷 BLK-2（未授權外送）、BLK-4（無效引文通過驗證）出現一次就擋 M1。BLK-1、BLK-3 在 MVP 不適用（單一使用者、沒有公開頁），M2 起加入。
- 框架沿用 stdlib `unittest` 和 `node --test`，**不加新依賴**（PM 決定）。需要新依賴的項目列在 §10 待決。

## 2. 測試金字塔

| 層 | 範圍 | 工具 | 執行指令（repo 根目錄） | 目錄 | 外部服務 |
| --- | --- | --- | --- | --- | --- |
| **Unit** | 純邏輯：切段、UTF-16 位置、引文校驗、schema、選材收集、契約（錨點、版本、去重鍵）、API 位址正規化、匯出核對 | unittest／node --test | `scripts/test.sh --layer unit` | `tests/unit/{backend,extension,scripts}` | 不碰網路、不碰檔案系統以外的狀態 |
| **Integration** | 大模組邊界：Flask `/analyze`、`/ask`（test client）＋暫存 SQLite＋假模型；擴充功能 background ↔ storage、content ↔ background 訊息 | unittest＋Flask test client；node --test | `scripts/test.sh --layer integration` | `tests/integration/{backend,extension}` | 模型／嵌入一律替身（`unittest.mock.patch` 換掉 `urlopen` 或 provider） |
| **E2E（自動）** | 真實 Chrome 頁面載入 content script、背景收藏服務、真實 IndexedDB；後端與 Chrome 訊息用替身 | Chrome headless＋CDP（`scripts/test-e2e.mjs`） | `scripts/test.sh --layer e2e` | `tests/e2e/browser/` | 三卡回應為固定替身；不需要後端 |
| **E2E（手動）** | MVP 8 步示範腳本、SIT 案例；真實擴充功能＋本機 Flask＋真實模型 | 人工＋紀錄表 | §7.2 | `tests/e2e/manual/`；結果寫 `docs/sit/results/` | **只有雲端 provider 的結果算 MVP 驗收證據**（ADR-010）；紀錄 SHA、provider、模型 ID |
| **AI 品質（金字塔外）** | 三卡貼合原意、檢索命中、引文是否支持論點、證據不足回應、供應商比較 | `eval/runners/`（尚未寫） | 手動或排程 | `eval/` | 真實服務或替身，報告必須標明 |

比例目標：unit 為主體，每個 M1 代號至少有一支 unit；每個大模組（§6）至少一支 integration；E2E 只放跨 runtime、替身無法代表的旅程。

## 3. 目錄與撰寫規則

```plaintext
tests/
├── unit/
│   ├── backend/      test_*.py      import smart_highlight.*（PYTHONPATH=backend/src）
│   ├── extension/    *.test.js      require("../../../extension/src/...")
│   └── scripts/      test_*.py      scripts/tools 的工具
├── integration/
│   ├── backend/      test_*.py      Flask test client＋暫存 SQLite＋假模型
│   └── extension/    *.test.js      （尚無，§6）
├── e2e/
│   ├── browser/      e2e.html／e2e.js 與替身
│   └── manual/       示範腳本對照與 SIT 案例（POC docs/sit/cases）
└── fixtures/         snapshots/*.json 進版控；維基 HTML 不進版控（.gitignore）
```

規則（違反時入口腳本會擋下或數字會對不上）：

1. **Python 子資料夾要有 `__init__.py`。** unittest 在 Python 3.12 不會掃進非 package 的子資料夾，測試會**靜默消失**（實測：兩支只跑一支，仍回 OK）。`scripts/test.*` 遇到這種資料夾直接判 FAIL。
2. 後端測試用 `smart_highlight.*` 絕對 import，不用 `sys.path.insert(parents[N])`。這種寫法搬一層目錄就會壞。`tests/unit/scripts/test_check_export.py` 目前仍用 `parents[3]/scripts/tools`，因為 `scripts/tools` 不是 package，暫時保留。
3. 檔名：Python 用 `test_*.py`，JS 用 `*.test.js`。同一層 backend 與 extension 可以有同名檔，入口腳本會分開跑。
4. 測試讀 fixture 用 `Path(__file__).resolve().parents[2] / "fixtures"`（unit／integration 都是兩層）。
5. 測試名稱寫行為，不寫實作（沿用 POC 慣例，例如 `test_only_selected_snapshots_are_searched`）。
6. **每支新測試，在 §5 對照表標上它驗的代號**。BLK 相關測試，名稱或 docstring 寫上 `BLK-n`，CI 才能單獨挑出來跑。

## 4. 統一入口：`scripts/test.sh`／`scripts/test.ps1`

兩支行為相同，可以從 checkout 的任何位置執行（會自動 `cd` 到 git 根目錄）。

```bash
scripts/test.sh                                    # unit → integration，backend / extension / scripts 全跑
scripts/test.sh --layer unit                       # 只跑一層
scripts/test.sh --layer integration --target backend
scripts/test.sh --strict                           # 沒有測試的資料夾也算 FAIL（給 CI）
scripts/test.sh --layer e2e                        # 瀏覽器串接頁（§7.1）；all 不含 e2e
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test.ps1 [-Layer unit|integration|e2e|all] [-Target backend|extension|scripts|all] [-Strict]
```

- 每個 `tests/<layer>/<target>/` 會自動判斷要跑哪一種：有 `test_*.py` 就跑 `python -m unittest discover`，有 `*.test.js` 就跑 `node --test --test-reporter=spec`，兩種都有就兩種都跑。新增測試**不用改腳本**。
- 開頭印出 commit、分支、Python／Node 版本（要當證據）；結尾每個 suite 印一行 `PASS/FAIL/SKIP ran= pass= fail= error= skipped=`，最後是 `== RESULT: PASS|FAIL`。
- Exit code：`0` 全部通過（或略過）；`1` 任一 suite 失敗；`2` 參數或環境錯誤（PowerShell 參數**名稱**打錯時，是 PowerShell 自己回 1）。`--layer e2e` 缺 Chrome 或 fixture 時印下載指示、`RESULT: NOT RUN`、exit `2`，**不會當成通過**；加 `--strict` 則是 FAIL、exit `1`。
- 以下也判 FAIL：unittest 找不到測試（exit 5）、有子資料夾缺 `__init__.py`、找不到 python／node；加 `--strict` 時，資料夾不存在或 node 跑 0 支也判 FAIL。

**Windows 注意事項（腳本已處理）**

| 陷阱 | 處理方式 |
| --- | --- |
| cp950 主控台印中文測試名稱時，Python 拋 `UnicodeEncodeError` | 設 `PYTHONUTF8=1`、`PYTHONIOENCODING=utf-8`；PowerShell 暫時把 `[Console]::OutputEncoding` 設成 UTF-8 |
| `python3` 是 Microsoft Store 的假捷徑 | 只採用能真的執行 `import sys` 的直譯器；可以用環境變數 `PYTHON`／`NODE` 指定 |
| Git Bash 下 `PYTHONPATH` 的 `:`／`;` 分隔與路徑轉換 | 只放一個相對路徑 `backend/src`，**會覆蓋**原本的 `PYTHONPATH` |
| PowerShell 5.1 讀沒有 BOM 的 UTF-8 腳本會當成 ANSI | `.ps1` 只用 ASCII；不用 `?:`、`??`、`&&` |
| PowerShell 5.1 把原生程式的 stderr 包成 ErrorRecord | 用 `ErrorActionPreference=Continue`，exit code 看 `$LASTEXITCODE` |
| 換行 | `.gitattributes` 是 `* text=auto eol=lf`。LF 的 `.ps1` 在 5.1 可以正常執行，不必另設 CRLF |

## 5. 功能代號 → 測試對照

「POC 已有」= 從 POC 搬過來（數量見 §9），或這輪新增且已在 `81d9326` 通過。「缺口」編號見 §5.1。

| 代號 | Unit（現有） | Integration（現有） | E2E／BDD 情境 | 缺口 |
| --- | --- | --- | --- | --- |
| **A1** 反白取得三卡 | `unit/backend/test_context.py`（3：語境欄位）；`unit/extension/contract.test.js`：highlight_id、`text[74:84]`、前後語境各 30 字、emoji／罕用字 UTF-16、語境不切在 emoji 中、位置超出／段落不存在／缺網址時拒絕 | `integration/backend/test_analyze_api.py`：回傳三卡、只收長度上限內的選取、語境＋schema 一次送給模型、無效選取回穩定錯誤碼、非 JSON content-type 拒絕 | e2e：三卡固定回應顯示、反白標題回 `NOT_IN_PARAGRAPH`。a「反白一段文字後得到三張解釋卡」「同一個詞在不同段落…」「空選取時提示」「不支援的頁面」「**送往雲端的內容只包含獲准的語境**（BLK-2）」 | TG-01、TG-02、TG-10 |
| **A2** 異常與部分結果 | — | `test_analyze_api.py`：模型回無效 JSON 或卡片不齊時拒收、連線錯誤沿用錯誤 envelope、無效 JSON 與無效請求分開回報、未預期錯誤不洩漏例外細節 | a「雲端服務異常時顯示狀態且可重試」（逾時／限流／格式錯誤）「只產生部分卡片時標示為部分結果」「人工核對三卡品質」(@measure → eval) | TG-06 |
| **B1** 收藏與回讀 | `contract.test.js`：維基 oldid 當版本、網址正規化、同文不同網址同一個 source_id、內容不變版本不變、時間帶時區、快照保存完整正文（blocks）、blocks 不合法回 `INVALID_CAPTURE`；`unit/scripts/test_check_export.py`（7：UTF-16 位置核對、RAG 快照匯出） | （extension 端尚無，§6） | e2e：收藏寫入 IndexedDB、重新開啟資料庫仍找得到、回讀資料通過契約核對、保留語境與來源、完整正文與 RAG 段落一一對應。b「一鍵收藏…」「重開 Chrome 後回到原段落」（手動步 4）「三卡或嵌入失敗時仍可收藏」「**未授權雲端嵌入時仍保留收藏**（BLK-2）」「重試後同一份快照完成索引」 | TG-01、TG-07、TG-12 |
| **B2** 去重與版本 | `contract.test.js`：同位置收藏兩次 → 同一個 highlight_id、內容改變產生新版本、不同文章同一個詞 → 同一個 knowledge_id、詞的正規化、知識組保存三張小卡 | — | e2e：同位置收藏三次只有一筆、**同時送出兩次仍只有一筆**、不同位置共用同一份快照、知識組不重複、反向索引、刪除時保留還在用的知識組。b「連按收藏只產生一筆紀錄」「原網頁改版後，快照中的反白仍在原段落」「同一段落在不同版本各自保存」 | TG-09（改版） |
| **C1** 限定來源問答 | `unit/backend/test_scoped_sources.py`（1：只切勾選的快照）；`test_chunking.py`（17：句界、overlap、合併短段、不跨章節、UTF-16 span、真實快照回對原文） | `integration/backend/test_ask_api.py`：只檢索勾選的快照（嵌入輸入不含未勾選文章）、編號段落＋schema 送給模型、回報證據不足、無效請求／全空白段落拒絕、模型無法連線、模型輸出無效 | c「只針對勾選的文章提問」「**同一題切換選材時，引文只來自當輪核准來源**（BLK-2）」「證據不足時提示補選」「索引未就緒時顯示可用範圍」「資料狀態異常時清楚標示」；手動步 5、8 | TG-02、TG-03、TG-07 |
| **C2** 引文與回查 | `unit/backend/test_citation_validator.py`（7，R2 改寫：答案文字或 citations 有無效編號就**整則拒絕**、沒有檢索結果時任何引文都無效、補上有效但漏列的編號、去重排序） | `test_ask_api.py`：引文指回快照、長段落切段後 span 指回原文、短段落合併、**無效引用編號整則回 `CITATION_INVALID`**、補上漏列的有效編號 | c「引文顯示出處並能回到快照原句」「每則引文都能開到正確段落」(@measure)「**無效的引用編號被擋下**（BLK-4）」；手動步 6 | **TG-04**、**TG-05** |
| **C3** 追問 | — | `test_ask_api.py`：`test_follow_up_after_unselecting_a_source_never_returns_it`（R2，後端跨輪） | c「同範圍追問每輪顯示當輪來源」「**取消勾選的文章不出現在下一輪**（BLK-2）」；手動步 7 | **TG-03**（前端部分） |
| **S1** 模型路由與預算 | `unit/extension/api-config.test.js`（3：位址正規化、清空回本機、沒開權限的位址擋下）；`version.test.js`（manifest 與後端版本號一致） | `test_ask_api.py`／`test_analyze_api.py`：`num_gpu` 系列（Ollama 專用） | s「主路徑異常時只在預算內切換備援」「無法在範圍內切換時停止外呼…」「**供應商金鑰不外露**」「**只送任務所需的資料**（BLK-2）」 | TG-01、TG-02、TG-06、TG-08 |
| **S2** 快照、索引、引用 | `test_chunking.py`（span／chunk_id 穩定） | `test_ask_api.py`：重用段落向量快取、重啟後經 SQLite 還在、快取依嵌入模型分開、可關閉快取、快取檔壞掉不影響回答 | s「重建或更換索引後引文仍定位到保存版本」「來源改版或刪除後舊結果不再被當成有效」 | TG-07、TG-09 |
| **S3** 資料最小化與同意 | — | — | M1：MVP 的「授權開關」（SRS-S）；s「拒絕或撤回授權後不再傳送」標 @M2 | **TG-01** |
| **S4** 品質、可靠性、無障礙 | schema 驗證（三卡／答案）分散在 A2、C1 | `test_analyze_api.py`、`test_ask_api.py` 的無效模型輸出 | s「未通過格式與引用校驗的結果不顯示為可用」「量測可重跑並留下完整紀錄」(@measure → eval)；a11y 情境標 @M2 | TG-04、TG-11 |

### 5.1 缺口清單（依風險排序）

BLK 排最前；同等級內，排在示範腳本會先卡住的前面。「誰」是建議主責，由 PM 指派。

| # | 等級 | 缺口 | 現況證據 | 要補的測試（層） | 建議主責 |
| --- | --- | --- | --- | --- | --- |
| **TG-01** | **BLK-2** | **授權先行不存在**：`application/policies/` 只有 `__init__.py`，`/analyze`、嵌入、`/ask` 都沒有授權開關 | `grep authoriz/consent backend/src` 無結果。目前 provider 是本機 Ollama，所以還沒有真的外送；**一換成 OpenAI／Google 就會直接外送** | unit：policy 判定。integration：開關關閉 → 假 provider 收到的請求數 = 0，回可恢復狀態（FR-A-05、FR-B-04）。要先有功能 | 工程開發（policy）＋AI科學家（provider 呼叫點） |
| **TG-02** | **BLK-2** | **最小外送只驗了「有送」，沒驗「沒多送」** | `test_ollama_receives_selection_context…` 只檢查送了什麼；`test_only_selected_snapshots_are_searched` 只檢查嵌入輸入；生成請求沒有「排除內容出現 0 次」的斷言 | integration：攔截 provider payload，斷言收藏、其他段落、未勾選文章、卡片的出現次數 = 0（FR-A-04、FR-B-05、FR-C-02） | AI科學家 |
| **TG-03** | **BLK-2** | **跨輪選材沒有測試**：換選材、取消勾選後追問 | 後端每次請求無狀態，但沒有「連續兩次 `/ask`」的測試；前端每輪的來源清單見 UX G-04 | integration：同一題先勾 A+B 再只勾 A → 第二輪的 retrieved、citations、送出段落中 B 出現 0 次（FR-C-04、FR-C-14）。前端的部分見 TG-12。**R2 進度**：後端跨輪測試已併入 `feat/m1-r2`（`test_follow_up_after_unselecting_a_source_never_returns_it`），斷言第二輪 retrieved、citations 只有 B，送出內容不含 `八國聯軍`。**QA 複核發現盲點**：A 的第 2 段「辛丑條約規定賠款四億五千萬兩。」不含這個字串，又在不同章節、不會和第 1 段合併成同一塊，所以只有這段外送時測試照樣通過。建議改成逐段斷言 A 的每段文字與 `src_a` 都不出現在送出內容。前端未做 | AI科學家（後端）＋工程開發2（前端） |
| **TG-04** | **BLK-4** | **答案文字裡的無效編號沒有被擋下**：validator 只從 `citations` 拿掉，`answer` 仍保留 `[9]` | `ask.py:179` 原樣回傳 `result.answer`；`test_drops_citation_numbers_that_do_not_exist` 只斷言 `citations == [2]`；UX G-03 確認畫面上 `[9]` 原樣留成文字 | **規格已定**（架構師，poc-component-map 衝突 #6；PM R2 決定）：整則回 `CITATION_INVALID`、可重試，並保留「漏列的有效編號補進 citations」。**R2 進度**：修正已併入 `feat/m1-r2`（750cc5b），`test_rejects_answer_with_citation_numbers_that_do_not_exist` 等測試在 3a39f5c 通過；前端顯示見 TG-05 | AI科學家 |
| **TG-05** | **BLK-4** | 前端只該顯示後端校驗過的編號（08 邊界規則） | `extension/src/dashboard/scoped-qa/ask.js:210` 自己用 regex 切 `[n]`，不是 module，node 無法單元測 | unit：渲染函式只把 `citations` 裡的編號做成引文；需要把渲染函式抽出來 export | 工程開發2 |
| TG-06 | 高 | A2／S1：逾時、限流（429）、重試、部分結果、預算內切換都沒有測試 | 現有只有無效 JSON、連線錯誤 | integration：`mock_provider.py` 注入逾時、429、格式錯誤 → 各自的狀態碼與錯誤 envelope；重試後完整三卡 | AI科學家 |
| TG-07 | 高 | B1／S2：沒有 `/index` 與索引狀態；DS2 快取只用 `model + text_hash` 當 key，沒有 `account_id`、`snapshot_id`、`paragraph_idx`、`embed_model_version`（FR-B-06） | `embedding_cache.py`；MVP 系統形狀有 `POST /index` | 功能補上後：schema test（缺欄 0 筆）、重試不產生重複向量 | 工程開發 |
| TG-08 | 中 | S1：金鑰不外露沒有測試（目前沒有金鑰，換雲端後必要） | — | unit：`extension/` 不含金鑰樣式；integration：錯誤回應不帶金鑰與例外細節（後半已有 `test_unexpected_failure_returns_json_without_exception_details`） | 工程開發 |
| TG-09 | 中 | S2／B2：來源改版或刪除後，舊向量不再回傳；重建索引後引文仍指向保存版本 | — | integration：同一個 source 換新 snapshot_id，舊的切段不出現在 retrieved | AI科學家 |
| TG-10 | 中 | A1：空選取、不支援頁面時 `/analyze` 請求 = 0 | e2e 只有反白標題的錯誤 | e2e：替身 background 記錄請求次數 | 工程開發2 |
| TG-11 | 中 | S4：每次 `/analyze` 一筆量測紀錄（MVP-18）；`eval/runners` 還沒寫 | `eval/` 只有 README | integration：紀錄欄位齊全；eval 見 §8 | AI科學家 |
| TG-12 | 中 | 擴充功能沒有 node 層的 integration：background ↔ storage、content ↔ background 訊息只有瀏覽器 e2e 涵蓋 | `tests/integration/extension/` 不存在 | 見 §6 第 3、4 項 | 工程開發2 |
| TG-13 | 低 | `scripts/tools/serve.py` 啟動訊息仍印舊路徑 `extension/dashboard/dashboard.html` | serve.py `main()` | 不需要測試，順手改字串 | 工程開發2 |

## 6. 大模組整合測試清單

| # | 模組邊界 | 現況 | 替身 | 必須涵蓋 |
| --- | --- | --- | --- | --- |
| 1 | **`POST /analyze`**：blueprint → `analyze_highlight` → provider | `integration/backend/test_analyze_api.py` 11 支 | `patch(...ollama_provider.urlopen)` | ✅ 三卡、schema 驗證、錯誤 envelope。缺：TG-01 授權、TG-02 外送內容、TG-06 逾時與限流 |
| 2 | **`POST /ask`**：blueprint → `scoped_qa.ask` → 切段 → 嵌入（SQLite 快取）→ 檢索 → 生成 → `citation_validator` | `integration/backend/test_ask_api.py` 20 支 | `FakeOllama`（假向量＋固定答案）、暫存 SQLite | ✅ 選材隔離（單輪）、丟掉無效編號、證據不足、快取。R2 已補：跨輪隔離（後端）、無效標記整則回 `CITATION_INVALID`。缺：TG-02 生成 payload |
| 3 | **擴充功能 background ↔ storage**（`message-router.js` → `storage.js`／IndexedDB） | 只有 e2e（真實 IndexedDB） | — | node 沒有 IndexedDB。**PM 決定（R2）**：message-router 改成可注入 storage 介面，用記憶體替身測路由與去重；**不加 `fake-indexeddb`** |
| 4 | **content ↔ background 訊息**（`contract.MESSAGES.*`） | 只有 e2e（`chrome_stub.js`） | `chrome_stub.js` | 把 `chrome_stub.js` 改成 node 也能載入，驗訊息形狀與錯誤碼（SAVE、ANALYZE、`NOT_IN_PARAGRAPH`）。不需要新依賴 |

## 7. E2E

### 7.1 自動：瀏覽器串接頁 `tests/e2e/browser/`

在真實 Chrome 頁面載入 content script＋背景收藏服務＋真實 IndexedDB；三卡回應與 Chrome 訊息用替身。前置作業：下載維基 fixture（指令見 [tests/e2e/README.md](../tests/e2e/README.md)；缺檔時 `scripts/test-e2e.mjs` 也會印出下載指令）。

- **判讀方式**：頁面跑完會設定 `window.__e2eResult = { failures }`。用 CDP 輪詢這個旗標，再讀 `#results li`。**不要用 `--dump-dom --virtual-time-budget`**：虛擬時間會讓 IndexedDB 的非同步項目出現偽陽性（工程開發2 回報）。
- **執行**：`scripts/test.sh --layer e2e`（或 `test.ps1 -Layer e2e`、直接 `node scripts/test-e2e.mjs`）。驅動不需要依賴：Node 22+ 內建 fetch／WebSocket，自己起一個 Node 靜態伺服器（隨機 port，允許的資料夾和 no-store 與 `scripts/tools/serve.py` 相同），Chrome 用隨機的除錯 port 和暫存設定檔。所以就算別的 worktree 同時開著 8794，也不會被拿去替這個 checkout 作答。`CHROME=<路徑>` 可以指定瀏覽器。
- **驅動的 exit code**：`0` 每項 PASS；`1` 任一 FAIL、頁面中斷或逾時（預設 90 秒，`--timeout`）；`3` 缺前置條件（fixture、Chrome、Node 版本）→ 入口腳本回報 SKIP 加 `RESULT: NOT RUN`（§4）。
- 實測（3a39f5c 上的 R2 分支）：`checks=31 pass=31 fail=0`，Chrome 158 headless、Node 26。故意破壞 fixture 的目標文字 → 頁面中斷、exit 1；拿掉 fixture → 印出下載指令、exit 3。
- 限制：fixture 要從維基百科下載（CC BY-SA，不進版控），所以 CI 需要網路，或改用快取的 artifact。

### 7.2 手動：MVP 8 步示範腳本＋SIT 案例

真實擴充功能＋本機 Flask＋真實模型。每次記錄 commit SHA、模型 ID／provider、題目、`snapshot_id`、截圖或錄影。

| 步 | 示範腳本（[MVP 總覽](srs/mvp/README.md)） | BDD | POC SIT 案例 | 自動化涵蓋到哪 |
| --- | --- | --- | --- | --- |
| 1 | 反白術語 → 三卡 | a 反白一段文字後得到三張解釋卡 | w1-05「Highlight and save」 | e2e（替身三卡）＋integration /analyze |
| 2 | 收藏兩次 → 清單只多 1 筆，索引狀態變成已索引 | b 連按收藏只產生一筆；b 重試後同一份快照完成索引 | w1-05「Duplicate save」 | e2e 去重；**索引狀態沒有涵蓋（TG-07）** |
| 3 | 收藏第二篇 | b 一鍵收藏 | w1-10 步 1 | e2e（另一篇文章） |
| 4 | 關閉再重開 Chrome → 回到原段落，反白還在 | b 重開 Chrome 後回到原段落 | w1-05「Browser restart」 | e2e 只涵蓋「重新開啟 DB」，**真的重開 Chrome 只能手動** |
| 5 | 勾兩篇提問 → 引文只來自這兩篇 | c 只針對勾選的文章提問 | w1-10 步 2 | integration /ask（單輪） |
| 6 | 點引文 → 開到快照原句 | c 引文顯示出處並能回到快照原句 | w1-10 步 2 | 無（前端跳轉） |
| 7 | 取消勾選第二篇後追問 → 第二篇不出現 | c 取消勾選的文章不出現在下一輪（BLK-2） | w1-10 步 3（換選材） | **無（TG-03）** |
| 8 | 兩篇都沒寫到的問題 → 證據不足＋補選提示 | c 證據不足時提示補選 | w1-10 步 3 | integration（insufficient 旗標）；補選提示文案只能手動 |
| — | API 中斷 → 顯示連線失敗，重啟後恢復 | a 雲端服務異常時顯示狀態且可重試 | w1-05「API unavailable」 | integration（連線錯誤 envelope） |

**POC `docs/sit/` 併入方式（PM R2 核准，已完成）**

- `docs/sit/cases/w1-05-smoke-tests.md`、`w1-10-selected-source-qa.md` → [`tests/e2e/manual/`](../tests/e2e/manual/README.md)，改寫成繁中，每個案例標示範腳本步驟與 BDD 情境，並照實寫出和示範腳本的差異（W1-10 是「換選材」，不是步 7 的「取消勾選後追問」）。SIT 指南也一起改寫成 `tests/e2e/manual/README.md`。
- POC 的 `docs/sit/results/` → lumen-mark 的 [`docs/sit/results/`](sit/results/README.md)（路徑不變；結果是**證據**，屬於文件，不放 tests/），沿用 POC 的紀錄欄位：SHA、環境、模型、實際結果、證據、重現步驟、主責、複驗時間，再加上 provider 欄位。
- [W1-10 基線](sit/results/w1-10-baseline-2026-12-09.md)標為**弱證據**：沒有 SHA、沒有逐案結果、沒有截圖，不能當 MVP 驗收證據（poc-component-map §1.5）。
- POC 的 SIT 指南以 Ollama（`qwen3:4b-instruct`、`bge-m3`）為準；依 ADR-010，Ollama 只能用於開發，**它跑出的結果不能當 M1 證據**。目前後端只有 mock／ollama，所以手動結果在雲端 provider 併入前都不算驗收證據。
- POC 的 SIT 指南說「本機自動化結果和展示機實測結果分開記錄」，沿用這條。

## 8. AI 品質層（AI科學家 R1-AI 提供，QA 整合）

**分界**：`tests/` 只驗確定性行為，`eval/` 量模型品質。

- **tests/**（unittest，CI 每次跑，只用 mock／替身）：切段邊界與 UTF-16 span 回查原文、chunk_id 穩定、引文校驗（丟掉不存在的編號、補上答案有標但 citations 漏列的編號，**而且補的編號必須在當輪檢索範圍內**）、三卡／答案 JSON schema 驗證失敗回 502、provider 錯誤轉成 `ServiceError`、mock 三卡固定輸出。
- **eval/**（金字塔外，手動或排程，不進 CI 綠燈）：三卡貼合原意、檢索命中、引文是否真的支持論點、證據不足時有沒有回「請補選來源」、供應商比較（W3）、嵌入模型換版後重新評估。

**題組與分母**（TO-BE：語料授權未定（Q-001），題組目前只有結構）

| 題組 | 分母 | 判定 |
| --- | --- | --- |
| 三卡 `cards-v0` | 反白樣本數 | 每題 3 張卡逐張判 |
| 限定來源問答 `qa-scoped-v0` | 題數 | 分 answerable／partial／unanswerable 三類，各自報分母 |

報告一律寫「通過數／分母」，並附題組版本、模型 ID、provider、真實服務或替身。

**通過條件**（TO-BE：數字等基線跑出來再定，Q-002）

- 硬門檻（不看比例，出現 1 次就擋里程碑）：引用到未勾選的來源、無效引文編號通過校驗、跨帳號內容。
- 比例門檻（門檻值待定）：三卡原意合格率、引文可回查率、unanswerable 題回「請補選來源」的比例。

**現況**：`eval/` 的 README 骨架已經在 `81d9326`（`question-sets/`、`runners/`、`rubrics/`），runner 還沒寫。

**與 tests/ 的接點**：硬門檻裡的前兩項，在 tests/ 都有對應的確定性測試（TG-03、TG-04）。eval 抓到時，代表 tests/ 有漏洞，要回頭補一支會失敗的測試。

## 9. 基線對帳：POC 842b0df → lumen-mark 81d9326

兩邊都是實際跑出來的數字：POC 數字來自 PM 在 POC 原地跑的基線；lumen-mark 數字來自 `scripts/test.sh` 和 `scripts/test.ps1`，在 QA worktree 各跑一次，結果相同。

| POC | 數量 | → lumen-mark | 數量 | 差異 |
| --- | --- | --- | --- | --- |
| `tests/backend/test_analyze_api.py` | 11 | `tests/integration/backend/test_analyze_api.py` | 11 | 測試名稱相同；只改 import 與 patch 目標（`ollama_client.urlopen` → `…providers.ollama_provider.urlopen`） |
| `tests/backend/test_ask_api.py` | 20 | `tests/integration/backend/test_ask_api.py` | 20 | 同上 |
| `tests/backend/test_chunking.py` | 17 | `tests/unit/backend/test_chunking.py` | 17 | 只改 import 與 fixture 路徑 |
| `tests/backend/test_context.py` | 3 | `tests/unit/backend/test_context.py` | 3 | 只改 import（POC 檔頭的 BOM 也一併去掉） |
| — | — | `tests/unit/backend/test_citation_validator.py` | **+5** | 新增（AI科學家：引文校驗集中到一處） |
| — | — | `tests/unit/backend/test_scoped_sources.py` | **+1** | 新增（只切勾選的快照） |
| **backend 小計** | **51** | unit 20＋6、integration 31 | **57** | 0 支遺失，+6 支新增 |
| `tests/tools/test_check_export.py` | 7 | `tests/unit/scripts/test_check_export.py` | 7 | 只改 `sys.path`（`tools/` → `scripts/tools/`） |
| `tests/extension/*.test.js` | 25 | `tests/unit/extension/*.test.js` | 25 | 只改 require 路徑；`version.test.js` 改名為「…與 backend/src/smart_highlight/app.py 的版本號相同」 |
| `tests/browser/e2e.html` | — | `tests/e2e/browser/e2e.html` | 31 項檢查 | POC 沒有給 e2e 基線數字，無從對帳 |

比對方法：逐檔 diff POC 與搬過來的測試名稱與內容（忽略 CR）。差異只有 import、patch 目標、路徑與註解，**沒有斷言被改掉或刪掉**。

## 10. CI 交接（這輪不建 workflow 檔）

給之後寫 `.github/workflows/` 的人：

```bash
# 環境：Python 3.12、Node 22+（node --test 需要 18+，e2e 驅動需要內建 WebSocket，22+）
python -m pip install -r requirements.txt        # 會帶到 backend/requirements.txt（Flask、pydantic、Werkzeug）
bash scripts/test.sh                              # 預期 exit 0，結尾 "== RESULT: PASS"
```

| 指令 | 預期（fdaecd6） | 失敗代表 |
| --- | --- | --- |
| `bash scripts/test.sh --layer unit` | unit/backend `ran=36`、unit/extension `ran=25`、unit/scripts `ran=7`，全部 PASS | 邏輯回歸 |
| `bash scripts/test.sh --layer integration` | integration/backend `ran=41` PASS；integration/extension、integration/scripts 為 SKIP（資料夾還沒有） | 模組邊界回歸 |
| `bash scripts/test.sh --layer e2e` | e2e/browser `ran=31` PASS。需要 Chrome 與 fixture 下載（CI 要有網路或快取 artifact）；缺了會是 `RESULT: NOT RUN`、exit 2 | 收藏／去重／回讀在真實 IndexedDB 上回歸 |
| `bash scripts/test.sh --strict` | **目前會 FAIL**，因為 integration/extension、integration/scripts 還沒有測試。等 TG-12 補上再切 strict | — |

- **CI 要另外守住測試數量**：從 summary 行解析 `ran=`，低於上表就判失敗。測試被靜默略過時 exit 還是 0，只有數量看得出來。
- BLK 測試（名稱或 docstring 帶 `BLK-`）建議另開一個 job 單獨列出來，失敗時直接標成阻擋里程碑。
- e2e 可以進 CI（Ubuntu runner 自帶 Chrome；fixture 每次下載或快取），但這輪不建 workflow。eval（§8）不進 CI；eval 需要真實服務與金鑰，金鑰只能放在 CI secret，不能放進 repo。

## 11. 待決事項

| # | 問題 | 影響 | 誰決定 |
| --- | --- | --- | --- |
| QA-Q1 | ~~TG-04 無效標記的規格~~ | **已決定**：整則回 `CITATION_INVALID`、可重試，保留補漏列（R2） | PM |
| QA-Q2 | ~~擴充功能 integration 的替身方式~~ | **已決定**：可注入替身，不加 `fake-indexeddb`（R2） | PM |
| QA-Q3 | ~~e2e 驅動收進 repo~~ | **已完成**：`scripts/test-e2e.mjs`＋`--layer e2e`（R2-QA） | PM |
| QA-Q4 | ~~POC `docs/sit/` 搬家~~ | **已完成**（R2-QA，§7.2） | PM |
| QA-Q5 | ~~08 測試結構與實際目錄不一致~~ | **已完成**：架構師 v1.1 改成根目錄 `tests/`；R2-QA v1.2 把 e2e 路徑對齊成 `e2e/browser/`、`e2e/manual/` | PM |
| QA-Q6 | ~~08 測試結構寫的是 pytest／conftest~~ | **已決定並完成**：維持 unittest，不改用 pytest（PM R2）；08 v1.3 已改成符合現況 | PM |

## 變更紀錄

| 版本 | 日期 | 變更 |
| --- | --- | --- |
| v0.3 | 2026-12-13 | QA-Q6 結案：維持 unittest，08 v1.3 拿掉 pytest／conftest 的寫法；§10 CI 預期數字更新為 fdaecd6 |
| v0.2 | 2026-12-13 | R2-QA：e2e 驅動 `scripts/test-e2e.mjs` 與 `--layer e2e`；POC SIT 案例搬到 `tests/e2e/manual/`、結果搬到 `docs/sit/results/`（W1-10 標為弱證據）；TG-03／TG-04 依 R2 進度更新；QA-Q1～Q5 結案，新增 QA-Q6；CI 預期數字改成 3a39f5c |
| v0.1 | 2026-12-13 | 初版（R1-QA）：金字塔、對照表、缺口 TG-01～13、整合清單、E2E、AI 品質層（R1-AI）、基線對帳、CI 交接 |
