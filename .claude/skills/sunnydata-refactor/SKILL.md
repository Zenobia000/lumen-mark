---
name: sunnydata-refactor
description: Restructure code without changing observable behaviour — characterization-test net first, one transform at a time, each green transform committed on its own.
disable-model-invocation: true
---

# Refactor

改結構，不改行為。這一條就是全部定義——一個改變呼叫端可觀察結果的 diff 不是重構，不管它叫什麼。

**可觀察**指的是穿過接縫（seam）的東西：回傳值、拋出的錯誤、持久化的資料、送出去的請求。私有名稱、內部結構、呼叫次數都可以動——除非外部有東西依賴它們（延遲 SLA、解析 log 格式的 parser）。本專案特別注意：**引文錨點格式、快照版本號、`/analyze`／`/ask` 的回應形狀**都屬於可觀察行為。拿不準時，當作行為。

接縫的詞彙（module、interface、depth、seam）見 `sunnydata-codebase-design`。

## 0. 說出觸發條件

用一句話說明是哪一種：

- **預備型**——接下來的改動很難做；這次重整讓它變簡單。
- **事不過三**——同一件事現在出現在第三個地方。
- **理解型**——花了真功夫才看懂；把這份理解寫回程式碼。標準：新人不用問就看得懂。

沒有觸發條件 → 停。「可以更乾淨」不是觸發條件；乾淨沒有終點，觸發條件有。觸發條件寫進 commit message——它同時是停止條件。

只給了路徑、沒給觸發條件 → **先掃描**。每行一個候選：**發現 → 觸發條件 → 轉換**，例如 `calcTax 第三處重複 → 事不過三 → Extract calculateTax`。沒有觸發條件就不列。然後停下：叫用本 skill 授權的是流程，使用者挑選的才是範圍。

## 1. 先有護網

動結構之前，必須有測試釘住要搬動的行為，而且是綠的。

沒有 → 先寫**特徵測試（characterization tests）**：記錄程式碼*現在*做什麼，包括看起來不對的部分——可能有人依賴它。釘住接縫的輸出、邊界值（空、零、一、極大、null）、每一條會被搬動的分支。不追 coverage；追「我弄壞它時會變紅」。寫法見 `sunnydata-testing`。

**從這裡到結束，測試檔凍結。** 重構中途改測試，等於自己剪斷護網。真的必須改測試，那就是行為變更——停下，完成或撤回這次重構，另外做。

## 2. 一次一個轉換

Extract function、Move function、Rename、Inline、Introduce value type、Split phase。挑**一個**，套用，跑測試。

**綠** → 立刻 commit：

1. 只 stage 這次轉換碰到的檔案，以明確路徑——絕不 `git add -A` 或 `git add .`（guard hook 也會擋）。
2. 依 [`../../rules/git-workflow.md`](../../rules/git-workflow.md) 與 `sunnydata-branch-lifecycle/references/git-conventions.md`：確認分支、對齊 `git log --oneline -10` 的風格。
3. Subject 寫轉換名：`Extract calculateTax`。

叫用本 skill 即授權這些逐轉換 commit；**push 與開 PR 等整段重構結束才一次做**（git-workflow 的 commit → push → PR 連貫操作）。轉換本身就是 staging 邊界；其外的檔案一律不 stage。

**紅** → `git reset --hard HEAD`，縮小步伐再試。HEAD 永遠是上一個綠燈狀態，因為每個綠燈轉換都 commit 了；guard hook 只放行 `HEAD` 與 `backup/*` 兩種目標。reset 會留下未追蹤檔——看 `git status --short`，以明確路徑刪掉這次轉換新建的檔。絕不 `git clean -fd`：它會把使用者的檔一起掃掉。也絕不在半套用的重構上 debug——那是同時兩個未知數。

- 有 IDE 的 rename／extract 就用。工具不會打錯字，你會。
- 從葉到根：先做最小、最獨立的轉換，每一步讓下一步更簡單。
- 途中發現 bug → 記下來另外處理，不在這個 diff 裡修。混在一起的 commit 會逼你在撤回時二選一：保留 bug，或丟掉重構。

註解與命名屬於結構，不屬於行為——為了清楚而改寫、或統一風格，是合法的轉換。但它仍是**一個**轉換：只統一正在動的那段程式碼的註解，自成一個 commit；不是掃遍整個 repo 的許可證。

Inline 也是重構。只有一個實作、看不到第二個的抽象，該移除，不該欣賞。

## 3. 觸發條件消失就停

預備型 → 改動變簡單了：停，去做那個改動。事不過三 → 重複沒了：停。理解型 → 看得懂了：停。

收尾三件事，逐字照做：

1. 全套測試綠，而且測試檔與第 1 步時 byte-identical。
2. 重讀 diff，對每個 hunk 問：這改變了呼叫端能觀察到的任何東西嗎？
3. 觸發條件那句話在 commit 或 PR 描述裡。

## 何時不要做

- 程式碼即將被重寫或刪除——雛形期常見，見 `thinking-boundary.md`。
- 沒有測試、也沒辦法寫——那個「沒辦法」才是真問題，交給 `sunnydata-architecture-review`。
- 趕 deadline：回報在未來，deadline 不在。
- 唯一理由是品味。

## 邊界

本 skill 是**中尺度**。剛寫完的幾行屬於 `sunnydata-testing` 紅綠重構的 refactor 步，不需要這套儀式。跨模組、或改變設計決策的重整走 `sunnydata-architecture-review` 與 `sunnydata-design`——對一個凍結護網的 session 來說太大。和 TDD 的反向不變量正是它獨立成 skill 的理由：TDD 是行為改變、先有測試變紅；這裡是行為不變、從頭到尾沒有東西變紅。
