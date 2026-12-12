---
name: sunnydata-prototype
description: Build a throwaway prototype that answers exactly one design question — runnable logic for state and rules, several switchable variants for UI. Use when a design question cannot be settled on paper, or the user says "prototype", "spike", 「先做個雛形看看」.
---

# Prototype

一支小型、用完即丟的程式，只回答**一個**設計問題。從第一天起就是拋棄式的：留下答案，刪掉程式碼。

這正是 [`../../rules/thinking-boundary.md`](../../rules/thinking-boundary.md) 說的「先雛形 → 打掉 → 重構迭代」。

## 動手之前

用一句話寫出問題，並寫出**哪種結果會改變設計**。

- 是問題：「反白跨兩個 DOM 節點時，段落／字元錨點在頁面重排後還對得回同一段嗎？」
- 不是問題：「探索一下三卡 UI」——沒有失敗條件，永遠做不完。

說不出「什麼結果會讓我改選另一個做法」，就還沒有原型問題。回 `sunnydata-provoke`（Mode A）或 `sunnydata-design` Phase 1。

## 兩種形狀

**狀態與邏輯** → 沒有 UI 外殼的可執行 demo。預設交付**一個雙擊就能開的 HTML 檔**；只有問題需要專案真實 runtime（例如 MV3 content script、Flask 端點）時才退到專案的腳本。直接拿刁鑽案例去驅動它：併發編輯、請求中途 token 過期、空集合、快照版本已更新。要看的是：模型有沒有**逼你**寫特例。為了「模型本該讓它不可能發生」的狀況寫了三個 `if`，代表模型錯了。

**UI 與形狀** → 數個**截然不同**的變體，從一處切換，**一個指令**啟動。不是同一版面的三種深淺——是結構上真的不同，比較才學得到東西。靜態資料、無後端、無持久化。

不論哪種，執行它都必須零思考。

## 規則

- **真的限制、假的其他一切。** 領域裡刁鑽的部分要真實；auth、持久化、錯誤處理、樣式全部造假。
- **不寫測試。** 測試把行為釘住，而這段程式碼會被刪掉。替原型寫測試，是它已經不再是原型最清楚的訊號。
- **不重用。** 原型程式碼升格進正式碼，會把每個捷徑都不加標示地帶進去。照著答案重建。
- **問題答完就停。** 不是原型「做完」才停——它永遠做不完。
- **放在 repo 外或明確的拋棄路徑**（例如 session scratchpad），不 commit，除非使用者要留作證據。
- 仍守 CLAUDE.md 的設計約束：原型裡**不放真實金鑰**、不把私人收藏送到雲端。

## 收尾

寫下：問題、答案、一兩個意外。這一段就是交付物。

答案影響架構時，把它帶進 `docs/adr/`（新 ADR 或既有 ADR 的「後果」段）；如果這是從主線 session 岔出去的，用 `sunnydata-handoff` 把這段帶回去，然後刪掉原型。
