# SIT 結果紀錄

> 來源：POC [`docs/sit/results/README.md`](https://github.com/Gigizzzzzzzz/SmartHighlight/blob/842b0df/docs/sit/results/README.md)（842b0df，英文原文）。案例本體已搬到 [tests/e2e/manual/](../../../tests/e2e/manual/README.md)；測試策略見 [07 §7.2](../../07_test_strategy_and_plan.md)。

一次共用測試，對應一份有日期的紀錄。檔名：`<案例代號>-<YYYY-MM-DD>.md`，例如 `w1-05-2026-12-20.md`。

## 必填欄位

| 欄位 | 說明 |
| --- | --- |
| commit SHA | `git rev-parse HEAD` 的**完整** SHA |
| 版本 | `GET /` 回傳的 `version` 與 `mode` |
| 日期、操作人 | — |
| 後端主機、用戶端環境 | 作業系統、Python 版本、Chrome 版本 |
| provider 與模型 | provider（mock／ollama／雲端）與完整的模型 ID 或標籤。**mock 與 ollama 的結果不能當 MVP 驗收證據**（ADR-010） |
| 測試快照 | 用到的 `snapshot_id` |
| 自動化或手動 | 本機自動化結果與展示機手動結果**分開記錄** |

## 每個案例

| 欄位 | 說明 |
| --- | --- |
| 案例 | 例如 W1-05-3 |
| 預期結果 | 照案例檔 |
| 實際結果 | 看到什麼就寫什麼 |
| 狀態 | 通過／失敗／**待定**（環境或證據不齊時標待定，不要寫通過） |
| 證據 | 截圖、錄影或日誌的位置 |
| 失敗時 | 重現步驟、主責、複驗日期 |

## 紀錄

| 紀錄 | 證據強度 |
| --- | --- |
| [W1-10 分支基線（2026-12-09）](w1-10-baseline-2026-12-09.md) | **弱**：沒有 SHA、沒有逐案結果、沒有截圖。只能當「曾經可以跑」，**不能當 MVP 驗收證據** |
