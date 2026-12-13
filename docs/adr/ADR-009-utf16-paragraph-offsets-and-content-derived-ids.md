# ADR-009: 錨點以段內 UTF-16 位置表示，識別碼由內容推導

> **狀態:** 已接受 | **日期:** 2026-12-13 | **決策者:** PM（2026-12-13 定案；架構師提案）
>
> 文件狀態：草稿 · 細化 [ADR-003](ADR-003-immutable-snapshot-and-paragraph-anchored-citations.md)：ADR-003 定「錨點＝來源＋保存版本＋段落＋字元位置」，本 ADR 定「字元」的單位與各識別碼的生成方式。來源：POC `Gigizzzzzzz/SmartHighlight@842b0df` 的 `snapshot-contract.md`；盤點見 [POC 元件對照](../integration/poc-component-map.md) §4 衝突 #2、#3。
>
> **相關功能代號:** B1–B2、C1–C3、S2、DS1、DS2 | **時程:** M1 起

---

> **ADR 閘門檢核**
>
> 1. **難以逆轉**：位置單位與 ID 格式寫進 DS1 每筆收藏與快照、DS2 每筆切段與向量的鍵；改了等於全部引文、去重鍵與索引重建。
> 2. **沒有背景會讓人困惑**：JS 與 Python 的字串長度定義不同，未來讀者會問「為什麼 Python 端要繞一層 UTF-16 轉換」「為什麼版本編在 ID 裡」。
> 3. **真實取捨**：code point、文字片段比對、隨機 UUID 都是可行選項。

---

## 1. 背景與問題

- ADR-003 只說「段落／字元位置」。擴充功能以 JS `String.slice` 取段落子字串（UTF-16 code unit）；後端 Python `str` 以 code point 計長。emoji、罕用字（擴充平面漢字）在兩端會位移，引文就會對錯原句（MVP-14、C2）。
- 去重（MVP-07「同一版本同一位置只有 1 筆」）、索引冪等（MVP-09「重試不產生重複向量」）都需要可由內容重算的鍵。
- POC 已實作一套規則，並以 `contract.test.js`(23)、`test_chunking.py`(17)、`test_check_export.py`(7) 驗證。

## 2. 考量的選項

### 選項一: 段內 UTF-16 code unit＋內容推導 ID（POC 做法）
- **優點**：前端直接 `slice` 校驗，零轉換；ID 可重算，去重與重試天然冪等；已有測試。
- **缺點**：Python 端必須集中經 `utf16_slice` 轉換，散落各處就會錯；`source_id` 截 12 hex 有理論碰撞。

### 選項二: Unicode code point
- **優點**：Python 原生。
- **缺點**：瀏覽器端每次都要轉換（`Array.from`），DOM Range 回傳的也是 UTF-16；轉換點移到前端更多處，且 POC 測試要全改。

### 選項三: 文字片段比對（不存位置）
- **缺點**：同段重複字詞無法區分；ADR-003 已否決同類做法（選項二）。

### 選項四: 隨機 UUID 作為 snapshot_id／highlight_id
- **缺點**：同位置重複收藏得到不同 ID，去重要另建唯一索引；跨裝置匯出比對無法重算。

## 3. 決策

**選擇**：選項一。

| 欄位 | 規則 |
| --- | --- |
| `source_id` | SHA-256(正規化 URL) 前 12 hex。正規化去除 fragment 與 `utm_*`、`fbclid`、`gclid`、`mc_cid`、`mc_eid`、`oldid` |
| `content_version` | 維基有修訂號為 `oldid=<n>`，否則 `c=<段落文字雜湊>` |
| `snapshot_id` | `<source_id>@<content_version>`（`content_version` 可由後綴導出，05 §4.1 兩欄並存） |
| 位置 | `paragraph_index`（快照內 0 起）＋`char_start`／`char_end`（**段內 UTF-16 code unit、半開區間**）。跨段反白截到起點段段尾 |
| `highlight_id` | `<snapshot_id>#<paragraph_index>:<char_start>-<char_end>`，即去重鍵 |
| `chunk_id` | 同格式取首段；**只是索引內部鍵**，引文以 `spans[]` 定位（維持 ADR-003 否決選項三的理由） |
| DS2 鍵 | 切段 `(account_id, snapshot_id, chunk_id, chunker_version)`；向量另加 `embed_model_version`（帶 provider 前綴，見 [ADR-010](ADR-010-local-models-as-dev-only-provider.md)）；內容雜湊快取鍵 `(account_id, embed_model_version, text_hash)`，不跨帳號共享 |

校驗式：`paragraphs[p].text.slice(s, e) === selected_text`。

## 4. 後果

- **正面**：引文、去重、索引重試共用同一組可重算的鍵；MVP-07、09、14 有一致的測試對象；06 API 與 schema 直接引用本表。
- **負面**：Python 端 UTF-16 轉換集中在 `backend/src/smart_highlight/domain/collection/anchor.py`，不得在別處自行切字串；POC 向量快取主鍵（`model, text_hash`）要改。
- **影響範圍**：`extension/src/shared/domain/`、`shared/storage/indexeddb/`、`backend/.../domain/collection/`、`domain/retrieval_index/`、`persistence/sqlite/vector_repository.py`、[06 API §2、§6](../06_api_design_specification.md)。

**重評觸發**
- 支援非 `<p>` 段落結構（PDF、動態頁、G 長文的標題結構）。
- 單帳號來源數超過 10⁵，或觀察到 `source_id` 碰撞。
- `c=` 雜湊演算法或正規化規則需要變更（屬破壞性，需遷移計畫）。

## 5. 執行計畫

1. R2：後端 `anchor.py` 搬入 POC `utf16_slice`／`utf16_to_py_index`，並補 emoji、擴充平面漢字測試。
2. R2：DS2 表加 `account_id`（MVP 固定 `local`）、`chunker_version`、`embed_model_version`。
3. 前端 `contract.js` 規則原樣搬入 `shared/domain/`，測試沿用。
