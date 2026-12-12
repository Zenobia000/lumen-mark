---
name: sunnydata-handoff
description: Compress the current conversation into a handoff document, saved outside the repo, so a fresh session can pick the work up.
argument-hint: "What will the next session be used for?"
disable-model-invocation: true
---

# Handoff

寫一份文件，讓一個全新的 agent 不必重新推導就能接手。**存到 OS 暫存目錄（或 session scratchpad），不存進 workspace。** 它是一座橋，不是產物。

存 repo 外是硬規定，不是偏好：[`../../CLAUDE.md`](../../CLAUDE.md) 的 Runtime Context 段禁止把對話摘要寫成專案內的影子文件。值得長期保存的內容進 PRD、ADR 或測試證據，不進 handoff。

`sunnydata-handoff` 是**分岔**：不在原地繼續。開新 session、引用這個檔。原地繼續的是 `/compact`。

它的用途很窄——買到的是**可攜性**，一個會移動的檔案。只在有東西要移動時用：換 **harness**、換**目錄**或 repo、**同事**接手、或在**一個階段中途**岔出一件旁支工作而不打斷主線（例如岔去 `sunnydata-prototype`）。沒有東西要移動時，其他邊界動作（繼續、`/clear`、subagent、`/compact`）都更便宜。

## 要寫進去的

- **工作進度**——什麼做完了、什麼在進行中、什麼還沒開始；用專案的穩定 ID（`A1`、`C2`、`M1`…）指稱功能
- **已做的決定與理由**——這是最貴、而且從 diff 救不回來的部分
- **下一步要做什麼**，具體到可以直接動手
- **已知陷阱**——看起來對、其實不對的東西
- **建議的 skill**——下個 session 該依序載入哪些（以 [`../INDEX.md`](../INDEX.md) 的名稱為準）
- **分支與工作樹狀態**——`git branch --show-current`、`git status --short` 的結果；多 session 並行時這是接手者最先需要的

## 不寫進去的

**已經記錄在別處的東西。** PRD、ADR、BDD feature、issue、commit、diff——用路徑或 URL 引用。複製一份進 handoff 會產生立刻過期、卻被當真的第二份。

**秘密。** API key、token、密碼、個資一律遮掉。

**敘事。** 沒人需要重播對話。下一個 agent 需要的是狀態與方向。

## 參數

使用者有帶參數時，當作下個 session 的焦點，依此裁剪文件——交接進 `sunnydata-prototype` session 需要的是設計問題與限制，不是整份建置計畫。

## 收尾

印出絕對路徑，以及要貼進新 session 的那一行。
