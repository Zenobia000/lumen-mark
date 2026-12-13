# question-sets/

語料授權未定，這裡**只放結構與版本紀錄**，不放文章內容與題目原文。

## 題組檔結構（TO-BE）

```yaml
id: qa-scoped-v0          # 題組 ID，改題即升版
task: cards | scoped_qa   # A1–A2 三卡 / C1–C3 限定來源問答
version: 0.1.0
denominator: 0          # 分母 = 有效題數，報告一律寫「通過數 / 分母」
corpus_ref:               # 只放快照 ID 與內容雜湊，不放原文
  - snapshot_id: ...
    sha256: ...
items:
  - id: q001
    kind: answerable | partial | unanswerable   # unanswerable 用來量「請補選來源」
    expected_citations: [snapshot_id#paragraph_index]
```

## 版本紀錄

| 題組 | 版本 | 日期 | 分母 | 變更 |
|---|---|---|---|---|
| （尚無） | | | | |
