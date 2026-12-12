# BDD 行為驅動情境指南 - Smart Highlight（索引）

> **版本:** v1.0 | **更新:** 2026-12-12 | **狀態:** 草稿 | **負責人:** 待團隊指派

> **來源（權威）**：[`02_project_brief_and_prd.md`](../02_project_brief_and_prd.md)（故事 ID 與允收標準）、[`prd_init.md`](../prd_init.md)（來源 PRD 修訂版 v2026-12-11，第 6–7 節需求與驗收）、[`Smart Highlight 功能架構圖.pdf`](../Smart%20Highlight%20功能架構圖.pdf)。
> 本文件只把來源的允收標準改寫成可觀測的情境，不新增需求。來源未定的門檻、時限與數字一律寫「待確認」，並指向 PRD 第 5.1 節（來源第 10 節）的 Q-ID。功能代號（A1…J3、S1–S4、DS1–DS4、M1–M4、W1–W6）沿用來源。

---

## 1. 文件用途

- **給誰看**：PM、QA 與工程師共用的驗收語言（L2，偏業務）。情境描述讀者看得到的行為與結果，不描述按鈕、畫面元件或程式結構。
- **怎麼用**：情境本體放在 [`features/`](features/)，一個 Feature 一個 `.feature` 檔，檔名與 PRD「BDD 連結」欄一致；本檔只放約定、對照與統計。步驟定義另寫。
- **與其他文件的關係**：Scenario 驗的是 PRD 允收標準；技術做法（路由、索引、隔離方式）記在 [`adr/`](../adr/README.md) 與 [`05_architecture_and_design_document.md`](../05_architecture_and_design_document.md)，本文件不重複。
- **完成的意思**：一個故事的所有 Scenario 在標示的環境（真實服務或測試替身）跑過且通過，才算該故事驗收；量測型 Scenario 只記錄數據，門檻核定前不判定通過與否（Q-002）。

---

## 2. Gherkin 語法速查（精簡）

| 關鍵字 | 用途 |
| :--- | :--- |
| `Feature` | 一個模組（對應 PRD Epic） |
| `Background` | 該 Feature 所有情境共用的前置狀態 |
| `Scenario` | 一個具體業務情境，只驗一件事 |
| `Scenario Outline` + `Examples` | 同一情境帶多組資料（含反例） |
| `Given` / `When` / `Then` | 前置狀態 / 讀者或系統的動作 / 可觀測的結果 |
| `And` / `But` | 串接同類步驟 |

> 本文件關鍵字保留英文，步驟內文用繁體中文。

---

## 3. 標籤約定

| 標籤 | 意思 | 用法 |
| :--- | :--- | :--- |
| `@M1` `@M2` `@M3` `@M4` | 所屬里程碑 | 標在 Feature；S 系列依情境標起始里程碑 |
| `@conditional` | 1 → 100 條件式交付（E2、J1、J2） | 啟動前不排入回歸 |
| `@happy-path` | 正常流程 | 每個功能至少一個 |
| `@sad-path` | 失敗、錯誤、外部服務異常 | 逾時、限流、無效回應、權限不足 |
| `@edge-case` | 邊界與少見但合法的狀態 | 空選取、改版、重複操作、索引未就緒 |
| `@security` | 帳號隔離、授權、資料外送、金鑰 | 對應 PRD 第 2.4 節阻擋缺陷 BLK-1～BLK-4 |
| `@a11y` | 鍵盤與輔助技術操作 | 對應 D1、S4 |

輔助標籤：`@US-<代號>` 標出情境對應的故事；`@BLK-<n>` 標出可驗出阻擋缺陷的情境；`@measure` 表示只收集量測、門檻待確認。

---

## 4. Feature 與 PRD Epic／US 對照

| Feature 檔 | PRD Epic | 涵蓋故事 | 里程碑 |
| :--- | :--- | :--- | :--- |
| [`a_highlight_cards.feature`](features/a_highlight_cards.feature) | Epic A 反白三卡 | US-A1、US-A2 | M1 |
| [`b_save_and_reread.feature`](features/b_save_and_reread.feature) | Epic B 收藏回讀 | US-B1、US-B2 | M1 |
| [`c_scoped_qa_citation.feature`](features/c_scoped_qa_citation.feature) | Epic C 選材問答與引用 | US-C1、US-C2、US-C3 | M1 |
| [`d_workspace_ui.feature`](features/d_workspace_ui.feature) | Epic D 介面與工作區 | US-D1、US-D2、US-D3 | M2 |
| [`e_account_isolation.feature`](features/e_account_isolation.feature) | Epic E 帳號與資料 | US-E1（M2）、US-E2（條件式） | M2／條件式 |
| [`f_classification_preferences.feature`](features/f_classification_preferences.feature) | Epic F 分類與偏好 | US-F1～US-F4 | M2 |
| [`g_long_article.feature`](features/g_long_article.feature) | Epic G 長文理解 | US-G1、US-G2 | M2 |
| [`h_image_interpretation.feature`](features/h_image_interpretation.feature) | Epic H 圖像理解 | US-H1～US-H3 | M3 |
| [`i_graphrag.feature`](features/i_graphrag.feature) | Epic I GraphRAG 跨文關聯 | US-I1～US-I3 | M3 |
| [`j_expansion.feature`](features/j_expansion.feature) | Epic J 1 → 100 擴充 | US-J1、US-J2（條件式）、US-J3（M4） | M4／條件式 |
| [`s_cross_cutting.feature`](features/s_cross_cutting.feature) | 跨階段共用能力 | S1–S4（PRD 第 4.3 節） | M1 起各階段 |

---
## 5. Feature 情境

情境已拆成獨立檔案，見 [`features/`](features/)（共 11 個）。新增或改情境時直接改對應 `.feature` 檔，並同步更新第 4 節對照與第 6 節統計。

---

## 6. 情境統計

| Feature 檔 | Scenario（含 Outline） |
| :--- | :--- |
| `a_highlight_cards.feature` | 8 |
| `b_save_and_reread.feature` | 8 |
| `c_scoped_qa_citation.feature` | 10 |
| `d_workspace_ui.feature` | 6 |
| `e_account_isolation.feature` | 10 |
| `f_classification_preferences.feature` | 10 |
| `g_long_article.feature` | 5 |
| `h_image_interpretation.feature` | 6 |
| `i_graphrag.feature` | 8 |
| `j_expansion.feature` | 6 |
| `s_cross_cutting.feature` | 11 |
| **合計** | **88** |

---

## 7. 蘇格拉底檢核

寫完或審閱每個 Scenario 時自問：

- 這句話是**業務語言**還是實作細節？唸給不寫程式的 PM 聽，他聽得懂嗎？（本文件刻意不寫按鈕、儲存區或介面元件名稱。）
- `Then` 是否**可觀測、可重現**？「人工核對」類情境是否已固定題組版本與評分者，讓別人重跑得到同樣結論？
- `Examples` 有沒有**反例**？例如切換備援的表格是否同時列出「不該切換」的條件（見 S1 第二個 Outline）。
- 帳號隔離與資料外送情境，是否都能直接驗出 PRD 第 2.4 節的阻擋缺陷（BLK-1～BLK-4）？
- 標 `@measure` 的情境只產出數據；門檻核定前，是否有人把它誤當成「已通過」？

## 8. 未決項（影響情境寫法）

| 影響的情境 | 未決內容 | PRD Q-ID |
| :--- | :--- | :--- |
| 所有 `@measure`、S4 量測 | 各指標通過門檻、題組版本與樣本數 | Q-001、Q-002 |
| S1 切換相關情境 | 時間／token／費用上限數值、主備模型選型 | Q-001、Q-002 |
| S2 更換嵌入版本、C1 索引未就緒 | 嵌入換版流程與索引未就緒時的回應 | Q-003 |
| E1 登入、既有收藏歸屬、切換帳號 | 登入方式、舊收藏歸屬與遷移、本機索引與快取處理 | Q-004 |
| S3 撤回、供應商資料保留 | 供應商保留與刪除條件、本機資料威脅模型 | Q-005 |
| E2、J2 | 最小核可語料、來源審查主責、候選維護與下架方式、低樣本門檻 | Q-006、Q-007 |
| J1 | 核准範圍、資料取得方式、到期及撤回驗證 | Q-008 |
| 錯誤狀態的提示文字 | 情境中引號內的提示語是示意，實際文案待 UX 確定 | 待確認（非 PRD 待決項） |
