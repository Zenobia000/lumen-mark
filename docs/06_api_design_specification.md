# API 設計規格 - Smart Highlight

> **版本:** v0.1 | **更新:** 2026-12-13 | **狀態:** 草稿 | **語域:** L2 | **負責:** 架構師
>
> **契約單一真相源**：`backend/src/smart_highlight/infrastructure/web/schemas/`（Pydantic）。本文件說明意圖與規則；欄位以 schema 為準，兩者不一致時改本文件或開缺陷，不各自為政。
> **底稿**：POC `docs/reference/api.md`、`snapshot-contract.md`（842b0df）。差異與理由見 [POC 元件對照](integration/poc-component-map.md) §4。
> **上游**：[05 架構](05_architecture_and_design_document.md)、[ADR-003](adr/ADR-003-immutable-snapshot-and-paragraph-anchored-citations.md)、[ADR-006](adr/ADR-006-selection-scoped-rag-with-citation-validation.md)、[SRS-A](srs/SRS-A_highlight_cards.md)、[SRS-B](srs/SRS-B_save_and_reread.md)、[SRS-C](srs/SRS-C_scoped_qa_citation.md)、[SRS-S](srs/SRS-S_cross_cutting.md)。
>
> **標記**：**AS-IS**＝POC 已實作、搬遷後保留；**TO-BE**＝本專案要改或新增，尚無實作；**過渡**＝暫留，有移除時點。

---

## 1. 共通

| 項目 | 規則 | 狀態 |
| --- | --- | --- |
| 位址 | `http://127.0.0.1:5001`（展示期只接受本機；擴充功能 host_permissions 限 `127.0.0.1`、`localhost`） | TO-BE（POC 允許任意主機；PM 2026-12-13 定案限 localhost） |
| 格式 | `Content-Type: application/json`；UTF-8；`ensure_ascii=False` | AS-IS |
| 金鑰 | 只在後端設定載入；任何請求與回應都不含金鑰 | AS-IS（POC 無金鑰）／TO-BE（雲端 provider） |
| 帳號 | 每個請求的帳號由後端決定；MVP 固定 `account_id="local"`，**不接受前端傳入** | TO-BE（G-8） |
| 授權 | 呼叫雲端 provider（生成、嵌入）前先過 `application/policies/authorization.py`；未授權回 `NOT_AUTHORIZED`，外呼 0 次。規則見 §1.2 | TO-BE（G-1） |
| 請求額外欄位 | `extra="forbid"`，未知欄位 → `400 INVALID_REQUEST` | AS-IS |
| 量測 | 每個請求回 `request_id`，並寫一筆量測紀錄（S4） | TO-BE（G-7） |

### 1.1 錯誤格式（AS-IS，擴充 `retryable`）

```json
{"status": "error", "code": "INVALID_SELECTION", "error": "可直接顯示的繁中訊息", "retryable": false, "request_id": "…", "details": []}
```

| HTTP | `code` | 情境 | retryable | 狀態 |
| --- | --- | --- | --- | --- |
| 400 | `INVALID_JSON`／`INVALID_REQUEST` | 無法解析／欄位錯誤 | false | AS-IS |
| 400 | `INVALID_SELECTION` | `selected_text` 缺少、空白、超長 | false | AS-IS |
| 400 | `INVALID_QUESTION`／`INVALID_SNAPSHOTS`／`NO_PARAGRAPHS` | 問答輸入錯誤 | false | AS-IS |
| 403 | `NOT_AUTHORIZED` | 雲端外送未獲同意；附 `reason`（必有）與 `purpose`（`reason=CONSENT_REQUIRED` 時才有），見 §1.2 | false | TO-BE |
| 409 | `INDEX_NOT_READY` | 選材全部未索引 | true | TO-BE |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | 非 JSON | false | AS-IS |
| 500 | `CONFIG_ERROR` | 模式、provider 或切段設定無效（取代 POC `INVALID_CARD_MODE`、`OLLAMA_CONFIG_ERROR`、`RAG_CONFIG_ERROR`） | false | TO-BE |
| 500 | `INTERNAL_ERROR` | 非預期錯誤 | true | AS-IS |
| 502 | `PROVIDER_UNAVAILABLE`／`PROVIDER_HTTP_ERROR`／`PROVIDER_INVALID_RESPONSE` | 供應商錯誤（取代 POC `OLLAMA_*`） | true | TO-BE |
| 502 | `CITATION_INVALID` | 回覆含不存在的引用編號 | true | AS-IS（R2，衝突 #6） |
| 504 | `PROVIDER_TIMEOUT` | 逾時（值待 Q-002） | true | TO-BE |

> 錯誤碼改名理由：provider 名稱不應進契約（ADR-004 防腐層）。POC 測試裡的 `OLLAMA_*` 斷言要一併改。


### 1.2 雲端外送同意（S3、BLK-2；PM 2026-12-13 定案）

兩道開關**取交集**，任一關閉即拒絕。provider 為 `mock` 或 `ollama`（[ADR-010](adr/ADR-010-local-models-as-dev-only-provider.md)）時不算外送，不檢查同意；**其他任何 provider 名稱一律視為雲端（fail-closed）**。

> 實作：`application/policies/authorization.py` 的 `require_egress_allowed`；`consent` 模型在 `infrastructure/web/schemas/`（工程開發 bcde72a，2026-12-13 逐字對齊）。目前已接 `/ask`；`/analyze` 檢查 `cloud_inference`；`/index` 尚未建立（G-2），上線時呼叫同一函式。

| 開關 | 位置 | 值 | 誰決定 |
| --- | --- | --- | --- |
| 後端總開關 | 環境變數 `SMART_HIGHLIGHT_CLOUD_ENABLED` | `on`／`off`，**預設 `off`** | 展示機與金鑰持有者 |
| 當次同意 | 請求 body `consent` | `{"cloud_inference": bool, "cloud_embedding": bool}`，兩者**預設 `false`**；`extra="forbid"` | 讀者（真相源：擴充功能設定，存 `chrome.storage.local`，每次請求帶上） |

```json
{"consent": {"cloud_inference": true, "cloud_embedding": false}}
```

| 端點 | 檢查的用途 |
| --- | --- |
| `POST /analyze` | `cloud_inference` |
| `POST /index` | `cloud_embedding` |
| `POST /ask` | `cloud_embedding`（查詢嵌入）**且** `cloud_inference`（生成） |

- **provider 選擇（AS-IS）**：`/analyze` 依 `SMART_HIGHLIGHT_CARD_MODE`，`/ask` 依 `SMART_HIGHLIGHT_QA_PROVIDER`（`ollama`｜`openai`，空值＝`ollama`）。名稱是 `mock`／`ollama` 以外的任何值（含拼錯、未知供應商）一律當雲端，要同時通過後端總開關與當次同意才放行；沒有對應實作時才會落到各自的設定錯誤，不會因此略過授權。
- **ollama 指到遠端＝雲端**：`OLLAMA_BASE_URL` 的主機不是 loopback（`localhost`、`127.0.0.0/8`、`::1`；解析不了也算）時，`ollama` 視同雲端，走同樣的總開關與同意檢查（`/analyze`、`/ask` 皆是）。
- **`consent` 只收布林**：`"yes"`、`"on"`、`1` 等非布林值回 `400 INVALID_REQUEST`，不會被轉成 true。
- **順序**：驗證請求 → 解析 provider → 同意檢查 → 外呼。檢查在任何推論、嵌入、檢索之前（根目錄 CLAUDE.md 約束 1）。
- **拒絕**：`403`、`code=NOT_AUTHORIZED`、`retryable=false`，外呼 0 次（MVP-10、MVP-17）。

| `reason` | 情境 | `purpose` |
| --- | --- | --- |
| `BACKEND_CLOUD_DISABLED` | 後端總開關為 `off` | 不附 |
| `CONSENT_REQUIRED` | 當次同意缺少或為 `false` | `cloud_inference` 或 `cloud_embedding`（`/ask` 兩者皆缺時回 `cloud_embedding`，因為它先執行） |

```json
{"status": "error", "code": "NOT_AUTHORIZED", "reason": "CONSENT_REQUIRED", "purpose": "cloud_embedding",
 "error": "尚未同意將段落送往雲端建立索引，請到設定開啟。", "retryable": false, "request_id": "…"}
```

- **來源範圍**（MVP）：不另設勾選清單欄位。過渡期 `snapshots[]` 即當輪勾選，只驗非空、1–20 篇、`snapshot_id` 不重複（重複 → `400 INVALID_SNAPSHOTS`）；改為 `selection[]` 後驗 `selection ⊆ 當輪帳號已索引快照`，不在範圍者列入 `round_sources.unavailable`，不當錯誤。
- **M2 演進**：分用途欄位對應 SRS-S S3-6（授權分用途、拒絕／撤回生效），屆時同意真相源可能移到帳號設定，欄位形狀不變。

---

## 2. 識別碼與錨點（[ADR-009](adr/ADR-009-utf16-paragraph-offsets-and-content-derived-ids.md)）

| 欄位 | 規則 | 例 |
| --- | --- | --- |
| `source_id` | SHA-256(正規化 URL) 前 12 hex | `d217e0feaf39` |
| `content_version` | `oldid=<n>` 或 `c=<段落文字雜湊>` | `oldid=94637400` |
| `snapshot_id` | `<source_id>@<content_version>` | `d217e0feaf39@oldid=94637400` |
| `paragraph_index` | 快照內段落位置，0 起 | `19` |
| `char_start`／`char_end` | **段內 UTF-16 code unit**，半開區間 | `74`、`84` |
| `highlight_id` | `<snapshot_id>#<p>:<s>-<e>`（去重鍵） | `…@oldid=94637400#19:74-84` |
| `chunk_id` | 同格式，取首段；只是索引內部鍵，**引文以 `spans[]` 定位** | `…#21:173-333` |

校驗：`snapshot.paragraphs[p].text.slice(s, e) === selected_text`（JS）；Python 走 `utf16_slice`。

---

## 3. `POST /analyze` — 三卡（A2）

### 3.1 Request（AS-IS）

```json
{
  "selected_text": "碳洩漏",
  "context": {"paragraph": "…", "before": "", "after": ""},
  "page": {"title": "…", "url": "https://…"}
}
```

`selected_text` 去空白後 1–500 字；`context`、`page` 可省略。語境只送所在段落與前後文，不送全文（MVP-17）。

### 3.2 Response

**TO-BE**（SRS-A §2.3；schema：`schemas/analyze.py`）—— PM 2026-12-13 定案，R2 第一項（[POC 對照](integration/poc-component-map.md) §5 #2）：

```json
{
  "status": "ok",
  "request_id": "…",
  "model_id": "openai:<model>",
  "cards": [
    {"kind": "concept",    "state": "ok",     "title": "概念解析",   "content": "…"},
    {"kind": "impact",     "state": "ok",     "title": "影響與案例", "content": "…"},
    {"kind": "reflection", "state": "failed", "title": "延伸思考",   "content": "", "error": {"code": "PROVIDER_TIMEOUT", "retryable": true}}
  ]
}
```

- 恰好三張、`kind` 各一（不重複）；`state` ∈ `ok`／`failed`。部分失敗仍回 200，讓面板顯示部分結果並逐卡重試（MVP-04）。
- 角色（blue／pupu／oji）是 UI 呈現，在 `content/cards-panel/` 映射：`concept→blue`、`impact→pupu`、`reflection→oji`，不進契約。
- 未通過格式校驗的卡 `state=failed`，不得顯示為可用（S-1）。

**AS-IS（POC，過渡到 TO-BE 落地為止）**：`cards` 為物件 `{blue, pupu, oji}`，各含 `title`、`body`、`extra`；另有恆為空陣列的 `sources`。

### 3.3 模式

| 設定 | 值 | 狀態 |
| --- | --- | --- |
| 三卡 provider | `mock`（預設）／`openai`／`ollama`（**僅開發**，[ADR-010](adr/ADR-010-local-models-as-dev-only-provider.md)） | `mock` AS-IS；`openai` TO-BE |

---

## 4. `POST /index` — 收藏後索引（B1、S2）　TO-BE

POC 無此端點（缺口 G-2）。

```json
// Request
{"snapshot_id": "d217e0feaf39@oldid=94637400",
 "paragraphs": [{"paragraph_index": 19, "section": "過程", "text": "…"}]}

// Response 200
{"status": "ok", "request_id": "…", "snapshot_id": "…", "index_status": "indexed",
 "chunks": 30, "embed_model_version": "google:<model>@<ver>", "chunker_version": "zh-v1"}
```

- `index_status` ∈ `not_authorized`／`processing`／`indexed`／`failed`，與 DS1 快照的 `index_status` 一致（MVP-09）。
- 冪等：同 `(account_id, snapshot_id, chunker_version, embed_model_version)` 重送不產生重複向量。
- 未獲 `cloud_embedding` 同意 → `403 NOT_AUTHORIZED`，嵌入外呼 0 次；DS1 `index_status` 記為 `not_authorized`，收藏不受影響（MVP-10，§1.2）。
- 只送允許處理的段落；卡片與其他收藏不得出現在請求中（MVP-17）。

---

## 5. `POST /ask` — 選材問答（C1–C3）

### 5.1 Request

**TO-BE**（SRS-C §2.3；schema：`schemas/ask.py`）：

```json
{
  "question": "條約規定清朝要賠款多少？",
  "selection": [{"snapshot_id": "d217e0feaf39@oldid=94637400"}],
  "session_id": "…",
  "previous_turn_id": "…",
  "top_k": 4
}
```

- 後端只在 `當輪帳號 ∩ selection ∩ 已索引` 的 DS2 切段中檢索；每輪重新檢索，不沿用上一輪證據（ADR-006）。
- `content_version` 由 `snapshot_id` 後綴導出，不另傳。
- 追問前文是否送入生成待定（SRS-C TBD-5）。

**過渡（AS-IS，`/index` 上線前保留，W3 移除）**：`snapshots[]` 攜帶 `source_id`、`snapshot_id`、`title`、`url`、`paragraphs[]`（1–20 篇，每篇 ≥1 段），後端當場切片與嵌入。`question` 1–500 字；`top_k` 1–8，預設 4。

### 5.2 Response

```json
{
  "status": "ok",
  "request_id": "…",
  "turn_id": "…",
  "result_status": "answered",
  "question": "…",
  "answer": "條約規定清朝要賠款四億五千萬兩。[1]",
  "citations": [
    {"n": 1, "snapshot_id": "d217e0feaf39@oldid=94637400", "content_version": "oldid=94637400",
     "source_title": "八國聯軍", "url": "…", "section": "經濟",
     "spans": [{"paragraph_index": 21, "char_start": 173, "char_end": 333}]}
  ],
  "retrieved": [ {"n": 1, "chunk_id": "…#21:173-333", "snapshot_id": "…", "spans": [], "text": "…", "score": 0.64, "cited": true} ],
  "round_sources": {"used": ["d217e0feaf39@oldid=94637400"], "unavailable": [{"snapshot_id": "…", "reason": "INDEX_NOT_READY"}]},
  "hint": null,
  "models": {"embed": "google:<model>", "chat": "openai:<model>"},
  "timings_ms": {"retrieve": 41, "generate": 2984}
}
```

| 欄位 | 規則 | 狀態 |
| --- | --- | --- |
| `result_status` | `answered`／`insufficient_evidence`／`error`（`index_not_ready` 另見錯誤碼） | TO-BE（POC 為布林 `insufficient`） |
| `insufficient_evidence` | 檢索階段判定證據不足時**不呼叫生成**；回 `hint` 提示補選 | TO-BE（POC 由模型自報，MVP-13） |
| `citations[]` | 只含已校驗者；`spans` 為錨點；任一引用編號不存在 → 整則 `CITATION_INVALID`（可重試），不顯示答案 | AS-IS（R2；補列漏列的有效編號保留） |
| `retrieved[]` | 依分數排序；`n` 對應答案內 `[n]`；`paragraph_index` 舊欄保留給只看段落的程式 | AS-IS |
| `round_sources` | 顯示的來源 = 有效引文指向的 `snapshot_id`（MVP-16） | TO-BE |
| `models`、`timings_ms` | 量測與除錯 | AS-IS |

---

## 6. 切片與嵌入（S2，引用）

切片規則照 POC `chunking.py`（AS-IS，`chunker_version="zh-v1"`）：以 `。！？；` 切句（含後接收尾括號）；> 200 字段落於句尾切、相鄰重疊一句；< 50 字段落併入同章節下一段；不跨文章、不跨章節。`RAG_CHUNK_MAX_CHARS`／`MIN_CHARS` 改值即視為新 `chunker_version`。

DS2 索引鍵（TO-BE，衝突 #3）：`chunk(account_id, snapshot_id, chunk_id, chunker_version, spans, valid)`、`embedding(account_id, chunk_id, embed_model_version, vector)`；內容雜湊快取只在**同帳號**內共用。

---

## 7. 設定（後端）

| 變數 | 預設 | 用途 | 狀態 |
| --- | --- | --- | --- |
| `SMART_HIGHLIGHT_FLASK_HOST` | `127.0.0.1` | 監聽位址；展示期不得改成 `0.0.0.0` | AS-IS |
| `SMART_HIGHLIGHT_CARD_MODE` | `mock` | 三卡 provider：`mock`／`ollama`／`openai`；雲端要過 §1.2 授權 | AS-IS（R3 加 `openai`；[ADR-011](adr/ADR-011-openai-first-cloud-provider-and-embedding-baseline-deviation.md)，原 TO-BE 名 `CARD_PROVIDER` 撤回） |
| `SMART_HIGHLIGHT_QA_PROVIDER` | `ollama` | 問答生成＋嵌入 provider：`ollama`／`openai`；非 `mock`／`ollama` 一律視為雲端（§1.2）；分開選擇延到 W3 | AS-IS（R3；ADR-011，原 `CHAT_PROVIDER`／`EMBED_PROVIDER` 撤回） |
| `SMART_HIGHLIGHT_CLOUD_ENABLED` | `off` | 雲端外送後端總開關（§1.2） | AS-IS |
| `OLLAMA_*` | — | 僅開發 provider 使用 | AS-IS（降級） |
| `RAG_CHUNK_MAX_CHARS`／`RAG_CHUNK_MIN_CHARS` | 200／50 | 切片參數 | AS-IS |
| `RAG_EMBED_CACHE` | `backend/instance/embeddings.sqlite` | DS2 位置（POC 為 `.cache/`） | TO-BE（路徑依 08） |
| 雲端金鑰 | 空 | 只放本機 `.env`，不提交 | TO-BE |

**`.env` 載入（AS-IS）**：後端以 `python -m smart_highlight.app`（`scripts/dev-backend.*`）啟動時，讀 repo 根目錄的 `.env`（`core/env_file.py`，標準庫、不用 python-dotenv）。規則：空行與單獨一行的 `#` 註解略過；`KEY=VALUE`（可有 `export ` 前綴、值可用成對引號）；**已存在的環境變數不覆蓋**（shell 設定優先）；不印、不記錄任何值；檔案不存在就略過。只有「啟動伺服器」才讀，`create_app()`／import／測試都不讀，避免測試取得金鑰。

---

## 待確認

| # | 問題 | 對應 |
| --- | --- | --- |
| 1 | 逾時、重試、K 值 | Q-002 |
| 2 | 追問前文是否送生成 | SRS-C TBD-5 |

## 變更紀錄

| 版本 | 日期 | 內容 |
| --- | --- | --- |
| v0.1 | 2026-12-13 | 初版：以 POC api.md、snapshot-contract.md 為底，標 AS-IS／TO-BE／過渡 |
| v0.2 | 2026-12-13 | 接上 ADR-009／010；/analyze 形狀、/ask selection、localhost 改為 PM 定案 |
| v0.3 | 2026-12-13 | §1.2 雲端外送同意：`SMART_HIGHLIGHT_CLOUD_ENABLED`＋`consent{cloud_inference,cloud_embedding}`、`NOT_AUTHORIZED` 的 `reason`／`purpose`（R2-ARCH） |
| v0.4 | 2026-12-13 | §1.2 補 provider 選擇（`SMART_HIGHLIGHT_QA_PROVIDER`，未知值視為雲端）；§7 補 `.env` 載入與三個變數（R3-BE） |
| v0.5 | 2026-12-13 | §1.2：遠端 ollama 視同雲端（O-1）、consent 只收布林（O-4）（R3-BE） |
| v0.6 | 2026-12-13 | §7 provider 變數定為 `SMART_HIGHLIGHT_CARD_MODE`／`SMART_HIGHLIGHT_QA_PROVIDER`，撤回 TO-BE 名（ADR-011，R3-ARCH） |
