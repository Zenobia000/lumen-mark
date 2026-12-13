# provider-01：OpenAI 回 HTTP 400＝新模型不接受 `temperature: 0`

> 日期：2026-12-13 · 相關：S1、A1、C1 · 修正：`fix/r3-openai-temperature`（1c0eb60，合併於 5c9f568）

## 症狀
兩個同意開關都打開了，反白時面板顯示：

> ✗ 雲端模型服務拒絕了這次請求（HTTP 400）。

所有測試都是綠的。

## 根因
後端每次呼叫 OpenAI 都固定帶 `"temperature": 0`（原意是讓輸出固定、方便比較）。`gpt-6-luna` 只接受預設值，OpenAI 回：

> Unsupported value: 'temperature' does not support 0 with this model. Only the default (1) value is supported.

測試沒抓到，是因為單元與整合測試用的都是假的 OpenAI，它不會檢查參數合不合法。

## 為什麼一開始看不出原因
後端**刻意不把 OpenAI 的原始錯誤訊息往外傳**（`openai_provider.py`），因為上游的 401 訊息會回顯部分金鑰。代價是畫面和 log 都只看得到「HTTP 400」。要知道真正原因，只能在後端外面重現一次請求。

## 怎麼查
寫一支一次性的腳本：用 `load_env_file()` 讀金鑰（只在程式裡使用、不印出來），送出**跟後端完全相同的 payload**，印出 OpenAI 的錯誤內容，並把任何回顯的金鑰遮掉：
```python
from smart_highlight.core.env_file import load_env_file; load_env_file()
from smart_highlight.infrastructure.providers import openai_provider as op
s = op.get_settings()   # 金鑰在 s["api_key"]，不要 print
# 用 urllib 直接 POST /chat/completions，同樣的 response_format、temperature，
# 加上 max_completion_tokens=1；接住 HTTPError，印出 e.read()（先把金鑰取代成 <KEY>）
```
- 400 錯誤不計費，可以放心重現。
- 順便打 `GET /models`，確認模型 ID 真的存在（免費）。

## 修法
- 送給 OpenAI 的請求一律不帶 `temperature`。
- Ollama 照舊用 `temperature: 0`，這個值移進 Ollama 自己的 `config["options"]`。
- 新增迴歸測試：`assertNotIn("temperature", <OpenAI 請求 body>)`。先跑一次確認它會失敗，修完再確認通過。
- 修完再打一次真的 OpenAI（三卡與問答各一次）確認 200，內容也通過 schema 驗證。

## 副作用（要知道）
拿掉 `temperature: 0` 之後，同一段文字每次產生的卡片會略有不同。如果 eval 需要可重現的結果，要換一個支援 temperature 的模型，或改用 `seed`。這部分交給 AI科學家 決定。

## 學到什麼
- 「測試全綠，真實環境卻失敗」通常代表測試替身太寬鬆：假的服務接受了真的服務會拒絕的東西。上線前一定要跑一次真實呼叫（SIT）。
- 新一代模型（推理型）常常限制取樣參數（`temperature`、`top_p` 等）。換模型時，先用一次 1 token 的請求確認參數能不能用。
- 為了安全把錯誤訊息藏起來是對的，但要準備一條「安全地看到原始錯誤」的除錯路徑：一次性腳本，加上遮掉金鑰。

## 給 AI 的處理步驟
1. 看到 `PROVIDER_HTTP_ERROR`（HTTP 400）：不要猜，先在後端外面重現同一個請求，取得 OpenAI 的 `error.message` 與 `param`。
2. 金鑰只在程式裡使用；輸出前把金鑰和它的前綴都取代成 `<KEY>`。重現時加 `max_completion_tokens=1` 控制花費。
3. 依 `param` 修正。常見的有 `temperature`、`top_p`、`max_tokens`（新模型要改用 `max_completion_tokens`）、`response_format` 的 schema（strict 模式要求每個欄位都必填、`additionalProperties: false`）。
4. 補一條迴歸測試，鎖住「OpenAI 請求不得帶某參數」，並確認它在修正前會失敗。
5. 修完做一次真實呼叫驗證，並告訴使用者實際花了多少。
