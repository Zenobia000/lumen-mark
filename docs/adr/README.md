# 架構決策紀錄（ADR）索引 - Smart Highlight

> **更新:** 2026-12-13 | **狀態:** 草稿 | **負責人:** 待團隊指派
>
> 上游：[`../02_project_brief_and_prd.md`](../02_project_brief_and_prd.md) 第 5.2 節（決策 `D-*`）、[`../05_architecture_and_design_document.md`](../05_architecture_and_design_document.md) §1.4 技術選型。來源：[`../prd_init.md`](../prd_init.md)（PRD 修訂版 v2026-12-11）、[`../Smart Highlight 功能架構圖.pdf`](../Smart%20Highlight%20功能架構圖.pdf)。
>
> **章節引用約定**：ADR 內文寫「PRD 第 N 節」時，指的是**來源** `prd_init.md` 的章節編號（第 10 節＝待決事項），不是 `02_project_brief_and_prd.md` 的章節。兩者對照：來源第 10 節 ↔ 02 第 5.1 節（`Q-001`～`Q-008`）；來源第 7 節 S1–S4 ↔ 02 第 4.3 節。

---

## 1. 索引

| 編號 | 標題 | 狀態 | 日期 | PRD 決策 | 相關功能代號 | 來源章節（prd_init.md） | 待決項 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| [ADR-001](ADR-001-demo-local-flask-with-cloud-model-apis.md) | 展示期採本機 Flask 後端，文字／圖像／嵌入走雲端 API | 已接受 | 2026-12-12 | D-001 | A1–A2、B1–B2、C1–C3、H1–H3、I1–I3、S1、S3、DS2 | 第 1、3.3、7、8 節 | Q-005 |
| [ADR-002](ADR-002-private-data-in-browser-derived-index-in-local-sqlite.md) | 私人收藏與成稿留在瀏覽器，私人衍生索引留在本機 SQLite | 已接受 | 2026-12-12 | D-002 | B1–B2、C1–C3、F3–F4、I1–I3、J3、S3、DS1、DS2 | 第 1、3、7、8 節 | Q-005 |
| [ADR-003](ADR-003-immutable-snapshot-and-paragraph-anchored-citations.md) | 以不可變快照加段落／字元位置作為引文與回讀錨點 | 已接受 | 2026-12-12 | D-003 | B1–B2、C1–C3、G1–G2、I1–I3、J3、S2、DS1、DS2 | 第 2、3、5、6.2、6.3、7 節 | Q-002 |
| [ADR-004](ADR-004-rule-based-model-routing-and-provider-fallback.md) | Flask 規則式模型路由與預算，跨供應商備援分 W2 mock／W3 真實兩段驗證 | 已接受（主備選型與門檻 TO-BE） | 2026-12-12 | D-004 | A2、C1–C3、F1、G1–G2、H1–H3、I1–I3、J3、S1、S3、S4 | 第 3.2、5、7、8、9、10 節 | Q-001、Q-002 |
| [ADR-005](ADR-005-google-cloud-embedding-baseline-with-versioned-index.md) | W2 以 Google 雲端嵌入建立檢索基線，向量存本機 SQLite 並記錄嵌入版本 | 已接受（W3 複評結果待補） | 2026-12-12 | D-005 | B1、C1、S2、S3、S4、DS2 | 第 1、7、8、9、10 節 | Q-001、Q-003 |
| [ADR-006](ADR-006-selection-scoped-rag-with-citation-validation.md) | 限定來源（選材）RAG——每輪重新檢索、只送佐證段落、校驗後才顯示 | 已接受 | 2026-12-12 | D-006 | C1、C2、C3、D3、G1、S1、S2、S3、S4、DS1、DS2 | 第 2、3.2、6.3、7、9 節 | Q-002 |
| [ADR-007](ADR-007-account-isolation-local-partition-and-auth-candidate.md) | M2 帳號隔離——本機依活動帳號分區，雲端 Supabase Auth + Postgres RLS 為候選 | **提議中** | 2026-12-12 | D-007 | E1、D2、D3、F4、I1、S3、DS1、DS2、DS3 | 第 3.2、5、6.4、7、8、10 節 | Q-004、Q-005 |
| [ADR-008](ADR-008-private-graphrag-in-local-sqlite.md) | GraphRAG 私人關係索引存本機 SQLite，前端以 Cytoscape.js 呈現 | 已接受 | 2026-12-12 | D-008 | I1、I2、I3、J3、S2、S3、DS2 | 第 5、6.5、6.6、7、8 節 | — |
| [ADR-009](ADR-009-utf16-paragraph-offsets-and-content-derived-ids.md) | 錨點以段內 UTF-16 位置表示，識別碼由內容推導（細化 ADR-003） | 已接受 | 2026-12-13 | D-009 | B1–B2、C1–C3、S2、DS1、DS2 | 第 7 節（S2） | — |
| [ADR-010](ADR-010-local-models-as-dev-only-provider.md) | 地端模型（Ollama）只作開發與測試用 provider，預設 mock（細化 ADR-001／004／005） | 已接受 | 2026-12-13 | D-010 | A2、C1–C3、S1、S2、S3、DS2 | 第 3.3 節 | Q-001 |
| [ADR-011](ADR-011-openai-first-cloud-provider-and-embedding-baseline-deviation.md) | 第一個雲端供應商接 OpenAI；嵌入基線暫由 Google 偏離為 OpenAI | 已接受（偏離 prd_init，2026-12-13 使用者確認） | 2026-12-13 | D-011 | A2、B1、C1–C3、S1、S2、S3、DS2 | 第 1、8 節 | Q-001、Q-003 |

**狀態用詞**（沿用 `VibeCoding_Workflow_Templates/04_architecture_decision_record_template.md`）：`提議中`／`已接受`／`已取代`／`已棄用`。02 PRD 第 5.2 節的 D-ID 狀態使用同一組用詞。

**依賴關係**（誰引用誰）：ADR-001 → ADR-002 → ADR-003 是資料與部署底座；ADR-004（路由）、ADR-005（嵌入）、ADR-006（選材 RAG）建立在其上；ADR-007（帳號分區）橫切 DS1／DS2／快取；ADR-008（GraphRAG）沿用 ADR-003 錨點、ADR-006 授權邊界與 ADR-007 帳號鍵。ADR-009 細化 ADR-003 的位置單位與識別碼；ADR-010 細化 ADR-001／004／005 的 provider 範圍，並沿用 ADR-009 的嵌入版本鍵。ADR-011 細化 ADR-004／010 的雲端接法，並暫時偏離 ADR-005 的 Google 嵌入基線。

---

## 2. ADR 撰寫閘門（三條件全中才寫）

摘自 ADR 模板。缺任何一項就不要寫——為顯而易見的選擇開 ADR，會稀釋真正重要的那幾份。

1. **難以逆轉**——之後改變主意的代價是真的。
2. **沒有背景會讓人困惑**——未來的讀者會問「為什麼要這樣做？」。
3. **真實取捨的結果**——當時有其他可行選項，為了具體理由挑了這個。

每份 ADR 開頭都有「ADR 閘門檢核」區塊，逐條寫出該決策如何滿足三條件。

---

## 3. 新增 ADR 的規則

- **檔名**：`ADR-<三位數流水號>-<英文 kebab-case 短描述>.md`，例如 `ADR-009-public-article-version-store.md`。流水號遞增、不重用；短描述用英文小寫與連字號，描述「決定了什麼」而非「問題是什麼」。
- **標題列**：`# ADR-<編號>: <繁中決策標題>`；第二行固定 `> **狀態:** … | **日期:** YYYY-MM-DD | **決策者:** …`，並附「相關功能代號」與「時程」。
- **內容**：沿用模板五段（背景與問題／考量的選項／決策／後果／執行計畫），開頭放閘門檢核。來源未定的數字與門檻寫「待確認」或「TO-BE」，並指向來源 PRD 第 10 節（＝02 PRD 的 `Q-*`）。
- **同步**（同一次變更內完成）：
  1. 本索引表新增一列。
  2. 02 PRD 第 5.2 節新增或更新對應 `D-*` 列（狀態與連結）。
  3. 05 架構文件 §1.4 技術選型的 ADR 欄、以及受影響的圖與「跨文件一致性檢查表」。
- **改變既有決策**：不改寫舊 ADR 的決策內容；另立新 ADR，舊 ADR 狀態改為 `已取代`，並互相連結。`提議中` → `已接受` 的轉換（例如 ADR-007 待 Q-004 決議）直接更新原檔狀態與審核表，並同步 02 的 D-ID 狀態。
