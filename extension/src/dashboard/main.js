/*
 * W1-03 Dashboard：回讀收藏、核對位置、匯出給 RAG。
 * 與 background 同一個 origin，直接讀 IndexedDB。
 *
 *   中央：知識組（一個詞一組）→ 三張小卡 → 擁有這組知識的文章與收藏位置
 *   側欄：文章篩選，點一篇只看那篇文章有的知識組
 *
 * 網址加 ?demo=1 顯示示範資料（唯讀，不碰資料庫）。
 */
(function () {
  "use strict";

  const contract = window.SmartHighlightContract;
  const storage = window.SmartHighlightStorage;
  const { el, formatTime } = window.DashboardDom;

  const IS_DEMO = new URLSearchParams(location.search).has("demo");
  const ALL_ARTICLES = "";
  const CARD_LABELS = Object.freeze({ blue: "概念", pupu: "影響與案例", oji: "延伸思考" });

  const $ = (id) => document.getElementById(id);
  const ui = {
    search: $("search"),
    refresh: $("refresh"),
    exportButton: $("export"),
    filters: $("filters"),
    demo: $("demo"),
    summary: $("summary"),
    list: $("list"),
    empty: $("empty")
  };

  const state = {
    highlights: [],
    snapshotsById: new Map(),
    knowledge: [],
    groups: [],               // 全部知識組
    articles: [],             // 全部文章
    articleId: ALL_ARTICLES,  // 側欄選的文章（source_id）
    collapsed: new Set()      // 使用者收合的知識組，重新整理後仍維持
  };

  // ─────────────────────────────────────────────
  // 資料
  // ─────────────────────────────────────────────

  async function readStorage() {
    const [highlights, snapshots, knowledge] = await Promise.all([
      storage.listHighlights(),
      storage.listSnapshots(),
      storage.listKnowledge()
    ]);
    return { highlights, snapshots, knowledge };
  }

  /** 原文順序：版本 → 段落 → 段內位置。 */
  function compareReadingOrder(a, b) {
    return a.snapshot_id.localeCompare(b.snapshot_id)
      || a.paragraph_index - b.paragraph_index
      || a.char_start - b.char_start;
  }

  /** 最近收藏的那一筆。 */
  function newestOf(items) {
    return items.reduce((a, b) => (String(b.created_at) > String(a.created_at) ? b : a));
  }

  /** 依 keyOf(h) 分組，最近有收藏的組在前，組內依原文順序。 */
  function groupBy(highlights, keyOf) {
    const groups = new Map();
    for (const h of highlights) {
      const key = keyOf(h);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(h);
    }

    return [...groups]
      .map(([key, items]) => ({ key, latest: String(newestOf(items).created_at), items: items.sort(compareReadingOrder) }))
      .sort((a, b) => b.latest.localeCompare(a.latest));
  }

  const groupByArticle = (highlights) => groupBy(highlights, (h) => h.source_id);

  /**
   * 知識組：以正規化後的詞分組（與 knowledge_id 的規則相同，沒有 knowledge_id 的舊收藏也能歸組）。
   * 共用最多篇文章的排前面，一樣多時最近收藏的在前。
   */
  function buildKnowledgeGroups(highlights, knowledge) {
    const knowledgeByTerm = new Map(knowledge.map((k) => [contract.normalizeTerm(k.term), k]));

    return groupBy(highlights, (h) => contract.normalizeTerm(h.selected_text))
      .map((group) => ({
        ...group,
        term: knowledgeByTerm.get(group.key)?.term || group.items[0].selected_text,
        cards: knowledgeByTerm.get(group.key)?.cards || null,
        articles: groupByArticle(group.items)
      }))
      .sort((a, b) => b.articles.length - a.articles.length);
  }

  async function loadData() {
    const data = IS_DEMO ? await window.SmartHighlightDemoData.build() : await readStorage();

    state.highlights = data.highlights;
    state.snapshotsById = new Map(data.snapshots.map((s) => [s.snapshot_id, s]));
    state.knowledge = data.knowledge;
    state.groups = buildKnowledgeGroups(data.highlights, data.knowledge);
    state.articles = groupByArticle(data.highlights);

    window.SmartHighlightAsk?.setData(data.snapshots, data.highlights);

    // 選中的文章已經沒有收藏 → 回到全部
    if (!state.articles.some((article) => article.key === state.articleId)) state.articleId = ALL_ARTICLES;
  }

  function hasArticle(group, articleId) {
    return articleId === ALL_ARTICLES || group.articles.some((article) => article.key === articleId);
  }

  function matchesQuery(group, query) {
    const cardTexts = Object.values(group.cards || {}).flatMap((c) => [c.title, c.body, c.extra]);
    const itemTexts = group.items.flatMap((h) => [h.context_before, h.context_after, h.title, h.url, h.section]);
    return [group.term, ...cardTexts, ...itemTexts].join("\n").toLowerCase().includes(query);
  }

  // ─────────────────────────────────────────────
  // 側欄：文章篩選
  // ─────────────────────────────────────────────

  function renderFilter(articleId, label, host) {
    const count = state.groups.filter((group) => hasArticle(group, articleId)).length;
    const button = el("button", { type: "button", className: "filter", title: label },
      el("span", { className: "filter__label" }, label),
      el("span", { className: "filter__count" }, `${count} 組`),
      host ? el("small", { className: "filter__host" }, host) : null
    );

    button.dataset.article = articleId;
    button.addEventListener("click", () => selectArticle(articleId));
    return button;
  }

  function renderFilters() {
    ui.filters.replaceChildren(
      renderFilter(ALL_ARTICLES, "全部文章"),
      ...state.articles.map(({ key, items }) => renderFilter(key, items[0].title || items[0].url, new URL(items[0].url).host))
    );
  }

  // ─────────────────────────────────────────────
  // 中央：知識組
  // ─────────────────────────────────────────────

  /** 三張小卡。 */
  function renderCards(cards) {
    if (!cards) return el("p", { className: "empty" }, "三張小卡還沒好，可能正在分析，稍後按「重新整理」。一直沒有的話，確認 API 已開啟後再收藏一次。");

    return el("div", { className: "minicards" }, contract.CARD_KEYS.map((key) =>
      el("section", { className: `minicard minicard--${key}` },
        el("span", { className: "minicard__label" }, CARD_LABELS[key]),
        el("h3", {}, cards[key].title),
        el("p", {}, cards[key].body),
        cards[key].extra ? el("p", { className: "minicard__extra" }, cards[key].extra) : null
      )));
  }

  /** 反白文字加前後語境；只有前後真的還有省略的文字時才加「…」。 */
  function renderQuote(h) {
    const paragraph = state.snapshotsById.get(h.snapshot_id)?.paragraphs[h.paragraph_index]?.text;
    const cutBefore = h.char_start > h.context_before.length;
    const cutAfter = paragraph ? h.char_end + h.context_after.length < paragraph.length : true;

    return el("p", { className: "quote" },
      `${cutBefore ? "…" : ""}${h.context_before}`,
      el("mark", {}, h.selected_text),
      `${h.context_after}${cutAfter ? "…" : ""}`
    );
  }

  /** 一個收藏位置：原文、位置、核對結果、刪除。 */
  function renderPosition(h) {
    const check = contract.verifyHighlight(state.snapshotsById.get(h.snapshot_id), h);
    const position = `${h.section ? `${h.section}・` : ""}第 ${h.paragraph_index} 段，字元 ${h.char_start}–${h.char_end}`;

    let remove = null;
    if (!IS_DEMO) {
      remove = el("button", { type: "button", className: "position__delete" }, "刪除");
      remove.addEventListener("click", () => removeHighlight(h));
    }

    return el("div", { className: "position" },
      renderQuote(h),
      el("div", { className: "position__footer" },
        el("span", {}, `${position}・${formatTime(h.created_at)}`),
        el("span", { className: `badge ${check.ok ? "badge--ok" : "badge--bad"}`, title: `版本 ${h.snapshot_id}` },
          `${check.ok ? "✓" : "✗"} ${check.reason}`),
        remove
      )
    );
  }

  /** 知識組底下的一篇文章。 */
  function renderArticle({ items }) {
    const newest = newestOf(items);   // 同一篇有多個版本時，開最新的版本
    const readButton = el("button", { type: "button" }, "看原文");
    readButton.addEventListener("click", () => openArticle(newest));

    return el("li", { className: "article-item" },
      el("div", { className: "article-item__header" },
        el("strong", {}, newest.title || newest.url),
        readButton,
        el("a", { href: newest.url, target: "_blank", rel: "noopener" }, "網路原網頁 ↗")
      ),
      items.map(renderPosition)
    );
  }

  /** 一組知識：標題列可收合。選了文章時，那篇排在最前面，其他共用的文章仍列出。 */
  function renderGroup(group, forceOpen) {
    const isSelected = (article) => Number(article.key === state.articleId);
    const articles = [...group.articles].sort((a, b) => isSelected(b) - isSelected(a));

    const details = el("details", { className: "group", open: forceOpen || !state.collapsed.has(group.key) },
      el("summary", { className: "group__header" },
        el("span", { className: "group__title" }, group.term),
        el("span", { className: `group__count ${articles.length > 1 ? "group__count--shared" : ""}` },
          articles.length > 1 ? `${articles.length} 篇文章共用` : "1 篇文章")
      ),
      renderCards(group.cards),
      el("ul", { className: "article-list" }, articles.map(renderArticle))
    );

    details.addEventListener("toggle", () => {
      if (forceOpen) return;   // 搜尋時自動展開，不記錄
      details.open ? state.collapsed.delete(group.key) : state.collapsed.add(group.key);
    });

    return details;
  }

  function renderGroups() {
    const query = ui.search.value.trim().toLowerCase();
    const visible = state.groups.filter((group) => hasArticle(group, state.articleId) && matchesQuery(group, query));

    for (const button of ui.filters.children) {
      button.setAttribute("aria-pressed", String(button.dataset.article === state.articleId));
    }
    ui.list.replaceChildren(...visible.map((group) => renderGroup(group, Boolean(query))));
    ui.empty.hidden = state.highlights.length > 0;
    ui.summary.textContent = visible.length || !state.groups.length
      ? `${visible.length} 組知識`
      : "沒有符合的知識組，換個關鍵字或改選「全部文章」。";
  }

  // ─────────────────────────────────────────────
  // 動作
  // ─────────────────────────────────────────────

  async function reload() {
    try {
      await loadData();
      renderFilters();
      renderGroups();
    } catch (error) {
      ui.summary.textContent = `讀取失敗：${error.message}`;
    }
  }

  function selectArticle(articleId) {
    state.articleId = articleId;
    renderGroups();
  }

  /** 在同一頁打開這筆收藏所在的原文，並捲到收藏的位置。 */
  function openArticle(h) {
    const snapshot = state.snapshotsById.get(h.snapshot_id);
    const highlights = state.highlights.filter((other) => other.snapshot_id === h.snapshot_id);
    window.SmartHighlightArticle.open(snapshot, highlights, { focusId: h.highlight_id });
  }

  async function removeHighlight(h) {
    if (!confirm(`刪除這筆收藏？\n「${h.selected_text}」\n${h.title}`)) return;
    await storage.deleteHighlight(h.highlight_id);
    await reload();
  }

  /** 匯出：snapshots 為 RAG 快照格式，W1-07 可直接拿去建索引。 */
  function exportJson() {
    const data = {
      schema_version: contract.SCHEMA_VERSION,
      exported_at: contract.toLocalIso(),
      snapshots: [...state.snapshotsById.values()],
      knowledge: state.knowledge,
      highlights: state.highlights
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const link = el("a", {
      href: URL.createObjectURL(blob),
      download: `smart-highlight-export-${Date.now()}.json`
    });

    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  // ─────────────────────────────────────────────
  // 啟動
  // ─────────────────────────────────────────────

  ui.demo.hidden = !IS_DEMO;
  ui.exportButton.hidden = IS_DEMO;

  ui.search.addEventListener("input", renderGroups);
  ui.refresh.addEventListener("click", reload);
  ui.exportButton.addEventListener("click", exportJson);

  // 從文章頁收藏完切回來時自動更新
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") reload();
  });

  reload();
})();
