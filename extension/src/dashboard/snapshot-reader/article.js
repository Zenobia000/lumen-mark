/*
 * 原文視窗：在 Dashboard 同一頁打開收藏時存下的完整正文（snapshot.blocks）。
 * 不連網、不重新抓網頁；原網頁改版或刪除後仍看得到當時的內容。收藏過的位置會標上螢光。
 *
 * 用法：SmartHighlightArticle.open(snapshot, highlights, { focusId, focusSpans })
 *   highlights：這份快照的收藏
 *   focusId：打開後捲到哪一筆收藏（highlight_id）
 *   focusSpans：問答的依據切片 [{ paragraph_index, char_start, char_end }]，
 *               打開後捲到第一個位置，段落加左側線、切片範圍加底色（位置為 UTF-16，同 String.slice）
 */
(function (root) {
  "use strict";

  const { el, formatTime } = root.DashboardDom;

  // ─────────────────────────────────────────────
  // 區塊
  // ─────────────────────────────────────────────

  /** 段落文字切成「一般文字＋螢光」；重疊的收藏只標第一個。 */
  function markHighlights(text, highlights) {
    const parts = [];
    let cursor = 0;

    for (const h of [...highlights].sort((a, b) => a.char_start - b.char_start)) {
      if (h.char_start < cursor) continue;
      const mark = el("mark", { title: `收藏於 ${formatTime(h.created_at)}` }, text.slice(h.char_start, h.char_end));
      mark.dataset.highlight = h.highlight_id;
      parts.push(text.slice(cursor, h.char_start), mark);
      cursor = h.char_end;
    }

    return [...parts, text.slice(cursor)];
  }

  function renderTable(text) {
    const rows = text.split("\n").map((line) => line.split(" | "));
    return el("div", { className: "article__table" },
      el("table", {}, el("tbody", {}, rows.map((cells) => el("tr", {}, cells.map((cell) => el("td", {}, cell))))))
    );
  }

  /** 一個區塊 → 一個元素。 */
  function renderBlock(block, highlights) {
    switch (block.type) {
      case "heading": return el(`h${Math.min(Math.max(block.level || 2, 2), 4) + 1}`, {}, block.text);   // 視窗標題是 h2
      case "list_item": return el("li", {}, block.text);
      case "quote": return el("blockquote", {}, block.text);
      case "code": return el("pre", {}, block.text);
      case "table": return renderTable(block.text);
      case "caption": return el("p", { className: "article__caption" }, block.text);
      case "term": return el("p", { className: "article__term" }, block.text);
      default: {
        const p = el("p", {}, markHighlights(block.text, highlights.filter((h) => h.paragraph_index === block.paragraph_index)));
        if (Number.isInteger(block.paragraph_index)) p.dataset.paragraph = String(block.paragraph_index);
        return p;
      }
    }
  }

  /** 連續的清單項目包進同一個 <ul>。 */
  function renderBlocks(blocks, highlights) {
    const nodes = [];
    let list = null;

    for (const block of blocks) {
      const node = renderBlock(block, highlights);
      if (block.type !== "list_item") {
        list = null;
        nodes.push(node);
        continue;
      }
      if (!list) nodes.push(list = el("ul"));
      list.append(node);
    }

    return nodes;
  }

  /** 把元素內第 start–end 個字（跨越 <mark> 也可以）包進底色，回傳第一個包好的元素。 */
  function markRange(element, start, end) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    let offset = 0;
    let first = null;
    for (const node of nodes) {
      const nodeStart = offset;
      offset += node.length;
      const from = Math.max(start, nodeStart) - nodeStart;
      const to = Math.min(end, offset) - nodeStart;
      if (from >= to) continue;

      const middle = from > 0 ? node.splitText(from) : node;
      if (to - from < middle.length) middle.splitText(to - from);
      const wrapper = el("span", { className: "article__range" });
      middle.replaceWith(wrapper);
      wrapper.append(middle);
      first ??= wrapper;
    }
    return first;
  }

  function focusOn(dialog, spans) {
    let first = null;
    for (const span of spans) {
      const paragraph = dialog.querySelector(`[data-paragraph="${span.paragraph_index}"]`);
      if (!paragraph) continue;
      paragraph.classList.add("article__focus");
      first ??= markRange(paragraph, span.char_start, span.char_end) || paragraph;
    }
    first?.scrollIntoView({ block: "center" });
  }

  // ─────────────────────────────────────────────
  // 視窗
  // ─────────────────────────────────────────────

  function open(snapshot, highlights, { focusId = null, focusSpans = [] } = {}) {
    // 舊快照（版本 3 以前）只有 RAG 段落，沒有完整正文
    const blocks = snapshot.blocks || snapshot.paragraphs.map((p) => ({ ...p, type: "paragraph" }));
    const close = el("button", { type: "button" }, "關閉");

    const dialog = el("dialog", { className: "article-dialog", ariaLabel: `原文：${snapshot.title}` },
      el("header", { className: "article-dialog__header" },
        el("div", {},
          el("h2", {}, snapshot.title || snapshot.url),
          el("p", {}, `本地存檔・${formatTime(snapshot.captured_at)}`,
            snapshot.blocks ? null : "・舊資料只存了段落，再收藏一次會補上完整正文")
        ),
        close
      ),
      el("article", { className: "article" }, renderBlocks(blocks, highlights))
    );

    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();   // 點視窗外面
    });
    dialog.addEventListener("close", () => dialog.remove());

    document.body.append(dialog);
    dialog.showModal();
    if (focusSpans.length) {
      focusOn(dialog, focusSpans);
    } else {
      [...dialog.querySelectorAll("mark")].find((mark) => mark.dataset.highlight === focusId)
        ?.scrollIntoView({ block: "center" });
    }
  }

  root.SmartHighlightArticle = Object.freeze({ open });
})(window);
