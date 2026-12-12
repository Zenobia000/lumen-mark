# CLAUDE.md — Smart Highlight（lumen-mark）

Chrome 擴充功能 + 個人知識庫：讀者在網頁反白難懂段落 → 三張解釋卡（概念／影響與案例／延伸思考）→ 收藏快照回讀 → 只針對自己勾選的文章提問，答案附可回查到「保存版本＋段落」的引文，證據不足時提示補選來源。先服務繁體中文讀者。

**現況：文件先行，尚無應用程式碼。** repo 目前只有 harness（`.claude/`、`VibeCoding_Workflow_Templates/`）與 `docs/` 設計文件。

## 文件路由（先讀這些，不要憑記憶補需求）

| 要知道什麼 | 去哪 |
|---|---|
| 原始需求（權威來源） | [docs/prd_init.md](docs/prd_init.md)、`docs/Smart Highlight 功能架構圖.pdf` |
| 目標、使用者故事、範圍、待決事項 | [docs/02_project_brief_and_prd.md](docs/02_project_brief_and_prd.md) |
| 驗收情境（Gherkin） | [docs/bdd/README.md](docs/bdd/README.md)（情境本體在 `docs/bdd/features/*.feature`） |
| 關鍵技術決策（一決策一檔） | [docs/adr/README.md](docs/adr/README.md) |
| C4、DDD、資料模型、部署 | [docs/05_architecture_and_design_document.md](docs/05_architecture_and_design_document.md) |
| 資料夾結構（`extension/`、`backend/`、`eval/`） | [docs/08_project_structure_guide.md](docs/08_project_structure_guide.md) |

衍生文件與 `prd_init.md` 衝突時，以 `prd_init.md` 為準並指出衝突。

## 穩定 ID（跨文件、程式碼、測試、commit 都用同一套）

- 功能：`A1–A2` 反白三卡、`B1–B2` 收藏回讀、`C1–C3` 選材問答與引用、`D1–D3` 介面、`E1–E2` 帳號／公共池、`F1–F4` 分類偏好、`G1–G2` 長文、`H1–H3` 圖像、`I1–I3` GraphRAG、`J1–J3` 1→100 擴充
- 共用能力：`S1` 模型路由與預算、`S2` 快照／索引／引用、`S3` 資料最小化與同意、`S4` 品質可靠性與無障礙
- 資料儲存：`DS1` 瀏覽器（IndexedDB + chrome.storage.local）、`DS2` 本機 SQLite、`DS3` 雲端公共池、`DS4` 公開文章版本庫
- 里程碑 `M1–M4` ≠ 週次 `W1–W6` ≠ 長期 Roadmap `R0–R4` ≠ C4 層級（C4 一律寫全稱）

## 預定技術棧（展示期）

- 前端：Chrome MV3 + JavaScript；Dashboard 是擴充功能內頁（`chrome-extension://`），不是獨立網站；圖譜用 Cytoscape.js
- 後端：本機 Flask（localhost）+ Pydantic + 規則式模型路由；端點 `POST /analyze`、`POST /ask`
- 模型：W2 OpenAI 生成基線、Google 雲端嵌入基線；W3 比較 Claude Haiku 5.5（`claude-haiku-5-5`）、GPT-6 Luna（`gpt-6-luna`）、Gemini 3.5 Flash-Lite（`gemini-3.5-flash-lite`）
- M2 帳號：Supabase Auth + Postgres RLS 為**候選**（未定案，見 PRD 待決事項）

## 不可破壞的設計約束

1. **私人資料不出界**：收藏／成稿留 DS1，衍生向量與圖譜留 DS2；雲端只送當次必要且已獲授權的切段。授權檢查在推論、嵌入、檢索**之前**。
2. **引文必須可回查**：錨點是不可變快照版本 + 段落／字元位置；顯示前校驗格式與引文，無效引用編號要擋下。
3. **限定來源**：問答每輪依當輪帳號、勾選來源與版本重新檢索；取消勾選的來源不得出現在答案或引文。
4. **金鑰只在後端**，展示期由本機設定載入；不提交任何金鑰或 `.env`。
5. **索引帶版本**：依帳號、內容版本、嵌入模型版本管理；換嵌入模型要重建後再切換。
6. 跨帳號可見、未授權外送、無效引文通過驗證 = 阻擋里程碑的缺陷。

## 工作節奏

沿用 harness：先確認分支再動檔（`.claude/rules/git-workflow.md`）；有適用 Skill 先載入（`.claude/skills/INDEX.md`）；雛型期走 happy path（`.claude/rules/thinking-boundary.md`）；以實際跑過的證據宣告完成（`.claude/rules/golden-rules.md` #4）。M1 優先：單一本機使用者跑通 反白 → 三卡 → 收藏 → 回讀 → 限定來源問答 → 引文回查。

改動讓 `docs/` 下已填寫的文件失真時，同一個 PR 一起改。新的難以逆轉決策寫成 `docs/adr/ADR-00X-*.md` 並更新 `docs/adr/README.md`。
