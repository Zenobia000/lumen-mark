---
name: sunnydata-to-tickets
description: Break a plan, spec, WBS or the current conversation into tracer-bullet tickets with blocking edges, and publish them as GitHub issues only after the user approves the breakdown. Use when the user asks to open tickets/issues (開票、開 issue、拆成票) from docs/16_wbs_development_plan.md, an SRS slice, a design, or the conversation.
disable-model-invocation: true
argument-hint: "[來源：WBS 範圍（例如 W1、3.5）／spec 路徑／issue 編號]"
---

# To Tickets（拆票 → 確認 → 開票）

把計畫、規格、WBS 或對話拆成一組**票**：每張是一個 tracer bullet（細但完整的垂直切片），並宣告哪些票**擋住**它。

這個 skill 分兩段，中間有一道硬閘：

```
起草（唯讀） ──▶ 使用者明確核准 ──▶ 發布（寫入 GitHub）
```

## 硬閘：核准之前，一律唯讀

開票會對外發布：repo 若公開，協作者會收到通知，關掉也收不回。所以：

- **起草階段只能用唯讀指令**（`gh issue list`、`gh label list`、`gh api` 的 GET、讀檔）。
- 在使用者對「這份拆法」明確說「開」「可以」「核准」之前，**不執行**任何寫入指令：`gh issue create`、`gh issue edit`、`gh label create`、`gh api -X POST/PATCH/DELETE`，也不執行含有這些指令的腳本。
- 使用者說「直接給我指令」「我很忙」時，仍然先給拆法讓他核准；指令放在核准之後。
- 「dry run」的意思是**只產出文字**，不是執行一個你以為會被攔下的版本。

## 步驟

### 1. 收集脈絡

從對話已有的內容開始。使用者給了來源參數就讀全文：

| 來源 | 讀什麼 |
|---|---|
| WBS 範圍（`W1`、`3.5`） | `docs/16_wbs_development_plan.md` §3 該範圍、§7 開票規則；狀態為「完成」的不開票 |
| SRS 切片 | 對應 `docs/srs/SRS-*.md` §1.5 切片的 DoD 與 BDD 情境 |
| issue 編號／URL | issue 全文與留言 |

同時用唯讀指令查 GitHub 現況：既有的票（含已關閉）、標籤、里程碑。同名的票已存在就不再開。

### 2. 對照現況

快速確認來源有沒有過期：要開的工作是不是其實已經做完、有沒有草稿可以縮小範圍。標題與內文用專案詞彙（穩定 ID：`A1`、`MVP-09`、`FR-B-07`），遵守相關 ADR。

可以先做的整理（prefactor）排成第一張票：*make the change easy, then make the easy change*。

### 3. 起草切片

<vertical-slice-rules>

- 每張票切穿它需要的每一層（契約、後端、畫面、測試）：**垂直**，不是某一層的水平切片。
- 完成的票可以單獨示範或驗證。
- 一張票的份量裝得進一個新的 context window。
- prefactor 先做。

</vertical-slice-rules>

**本專案的 WBS 對應**：WBS 的切片（`x.y`，例如 `B-5`）才是垂直切片，它的 DoD 可示範；切片底下的工作包（`x.y.z`）是依角色分工的任務。預設做法：

- 每個切片開一張**母票**，內文是切片的 DoD 與 BDD 情境。
- 每個工作包開一張**子票**（`--parent` 掛到母票），標題 `[x.y.z] <任務>`，照 WBS §7 的 label 與 milestone。
- 擋住關係照 WBS「依賴」欄；跨週的依賴寫在內文，等被擋的票開出來再接上。

這個預設在步驟 4 讓使用者確認，使用者可以改成「只開工作包、切片當 label」。

每張票都標出**擋住它的票**（blocking edges）。沒有擋住的票可以立刻開工。

**大範圍機械式改動是例外**（改欄位名、改共用型別這類一改就讓大量呼叫點同時壞掉的變更）：不要硬塞進垂直切片，改用 **expand–contract**：

1. expand：新形式與舊形式並存，什麼都不壞。
2. migrate：依影響範圍分批遷移呼叫點，每批一張票，都被 expand 擋住。
3. contract：沒有呼叫者後刪掉舊形式，這張票被所有 migrate 擋住。

### 4. 給使用者確認（硬閘）

用編號清單呈現拆法，每張票列：

- **標題**
- **擋住它的票**
- **交付什麼**：這張票讓哪個端到端行為成立
- **label／milestone／母票**

並一次問清楚：

- 粒度對嗎？（太粗／太細）
- 擋住關係對嗎？每張票只依賴真正卡住它的票嗎？
- 要合併或再拆嗎？
- 會新建哪些 label、milestone（列出名稱）

改到使用者核准為止。核准的是**這份清單**；清單之外的票、label、milestone 不開。

### 5. 發布到 GitHub

只在步驟 4 核准後做：

1. 先補缺的 label 與 milestone（只建清單上列出的）。
2. **依擋住順序**開票（被依賴的先開），才能用真實編號接邊：

   ```bash
   gh issue create --title "[3.5.3] …" --body-file - \
     --label "B,B-5,role:BE,feat" --milestone W2 \
     --parent <母票編號> --blocked-by <編號,編號>
   ```

3. 每張開之前用標題前綴查**開啟中**的票，已存在就沿用編號、不重開。已關閉的同名票不沿用、不重新打開（重開會改動既有 issue，也會再通知一次）；在步驟 4 提出來讓使用者決定。
4. 發布前用 `gh issue create --help` 確認有 `--parent`、`--blocked-by`；沒有就把母票與擋住的票寫進內文。
5. 團隊成員是 Claude session，不是 GitHub 使用者：用 `role:*` label 表示負責角色，不設 assignee。
6. 不關閉、不改動母票以外的既有 issue。

開完回報：每張票的編號與連結、接上的擋住關係、沒接上的跨週依賴。

<issue-template>

## 交付什麼

這張票讓哪個端到端行為成立，從使用者看得到的結果描述，不是逐層實作清單。

## 對應

- WBS：`x.y.z`（負責角色、估計、週）
- 需求：SRS 需求 ID 與切片 DoD 的連結

## 完成條件

- [ ] 條件 1
- [ ] 條件 2

## 擋住它的票

- `#編號`，或「無（可以立刻開工）」。已用 `--blocked-by` 接上原生關係時省略本節。

</issue-template>

內文**不寫檔案路徑與程式碼片段**，它們很快就過期；連結到 SRS、ADR、06 這類文件。例外：prototype 產出的片段比文字更精準地記錄了一個決策（狀態機、schema、型別形狀）時，只保留決策相關的部分，並註明來自 prototype。

## Attribution

改編自 [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/to-tickets`（MIT, © 2026 Matt Pocock；上游 `255351f`）。核准前唯讀的硬閘、WBS 切片／工作包對應、`gh` 原生 `--parent`／`--blocked-by` 發布、`role:*` label 取代 assignee 為本專案新增；上游的本機檔案模式與 tracker 設定步驟未引入。
