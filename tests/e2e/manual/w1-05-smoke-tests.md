# W1-05 Chrome 基本流程（手動）

> 來源：POC [`docs/sit/cases/w1-05-smoke-tests.md`](https://github.com/Gigizzzzzzzz/SmartHighlight/blob/842b0df/docs/sit/cases/w1-05-smoke-tests.md)（842b0df，英文原文；POC issue #5）。本檔為繁中改寫，並補上示範腳本步驟與 BDD 對照。
>
> 前置作業見 [README](README.md)。每個案例的實際結果記在 [docs/sit/results/](../../../docs/sit/results/README.md)。

測試文章：[八國聯軍，修訂版 94637400](https://zh.wikipedia.org/zh-tw/八國聯軍?oldid=94637400)；反白文字：`中國賠銀四億五千萬兩`。

| 案例 | 示範腳本 | BDD | 步驟 | 預期結果 |
| --- | --- | --- | --- | --- |
| W1-05-1 反白並收藏 | 步 1 | a「反白一段文字後得到三張解釋卡」；b「一鍵收藏保存當下版本、反白段落與卡片」 | 在測試文章反白 `中國賠銀四億五千萬兩` → 開啟 Smart Highlight → 從卡片收藏 → 開啟 Dashboard | 出現三張卡。Dashboard 有一筆收藏，含語境與原文 |
| W1-05-2 API 中斷 | （示範腳本外） | a「雲端服務異常時顯示狀態且可重試」 | 和負責 SIT 的人協調，暫停後端 → 反白正文 → 開啟 Smart Highlight → 重啟後端 → 再按一次 Dashboard 的連線測試 | 擴充功能顯示連線失敗；後端重啟後連線測試成功 |
| W1-05-3 重複收藏 | 步 2 前半 | b「連按收藏只產生一筆紀錄」 | 同一個修訂版、同一段選取收藏兩次 → 重新整理 Dashboard | 擴充功能提示「已經收藏過」；Dashboard 該位置只有一筆 |
| W1-05-4 重開 Chrome | 步 4 | b「重開 Chrome 後回到原段落」 | **完全結束 Chrome**，用同一個設定檔重開 → 開啟 Dashboard → 開啟那筆收藏 | 收藏、語境與原文都還在；開啟後回到原段落，反白標示仍在 |

**不在本檔範圍、要另外看的部分**

- 步 2 後半「索引狀態變成已索引」：目前沒有 `/index` 與索引狀態（07 TG-07），只能記為「未實作」。
- W1-05-4 的「回到原段落、反白仍在」是 MVP 驗收的寫法，POC 原文只要求「仍可取得」。用 POC 版本跑出的結果，不能當作這一句的證據。
