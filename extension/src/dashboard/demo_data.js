/*
 * 示範資料（網址加 ?demo=1 時使用）：只在記憶體裡產生，不寫入 IndexedDB。
 *
 * 兩篇文章、三筆收藏：
 *   八國聯軍（維基百科貢獻者，修訂 94637400，第 19 段）：「中國賠銀四億五千萬兩」「北京使館區」
 *   測試文章（虛構網址）：「庚子賠款」
 * 維基引文：https://zh.wikipedia.org/wiki/Special:PermanentLink/94637400
 * CC BY-SA 4.0：https://creativecommons.org/licenses/by-sa/4.0/
 * 作者紀錄及擷取方式見 tests/fixtures/README.md。
 * 用 contract.buildRecords 產生，和真的收藏走同一套規則。
 */
(function (root) {
  "use strict";

  const contract = root.SmartHighlightContract;

  const RAG_INDEX = 19;   // 契約範例在 RAG 的第 19 段

  /** 第 0–18 段示範時不需要，用佔位文字補齊，讓段落編號和 RAG 一樣是 19。 */
  const SKIPPED = Array.from({ length: RAG_INDEX }, (_, i) => ({ section: "", text: `（示範略過第 ${i} 段）` }));

  /** 每篇文章：page、段落、收藏（第幾段、反白文字、幾分鐘前）。要加測試文章就在這裡加一項。 */
  const ARTICLES = [
    {
      page: {
        url: "https://zh.wikipedia.org/zh-tw/八國聯軍?oldid=94637400",
        title: "八國聯軍 - 維基百科，自由的百科全書",
        oldid: "94637400"
      },
      paragraphs: [...SKIPPED, {
        section: "過程",
        text: "1901年9月7日，總理外務部事務和碩慶親王奕劻和文華殿大學士北洋大臣直隸總督李鴻章，" +
          "代表清廷與八國簽訂《辛丑條約》十二款及其十九個附件。條約規定：中國賠銀四億五千萬兩；" +
          "北京使館區及北京至山海關鐵路沿線交由外國駐軍；禁止中國人民組織反對洋人組織等。"
      }],
      picks: [
        { paragraph: RAG_INDEX, text: "中國賠銀四億五千萬兩", minutesAgo: 5 },
        { paragraph: RAG_INDEX, text: "北京使館區", minutesAgo: 3 }
      ]
    },
    {
      page: { url: "https://example.com/test-article", title: "測試文章：辛丑條約的賠款", oldid: "" },
      paragraphs: [
        { section: "賠款", text: "辛丑條約要求中國賠銀四億五千萬兩，分三十九年付清，這筆款項又稱庚子賠款。" },
        { section: "賠款", text: "賠款以年息四厘計算，連同利息，總額約九億八千萬兩。" },
        { section: "退款", text: "美國後來退還部分款項，用來資助中國學生赴美留學，並設立清華學堂。" }
      ],
      picks: [
        { paragraph: 0, text: "庚子賠款", minutesAgo: 1 }
      ]
    }
  ];

  function demoCards(term) {
    return {
      blue: { title: "概念解析｜示範", body: `「${term}」的基本意思與背景。`, extra: "示範資料，不是 AI 分析結果。" },
      pupu: { title: "影響與案例｜示範", body: `「${term}」帶來的影響與相關案例。`, extra: "" },
      oji: { title: "延伸思考｜示範", body: `「${term}」在其他情境中是否有不同意義？`, extra: "" }
    };
  }

  /** 原文視窗顯示的正文：章節標題＋段落，略過佔位段落。 */
  function toBlocks(paragraphs) {
    return paragraphs.flatMap((p, index) => {
      if (SKIPPED.includes(p)) return [];
      const heading = p.section !== paragraphs[index - 1]?.section ? [{ type: "heading", level: 2, text: p.section }] : [];
      return [...heading, { type: "paragraph", text: p.text, paragraph_index: index }];
    });
  }

  function toCapture(article, pick) {
    const start = article.paragraphs[pick.paragraph].text.indexOf(pick.text);

    return {
      capture_method: "dom_selection",
      page: article.page,
      paragraphs: article.paragraphs,
      blocks: toBlocks(article.paragraphs),
      locator: { paragraph_index: pick.paragraph, char_start: start, char_end: start + pick.text.length },
      analysis: { source: "demo", cards: demoCards(pick.text) }
    };
  }

  /** 同主鍵只留第一筆，與 storage.js 的去重規則相同。 */
  function uniqueBy(records, key) {
    const unique = new Map();
    for (const record of records) {
      if (!unique.has(record[key])) unique.set(record[key], record);
    }
    return [...unique.values()];
  }

  /** 產生 { highlights, snapshots, knowledge }，格式與 IndexedDB 讀出來的相同。 */
  async function build() {
    const now = Date.now();
    const records = await Promise.all(ARTICLES.flatMap((article) => article.picks.map((pick) =>
      contract.buildRecords(toCapture(article, pick), new Date(now - pick.minutesAgo * 60 * 1000)))));

    return {
      highlights: uniqueBy(records.map((r) => r.highlight), "highlight_id"),
      snapshots: uniqueBy(records.map((r) => r.snapshot), "snapshot_id"),
      knowledge: uniqueBy(records.map((r) => r.knowledge), "knowledge_id")
    };
  }

  root.SmartHighlightDemoData = Object.freeze({ build });
})(window);
