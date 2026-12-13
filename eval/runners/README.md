# runners/

呼叫後端跑題組。每次輸出到 `eval/reports/<日期>-<題組>-<模型>/`，報告開頭必填：

- 題組 ID 與版本、分母
- 後端 commit、provider（mock / ollama / 雲端）、模型 ID、嵌入模型版本、temperature、top_k、切段設定
- 真實服務或測試替身
- 這次相對上次改了哪一個變因

尚未實作；預設只跑 mock provider，付費 API 須 PM 核准預算。
