"""
抓維基百科文章並存成固定快照（W1 RAG 限定來源檢索用）

做的事：
1. 用維基官方 API 抓「繁體（台灣）版」的文章 HTML，並取得修訂版本號 revid（= oldid）
2. 只留正文：標題 h2/h3 + 段落 p，丟掉注釋、參考文獻、表格、資訊框
3. 每段加上 來源識別 / 快照識別 / 段落編號 / 所在章節
4. 存成 tests/fixtures/snapshots/<來源識別>.json，之後只讀這個檔，不再上網

已經有快照的文章預設跳過，不會重抓，確保存好的版本固定不變。

用法（從專案根目錄執行）：
    python scripts/tools/fetch_wiki.py                    # 只抓還沒有快照的文章
    python scripts/tools/fetch_wiki.py --refresh baguo    # 強制重抓指定文章（版本可能改變）
需要套件：pip install requests beautifulsoup4
"""

import argparse
import json
import re

import requests
from bs4 import BeautifulSoup

# 欄位名稱與快照資料夾集中在 wiki_snapshot_fields.py：對照 issue #3 改名只改那裡
from wiki_snapshot_fields import POSITION_KEY, SNAPSHOT_DIR, SNAPSHOT_KEY, SOURCE_KEY

# 要抓的文章：來源識別 → 維基頁面標題
ARTICLES = {
    "baguo": "八國聯軍",
    "maguan": "馬關條約",
}

API = "https://zh.wikipedia.org/w/api.php"
# 維基要求自訂 User-Agent，不然可能被擋
HEADERS = {"User-Agent": "SmartHighlight-W1-test/0.1 (class project)"}

# 碰到這些章節就停止，後面都不是正文
STOP_SECTIONS = {"注釋", "註釋", "注释", "參考文獻", "参考文献", "參考資料",
                 "參見", "参见", "外部連結", "外部链接", "延伸閱讀", "延伸阅读",
                 "書籍", "研究書目"}


def fetch_page(title):
    """呼叫維基 API，回傳 (revid, html)。"""
    params = {
        "action": "parse",
        "page": title,
        "prop": "text|revid",
        "variant": "zh-tw",      # 關鍵：統一轉成台灣繁體，避免「賠款」對不上「赔款」
        "redirects": 1,
        "format": "json",
        "formatversion": 2,
    }
    r = requests.get(API, params=params, headers=HEADERS, timeout=30)
    r.raise_for_status()
    data = r.json()
    if "error" in data:
        raise RuntimeError(f"{title}: {data['error']}")
    return data["parse"]["revid"], data["parse"]["text"]


def clean_text(el):
    """去掉 [1] 這類腳註標記與多餘空白。"""
    for sup in el.select("sup.reference, sup.noprint, span.mw-editsection"):
        sup.decompose()
    text = el.get_text()
    text = re.sub(r"\[\d+\]", "", text)
    return re.sub(r"\s+", " ", text).strip()


def extract_paragraphs(html):
    """從 HTML 取出 (章節, 段落文字) 清單。"""
    soup = BeautifulSoup(html, "html.parser")
    root = soup.select_one(".mw-parser-output") or soup
    section = "導言"
    results = []
    for el in root.find_all(["h2", "h3", "p"]):
        # 跳過資訊框、表格、導覽框裡面的 p
        if el.find_parent(["table", "figure"]) or el.find_parent(class_="navbox"):
            continue
        if el.name in ("h2", "h3"):
            heading = clean_text(el)
            if el.name == "h2" and heading in STOP_SECTIONS:
                break
            section = heading
            continue
        text = clean_text(el)
        if len(text) >= 10:  # 太短的通常是空行或殘留符號
            results.append((section, text))
    return results


def main():
    parser = argparse.ArgumentParser(
        description="抓維基文章存成快照；已有快照的文章預設跳過，不會覆蓋")
    parser.add_argument(
        "--refresh", nargs="+", metavar="SOURCE_ID", default=[],
        help="強制重抓這幾篇（會換成最新版本，snapshot_id 跟著改變）")
    args = parser.parse_args()

    unknown = [s for s in args.refresh if s not in ARTICLES]
    if unknown:
        parser.error(f"ARTICLES 裡沒有 {unknown}；目前有：{sorted(ARTICLES)}")

    out_dir = SNAPSHOT_DIR
    out_dir.mkdir(exist_ok=True)
    for source_id, title in ARTICLES.items():
        path = out_dir / f"{source_id}.json"
        if path.exists() and source_id not in args.refresh:
            old_id = json.loads(path.read_text(encoding="utf-8"))[SNAPSHOT_KEY]
            print(f"{title}: 已有快照 {old_id}，跳過（要重抓請加 --refresh {source_id}）")
            continue
        old_id = (json.loads(path.read_text(encoding="utf-8"))[SNAPSHOT_KEY]
                  if path.exists() else None)
        revid, html = fetch_page(title)
        snapshot_id = f"{source_id}@oldid={revid}"
        paras = extract_paragraphs(html)
        doc = {
            SOURCE_KEY: source_id,
            SNAPSHOT_KEY: snapshot_id,
            "title": title,
            # 永久連結：指向這個版本，就算文章之後被改也能對回原文
            "permalink": f"https://zh.wikipedia.org/zh-tw/{title}?oldid={revid}",
            "paragraphs": [
                {SOURCE_KEY: source_id, SNAPSHOT_KEY: snapshot_id,
                 POSITION_KEY: i, "section": sec, "text": txt}
                for i, (sec, txt) in enumerate(paras)
            ],
        }
        path.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"{title}: 快照 {snapshot_id}，共 {len(paras)} 段 → {path}")
        if old_id and old_id != snapshot_id:
            print(f"  注意：版本已從 {old_id} 換成 {snapshot_id}，"
                  "寫死舊 ID 的地方要跟著改")


if __name__ == "__main__":
    main()