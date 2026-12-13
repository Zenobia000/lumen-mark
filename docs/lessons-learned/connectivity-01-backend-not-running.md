# connectivity-01：「連不到分析服務」＝後端根本沒啟動

> 日期：2026-12-13 · 相關：S1、A1 · 版本：`feat/m1-r3-cloud`

## 症狀
反白後，面板顯示：

> 分析失敗：連不到分析服務 http://127.0.0.1:5001，請確認 API 已啟動，或到 Dashboard 的「API 設定」修改位址。

使用者以為是「OpenAI 連不到」。

## 根因
本機 Flask 後端沒有在跑：5001 埠沒有任何行程在聽。這則訊息只會出現在擴充功能的 `fetch()` 本身失敗時（`extension/src/background/api-client.js` 的 `catch`），跟 OpenAI 無關。

## 怎麼查（30 秒）
```bash
curl -s -m 3 http://127.0.0.1:5001/      # 沒回應 → 後端沒開
netstat -ano | grep ":5001"               # 沒有 LISTENING → 確認沒開
```
後端有開時，`GET /` 會回 `{"mode":"…","project":"Smart Highlight",…}`。

## 修法
在 repo 根目錄啟動：
```bash
bash scripts/dev-backend.sh
```
再打一次 `curl http://127.0.0.1:5001/` 確認。

## 學到什麼
- 錯誤訊息裡有 `127.0.0.1:5001`，代表斷在「擴充功能 → 本機後端」這一段，不是雲端。
- 從 Claude Code 背景啟動的後端，會在對話結束或被別的行程停掉時一起消失，而且 log 裡不會有錯誤。之後又連不到時，先檢查它是不是還活著。

## 給 AI 的處理步驟
1. 先 `curl http://127.0.0.1:5001/`，**不要**先去查 OpenAI 或 `.env`。
2. 沒回應：用 `bash scripts/dev-backend.sh` 在背景啟動，再 `curl` 一次確認，並看 `mode` 欄位。
3. 有回應但擴充功能仍然連不到：請使用者檢查 Dashboard「API 設定」裡的位址，以及 manifest 的 `host_permissions`（`http://*:5001/*`）。
4. 告訴使用者：背景後端會隨對話結束而停止，以後自己用 `bash scripts/dev-backend.sh` 啟動。
