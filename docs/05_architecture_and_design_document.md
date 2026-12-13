# 架構與設計文件 - Smart Highlight

> **版本:** v1.0（依來源 PRD 修訂版 v2026-12-11 與功能架構圖轉寫） | **更新:** 2026-12-12 | **狀態:** 草稿
>
> **負責人／決策者:** 待團隊指派
>
> **來源（權威）**：[`prd_init.md`](prd_init.md)（Smart Highlight PRD 修訂版 v2026-12-11）、[`Smart Highlight 功能架構圖.pdf`](Smart%20Highlight%20功能架構圖.pdf)（6 頁：目標系統架構、功能架構圖、開發優先順序、六週時程、系統技術選型、DFD）。
> **上游文件**：[`02_project_brief_and_prd.md`](02_project_brief_and_prd.md)（故事 ID `US-*`、待決 `Q-*`、決策 `D-*`）；架構決策見 [`adr/`](adr/)（ADR-001～ADR-008，索引見 [`adr/README.md`](adr/README.md)）；驗收情境見 [`bdd/`](bdd/README.md)。
>
> **閱讀規則**：
> - 本文件是 L2／L3 語域（橋接＋工程）。工程名詞第一次出現時旁註業務意義。
> - 來源沒有寫的數字、門檻、端點、檔案路徑一律標 **待確認** 或 **TO-BE**，並指向 PRD 第 5 節待決事項（`Q-001`～`Q-008`，對應來源第 10 節）。
> - 標為 **「設計提案」** 的內容（DDD 戰術元素、ER 欄位、Clean Architecture 分層、L3 元件切分）是本文件為落地而提出的結構，**不是**來源已核准的決定；實作前需團隊確認。
> - 功能代號 A1…J3、S1–S4、DS1–DS4、M1–M4、W1–W6 沿用來源，作為跨文件穩定 ID。
> - 已知限制：PDF 以 `pdftotext` 取得文字，圖上只用顏色、箭頭、版面表達的資訊無法完全讀取；本文件箭頭方向依 PDF 文字標籤與 PRD 第 8 節「資料流」段落推得。

---

## 第 1 部分：架構總覽

### 1.1 C4 模型（嚴格版）

#### 1.1.0 命名防呆（必填）

本專案有五組「字母＋數字」編號，與 C4 的 L1–L4 容易撞名。**本文件 C4 章節一律寫全稱**（`System Context`／`Container`／`Component`／`Code`），不裸寫 L1–L4。

| 術語 | 指什麼 | 勿混淆 |
| :--- | :--- | :--- |
| **C4 System Context / Container / Component / Code** | 架構圖縮放層級（情境 → 容器 → 元件 → 程式碼） | ≠ 業務分層、≠ Clean Architecture 層、≠ 下列任何專案編號 |
| **C4 System Context** | 整個 Smart Highlight 軟體系統相對外界 | ≠ DDD「限界上下文」（§1.2） |
| **C4 Container** | 可獨立部署／執行的 runtime 單位（process、瀏覽器執行環境、資料庫、儲存區） | ≠ Python package、≠ Flask Blueprint、≠ 資料儲存區編號 DS1–DS4（DS 是資料責任分類，可能對應一個或多個 Container） |
| **C4 Component** | **單一** Container 內的模組 | 禁止跨 Container 畫在同一張 Component 圖 |
| **M1–M4** | 產品**里程碑**（M1 核心流程、M2 閱讀工作區、M3 圖像與跨文探索、M4 寫作循環） | ≠ C4 層級、≠ 週次 |
| **W1–W6** | 六週時程的**週次** | ≠ 里程碑（M2 橫跨 W2–W3） |
| **DS1–DS4** | **資料儲存區**（DS1 瀏覽器私人資料、DS2 本機檢索與圖譜索引、DS3 雲端公共池、DS4 公開文章版本庫） | ≠ C4 Container（DS1 由 IndexedDB 與 chrome.storage.local 兩個 Container 組成） |
| **S1–S4** | **跨階段共用能力**（S1 模型路由與預算、S2 快照索引引用、S3 資料最小化與同意、S4 品質可靠性無障礙） | ≠ C4 層級、≠ 服務（service） |
| **R0–R4** | 產品**長期 Roadmap** 五階段（來源附錄 B） | ≠ 里程碑 M1–M4，本文件不展開 R0–R4 |
| **DFD 1.0–8.0** | PDF 第 6 頁資料流程圖的「處理」編號 | ≠ 版本號 |

#### 1.1.1 層級規則

| 層級 | 英文名 | 一張圖只回答 | 方塊必須是 | 禁止 |
| :---: | :--- | :--- | :--- | :--- |
| 情境層 | System Context | 誰在用系統？與哪些外部系統互動？ | 人、Smart Highlight（**一個**邊界）、外部系統 | 內部模組、檔名、GitHub/IDE 等開發工具 |
| 容器層 | Container | 系統內有哪些 **runtime**？ | Process、DB、瀏覽器儲存、UI 執行環境 | 把 module 當容器 |
| 元件層 | Component | **某一個** Container 內部怎麼拆？ | 模組／package | 跨容器 zoom |
| 程式碼層 | Code | 類別／函式（可選） | class、function | 本專案省略（尚無實作程式碼在本 repo，見 §1.1 Code） |

**層級關係**：樹狀 zoom-in（父 → 子），**不是**執行序列。

#### 1.1.2 Container 清單（必填）

| # | Container | 類型 | 技術 | 何時啟用 | 資料儲存區 | Component 圖 |
| :---: | :--- | :--- | :--- | :---: | :---: | :--- |
| C1 | **內容腳本與三卡 UI**（content script，注入原文章頁的擴充功能程式） | 瀏覽器內 UI runtime | Chrome MV3 + JavaScript | M1 | — | 表代圖（§1.1 Component-X）：反白擷取 A1、三卡呈現 A2／D1、收藏按鈕 B1、選圖 H1（M3） |
| C2 | **Dashboard 擴充功能內頁**（`chrome-extension://` 頁面，不是獨立網站） | 瀏覽器內 UI runtime | Chrome MV3 + JavaScript；關聯圖用 Cytoscape.js（M3） | M1（回讀／選材問答）；M2 起完整 D1–D3 | — | 表代圖（§1.1 Component-X） |
| C3 | **擴充功能背景 service worker**（擴充功能的背景程式，負責轉送請求與存取擴充功能儲存） | 瀏覽器內背景 runtime | Chrome MV3 service worker | M1 | — | **TO-BE 假設**：來源未明示此元件。理由：MV3 擴充功能的 content script 執行於原網頁的 origin，無法直接讀寫擴充功能 origin 的 IndexedDB，通常需經背景 service worker 或擴充功能頁轉送。是否採用、職責切分待實作確認；Component 圖略 |
| C4 | **IndexedDB**（DS1 的一部分） | 瀏覽器內資料庫 | IndexedDB | M1 收藏／快照／卡片；M2 帳號分區；M4 成稿 | DS1 | 表代圖：邏輯結構見 §4.1 ER 圖 |
| C5 | **chrome.storage.local**（DS1 的一部分） | 擴充功能本機設定儲存 | chrome.storage.local | M2（明示閱讀偏好，依帳號管理） | DS1 | 略：鍵值儲存，無內部元件；結構見 §4.1 |
| C6 | **Flask API**（展示期跑在展示機 localhost 的 Python 後端：權限檢查、模型轉接、檢索） | 應用程式 process | Flask + Pydantic（請求／回應格式驗證）+ 規則式路由；端點 `POST /analyze`、`POST /ask` | M1 | — | ✅ §1.1 Component（zoom: Flask API） |
| C7 | **本機 SQLite**（DS2） | 本機檔案型資料庫 | SQLite；展示期由 Flask 存取 | M1 向量；M2 帳號隔離；M3 圖譜關係 | DS2 | 表代圖：表結構見 §4.1 ER 圖 |
| C8 | **DS3 雲端公共池**（核可公開目錄、公開候選向量、同意後合格彙總） | 雲端資料庫 | Postgres + RLS（**候選**） | 條件式（E2／J2，1 → 100），虛線 | DS3 | 略：尚未設計，啟動前另依 Q-006、Q-007 |
| C9 | **DS4 公開文章版本庫**（作者另行確認公開的版本） | 雲端儲存 | 雲端（技術**待確認**） | M4 發布流程啟用時，虛線 | DS4 | 略：技術待確認 |
| C10 | **公開文章頁**（免登入讀者閱讀已發布全文、白話解說與引文） | Web UI | **待確認**（來源只寫「公開文章頁」） | M4，虛線 | — | 略：技術與託管待確認 |

> **關於 J2 推薦服務**：PDF 目標架構畫有「J2 向量推薦（1 → 100）：公開文章建候選向量＋當次主題／選材，相似度排序，經 Flask 回 Dashboard」。來源未說明它是 Flask 內的模組還是獨立 process，本文件**暫列為 Flask API 內的條件式元件**（§1.1 Component 虛線），獨立部署與否待 E2／J2 開工前決定（Q-006）。
>
> **關於快取**：來源多次要求「快取」隨帳號隔離、撤回後失效（E1、E2、S2、S3），但未指定快取的位置與技術 → **待確認**（Q-004），不另列 Container。

**外部系統清單**（獨立列出，對應 §1.1 System Context 圖）

| # | 外部系統 | 用途 | 協議 | 啟用 | 來源依據 |
| :---: | :--- | :--- | :--- | :---: | :--- |
| X1 | **原文章網頁**（讀者正在讀的任意網站） | 資料源：反白文字、段落、圖片與圖說 | 瀏覽器 DOM（content script 注入） | M1 | PRD 6.1、DFD「原文章頁面」 |
| X2 | **OpenAI API** | W2 生成基線（基線模型與介面**待確認**）；W3 比較候選 GPT-6 Luna（`gpt-6-luna`，OpenAI Responses API） | HTTPS | M1（W2） | PRD 第 8 節、PDF〈系統技術選型〉 |
| X3 | **Google 雲端嵌入 API** | W2 檢索基線：把核可切段轉成向量（⚠️ 暫由 OpenAI 嵌入代替，見 [ADR-011](adr/ADR-011-openai-first-cloud-provider-and-embedding-baseline-deviation.md)） | HTTPS | M1（W2） | PRD 第 8 節 |
| X4 | **Anthropic API**（Anthropic Messages API） | W3 比較候選 Claude Haiku 5.5（`claude-haiku-5-5`）；真實跨供應商切換候選 | HTTPS | W3 | PDF〈系統技術選型〉 |
| X5 | **Gemini API** | W3 比較候選 Gemini 3.5 Flash-Lite（`gemini-3.5-flash-lite`）；真實跨供應商切換候選 | HTTPS | W3 | PDF〈系統技術選型〉 |
| X6 | **Supabase Auth**（雲端帳號服務，**候選**） | M2 登入與會話驗證 | HTTPS | M2（候選，待 Q-004） | PRD 第 8 節、ADR-007 |
| X7 | **公開文章來源**（核可公開文章） | 審查後匯入 DS3 公開目錄，供 J2 建候選向量 | 待確認 | 條件式（E2／J2） | PDF〈目標系統架構〉、DFD 外5 |
| X8 | **外部 AI 工具**（透過 MCP 唯讀存取核准收藏） | J1 | MCP（資料取得路徑待 Q-008） | 條件式（J1），虛線 | PRD 6.6 J1 |

**模板五類外部系統的對照**（避免 partial disclosure）

| 類別 | 本專案 | 說明 |
| :--- | :--- | :--- |
| 資料源 | ✅ X1 原文章網頁、X7 公開文章來源 | 嵌入／生成供應商屬「模型服務」，另列 X2–X5 |
| 交易 | **不適用** | 產品沒有付款、下單或金流功能；雲端 API 費用是營運成本，不是交易系統 |
| 推送 | **不適用** | 來源沒有通知或推播需求；「社群自動代發」明列不做（來源 3.3）。J3 的 Facebook／Threads 文字與 IG 圖卡「匯出」是產出檔案／文案給作者自行發布，不是系統推送 |
| 備份 | **不適用（待確認）** | 來源沒有備份服務。DS1 在瀏覽器、DS2 在展示機本機；W6「展示機重裝複驗」顯示重裝流程存在，但資料備份／還原策略來源未定 → 待確認（Q-005） |
| 雲端 IaaS／託管 | **展示期不適用；上線待決** | 展示期 Flask 跑 localhost。PDF：「上線時 API 轉接與金鑰移至雲端」，託管平台未定 → 待決（Q-005）。Supabase 屬帳號服務候選（X6），不是 IaaS |

#### 1.1.2.5 Future State（必填）

M1 是「單一本機使用者 + 展示機」的形態；M2 加帳號隔離；M3 加圖像與關係圖譜；M4 加成稿回存與公開發布；條件式項目（E2／J2／J1）再加雲端公共池與 MCP。**單看 §1.1 Container（Current）會誤以為系統只有瀏覽器加本機 Flask**，因此另附 Future State 圖。

#### System Context

```mermaid
flowchart TB
    reader["一般讀者<br/>(Person)<br/>在原頁理解段落或圖片"]
    deep["深度讀者／創作者<br/>(Person)<br/>收藏、選材、問答、引用"]
    author["作者<br/>(Person, M4)<br/>附來源寫作與發布"]
    pubreader["公開文章讀者<br/>(Person, M4)<br/>免登入閱讀"]

    subgraph boundary["「Smart Highlight」軟體系統"]
        sys["Smart Highlight<br/>Chrome 擴充功能＋個人知識庫＋Flask 後端"]
    end

    web["原文章網頁<br/>(外部資料源)"]
    openai[("OpenAI API<br/>生成基線")]
    gemb[("Google 雲端嵌入 API<br/>檢索基線")]
    anth[("Anthropic API<br/>W3 比較候選")]
    gem[("Gemini API<br/>W3 比較候選")]
    supa[("Supabase Auth<br/>帳號服務候選")]
    pubsrc["公開文章來源<br/>(條件式)"]
    mcp["外部 AI 工具<br/>(MCP, 條件式)"]

    reader -->|"反白／選圖，閱讀三卡（瀏覽器操作）"| sys
    deep -->|"收藏、勾選選材、提問、回查引文（瀏覽器操作）"| sys
    author -.->|"起稿、審稿、確認公開（瀏覽器操作, M4）"| sys
    pubreader -.->|"讀取已發布全文與引文（HTTPS, M4）"| sys
    sys -->|"讀取選取文字、段落與圖片（DOM）"| web
    sys -->|"送出獲准證據要求生成（HTTPS）"| openai
    sys -->|"送出核可切段取得向量（HTTPS）"| gemb
    sys -->|"跨供應商備援／同題比較（HTTPS, W3）"| anth
    sys -->|"跨供應商備援／同題比較（HTTPS, W3）"| gem
    sys -.->|"登入與會話驗證（HTTPS, M2 候選）"| supa
    sys -.->|"審查後匯入公開目錄（協議待確認, 條件式）"| pubsrc
    mcp -.->|"唯讀讀取核准收藏（MCP, 條件式）"| sys
```

**System Context 檢查清單**：
- [x] 邊界內**僅一個**系統節點
- [x] 無 GitHub / IDE / CI runner
- [x] 所有箭頭標協議 + 動詞 + 目的
- [x] 虛線 = 尚未啟用 milestone（M2 候選、M4、條件式）
- [x] 外部系統五類已逐類交代（§1.1.2 對照表：交易、推送、備份、IaaS 標不適用＋理由）

#### Container（Current：M1 展示期）

```mermaid
flowchart TB
    reader["一般讀者／深度讀者"]
    web["原文章網頁<br/>(外部)"]

    subgraph browser["Smart Highlight｜Chrome 瀏覽器（展示機）"]
        cs["《container》<br/>內容腳本與三卡 UI<br/>Chrome MV3 + JavaScript"]
        dash["《container》<br/>Dashboard 擴充功能內頁<br/>chrome-extension://"]
        sw["《container》<br/>背景 service worker<br/>MV3（TO-BE 假設）"]
        idb[("《database》<br/>IndexedDB｜DS1<br/>收藏、快照、卡片")]
    end

    subgraph host["Smart Highlight｜展示機本機服務"]
        api["《container》<br/>Flask API<br/>Flask + Pydantic + 規則式路由<br/>localhost"]
        sqlite[("《database》<br/>本機 SQLite｜DS2<br/>切段、向量、段落定位")]
    end

    openai[("OpenAI API")]
    gemb[("Google 雲端嵌入 API")]

    reader -->|"反白、點收藏（瀏覽器操作）"| cs
    reader -->|"回讀、選材、提問（瀏覽器操作）"| dash
    cs -->|"讀取選取範圍與段落（DOM）"| web
    cs -->|"轉送分析／收藏請求（chrome.runtime 訊息）"| sw
    dash -->|"讀寫收藏與快照（IndexedDB API）"| idb
    sw -->|"寫入快照、卡片、索引狀態（IndexedDB API）"| idb
    sw -->|"POST /analyze、索引請求（HTTPS 標示, JSON, localhost）"| api
    dash -->|"POST /ask（HTTPS 標示, JSON, localhost）"| api
    api -->|"讀寫向量與段落定位（SQL）"| sqlite
    api -->|"生成三卡／答案（HTTPS）"| openai
    api -->|"切段與查詢嵌入（HTTPS）"| gemb
```

> 註 1：PDF〈目標系統架構〉在使用者端 → Flask 之間標「HTTPS｜授權請求」。展示期 Flask 在 localhost，是否實際啟用 TLS **待確認**（Q-005）。
> 註 2：S1 的切換機制在 W2 以 mock（測試替身）驗證，不連真實第二供應商，因此 Current 圖不畫 Anthropic／Gemini；W3 起見 Future State 圖。
> 註 3：索引請求的端點名稱 **TO-BE**——來源只列 `POST /analyze`、`POST /ask`。

**Container 檢查清單**：
- [x] 邊界內 M1 runtime container 都呈現（M2+ 另見 Future State）
- [x] 跨 Container 箭頭都標 protocol
- [x] Clean Architecture 分層不在本圖（見 §1.3）
- [x] 不出現 module 名

#### Container（Target / Future State：M4 + 條件式）

呈現 M1–M4 全部完成、條件式項目（E2／J2／J1）也啟動時的樣貌，**全部實線**。條件式項目是否真的啟動，依來源第 5 節「依餘裕」與 Q-006～Q-008。

```mermaid
flowchart TB
    reader["一般讀者"]
    deep["深度讀者／作者"]
    pubreader["公開文章讀者"]
    web["原文章網頁"]

    subgraph browser["Smart Highlight｜Chrome 瀏覽器"]
        cs["《container》<br/>內容腳本與三卡 UI<br/>反白、選圖、三卡"]
        dash["《container》<br/>Dashboard 擴充功能內頁<br/>收藏庫、研究工作區、關聯圖、寫作"]
        sw["《container》<br/>背景 service worker<br/>（TO-BE 假設）"]
        idb[("《database》<br/>IndexedDB｜DS1<br/>收藏、快照、卡片、成稿<br/>依帳號分區")]
        csl[("《storage》<br/>chrome.storage.local｜DS1<br/>閱讀偏好，依帳號")]
    end

    subgraph backend["Smart Highlight｜後端（展示期為展示機 localhost；上線位置待決）"]
        api["《container》<br/>Flask API<br/>路由、授權、預算、檢索、引文校驗<br/>J2 推薦、J1 MCP 介面"]
        sqlite[("《database》<br/>本機 SQLite｜DS2<br/>向量＋私人圖譜關係<br/>依帳號／來源／模型版本")]
    end

    subgraph cloud["Smart Highlight｜雲端資料（條件式／M4）"]
        ds3[("《database》<br/>DS3 雲端公共池<br/>Postgres + RLS 候選")]
        ds4[("《storage》<br/>DS4 公開文章版本庫")]
        pubpage["《container》<br/>公開文章頁"]
    end

    openai[("OpenAI API")]
    anth[("Anthropic API")]
    gem[("Gemini API")]
    gemb[("Google 雲端嵌入 API")]
    supa[("Supabase Auth 候選")]
    pubsrc["公開文章來源"]
    mcp["外部 AI 工具"]

    reader -->|"反白、選圖"| cs
    deep -->|"管理收藏、選材、問答、寫作"| dash
    pubreader -->|"讀取已發布版本（HTTPS）"| pubpage
    cs -->|"讀取段落、圖片與圖說（DOM）"| web
    cs -->|"轉送請求（chrome.runtime 訊息）"| sw
    cs -->|"讀取偏好（chrome.storage API）"| csl
    dash -->|"讀寫偏好（chrome.storage API）"| csl
    sw -->|"讀寫收藏與快照（IndexedDB API）"| idb
    dash -->|"讀寫收藏、成稿（IndexedDB API）"| idb
    sw -->|"/analyze、圖像解讀、索引（HTTPS, JSON）"| api
    dash -->|"/ask、摘要、圖譜、推薦、寫作（HTTPS, JSON）"| api
    dash -->|"登入、會話更新（HTTPS）"| supa
    api -->|"驗證會話（HTTPS，方式待確認）"| supa
    api -->|"檢索向量、讀寫關係（SQL）"| sqlite
    api -->|"生成／視覺推論（HTTPS）"| openai
    api -->|"生成／備援（HTTPS）"| anth
    api -->|"生成／備援（HTTPS）"| gem
    api -->|"嵌入（HTTPS）"| gemb
    api -->|"讀候選向量、寫同意後彙總（SQL over TLS）"| ds3
    api -->|"寫入作者確認公開版本（HTTPS，方式待確認）"| ds4
    pubpage -->|"只讀已發布版本（HTTPS）"| ds4
    pubsrc -->|"審查後匯入公開目錄（待確認）"| ds3
    mcp -->|"唯讀讀取核准收藏（MCP）"| api
```

> 註：DS4 由誰寫入（Dashboard 直接寫或經 Flask）、公開文章頁的託管、J1 MCP 由哪個 process 對外，來源皆未定 → **待確認**（Q-005、Q-008）。上圖依 PDF「推薦回傳／經 Flask 回 Dashboard」的寫法，把雲端存取都收斂到 Flask，屬**設計提案**。

#### Component（zoom: Container「Flask API」）

> 父 Container：**C6 Flask API**。本圖只畫 Flask process 內部；SQLite 表結構見 §4.1，不在此重複。
> 元件切分是**設計提案**，對應 PRD S1（路由與預算）、S2（索引）、S3（授權）、S4（量測），repo 路徑待建立。

```mermaid
flowchart TD
    subgraph flask["Container: Flask API（展示期 localhost）"]
        subgraph iface["Interface 層"]
            ep_an["端點 POST /analyze<br/>三卡、圖像解讀（M3）"]
            ep_ask["端點 POST /ask<br/>選材問答、追問"]
            ep_idx["索引端點<br/>（名稱 TO-BE）"]
            ep_more["其他端點（M2–M4）<br/>摘要、導讀、圖譜、寫作<br/>（名稱 TO-BE）"]
            ep_rec["J2 推薦端點（條件式）"]
            ep_mcp["J1 MCP 唯讀介面（條件式）"]
            schema["Pydantic 請求／回應模型<br/>格式驗證"]
        end
        subgraph app["Application 層"]
            authz["授權檢查<br/>帳號會話、當次選材、<br/>雲端推論／嵌入授權（S3）"]
            budget["預算守門<br/>累計時間、token、費用上限（S1）"]
            router["規則式模型路由<br/>任務類型、模態、來源數、輸入長度（S1）"]
            fallback["備援切換<br/>逾時、限流、格式錯誤才評估（S1）"]
            retr["選材檢索<br/>當輪帳號＋勾選來源＋版本（C1／C3）"]
            idxsvc["切段與索引服務<br/>嵌入版本管理、重建（S2）"]
            kg["關係抽取與圖譜查詢<br/>（I1–I3, M3）"]
            cite["引文校驗<br/>引用編號必須對回佐證段落（C2）"]
            meter["量測紀錄<br/>主備模型、觸發原因、延遲、token、成本（S4）"]
        end
        subgraph infra["Infrastructure 層"]
            ad_oa["供應商 adapter：OpenAI"]
            ad_an["供應商 adapter：Anthropic（W3）"]
            ad_ge["供應商 adapter：Gemini（W3）"]
            ad_emb["嵌入 adapter：Google"]
            ad_mock["Mock 供應商（W2 切換驗證）"]
            repo["SQLite repository<br/>向量、段落定位、關係"]
            cfg["本機設定載入<br/>API 金鑰只在後端"]
        end
    end

    ep_an -->|call| schema
    ep_ask -->|call| schema
    ep_idx -->|call| schema
    ep_more -->|call| schema
    schema -->|call| authz
    authz -->|call| budget
    budget -->|call| router
    ep_ask -.->|call| retr
    retr -->|call| repo
    retr -->|"查詢嵌入 call"| ad_emb
    router -->|call| ad_oa
    router -.->|"call (W3)"| ad_an
    router -.->|"call (W3)"| ad_ge
    router -->|"call (W2 測試)"| ad_mock
    router -->|"失敗時 call"| fallback
    fallback -->|"重新路由 call"| router
    router -->|"回應 data flow"| cite
    cite -->|"驗證後回應 data flow"| schema
    ep_idx -->|call| idxsvc
    idxsvc -->|call| ad_emb
    idxsvc -->|call| repo
    kg -.->|"call (M3)"| repo
    ep_more -.->|"call (M3)"| kg
    ep_rec -.->|"call（條件式）"| authz
    ep_mcp -.->|"call（條件式）"| authz
    router -->|"紀錄 data flow"| meter
    ad_oa -->|import| cfg
    ad_an -->|import| cfg
    ad_ge -->|import| cfg
    ad_emb -->|import| cfg
```

**Component 檢查清單**：
- [x] 標題含父 Container
- [x] 不出現其他 Container 的內部（表結構在 §4.1）
- [x] Application 層不直接依賴具體供應商 SDK（經 adapter）——設計提案，實作時驗證
- [x] 箭頭語意標明（call / data flow / import）
- [x] 虛線 = 該模組尚未實作的 milestone（W3、M3、條件式）

#### Component-X — 其他 Container 的揭露

| Container | 揭露方式 | 理由 |
| :--- | :--- | :--- |
| C1 內容腳本與三卡 UI | 表代圖：① 選取擷取（A1：選取文字、所在段落、最少來源資訊、原文位置）② 三卡面板（A2／D1：載入、重試、部分結果、已收藏狀態、鍵盤操作）③ 收藏觸發（B1）④ 選圖（H1, M3） | 模組數少；實作程式碼不在本 repo，路徑待確認 |
| C2 Dashboard | 表代圖：① 收藏庫（D2：瀏覽、關鍵字搜尋、標籤篩選、快照回讀、管理）② 研究工作區（D3：勾選、問答、引文預覽）③ 快照閱讀器（C2：跳回快照原句、複製出處）④ 偏好與問卷（F3／F4）⑤ 帳號（E1, M2）⑥ 關聯圖（I2, Cytoscape.js, M3）⑦ 寫作工作區（J3, M4） | 同上；M2 開工時建議補正式 Component 圖 |
| C3 背景 service worker | 略 | TO-BE 假設，職責待實作確認 |
| C4 IndexedDB／C5 chrome.storage.local／C7 SQLite | 表代圖 → §4.1 ER | DB 的 components = 資料結構 |
| C8 DS3／C9 DS4／C10 公開文章頁 | 略 | 條件式或 M4，技術待確認 |

#### Code

省略。本 repo 目前沒有 Smart Highlight 的實作程式碼（現有原型的位置**待確認**），類別關係待 `10_class_relationships_template.md` 撰寫時補。

#### 1.1.3 C4 審查 Checklist（PR / milestone gate）

**結構**：
- [x] System Context、Container、Component 各至少一張圖，且一圖一層級
- [x] Component 圖對應且僅對應一個 Container（Flask API）
- [x] 每個 Container 都有對應 Component 圖或在 §1.1.2 說明理由
- [x] 補充圖：4 張 Sequence Diagram（§3.4）
- [~] 補充圖：Deployment Diagram 含 Node 屬性（§5.1）——OS、規格、port **待確認**

**完整性**：
- [x] System Context 含所有外部系統，五類逐類交代
- [x] Container 含所有規劃中的 Container（Future State 圖）
- [x] 有獨立 Future State 圖
- [x] Container 圖與 §1.1.2 表雙向核對（C1–C10 皆出現在 Current 或 Future State 圖）

**命名與語意**：
- [x] C4 章節使用全稱，未與 M／W／DS／S／R 編號混用
- [x] Context Map 採 Strategic Relationship（§1.2）
- [x] DDD 戰術元素有對應表（§1.2.5，設計提案）

**箭頭規範**：
- [x] 跨 Container／跨 Node 箭頭標 protocol + 動詞
- [x] Component 內部箭頭標語意

**演進規則**：
- [ ] 新增模組：先決定屬哪個 Container → 再畫進對應 Component 圖
- [ ] 若拆出新 process（例如 J2 推薦獨立部署）→ 先改 Container 圖
- [ ] 架構變動 → 同步更新 08／09／10／14（目前皆未撰寫）

---

### 1.2 DDD 戰略設計

> DDD **限界上下文** ≠ C4 **System Context**。以下限界上下文劃分為**設計提案**，依來源功能模組（A–J）與共用能力（S1–S4）歸納。

#### C4 Container ↔ DDD 限界上下文對應

| DDD 限界上下文 | 涵蓋功能代號 | 類型 | 主要落在 C4 Container | 備註 |
| :--- | :--- | :--- | :--- | :--- |
| **閱讀理解**（Reading Comprehension） | A1、A2、G1、G2、H1–H3 | 核心域 | C1 內容腳本、C6 Flask API | 三卡、長文、圖像都是「在原頁看懂」 |
| **收藏與快照**（Collection & Snapshot） | B1、B2、D2、F1、F2 | 核心域 | C3／C4（DS1）、C2 Dashboard | 不可變快照是全系統引文的錨點（S2） |
| **選材問答與引用**（Scoped QA & Citation） | C1、C2、C3、D3 | 核心域 | C6 Flask API、C2 Dashboard | 「只問我選的資料」是產品差異點 |
| **檢索索引**（Retrieval Index） | S2（切段、嵌入、版本） | 支撐域 | C6 Flask API、C7 SQLite（DS2） | 嵌入版本與重建 |
| **關係圖譜**（Knowledge Graph） | I1、I2、I3 | 支撐域（M3） | C6 Flask API、C7 SQLite（DS2）、C2 Dashboard | 每條關係保留來源版本與佐證段落 |
| **模型閘道**（Model Gateway） | S1、S4 量測 | 通用域 | C6 Flask API | 防腐層隔離各供應商 API 差異 |
| **帳號與同意**（Identity & Consent） | E1、S3、E2 同意部分 | 通用域 | C2 Dashboard、C6 Flask API、X6 Supabase Auth 候選 | 登入與各用途授權「各自判定」 |
| **讀者偏好**（Reader Preference） | F3、F4 | 支撐域（M2） | C5 chrome.storage.local、C2 Dashboard | 只用明示偏好，不做行為推測（來源 3.3） |
| **寫作與發布**（Authoring & Publishing） | J3 | 核心域（M4） | C2 Dashboard、C4 IndexedDB、C9 DS4、C10 公開文章頁 | 成稿回存後成為新的選材來源 |
| **公共目錄與推薦**（Public Catalog & Recommendation） | E2、J2 | 支撐域（條件式） | C6 Flask API、C8 DS3 | 推薦服務不保存私人查詢向量 |
| **外部存取**（External Access / MCP） | J1 | 通用域（條件式） | C6 Flask API（暫定） | 唯讀、可撤回授權 |

#### 通用語言（術語詞彙表，必填）

跨檔共用術語的單一定義來源；業務定義取自來源附錄 B 與第 6–7 節，工程對照為本文件補充。

| 術語 | 業務定義 | 工程對照（L3） |
| :--- | :--- | :--- |
| **三卡** | 反白後出現的三張解釋卡：概念、影響與案例、延伸思考 | `POST /analyze` 的回應；收藏時一併存入 DS1 |
| **語境** | 判斷詞義所需的最少來源資訊：反白文字、所在段落、原文位置 | A1 擷取結果；送雲端前須通過「獲准」檢查 |
| **快照** | 收藏時保存的文章版本，原網頁改版後仍可回讀 | 不可變記錄（Snapshot），存 IndexedDB；ADR-003 |
| **保存版本** | 某篇文章在某次保存時的內容版本 | Snapshot 的版本識別；索引與引文都綁定它 |
| **段落定位／錨點** | 用段落與字元位置找回反白或引文原句 | Anchor（段落序號＋字元起訖），ADR-003 |
| **收藏** | 讀者保存的反白段落＋快照＋卡片 | Highlight + Snapshot + Card；去重鍵為「同一版本、同一位置」 |
| **索引狀態** | 收藏是否已切段並建好向量 | 例：未授權／處理中／完成／失敗可重試（狀態值為設計提案） |
| **選材** | 在 Dashboard 勾選的收藏，作為這次提問或寫作**唯一**允許使用的來源 | SelectionSession：帳號＋來源清單＋版本 |
| **當輪** | 一次提問；每次追問都是新的一輪，重新檢索 | 每輪重新建立檢索範圍（ADR-006） |
| **佐證段落** | 檢索出、送給模型作為答案依據的段落 | Evidence Chunk |
| **引文** | 答案中指回原文的出處：標題、段落、保存版本 | Citation；必須對回當輪佐證段落，否則擋下（BLK-4） |
| **證據不足** | 當輪選材找不到足以支持回答的段落 | 回應狀態；提示補選來源，不給無據結論；不計入系統失敗率 |
| **授權**（資料授權） | 讀者允許某類資料送往雲端做推論或嵌入 | S3 授權紀錄；Flask 在推論、嵌入、檢索前檢查 |
| **同意** | 讀者對某用途的明示許可，可撤回：雲端推論／嵌入、推薦使用私人選材向量、公共池貢獻、每次文章公開確認 | ConsentRecord，各用途分開記錄、各自判定（S3） |
| **撤回** | 收回同意；之後的新請求不再傳送相關資料 | 撤回事件 → 停止外送、使受影響快取／彙總失效 |
| **活動帳號** | 目前在同一瀏覽器登入使用的帳號 | 本機分區鍵（ADR-007，提議中） |
| **明示偏好** | 讀者在問卷與設定中親自填的偏好（白話／專業、熟悉領域） | Preference，存 chrome.storage.local |
| **成稿** | 作者審稿確認後的文章版本 | Draft（審稿後）存 DS1；公開另寫 DS4 |
| **公開版本** | 作者另行確認公開的成稿版本 | PublishedVersion，存 DS4；更新與下架只作用於此 |
| **公共池** | 雲端共用資料區：核可公開目錄、公開候選向量、同意後合格彙總 | DS3 |
| **關係／連線** | 從所選段落抽出的文章或概念間的關聯 | Relation + Evidence，存 DS2；失去有效證據即失效 |
| **主路徑／備援** | 預設使用的模型路徑，以及失敗時可切換的已核可替代路徑 | S1 路由結果；切換紀錄欄位見 §6.1 |
| **題組** | 固定、已授權、有版本的測試樣本，用於量測指標 | S4；版本記錄於量測紀錄 |
| **測試替身／mock** | 測試時用來代替真實服務的模擬程式 | W2 切換驗證用的 Mock 供應商 |

#### 限界上下文圖（Strategic Context Map）

> **強制**：箭頭是 DDD Strategic Relationship（上游 ==> 下游），**不是** data flow。關係判定為設計提案。

```mermaid
graph LR
    subgraph core["核心域"]
        RC["閱讀理解"]
        CS["收藏與快照"]
        QA["選材問答與引用"]
        AU["寫作與發布（M4）"]
    end

    subgraph support["支撐域"]
        RI["檢索索引"]
        KG["關係圖譜（M3）"]
        RP["讀者偏好（M2）"]
        PR["公共目錄與推薦（條件式）"]
    end

    subgraph generic["通用域"]
        MG["模型閘道"]
        IC["帳號與同意"]
        EX["外部存取 MCP（條件式）"]
    end

    subgraph external["外部系統"]
        LLM["生成／視覺／嵌入供應商"]
        AUTH["Supabase Auth 候選"]
        PUB["公開文章來源"]
    end

    CS ==>|"PL：快照＋段落錨點契約（S2, ADR-003）"| QA
    CS ==>|"PL：快照＋段落錨點契約"| KG
    CS ==>|"PL：快照＋段落錨點契約"| RI
    CS ==>|"OHS：唯讀核准收藏"| EX
    RI ==>|"CS：檢索索引供應選材問答"| QA
    RI ==>|"CS：佐證段落供應關係抽取"| KG
    MG ==>|"OHS：統一推論介面"| RC
    MG ==>|"OHS：統一推論介面"| QA
    MG ==>|"OHS：統一推論介面"| KG
    MG ==>|"OHS：統一推論介面"| AU
    LLM ==>|"ACL：供應商 adapter 隔離 API 差異"| MG
    LLM ==>|"ACL：嵌入 adapter 隔離版本差異"| RI
    IC ==>|"PL：活動帳號＋同意判定"| CS
    IC ==>|"PL：活動帳號＋同意判定"| QA
    IC ==>|"PL：活動帳號＋同意判定"| PR
    AUTH ==>|"ACL：會話轉成活動帳號（M2）"| IC
    RP ==>|"CS：明示偏好供應三卡與問答"| RC
    QA ==>|"CS：選材與引文供應寫作"| AU
    AU ==>|"CF：成稿遵循快照契約回存成為選材來源"| CS
    PUB ==>|"ACL：審查後匯入公開目錄"| PR
```

**標記縮寫**：PL = Published Language；CS = Customer-Supplier；ACL = Anti-Corruption Layer；CF = Conformist；SK = Shared Kernel；OHS = Open Host Service。
> 本圖刻意不使用 SK：快照契約由「收藏與快照」單方定義、其他上下文遵循，屬 PL／CF，而非共同擁有。

#### 1.2.5 DDD 戰術設計（必填，設計提案）

> 程式碼位置：本 repo 尚無實作程式碼，以下皆為 **TO-BE**，位置待建立。

| DDD 元素 | 候選 | 所屬上下文 | 說明 |
| :--- | :--- | :--- | :--- |
| **Aggregate Root** | `Collection`（收藏，含 Highlight、Card、Tag） | 收藏與快照 | 不變量：同一 Snapshot 版本＋同一錨點只能有一筆（B2 去重）；人工標籤優先於自動標籤，被移除的標籤不得被自動分類加回（F2） |
| **Aggregate Root** | `Snapshot`（快照） | 收藏與快照 | 不變量：建立後內容不可變；改版產生新 Snapshot，不覆寫（S2、ADR-003） |
| **Aggregate Root** | `SelectionSession`（選材工作階段，含各輪 QATurn） | 選材問答與引用 | 不變量：每輪檢索範圍 = 當輪帳號 ∩ 當輪勾選來源 ∩ 指定版本；取消勾選的來源不得出現在下一輪（C3） |
| **Aggregate Root** | `ConsentRecord`（同意紀錄） | 帳號與同意 | 不變量：各用途分開記錄；撤回後的新請求不得傳送相關資料（S3） |
| **Aggregate Root** | `RelationGraph`（私人關係，含 Relation、Evidence） | 關係圖譜 | 不變量：每條 Relation 至少一筆有效 Evidence；證據失效時連線不再回傳為有效（I1） |
| **Aggregate Root** | `Draft`（成稿，M4） | 寫作與發布 | 不變量：保留署名、版本與引文；公開版本與私人成稿分離（BLK-3） |
| **Entity** | `Highlight`、`Card`、`Tag`、`QATurn`、`Account`、`Relation`、`PublishedVersion` | 各上下文 | 具識別、狀態會變（如索引狀態、標籤、下架） |
| **Value Object** | `Anchor`（段落＋字元位置）、`SourceVersion`、`EmbeddingVersion`、`CitationRef`、`ReadingMode`（白話／專業）、`Budget`（時間、token、費用上限） | 各上下文 | 不可變、以值判等 |
| **Domain Service** | `ModelRouter`（規則式路由）、`CitationValidator`（引文校驗）、`ScopedRetriever`（選材檢索）、`AuthorizationPolicy`（授權判定） | 模型閘道／選材問答／帳號與同意 | 不屬於單一 Entity 的規則 |
| **Domain Event** | `SnapshotSaved`、`IndexBuilt`、`IndexFailed`、`ConsentRevoked`、`SourceRevised`、`SourceDeleted`、`ActiveAccountSwitched`、`DraftCommitted`、`ArticlePublished`、`ArticleUnpublished` | 各上下文 | 已發生的事實；`SourceRevised／SourceDeleted` 觸發舊向量、圖譜證據與快取失效（S2） |
| **Repository** | `CollectionRepository`（IndexedDB）、`PreferenceRepository`（chrome.storage.local）、`VectorIndexRepository`、`RelationRepository`（SQLite） | — | 全部以活動帳號為必要參數（ADR-007 提議中） |
| **Anti-Corruption Layer** | 供應商 adapter（OpenAI／Anthropic／Gemini）、嵌入 adapter（Google）、Auth adapter（Supabase 候選） | 模型閘道／檢索索引／帳號與同意 | 隔離各家 API 格式與錯誤語意，回應先過 Pydantic 再進應用層 |
| **Specification** | `EvidenceSufficiency`（證據是否足夠作答）、`CitationIsValid`、`IsAuthorizedForCloud`、`DedupKey` | — | 集中業務判斷；證據足夠與否的判定門檻**待確認**（Q-002） |

---

### 1.3 分層架構（Clean Architecture，設計提案）

| 層 | 程式碼位置 | 職責 |
| :--- | :--- | :--- |
| **Domain Layer** | TO-BE：`backend/src/smart_highlight/domain/`（見 [08](08_project_structure_guide.md)） | Snapshot／Anchor／Citation／SelectionSession／ConsentRecord 等規則與不變量；不 import Flask、SQLite、供應商 SDK |
| **Application Layer** | TO-BE：`backend/src/smart_highlight/application/` | Use case：產生三卡、收藏建索引、選材問答、引文回查、帳號切換；授權檢查、預算、路由、量測 |
| **Infrastructure Layer** | TO-BE：`backend/src/smart_highlight/infrastructure/` | Flask 端點與 Pydantic 模型、SQLite repository、供應商 adapter、本機設定（金鑰）載入 |

**與 C4 的關係**：Clean Architecture 是 Flask API 這一個 Container 內的**邏輯分層**（§1.1 Component 圖的三個 subgraph），不是 runtime。瀏覽器端（C1／C2／C3）是否採同樣分層，待前端實作時決定。

### 1.4 技術選型

| 分類 | 選用技術 | 選擇理由（來源） | 備選方案 | ADR |
| :--- | :--- | :--- | :--- | :--- |
| 使用者端 | Chrome MV3 + JavaScript（content script、Dashboard 內頁） | 在原頁反白即可解釋，不離開文章；Dashboard 為擴充功能內頁 | 獨立網站（來源明示 Dashboard 不是獨立網站） | [ADR-001](adr/ADR-001-demo-local-flask-with-cloud-model-apis.md) |
| 背景程式 | MV3 service worker | **TO-BE 假設**（來源未提） | content script 直接呼叫 Flask | — |
| 後端框架 | Flask + Pydantic + 規則式路由，展示期 localhost | 沿用原型；權限檢查與模型轉接集中後端，金鑰只在後端 | 上線改雲端轉接（待決 Q-005） | [ADR-001](adr/ADR-001-demo-local-flask-with-cloud-model-apis.md)、[ADR-004](adr/ADR-004-rule-based-model-routing-and-provider-fallback.md) |
| 生成模型 | W2 基線：OpenAI（基線模型版本**待確認**）；W3 同題比較：Claude Haiku 5.5（`claude-haiku-5-5`，Anthropic Messages API）、GPT-6 Luna（`gpt-6-luna`，OpenAI Responses API）、Gemini 3.5 Flash-Lite（`gemini-3.5-flash-lite`，Gemini API） | 雲端 API；三卡走低成本、圖像只分到支援視覺的候選；主備分工依 W3 比較 | 本機 LLM（Ollama + Qwen3，只做過可行性驗證，**本期不做**；僅作開發用 provider） | [ADR-004](adr/ADR-004-rule-based-model-routing-and-provider-fallback.md)、[ADR-010](adr/ADR-010-local-models-as-dev-only-provider.md) |
| 嵌入模型 | Google 雲端嵌入（W2 基線；具體模型名稱**待確認**）。⚠️ **偏離（提議中）**：缺 Google 金鑰，暫用 OpenAI 嵌入，見 ADR-011 | 建立檢索基線；W3 依命中率、費用、資料條件複評 | 其他核可嵌入候選（W3 比較，Q-003）；本機 bge-m3 僅開發用 | [ADR-005](adr/ADR-005-google-cloud-embedding-baseline-with-versioned-index.md)、[ADR-010](adr/ADR-010-local-models-as-dev-only-provider.md)、[ADR-011](adr/ADR-011-openai-first-cloud-provider-and-embedding-baseline-deviation.md) |
| 瀏覽器資料庫 | IndexedDB（DS1：收藏、快照、卡片、成稿） | 私人收藏與成稿留在瀏覽器 | 雲端儲存私人收藏（與資料最小化衝突） | [ADR-002](adr/ADR-002-private-data-in-browser-derived-index-in-local-sqlite.md) |
| 本機設定 | chrome.storage.local（DS1：明示閱讀偏好，依帳號） | 偏好跟隨擴充功能、重開後仍在（F4） | — | [ADR-002](adr/ADR-002-private-data-in-browser-derived-index-in-local-sqlite.md) |
| 本機索引資料庫 | SQLite（DS2：向量、段落定位、私人圖譜關係） | 私人衍生索引留本機；依帳號／來源／模型版本隔離 | 雲端向量資料庫、專用圖資料庫 | [ADR-002](adr/ADR-002-private-data-in-browser-derived-index-in-local-sqlite.md)、[ADR-005](adr/ADR-005-google-cloud-embedding-baseline-with-versioned-index.md)、[ADR-008](adr/ADR-008-private-graphrag-in-local-sqlite.md) |
| 向量檢索方式 | **待確認**（SQLite 內的相似度計算方式或擴充套件來源未指定） | — | — | — |
| 引用與快照模型 | 不可變快照 + 段落／字元位置錨點（段內 UTF-16、ID 由內容推導） | 原網頁改版後引文仍可回查（S2） | 只存 URL、存整頁 HTML 不分段；code point 位置、隨機 UUID | [ADR-003](adr/ADR-003-immutable-snapshot-and-paragraph-anchored-citations.md)、[ADR-009](adr/ADR-009-utf16-paragraph-offsets-and-content-derived-ids.md) |
| 問答檢索策略 | 選材限定 RAG：每輪重檢索、只送佐證段落、校驗後才顯示 | 答案只依據讀者選的資料 | 全庫檢索、整篇送入、追問沿用首輪 | [ADR-006](adr/ADR-006-selection-scoped-rag-with-citation-validation.md) |
| 帳號服務 | Supabase Auth（**候選**）；本機以應用程式邏輯依活動帳號分區 | M2 同瀏覽器雙帳號隔離 | 其他帳號服務（待 Q-004） | [ADR-007](adr/ADR-007-account-isolation-local-partition-and-auth-candidate.md)（提議中） |
| 雲端資料庫 | Postgres + RLS（**候選**，DS3） | 逐列存取控制保護公共池 | 待 Q-006 | [ADR-007](adr/ADR-007-account-isolation-local-partition-and-auth-candidate.md) |
| 圖譜呈現 | Cytoscape.js | 文章關聯圖、點連線回查原文（I2） | — | [ADR-008](adr/ADR-008-private-graphrag-in-local-sqlite.md) |
| 公開文章版本庫（DS4） | 雲端（技術**待確認**） | M4 發布 | — | — |
| 快取 | **待確認**（位置與技術未指定；須依帳號隔離、撤回後失效） | — | — | [ADR-007](adr/ADR-007-account-isolation-local-partition-and-auth-candidate.md) |
| 訊息佇列 | **不適用（展示期）**：來源無佇列需求；索引為收藏後非同步處理、顯示狀態與重試，實作機制**待確認** | — | — | — |
| 容器編排 | **不適用（展示期）**：單一展示機本機 process；上線方式待決 Q-005 | — | — | — |
| 可觀測性 | S4 量測紀錄欄位（§6.1）；工具**待確認** | — | — | — |
| CI/CD | **待確認**（來源只提「GitHub W2 票單」與既有瀏覽器整合測試使用測試替身） | — | — | — |

---

## 第 2 部分：需求摘要

> 完整故事與允收標準見 [`02_project_brief_and_prd.md`](02_project_brief_and_prd.md) 第 3 節。FR 編號直接沿用功能代號。

### 功能性需求

| FR | 功能 | 里程碑 | 對應故事 | 主要 Container |
| :--- | :--- | :---: | :--- | :--- |
| FR-A1 | 反白與語境擷取 | M1 | US-A1 | C1 |
| FR-A2 | 三卡解釋（白話／專業繁中） | M1 | US-A2 | C1、C6 |
| FR-B1 | 快照與一鍵收藏、依授權切段建索引 | M1 | US-B1 | C1、C3、C4、C6、C7 |
| FR-B2 | 去重、重開、定位 | M1 | US-B2 | C4 |
| FR-C1 | 限定來源問答 | M1 | US-C1 | C2、C6、C7 |
| FR-C2 | 引用回查與複製 | M1 | US-C2 | C2、C4、C6 |
| FR-C3 | 同範圍追問 | M1 | US-C3 | C2、C6 |
| FR-D1 | 三卡 UI／UX（狀態、鍵盤、輔助技術） | M2 | US-D1 | C1 |
| FR-D2 | Dashboard 收藏庫 | M2 | US-D2 | C2、C4 |
| FR-D3 | 研究工作區 | M2 | US-D3 | C2 |
| FR-E1 | 登入與個人資料、依活動帳號分區 | M2 | US-E1 | C2、C4、C5、C6、C7、X6 |
| FR-E2 | 公共池與分享同意 | 條件式 | US-E2 | C6、C8 |
| FR-F1 | 收藏後自動分類 | M2 | US-F1 | C6、C4 |
| FR-F2 | 手動修正標籤 | M2 | US-F2 | C2、C4 |
| FR-F3 | 問卷與預設模式 | M2 | US-F3 | C2、C5 |
| FR-F4 | 閱讀偏好設定 | M2 | US-F4 | C2、C5 |
| FR-G1 | 長文摘要 | M2 | US-G1 | C6 |
| FR-G2 | 文章段落導讀 | M2 | US-G2 | C6、C2 |
| FR-H1 | 圖像辨識與解讀 | M3 | US-H1 | C1、C6 |
| FR-H2 | 時代與主題背景 | M3 | US-H2 | C6 |
| FR-H3 | 作品與延伸閱讀 | M3 | US-H3 | C6 |
| FR-I1 | 關係索引 | M3 | US-I1 | C6、C7 |
| FR-I2 | 文章關聯圖 | M3 | US-I2 | C2（Cytoscape.js）、C6 |
| FR-I3 | 跨文閱讀指引 | M3 | US-I3 | C6 |
| FR-J1 | MCP 唯讀介面 | 條件式 | US-J1 | C6（暫定） |
| FR-J2 | 閱讀推薦 | 條件式 | US-J2 | C6、C8 |
| FR-J3 | 個人化創作輸出 | M4 | US-J3 | C2、C4、C6、C7、C9、C10 |

### 非功能性需求

> 來源沒有任何數值門檻；**所有「目標值」待 M1 基線取得後核定**（Q-001、Q-002）。下表只寫量測方式與來源已定的質性要求。

| 分類 | 需求描述 | 目標值 | 來源 |
| :--- | :--- | :--- | :--- |
| 性能 | 首個可用結果、端到端 p95，分任務記錄、註明快取條件 | 待確認（Q-002） | PRD 3.2 |
| 正確性 | 引文定位正確率、證據涵蓋率、證據不足處理 | 待確認（Q-002） | PRD 3.2 |
| 可靠性 | 系統失敗率（耗盡重試後仍失敗 ÷ 合格請求；證據不足另列）；模擬逾時、限流、無效回應、來源失效、證據不足 | 待確認（Q-002） | PRD 3.2、S4 |
| 成本 | 單次成功成本（含失敗與重試）；PoC 試跑總上限；M1 單次上限 | 待確認（Q-001、Q-002） | PRD 3.2、第 9 節 |
| 可用性（SLA） | 展示期以「展示機可穩定重跑完整流程」為目標；無 SLA 數值 | 不適用（展示期）；上線待決 Q-005 | PRD 3.1 |
| 可擴展性 | 來源無量級需求（展示期單一展示機；M1 單一本機使用者） | 不適用（展示期） | PRD 第 5 節 |
| 安全與隱私 | 跨帳號可見、未授權資料外送、公開頁可讀私人成稿、無效引文通過驗證 = 阻擋缺陷（BLK-1～4）；金鑰只在後端 | 出現即阻擋該里程碑 | PRD 3.2、S1、S3 |
| 無障礙 | 三卡與 Dashboard 支援鍵盤操作、可見焦點、可讀名稱 | 只用鍵盤完成開啟、閱讀、收藏、操作引文與關閉 | S4、D1 |
| 可重現性 | 量測記錄題組版本、環境、模型、設定、真實服務或測試替身 | 量測可重跑 | PRD 3.2、S4 |

---

## 第 3 部分：系統設計

### 3.1 架構模式

- **模式**：瀏覽器擴充功能前端 + 本機模組化單體後端（Flask）+ 雲端模型 API；私人資料採「本機優先」（DS1 瀏覽器、DS2 本機 SQLite），雲端只收當次必要且獲准的輸入。條件式擴充（DS3、DS4）才引入雲端資料。
- **選擇理由**：① 延續現有原型，專題六週內優先穩住 M1 閉環；② 金鑰與授權檢查集中在後端；③ 私人收藏不離開使用者電腦，符合 S3 資料最小化；④ 不在本機跑 LLM，避免展示機效能與部署負擔（ADR-001）。

### 3.2 系統元件圖

見 §1.1 System Context、Container（Current／Future State）、Component（Flask API）。

### 3.3 元件職責

| 元件 | 核心職責 | 技術 | 依賴 |
| :--- | :--- | :--- | :--- |
| C1 內容腳本與三卡 UI | 擷取選取文字與段落、記錄原文位置；顯示三卡及狀態；觸發收藏；選圖（M3） | Chrome MV3 + JS | C3、C5、X1 |
| C2 Dashboard | 收藏庫、選材、問答、引文回查、偏好、帳號、關聯圖、寫作 | Chrome MV3 + JS、Cytoscape.js | C4、C5、C6、X6 |
| C3 背景 service worker（TO-BE 假設） | 轉送 content script 請求至 Flask；代為讀寫 IndexedDB | MV3 service worker | C4、C6 |
| C4 IndexedDB | 保存收藏、快照、卡片、成稿（依帳號分區，M2） | IndexedDB | — |
| C5 chrome.storage.local | 保存明示閱讀偏好（依帳號） | chrome.storage.local | — |
| C6 Flask API | 請求格式驗證、授權檢查、預算、規則式路由、備援切換、選材檢索、引文校驗、切段與嵌入、量測紀錄 | Flask + Pydantic | C7、X2–X6、C8、C9 |
| C7 本機 SQLite | 保存切段、向量（含嵌入版本）、段落定位、私人關係與證據 | SQLite | — |
| C8 DS3 雲端公共池 | 核可公開目錄、公開候選向量、同意後合格彙總 | Postgres + RLS 候選 | X7 |
| C9 DS4 公開文章版本庫 | 保存作者確認公開的版本；更新與下架只作用於公開版本 | 待確認 | — |
| C10 公開文章頁 | 免登入讀取全文、引文、作者審閱的白話解說 | 待確認 | C9 |

### 3.4 關鍵使用者旅程（Dynamic Diagrams，必填）

> 實線箭頭 `->>` = 同步請求；虛線 `-->>` = 回應；`-)` = 非同步。協議：Flask 呼叫一律為 JSON over HTTP(S)（localhost TLS 待確認）。

#### 3.4.1 反白 → 三卡（A1、A2、S1，M1）

```mermaid
sequenceDiagram
    actor R as 一般讀者
    participant CS as 內容腳本與三卡 UI
    participant ST as chrome.storage.local
    participant SW as 背景 service worker（TO-BE 假設）
    participant API as Flask API
    participant P as 生成供應商（W2 OpenAI）

    R->>CS: 反白一段文字
    alt 空選取或不支援的頁面
        CS-->>R: 明確提示，不送出請求
    else 有效選取
        CS->>CS: 擷取選取文字、所在段落、最少來源資訊、原文位置（A1）
        CS->>ST: 讀取明示偏好（M2 起，M1 用預設模式）
        ST-->>CS: 白話或專業、熟悉領域
        CS->>SW: chrome.runtime 訊息：分析請求
        SW->>API: POST /analyze（JSON）
        API->>API: Pydantic 驗證、授權檢查（只含獲准語境）、預算檢查
        alt 未獲授權或超出剩餘預算
            API-->>SW: 可恢復狀態，不外呼
        else 通過
            API->>API: 規則式路由：三卡優先低成本路徑
            API->>P: HTTPS 生成請求
            alt 逾時、限流或格式錯誤
                P-->>API: 錯誤
                API->>API: 在能力、授權與累計時間／token／費用上限內評估備援（W2 mock，W3 真實）
                API-->>SW: 備援結果，或可恢復狀態＋可重試
            else 成功
                P-->>API: 三卡內容
                API->>API: 格式驗證、寫入量測紀錄（S4）
                API-->>SW: 概念、影響與案例、延伸思考
            end
        end
        SW-->>CS: 結果或狀態
        CS-->>R: 顯示三卡，或錯誤狀態與重試按鈕
    end
```

#### 3.4.2 收藏 → 快照 → 嵌入索引（B1、B2、S2、S3，M1）

```mermaid
sequenceDiagram
    actor R as 深度讀者
    participant CS as 內容腳本與三卡 UI
    participant SW as 背景 service worker（TO-BE 假設）
    participant IDB as IndexedDB（DS1）
    participant API as Flask API
    participant EMB as Google 雲端嵌入 API
    participant DB as 本機 SQLite（DS2）

    R->>CS: 點「收藏」
    CS->>SW: chrome.runtime 訊息：收藏（版本、反白段落、擷取範圍、已產生卡片）
    SW->>IDB: 依「同一版本＋同一位置」查重（B2）
    alt 已存在
        IDB-->>SW: 既有紀錄
        SW-->>CS: 已收藏（不新增）
    else 新收藏
        SW->>IDB: 先寫入快照、反白、卡片（索引狀態待處理）
        IDB-->>SW: 寫入成功
        SW-->>CS: 已收藏，顯示索引狀態
        alt 未授權雲端嵌入
            SW->>IDB: 索引狀態＝未授權，保留收藏
        else 已授權
            SW-)API: 索引請求（端點名稱 TO-BE）：快照識別、允許處理的切段
            API->>API: 授權檢查、切段（切段位置待確認）
            API->>EMB: HTTPS 嵌入請求（只送核可切段）
            alt 嵌入失敗或逾時
                EMB-->>API: 錯誤
                API-->>SW: 索引失敗，可重試
                SW->>IDB: 索引狀態＝失敗
            else 成功
                EMB-->>API: 向量
                API->>DB: SQL 寫入向量（帳號、來源、內容版本、嵌入模型版本、段落定位）
                API-->>SW: 索引完成
                SW->>IDB: 索引狀態＝完成
            end
        end
    end
    Note over R,DB: 三卡或嵌入失敗時仍可收藏與回讀；重開 Chrome 可依段落與字元位置回到原段落
```

#### 3.4.3 限定來源問答 → 引文回查（C1、C2、C3、S1、S2，M1）

```mermaid
sequenceDiagram
    actor R as 深度讀者
    participant D as Dashboard
    participant IDB as IndexedDB（DS1）
    participant API as Flask API
    participant DB as 本機 SQLite（DS2）
    participant EMB as Google 雲端嵌入 API
    participant P as 生成供應商

    R->>D: 勾選來源、輸入問題
    D->>API: POST /ask（當輪帳號、勾選來源、保存版本、問題、當次偏好）
    API->>API: Pydantic 驗證、授權檢查、預算檢查
    API->>EMB: HTTPS 查詢嵌入（與索引相容的嵌入版本）
    EMB-->>API: 查詢向量
    API->>DB: SQL 檢索，限定帳號＋勾選來源＋版本
    DB-->>API: 候選佐證段落
    alt 索引未就緒
        API-->>D: 回報可用範圍與資料狀態
    else 證據不足
        API-->>D: 證據不足，提示補選來源（不給無據結論）
    else 證據足夠
        API->>P: HTTPS 生成請求（只送佐證段落＋問題）
        P-->>API: 答案與引用編號
        API->>API: 格式驗證＋引文校驗（引用必須對回當輪佐證段落）
        alt 引文無效
            API->>API: 擋下無效引文（BLK-4），依規則重試或回報
            API-->>D: 可恢復狀態
        else 通過
            API-->>D: 答案＋引文（標題、段落、保存版本）＋當輪來源
        end
    end
    D-->>R: 顯示答案與引文
    R->>D: 點引文
    D->>IDB: 讀取快照，依段落與字元位置定位
    IDB-->>D: 保存版本原文
    D-->>R: 跳回快照原句，可複製出處
    Note over R,API: 追問（C3）每輪重新送 POST /ask 並重新檢索，取消勾選的來源不進下一輪
```

#### 3.4.4 帳號切換與隔離（E1、S3，M2）

> 登入方式、帳號服務、舊收藏歸屬與切換時的索引／快取處理**待決**（Q-004，ADR-007 提議中）。下圖以 Supabase Auth 候選示意。

```mermaid
sequenceDiagram
    actor U as 讀者（帳號 A 切到帳號 B）
    participant D as Dashboard
    participant AUTH as Supabase Auth（候選）
    participant SW as 背景 service worker（TO-BE 假設）
    participant IDB as IndexedDB／chrome.storage.local（DS1）
    participant API as Flask API
    participant DB as 本機 SQLite（DS2）

    U->>D: 登出帳號 A
    D->>SW: 切換通知
    SW->>SW: 清除記憶體快取、標記帳號 A 未完成的索引工作（處理方式待確認）
    U->>D: 以帳號 B 登入
    D->>AUTH: HTTPS 登入
    AUTH-->>D: 會話（帳號 B）
    D->>IDB: 設定活動帳號＝B，只讀取 B 的分區
    IDB-->>D: B 的收藏與偏好
    U->>D: 搜尋、勾選選材、提問
    D->>API: POST /ask（附帳號 B 會話）
    API->>AUTH: 驗證會話（方式待確認）
    alt 會話過期
        AUTH-->>API: 無效
        API-->>D: 需重新登入（可恢復狀態）
    else 有效
        AUTH-->>API: 帳號 B
        API->>DB: SQL 查詢一律帶入帳號 B
        DB-->>API: 只含帳號 B 的向量與關係
        API-->>D: 答案與引文（只來自帳號 B）
    end
    alt 請求的來源屬於帳號 A
        API-->>D: 拒絕（跨帳號可見為阻擋缺陷 BLK-1）
    end
    Note over U,DB: 驗收：同一瀏覽器雙帳號重跑收藏、搜尋、選材；介面、本機查詢、選材、圖譜與快取只回傳當前帳號資料；撤回授權後新請求不再外送
```

---

## 第 4 部分：資料架構

### 4.1 資料模型（ER 圖，設計提案）

> 邏輯模型。DS1（IndexedDB）不是關聯式資料庫，此處以 ER 呈現物件與關聯；DS2（SQLite）為實體表。欄位名稱與型別為**設計提案**，實作時確認。所有私人資料都帶 `account_id`（M2 起，ADR-007 提議中；M1 單一本機使用者可用固定值）。

```mermaid
erDiagram
    ACCOUNT ||--o{ PREFERENCE : "has (DS1 chrome.storage.local)"
    ACCOUNT ||--o{ CONSENT : "grants or revokes"
    ACCOUNT ||--o{ SNAPSHOT : "owns (DS1)"
    SOURCE ||--o{ SNAPSHOT : "versioned as"
    SNAPSHOT ||--o{ HIGHLIGHT : "anchors"
    HIGHLIGHT ||--o{ CARD : "explained by"
    HIGHLIGHT }o--o{ TAG : "labeled"
    SNAPSHOT ||--o{ CHUNK : "split into (DS2)"
    CHUNK ||--o{ EMBEDDING : "embedded as (DS2)"
    ACCOUNT ||--o{ SELECTION_SESSION : "starts"
    SELECTION_SESSION }o--o{ SNAPSHOT : "selects"
    SELECTION_SESSION ||--o{ QA_TURN : "contains"
    QA_TURN ||--o{ CITATION : "cites"
    CITATION }o--|| CHUNK : "points to"
    RELATION ||--|{ RELATION_EVIDENCE : "supported by (DS2, M3)"
    RELATION_EVIDENCE }o--|| CHUNK : "evidence chunk"
    ACCOUNT ||--o{ DRAFT : "authors (DS1, M4)"
    DRAFT ||--o| PUBLISHED_VERSION : "published as (DS4)"

    ACCOUNT {
        string account_id PK
        string auth_provider "Supabase 候選, 待確認"
    }
    PREFERENCE {
        string account_id FK
        string reading_mode "白話 或 專業"
        string familiar_domains
        string interests
        datetime updated_at
    }
    CONSENT {
        string consent_id PK
        string account_id FK
        string purpose "雲端推論 嵌入 推薦私人向量 公共池 文章公開"
        string data_type
        string status "granted 或 revoked"
        datetime decided_at
    }
    SOURCE {
        string source_id PK
        string url
        string title
    }
    SNAPSHOT {
        string snapshot_id PK
        string source_id FK
        string account_id FK
        string content_version "不可變"
        string captured_scope "擷取範圍"
        datetime saved_at
        string index_status "未授權 處理中 完成 失敗"
    }
    HIGHLIGHT {
        string highlight_id PK
        string snapshot_id FK
        int paragraph_index
        int char_start
        int char_end
        string text
    }
    CARD {
        string card_id PK
        string highlight_id FK
        string kind "概念 影響與案例 延伸思考"
        string reading_mode
        string model_id
        datetime created_at
    }
    TAG {
        string tag_id PK
        string label
        string origin "auto 或 manual"
        boolean removed_by_user
    }
    CHUNK {
        string chunk_id PK
        string snapshot_id FK
        string account_id FK
        int paragraph_index
        int char_start
        int char_end
        boolean valid
    }
    EMBEDDING {
        string chunk_id FK
        string model_version "嵌入模型版本"
        blob vector
        datetime created_at
    }
    SELECTION_SESSION {
        string session_id PK
        string account_id FK
        datetime started_at
    }
    QA_TURN {
        string turn_id PK
        string session_id FK
        string question
        string selected_snapshot_ids "當輪來源"
        string result_status "answered 證據不足 索引未就緒"
    }
    CITATION {
        string citation_id PK
        string turn_id FK
        string chunk_id FK
        string snapshot_version
        boolean validated
    }
    RELATION {
        string relation_id PK
        string account_id FK
        string from_entity
        string to_entity
        string reason "相關原因"
        boolean valid
    }
    RELATION_EVIDENCE {
        string relation_id FK
        string chunk_id FK
        string source_version
    }
    DRAFT {
        string draft_id PK
        string account_id FK
        string version
        string byline "署名"
        string status "草稿 或 已審稿"
    }
    PUBLISHED_VERSION {
        string published_id PK
        string draft_id FK
        string version
        string status "已發布 或 已下架"
    }
```

> SELECTION_SESSION／QA_TURN／CITATION 是否持久化（或只存在 Dashboard 記憶體）來源未定 → **待確認**。DS3（公開目錄、候選向量、同意後彙總）尚未設計，不入本圖（Q-006、Q-007）。

### 4.2 一致性策略

- **強一致**：
  - 收藏時「快照＋反白＋卡片」先完整寫入 IndexedDB，才回報已收藏（B1：先保存再索引）。
  - 去重：同一版本＋同一位置只能一筆（B2）。
  - 帳號切換：切換完成前不得回傳上一個帳號的資料；Flask 每次查詢帶入會話帳號（ADR-007）。
  - 引文：顯示前必須通過校驗，對回當輪佐證段落（ADR-006）。
- **最終一致**：
  - DS1 收藏 → DS2 向量索引：非同步，以索引狀態呈現，可重試（B1）。
  - 嵌入換版：新版索引重建完成後才切換，期間沿用同版查詢（ADR-005）。
  - 來源改版／刪除：舊向量、圖譜證據與快取轉為失效，不再回傳為有效結果（S2、I1）；失效傳遞的觸發時機**待確認**。
  - 撤回同意：之後的新請求立即不外送；公共池彙總重算與快取失效為最終一致（E2）。

### 4.3 資料分類與合規

| 儲存區 | 內容 | 敏感度（業務意義） | 位置 | 是否離開本機 | 保留／刪除 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| DS1 瀏覽器私人資料 | 收藏、快照、卡片、成稿（IndexedDB）；明示偏好（chrome.storage.local） | 私人：讀者閱讀軌跡與觀點 | 使用者瀏覽器 | 否；只有當次必要且獲准的語境／切段會送雲端 | 使用者刪除收藏；保留期限待確認 |
| DS2 本機檢索與圖譜索引 | 切段、向量（含嵌入版本）、段落定位、私人關係與證據 | 私人衍生資料 | 展示機本機 SQLite | 否 | 可由授權來源重建；來源刪除後失效；保留期限待確認 |
| DS3 雲端公共池（條件式） | 核可公開目錄、公開候選向量、同意後合格彙總 | 公開資料＋去識別彙總 | 雲端（Postgres + RLS 候選） | 是 | 撤回後重算；低樣本不公開；保存期限待 Q-007 |
| DS4 公開文章版本庫（M4） | 作者確認公開的版本 | 公開 | 雲端 | 是 | 更新與下架只作用於公開版本 |
| 雲端供應商 | 當次送出的語境、證據段落、切段、圖片與圖說 | 依請求而定 | 供應商 | 是 | 供應商保留與刪除條件**上線前確認**（Q-005） |

**資料最小化原則**（S3）：
1. 送往雲端的只有「當次必要且獲准」的輸入：三卡只送獲准語境；問答只送佐證段落；嵌入只送核可切段；圖像只送圖片與獲准圖說。
2. 授權分用途記錄：雲端推論／嵌入（依任務與資料類型）、推薦使用私人選材向量、公共池貢獻、每次文章公開確認；登入與這些用途各自判定。
3. J2 推薦服務不保存私人查詢向量，日誌只記推薦文章 ID。
4. PII：來源未列具體個資欄位；帳號識別資訊的範圍待 Q-004 決定帳號服務後確認。加密策略（靜態／傳輸）**待確認**（Q-005）。

---

## 第 5 部分：部署與基礎設施

### 5.1 部署視圖（C4 Deployment Diagram）

#### 5.1.1 展示機 Deployment（M1–M3，W1–W6）

```mermaid
flowchart TB
    subgraph demo["Deployment Node：展示機<br/>OS 待確認／規格待確認／單機 1 instance"]
        subgraph chrome["Deployment Node：Google Chrome<br/>版本待確認／擴充功能載入方式待確認"]
            i_cs["《container instance》<br/>內容腳本與三卡 UI<br/>MV3"]
            i_dash["《container instance》<br/>Dashboard 擴充功能內頁<br/>chrome-extension://"]
            i_sw["《container instance》<br/>背景 service worker<br/>（TO-BE 假設）"]
            i_idb[("《store instance》<br/>IndexedDB｜DS1")]
            i_csl[("《store instance》<br/>chrome.storage.local｜DS1<br/>M2")]
        end
        subgraph py["Deployment Node：Python 執行環境<br/>版本待確認"]
            i_api["《container instance》<br/>Flask API<br/>localhost:port 待確認／1 process"]
            i_cfg["本機設定檔<br/>API 金鑰（只在後端）"]
        end
        i_sqlite[("《store instance》<br/>SQLite 檔案｜DS2")]
    end

    oa[("OpenAI API")]
    ge[("Google 雲端嵌入 API")]
    an[("Anthropic API（W3）")]
    gm[("Gemini API（W3）")]
    sb[("Supabase Auth（M2 候選）")]

    i_sw -->|"HTTP(S) JSON → localhost"| i_api
    i_dash -->|"HTTP(S) JSON → localhost"| i_api
    i_api -->|"讀取金鑰（file I/O）"| i_cfg
    i_api -->|"SQL（file I/O）"| i_sqlite
    i_api -->|"HTTPS :443"| oa
    i_api -->|"HTTPS :443"| ge
    i_api -.->|"HTTPS :443（W3）"| an
    i_api -.->|"HTTPS :443（W3）"| gm
    i_dash -.->|"HTTPS :443（M2 候選）"| sb
```

| 屬性 | 值 |
| :--- | :--- |
| Deployment 模式 | 單一展示機；Chrome 擴充功能 + 本機 Flask process |
| 高可用 | 不適用（展示期）；模型供應商失敗以 S1 有限重試／備援與可恢復狀態處理 |
| Backup | **待確認**；W6 以「展示機重裝複驗」驗證可重建，DS1／DS2 資料備份方式來源未定 |
| 監控 | S4 量測紀錄（§6.1）；監控工具待確認 |
| Node 屬性 | OS、CPU／記憶體、Chrome 版本、Python 版本、Flask port **皆待確認** |

#### 5.1.2 上線目標環境 Deployment

**待決（Q-005「正式上線資料路徑」，最晚對外試點前）**。來源只確定方向：「上線時 API 轉接與金鑰移至雲端」；雲端 API 轉接與本機 SQLite 的分工、登入授權、金鑰與日誌管理、供應商保留政策、本機資料威脅模型皆未定，因此**不畫目標環境 Deployment 圖**，避免把未決事項畫成既成事實。決議後於本節補圖，並同步 `14`（部署）文件。

已知會出現在目標環境的元素（依 Future State 圖）：雲端 API 轉接（取代或搭配本機 Flask）、DS3 雲端公共池（條件式）、DS4 公開文章版本庫與公開文章頁（M4）、帳號服務。

#### 5.1.3 環境策略

| 環境 | Deployment | 用途 |
| :--- | :--- | :--- |
| Dev | 開發者本機：Chrome 擴充功能 + 本機 Flask；測試替身（mock）代替真實供應商 | 開發與瀏覽器整合測試（既有測試使用測試替身） |
| 展示機（Demo／SIT） | §5.1.1 | M1–M3 驗收、核心 SIT、W6 重裝複驗與交付；量測需標示真實服務或測試替身 |
| Production | **待決**（Q-005） | 對外試點後 |

### 5.2 CI/CD 流程

**待確認**。來源未描述 CI/CD；已知僅有：W2 各票以 GitHub W2 票單管理、既有瀏覽器整合測試使用測試替身、W6 展示機重裝複驗。

| 階段 | 步驟 |
| :--- | :--- |
| Build | 待確認（擴充功能打包方式、Flask 環境建置） |
| Test | 待確認；方向：瀏覽器整合測試（測試替身）＋固定題組量測（S4）＋ mock 切換驗證（S1） |
| Deploy | 展示期：手動部署到展示機（W6 重裝複驗）；自動化待確認 |

### 5.3 成本估算

**待確認**（Q-001：PoC 試跑總費用上限；Q-002：M1 單次上限）。來源只規定量測方式，未給金額。

| 項目 | 月成本 | 備註 |
| :--- | :---: | :--- |
| 生成 API（OpenAI 基線；W3 比較 Anthropic、Gemini） | 待確認 | 單次成功成本＝整組 API 總費用（含失敗與重試）÷ 成功請求數 |
| 嵌入 API（Google；暫為 OpenAI，見 ADR-011） | 待確認 | 分開記錄嵌入費用 |
| Supabase Auth（M2 候選） | 待確認 | 候選未定 |
| DS3／DS4 雲端儲存 | 待確認 | 條件式／M4 |
| 展示機 | 待確認 | 既有硬體或另購，來源未提 |

---

## 第 6 部分：跨領域考量

### 6.1 可觀測性

**S4 量測紀錄欄位**（來源 S1 驗收與 3.2 通過原則；欄位名稱為設計提案）

| 欄位 | 說明 | 來源 |
| :--- | :--- | :--- |
| `task` | 任務類型（三卡、限定來源問答、摘要、圖像…），分任務報告 | 3.2 |
| `question_set_version` | 題組版本 | 3.2 |
| `environment` | 環境（Dev／展示機）、是否真實服務或測試替身 | 3.2 |
| `model_primary`／`model_fallback` | 主備模型 | S1 |
| `fallback_trigger` | 觸發原因（逾時、限流、錯誤格式） | S1 |
| `fallback_request_id` | 備援請求識別碼 | S1 |
| `latency_first_result_ms`／`latency_e2e_ms` | 首個可用結果與完整結果耗時；註明快取條件 | 3.2、S1 |
| `tokens_in`／`tokens_out` | token 用量 | S1 |
| `cost` | 成本（生成與嵌入分開） | S1、3.2 |
| `validation_result` | 格式與引文校驗結果 | S1 |
| `outcome` | 成功／證據不足／耗盡重試失敗（證據不足另列，不計入系統失敗率） | 3.2 |
| `failure_reason` | 失敗原因 | S4 |
| `embedding_model_version` | 嵌入版本 | 第 8 節、S2 |

| 維度 | 工具 | 狀態 |
| :--- | :--- | :--- |
| 日誌 | 待確認；日誌資料範圍列入私人資料檢查（第 9 節），日誌管理待 Q-005 | 規劃中 |
| 指標（SLI/SLO） | 3.2 七項指標；SLO 數值待確認（Q-002） | 規劃中 |
| 追蹤 | 以備援請求識別碼串起主備請求；分散式追蹤工具不適用（展示期單機） | 規劃中 |
| 告警 | 不適用（展示期）；上線待 Q-005 | — |

### 6.2 安全性

**威脅模型（展示期＋上線前必須補齊的項目）**

| # | 威脅 | 對策 | 狀態 |
| :---: | :--- | :--- | :--- |
| T1 | API 金鑰外洩（被打包進擴充功能或前端） | 金鑰只留後端，展示期由本機設定載入；上線移至雲端（S1、PDF） | 已決定（ADR-001） |
| T2 | 未授權資料外送到雲端（BLK-2） | Flask 在**推論、嵌入、索引查詢之前**檢查授權；只送當次必要且獲准的輸入；只允許任務所需的工具與當次選材、版本、引文、明示偏好（S1、S3） | 已決定 |
| T3 | 跨帳號可見（BLK-1） | 本機以應用程式邏輯依活動帳號分區 DS1、DS2、快取；Flask 查詢強制帶入會話帳號；雙帳號驗收 | 提議中（ADR-007、Q-004） |
| T4 | 公開頁讀到私人成稿（BLK-3） | 公開版本另寫 DS4，公開頁只讀已發布版本；測試公開前、更新、下架後可見範圍 | M4 |
| T5 | 無效引文通過驗證（BLK-4）／模型捏造 | 只送檢索證據；引文必須對回保存段落；證據不足明說（ADR-006） | 已決定 |
| T6 | **展示機檔案直接存取**：有本機權限者可直接讀 SQLite 檔、瀏覽器設定檔中的 IndexedDB、本機設定檔中的金鑰，繞過應用程式邏輯分區 | 來源要求「對展示機檔案的直接存取列入上線威脅模型」；應用程式分區不防此情境；對策（加密、作業系統帳號隔離等）**待決**（Q-005） | 待決 |
| T7 | 撤回後仍外送 | 撤回後的新請求不再傳送相關資料；受影響快取失效（S3、E2） | 已決定 |
| T8 | 供應商保留已送出資料 | 上線前確認各供應商保留與刪除條件（S4、Q-005） | 待決 |
| T9 | 會話過期或偽造 | 會話驗證方式待 Q-004；過期時回可恢復狀態 | 待決 |
| T10 | MCP 外部工具越權（J1） | 只能讀核准項目；跨帳號、到期、撤回請求一律拒絕 | 條件式（Q-008） |
| T11 | （架構提案，來源未列）本機 localhost 端點可被同機其他程式或網頁呼叫 | 建議 Flask 驗證呼叫來源（例如限定擴充功能來源、本機憑證）；是否納入待團隊確認 | 提案 |
| T12 | （架構提案，來源未列）原網頁內容含惡意指示，影響模型輸出 | 建議把網頁內容視為資料而非指令、回應經格式與引文校驗；是否納入待團隊確認 | 提案 |

**認證授權**：M1 單一本機使用者、無登入；M2 登入（Supabase Auth 候選）＋本機分區；登入與各用途授權各自判定（S3）。
**機密管理**：展示期本機設定載入；上線待 Q-005。
**網路安全**：雲端供應商一律 HTTPS；localhost 是否 TLS 待確認。

---

## 第 7 部分：風險與演進

### 7.1 風險登記

> 風險、影響、對策取自來源第 9 節；來源未給可能性評估，標「待評估」。

| 風險 | 可能性 | 影響 | 緩解策略 | 架構落點 |
| :--- | :--- | :--- | :--- | :--- |
| 雲端 API 成本或延遲超出預期 | 待評估 | 展示不穩、上線成本不可預測 | 付費試跑前確認總上限；W2 依 OpenAI 基線核定 M1 單次上限，量測重試的累計成本與延遲；W3 加入真實切換成本與延遲，依三家比較複評 | Flask 預算守門、量測紀錄 |
| W3 真實切換無法完成 | 待評估 | 展示缺少跨供應商備援 | 保留 W2 mock 切換證據；展示以單一供應商有限重試與可恢復狀態為底線；缺口記入 M1 結案紀錄與 W3 驗收 | 備援切換、Mock 供應商 adapter |
| 模型捏造內容或引文錯誤 | 待評估 | 讀者誤信沒有依據的答案 | 只送檢索出的證據；引文必須對回保存段落；證據不足時明說 | 選材檢索、引文校驗 |
| 私人資料外送或帳號間外洩 | 待評估 | 破壞選材與存取邊界 | 推論、嵌入及索引查詢前檢查授權；檢查同瀏覽器切換帳號、撤回與日誌資料範圍 | 授權檢查、帳號分區 |
| 嵌入模型更換 | 待評估 | 舊向量與新查詢不相容 | 記錄嵌入版本；換版時以相容查詢配合同版索引，完成重建再切換 | EMBEDDING.model_version、索引服務 |
| 圖像解讀把推測當事實 | 待評估 | 誤導讀者 | 回覆強制區分觀察、推測與待確認；以已知案例驗收 | 圖像解讀回應格式 |
| 文風模仿涉及著作權 | 待評估 | 法律與倫理問題 | 文風樣本限本人舊作或授權、公有領域文本，不模仿在世作者 | J3 寫作（M4） |
| 階段交付超出可用人力 | 待評估 | 核心展示未穩定或後續延誤 | 優先保留 M1 完整閉環；按里程碑檢查依賴及缺陷；調整範圍前由團隊記錄決議 | 演進路線 §7.2 |

**重評觸發**（若發生，需回頭重審本文件）：Q-005 決定上線不再使用本機 SQLite；Q-004 決定不用應用程式分區；W3 比較結果改變主備模型；嵌入換版；J2 推薦獨立部署。

### 7.2 演進路線

| Phase | 範圍與目標 | 架構變化 |
| :--- | :--- | :--- |
| **M1 核心流程**（W1–W2） | A1–A2、B1–B2、C1–C3；建立 S1–S4 基線；OpenAI 生成基線、Google 嵌入基線、mock 切換驗證；核心 SIT | C1、C2、C3（假設）、C4、C6、C7；單一本機使用者 |
| **M2 閱讀工作區**（W2–W3） | D1–D3、E1、F1–F4、G1–G2；啟動條件見 PRD 4.1 | 加 C5 偏好、帳號分區鍵、X6 帳號服務候選；W3 加真實跨供應商切換（X4、X5）與嵌入複評 |
| **M3 圖像與跨文探索**（W3–W5） | H1–H3、I1–I3 | DS2 加私人關係與證據；Dashboard 加 Cytoscape.js 關聯圖；視覺模型路由 |
| **W6 交付** | 展示機重裝複驗、交付指引與備援 | 無新元件 |
| **M4 寫作循環**（1 → 100 首項） | J3：起稿、審稿、私人回存、再選材建圖；公開確認、下架與匯出 | DS1 加成稿；加 C9 DS4、C10 公開文章頁 |
| **條件式**（依餘裕） | E2 公開目錄 → J2 向量推薦；J2 ML 升級（需同意資料達門檻）；J1 MCP | 加 C8 DS3、X7 公開文章來源、X8 外部 AI 工具 |
| **上線** | 待 Q-005 | API 轉接與金鑰移至雲端；本機資料存取方式重新設計 |
| **長期 Roadmap R0–R4** | 與 M1–M4 不同編號（來源附錄 B）；組織工作區、社群代發、讀者回饋屬此範圍 | 本文件不展開 |

---

## 第 8 部分：模組詳細設計

詳見 `07_module_specification_and_tests.md`（**尚未撰寫**）。模組介面、端點完整清單、請求／回應 schema、錯誤碼**待確認**；API 細節見 [`06_api_design_specification.md`](06_api_design_specification.md)（v0.1 草稿，2026-12-13）。

### NFR 實現

- **性能**：三卡優先低成本路徑；只送佐證段落而非全文；索引非同步、不阻擋收藏；具體延遲目標待確認（Q-002）。
- **安全**：授權先於推論／嵌入／檢索；金鑰只在後端；帳號分區；引文校驗；威脅模型見 §6.2。
- **可靠性**：有限重試＋在預算內備援；無核可備援或超出預算時停止外呼並回報可恢復狀態；三卡或嵌入失敗仍可收藏。
- **可擴展**：展示期不追求水平擴展；供應商以 adapter 隔離，新增候選不改應用層；嵌入版本化支援換版重建。
- **無障礙**：三卡與 Dashboard 鍵盤操作、可見焦點、可讀名稱（S4、D1）。

---

## 變更紀錄

| 版本 | 日期 | 變更 |
| :--- | :--- | :--- |
| v1.0 | 2026-12-12 | 初版：依 PRD 修訂版 v2026-12-11、功能架構圖 PDF、02 PRD 與 ADR-001～008 撰寫（草稿） |
| v1.0.1 | 2026-12-12 | 跨文件一致性審查：補 ADR 索引與 03 BDD 連結；X2 OpenAI 基線介面改標待確認；更新一致性檢查表第 12、15 列並新增第 17 列 |

---

## 附錄：蘇格拉底檢核（送審前自問）

這些問題**不代填**，答不出來的那一條就是目前最大的洞。

**架構層**
- 延遲與成本衝突時（例如三卡要快、又要低成本路徑），誰優先？依據是什麼？
- 若生成供應商全部失效，系統如何退化仍保住「收藏與回讀」這個最小價值？
- 若 Q-005 決定上線不用本機 SQLite，DS2、帳號分區與 GraphRAG 哪些設計要重做？

**領域模型層**
- `Collection` 與 `Snapshot` 要不要是同一個聚合？去重不變量的唯一交易邊界在哪？
- 「證據不足」的判定是不變量還是可調的流程門檻？誰決定、怎麼破壞性驗證？
- `SourceRevised` 這個事件由誰、在什麼時機偵測（重新造訪原頁？定期檢查？）

**資料層**
- IndexedDB 與 SQLite 兩邊都有 Snapshot／Chunk 的對應，不一致時以誰為準？
- 私人資料的保留期限由誰決定？使用者刪除收藏時，DS2 向量與關係何時清除？

**實作邊界**
- 背景 service worker 這個假設成立嗎？若不成立，content script 如何存取 DS1？
- 錯誤處理能否區分「證據不足」（業務結果）與「供應商逾時」（基礎設施錯誤）？

---

## 附錄：跨文件一致性檢查表

### A. 本次實際核對結果（2026-12-12）

| # | 核對項目 | 對照文件 | 結果 | 處理 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | 功能代號 A1–J3、S1–S4、DS1–DS4、M1–M4、W1–W6 | 02 PRD 附錄 A、來源附錄 A | ✅ 一致（27 項功能、4 項共用能力） | — |
| 2 | FR 對應 US-* | 02 PRD 第 3 節 | ✅ 27 條 FR 均對應既有 US ID | — |
| 3 | 里程碑時程 M1 W1–W2、M2 W2–W3、M3 W3–W5、W6 交付 | 02 PRD 4.1／4.2、PDF 六週時程 | ✅ 一致 | — |
| 4 | DS1–DS4 位置與啟用時點 | 02 PRD 4.5、ADR-002、來源第 8 節 | ✅ 一致 | — |
| 5 | Flask 端點 `POST /analyze`、`POST /ask` | ADR-001、ADR-006、PDF〈系統技術選型〉 | ✅ 一致 | 其他端點標 TO-BE |
| 6 | 背景 service worker | 02 PRD、ADR-001～008 | ⚠️ PRD 與 ADR 均未提及 | 本文件標 **TO-BE 假設**；實作確認後回填 ADR-001 或另立 ADR |
| 7 | 索引端點名稱、切段位置 | ADR-005 | ⚠️ 來源未指定 | 標 TO-BE／待確認 |
| 8 | 帳號隔離方式與狀態 | 02 PRD D-007「提議中」、ADR-007「提議中」 | ✅ 一致（本文件相關內容皆標提議中） | Q-004 決議後同步三份 |
| 9 | Cytoscape.js、私人關係存 SQLite | ADR-008、02 PRD D-008 | ✅ 一致 | — |
| 10 | 嵌入基線 Google、記錄嵌入版本、重建後切換 | ADR-005、02 PRD D-005 | ✅ 一致 | 嵌入模型名稱待確認 |
| 11 | 路由／備援 W2 mock、W3 真實；三家候選模型 ID | ADR-004、02 PRD D-004、PDF | ✅ 一致 | 主備分工待 Q-002 |
| 12 | 決策狀態用詞 | 02 PRD 5.2、ADR-001～008、[`adr/README.md`](adr/README.md) | ✅ 已統一為 ADR 模板用詞（提議中／已接受）；ADR-005 為「已接受」並附 W3 複評待補說明 | 2026-12-12 一致性審查修正 02 PRD |
| 13 | 阻擋缺陷 BLK-1～4 | 02 PRD 2.4 | ✅ 一致（§2 NFR、§6.2 T2–T5） | — |
| 14 | 風險登記 | 來源第 9 節、02 PRD 4.6 | ✅ 8 項一致 | 可能性待評估 |
| 15 | BDD feature 檔 | 02 PRD 第 3 節 BDD 連結、[`bdd/`](bdd/README.md) | ✅ 11 個 feature 檔名與 02 一致；27 個 US 皆有 `@US-*` 情境；S1–S4 對應 `s_cross_cutting.feature` | §3.4 Sequence 圖的狀態（證據不足、索引未就緒、可恢復狀態、BLK-1／BLK-4）與 03 情境一致 |
| 17 | ADR 索引與閘門 | [`adr/README.md`](adr/README.md)、ADR-001～008 | ✅ 8 份 ADR 皆有閘門檢核、相關功能代號；索引表狀態與 02 D-ID 一致 | — |
| 16 | 06 API、07 模組、08 結構、09 依賴、10 類別、13 安全、14 部署 | — | 不適用（尚未撰寫） | 撰寫時以本文件為架構契約 |

### B. 後續異動應同步的文件

| 異動類型 | 應同步更新 |
| :--- | :--- |
| 新增 Container（例如確認 service worker、J2 獨立部署、上線雲端轉接） | 08（結構）、09（依賴）、14（部署）、相關 ADR |
| 新增 module（Flask Component） | 07（模組規格）、08（結構）、09（依賴）、10（類別） |
| 新增外部系統（例如嵌入換供應商、確定帳號服務） | 06（API）、13（安全）、14（部署）、ADR-005／ADR-007 |
| 變更 protocol（例如 localhost 啟用 TLS） | 06（API）、13（安全）、14（部署） |
| 變更 DDD 限界上下文 | 02（PRD - Epic）、07（模組規格） |
| Q-001～Q-008 任一決議 | 02 PRD 第 5 節、對應 ADR、本文件標「待確認／待決」處 |

**鐵律**：05 是架構契約——任何模組在 05 沒出現，等於不存在。若其他文件提到而 05 沒提到 → 05 有 bug。
