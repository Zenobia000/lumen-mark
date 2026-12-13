/*
 * 選材問答：勾選資料庫裡的文章，提問後由 W1-01 API 的 POST /ask 回答。
 *
 *   1. 從 IndexedDB 的快照取每篇文章最新版本的段落（paragraphs），只送勾選的文章
 *   2. API 把段落切片（長段落切開、短段落合併），用 embedding 找最相關的切片，再請地端模型根據這些切片回答
 *   3. 答案裡的 [1] [2] 對應下方的依據；「看原文」打開本地存檔，捲到切片位置並加底色
 *
 * main.js 每次重新讀資料後呼叫 SmartHighlightAsk.setData(snapshots, highlights)。
 */
(function (root) {
  "use strict";

  const config = root.SmartHighlightApiConfig;
  const consent = root.SmartHighlightConsent;
  const { el } = root.DashboardDom;

  const TOP_K = 4;
  const TIMEOUT_MS = 6 * 60 * 1000;   // 只用 CPU 時第一次建向量加回答可能要一兩分鐘

  const $ = (id) => document.getElementById(id);
  const ui = {
    form: $("ask-form"),
    sources: $("ask-sources"),
    question: $("ask-question"),
    submit: $("ask-submit"),
    status: $("ask-status"),
    result: $("ask-result")
  };

  const state = {
    articles: [],               // 每篇文章（source_id）最新的快照
    snapshotsById: new Map(),   // 全部版本，看原文用
    highlights: [],
    selected: new Set(),        // 勾選的 source_id
    busy: false,                // 提問中，按鈕停用
    known: new Set()            // 出現過的 source_id；新文章預設勾選，使用者取消的維持取消
  };

  // ─────────────────────────────────────────────
  // 文章勾選
  // ─────────────────────────────────────────────

  /** 同一篇文章有多個版本時，只問最新收藏的版本。 */
  function latestPerArticle(snapshots) {
    const latest = new Map();
    for (const s of snapshots) {
      const current = latest.get(s.source_id);
      if (!current || String(s.captured_at) > String(current.captured_at)) latest.set(s.source_id, s);
    }
    return [...latest.values()].sort((a, b) => String(a.title).localeCompare(String(b.title), "zh-Hant"));
  }

  function shortTitle(snapshot) {
    return String(snapshot.title || snapshot.url).replace(/ - 維基百科，自由的百科全書$/, "");
  }

  function renderSources() {
    if (!state.articles.length) {
      ui.sources.replaceChildren(el("p", { className: "empty" }, "資料庫還沒有文章。先到文章頁面收藏一段文字。"));
      return;
    }

    ui.sources.replaceChildren(...state.articles.map((s) => {
      const box = el("input", { type: "checkbox", checked: state.selected.has(s.source_id) });
      box.addEventListener("change", () => {
        box.checked ? state.selected.add(s.source_id) : state.selected.delete(s.source_id);
        updateSubmit();
      });
      return el("label", { className: "ask__source", title: s.snapshot_id },
        box,
        el("span", {}, shortTitle(s)),
        el("small", {}, `${s.paragraphs.length} 段`)
      );
    }));
  }

  function updateSubmit() {
    ui.submit.disabled = state.busy || state.selected.size === 0;
  }

  function setData(snapshots, highlights) {
    state.articles = latestPerArticle(snapshots);
    state.snapshotsById = new Map(snapshots.map((s) => [s.snapshot_id, s]));
    state.highlights = highlights;

    const ids = new Set(state.articles.map((s) => s.source_id));
    for (const id of ids) {
      if (!state.known.has(id)) state.selected.add(id);
      state.known.add(id);
    }
    for (const id of [...state.selected]) if (!ids.has(id)) state.selected.delete(id);

    renderSources();
    updateSubmit();
  }

  // ─────────────────────────────────────────────
  // 提問
  // ─────────────────────────────────────────────

  function buildPayload(question) {
    return {
      question,
      top_k: TOP_K,
      snapshots: state.articles
        .filter((s) => state.selected.has(s.source_id))
        .map((s) => ({
          source_id: s.source_id,
          snapshot_id: s.snapshot_id,
          title: shortTitle(s),
          url: s.permalink || s.url || "",
          paragraphs: s.paragraphs.map((p) => ({
            paragraph_index: p.paragraph_index,
            section: p.section || "",
            text: p.text
          }))
        }))
    };
  }

  async function getBaseUrl() {
    return root.chrome?.storage?.local ? config.getBaseUrl() : config.DEFAULT_BASE_URL;
  }

  async function postAsk(payload) {
    const baseUrl = await getBaseUrl();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    let response;
    try {
      response = await fetch(`${baseUrl}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(await consent.withConsent(payload)),
        signal: controller.signal
      });
    } catch (error) {
      throw new Error(error.name === "AbortError"
        ? "等太久沒有回應，請確認 Ollama 正在執行。"
        : `連不到問答服務 ${baseUrl}，請確認 W1-01 API 已啟動，或到「API 設定」修改位址。`);
    } finally {
      clearTimeout(timer);
    }

    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error(`問答服務回應異常（HTTP ${response.status}）。API 可能是舊版，請更新 W1-01。`);
    }
    if (response.status === 403 && data.code === "NOT_AUTHORIZED") {
      const denied = consent.describeNotAuthorized(data);
      console.warn("NOT_AUTHORIZED", data.reason, data.purpose, data.error);   // 後端字串只給除錯
      throw Object.assign(new Error(denied.message), { denied });
    }
    if (!response.ok) throw new Error(data.error || `問答服務回傳 HTTP ${response.status}`);
    return data;
  }

  /** 403 NOT_AUTHORIZED：blocked 狀態。中性樣式、沒有重試鈕、焦點不動；只在需要同意時附「前往設定開啟」。 */
  function showBlocked(denied) {
    ui.status.textContent = `${denied.title}。${denied.message}`;
    ui.result.hidden = true;
    if (!denied.needsSettings) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "link-button";
    button.textContent = root.SmartHighlightI18n.t("blocked.consent.action");
    button.addEventListener("click", () => window.dispatchEvent(new CustomEvent("smart-highlight:open-settings",
      { detail: { purpose: denied.purpose, from: button } })));
    ui.status.append(" ", button);
  }

  async function ask(event) {
    event.preventDefault();
    const question = ui.question.value.trim();
    if (!question) {
      ui.status.textContent = "請先輸入問題。";
      ui.question.focus();
      return;
    }

    state.busy = true;
    updateSubmit();
    const started = Date.now();
    const tick = () => { ui.status.textContent = `正在找答案…已等 ${Math.round((Date.now() - started) / 1000)} 秒（只用 CPU 時可能要一分鐘）`; };
    tick();
    const ticker = setInterval(tick, 1000);

    try {
      const data = await postAsk(buildPayload(question));
      ui.status.textContent = "";
      renderResult(data);
    } catch (error) {
      if (error.denied) {
        showBlocked(error.denied);
      } else {
        ui.status.textContent = `✗ ${error.message}`;
      }
    } finally {
      clearInterval(ticker);
      state.busy = false;
      updateSubmit();
    }
  }

  // ─────────────────────────────────────────────
  // 答案
  // ─────────────────────────────────────────────

  function openParagraph(p) {
    const snapshot = state.snapshotsById.get(p.snapshot_id);
    if (!snapshot) {
      alert("資料庫裡找不到這個版本的快照，可能已被更新。按「重新整理」後再問一次。");
      return;
    }
    const highlights = state.highlights.filter((h) => h.snapshot_id === p.snapshot_id);
    root.SmartHighlightArticle.open(snapshot, highlights, { focusSpans: p.spans });
  }

  function focusSource(n) {
    const item = ui.result.querySelector(`[data-n="${n}"]`);
    if (!item) return;
    item.scrollIntoView({ block: "nearest", behavior: "smooth" });
    item.classList.remove("ask__hit--flash");
    void item.offsetWidth;   // 重新觸發動畫
    item.classList.add("ask__hit--flash");
  }

  /** 答案文字裡的 [n] 換成可以點的引用標籤。 */
  function renderAnswerText(answer, retrieved) {
    const valid = new Set(retrieved.map((p) => p.n));
    return answer.split(/(\[\d+\])/).map((part) => {
      const n = Number(part.match(/^\[(\d+)\]$/)?.[1]);
      if (!valid.has(n)) return part;
      const chip = el("button", { type: "button", className: "ask__cite", title: "看依據段落" }, String(n));
      chip.addEventListener("click", () => focusSource(n));
      return chip;
    });
  }

  /** 「第 21 段，字元 173–333」或跨段合併的「第 3–4 段」。 */
  function positionLabel(p) {
    const { spans } = p;
    if (spans.length > 1) return `第 ${spans[0].paragraph_index}–${spans.at(-1).paragraph_index} 段`;
    const [span] = spans;
    const paragraph = state.snapshotsById.get(p.snapshot_id)?.paragraphs[p.paragraph_index]?.text;
    const isWhole = span.char_start === 0 && span.char_end === paragraph?.length;
    return isWhole ? `第 ${p.paragraph_index} 段` : `第 ${p.paragraph_index} 段，字元 ${span.char_start}–${span.char_end}`;
  }

  function renderHit(p) {
    const read = el("button", { type: "button" }, "看原文");
    read.addEventListener("click", () => openParagraph(p));
    const where = [p.title, p.section, positionLabel(p)].filter(Boolean).join("・");

    const item = el("li", { className: `ask__hit ${p.cited ? "ask__hit--cited" : ""}` },
      el("div", { className: "ask__hit-header" },
        el("span", { className: "ask__cite" }, String(p.n)),
        el("strong", {}, where),
        p.cited ? el("span", { className: "badge badge--ok" }, "答案引用") : null,
        el("small", { title: "問題與段落的餘弦相似度" }, `相似度 ${p.score.toFixed(2)}`),
        read
      ),
      el("p", { className: "ask__hit-text" }, p.text)
    );
    item.dataset.n = String(p.n);
    return item;
  }

  function renderResult(data) {
    const seconds = (ms) => `${(ms / 1000).toFixed(1)} 秒`;

    ui.result.replaceChildren(
      el("div", { className: "ask__answer" },
        el("p", { className: "ask__question" }, `問：${data.question}`),
        data.insufficient ? el("p", { className: "badge badge--bad" }, "⚠ 選定的文章依據不足，以下回答可能不完整") : null,
        el("p", { className: "ask__answer-text" }, renderAnswerText(data.answer, data.retrieved)),
        el("p", { className: "summary ask__meta" },
          `檢索 ${data.models.embed}・${seconds(data.timings_ms.retrieve)}　回答 ${data.models.chat}・${seconds(data.timings_ms.generate)}`)
      ),
      el("h3", { className: "ask__hits-title" }, "依據段落（相似度由高到低）"),
      el("ol", { className: "ask__hits" }, data.retrieved.map(renderHit))
    );
    ui.result.hidden = false;
  }

  // ─────────────────────────────────────────────
  // 啟動
  // ─────────────────────────────────────────────

  ui.form.addEventListener("submit", ask);
  updateSubmit();

  root.SmartHighlightAsk = Object.freeze({ setData });
})(window);
