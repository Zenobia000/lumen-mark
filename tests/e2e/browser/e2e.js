/*
 * W1-03 串接測試流程
 *   W1-02（MVP content.js 三卡）＋ W1-03（收藏、去重、回讀）＋ W1-07（段落編號）
 */
(async function () {
  "use strict";

  const FIXTURE_URL = "../../fixtures/baguo_94637400.html";
  const TARGET_TEXT = "中國賠銀四億五千萬兩";
  const RAG_EXPECTED = { paragraph_index: 19, char_start: 74, char_end: 84 }; // 契約範例

  const CONTENT_SCRIPTS = [          // 與 manifest.json 的順序相同（contract.js 已載入）
    "../../../extension/src/content/cards-panel/mascots.js",
    "../../../extension/src/content/selection/content.js",
    "../../../extension/src/content/save/collect.js"
  ];

  const storage = window.SmartHighlightStorage;
  const contract = window.SmartHighlightContract;
  const results = document.getElementById("results");
  let failures = 0;

  // ─────────────────────────────────────────────
  // 測試工具
  // ─────────────────────────────────────────────

  function check(name, passed, detail = "") {
    if (!passed) failures++;
    const item = document.createElement("li");
    item.className = passed ? "pass" : "fail";
    item.textContent = `${passed ? "PASS" : "FAIL"}  ${name}${detail ? `  —  ${detail}` : ""}`;
    results.append(item);
    console.log(item.textContent);
  }

  async function waitFor(getValue, timeoutMs = 3000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const value = getValue();
      if (value) return value;
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    return null;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = Object.assign(document.createElement("script"), { src, onload: resolve, onerror: reject });
      document.body.append(script);
    });
  }

  function deleteDatabase() {
    return new Promise((resolve) => {
      const request = indexedDB.deleteDatabase(storage.DB_NAME);
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
  }

  /** 把維基快照的正文與「固定連結」放進本頁。 */
  async function mountFixture() {
    const html = await (await fetch(FIXTURE_URL)).text();
    const wiki = new DOMParser().parseFromString(html, "text/html");
    const article = document.getElementById("article");

    article.append(
      wiki.getElementById("t-permalink") || "",
      wiki.getElementById("mw-content-text")
    );
    document.title = wiki.title;
  }

  /** 在正文中找到指定文字，回傳 Range。 */
  function findTextRange(text) {
    const walker = document.createTreeWalker(document.getElementById("article"), NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const at = node.data.indexOf(text);
      if (at >= 0) {
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + text.length);
        return range;
      }
    }
    return null;
  }

  /** 模擬使用者反白：設定選取範圍並觸發 mouseup。 */
  function userSelects(range) {
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  }

  const shadow = () => document.getElementById("smart-highlight-root")?.shadowRoot;
  const findTrigger = () => [...(shadow()?.querySelectorAll("button") || [])]
    .find((b) => b.textContent.includes("Smart Highlight"));
  const findOwnSave = () => shadow()?.querySelector('[data-role="w103-save"]');
  const findCardSave = () => shadow()?.querySelector(".sv:not(:disabled)");
  const cardSaveTexts = () => [...shadow().querySelectorAll(".sv")].map((button) => button.textContent);

  /** 反白 → 按「✦ Smart Highlight」→ 等三卡分析完成（收藏按鈕可以按）。 */
  function selectAndAnalyze(text) {
    userSelects(findTextRange(text));
    findTrigger().click();
    return waitFor(findCardSave);
  }
  const toastElement = () => shadow()?.querySelector('[data-role="w103-toast"]');
  const isVisible = (element) => Boolean(element) && element.style.display === "block";

  /** 清掉上一個提示，避免誤判。 */
  function hideToast() {
    const toast = toastElement();
    if (toast) toast.style.display = "none";
  }

  /** 等提示出現且包含指定文字。 */
  function waitToast(text) {
    return waitFor(() => isVisible(toastElement()) && toastElement().textContent.includes(text));
  }

  /** 按下某個收藏入口，等提示出現。 */
  async function clickAndWaitToast(button, expectedToast) {
    hideToast();
    button.click();
    return waitToast(expectedToast);
  }

  /** 反白 → 按「☆ 收藏」→ 等提示出現。 */
  function selectAndSave(text, expectedToast) {
    userSelects(findTextRange(text));
    return clickAndWaitToast(findOwnSave(), expectedToast);
  }

  // ─────────────────────────────────────────────
  // 測試流程
  // ─────────────────────────────────────────────

  await deleteDatabase();
  await mountFixture();
  for (const src of CONTENT_SCRIPTS) await loadScript(src);

  // 1. 擷取：段落位置與 RAG 對齊
  const range = findTextRange(TARGET_TEXT);
  check("在維基正文找到測試文字", Boolean(range));

  const capture = window.SmartHighlightCollect.buildCapture(range);
  const loc = capture.locator;
  check("擷取到維基修訂號 oldid", capture.page.oldid === "94637400", `oldid=${capture.page.oldid}`);
  check("段內位置與契約範例一致（74–84）",
    loc.char_start === RAG_EXPECTED.char_start && loc.char_end === RAG_EXPECTED.char_end,
    `${loc.char_start}–${loc.char_end}`);
  check("段落編號與 W1-07 RAG 一致（第 19 段）",
    loc.paragraph_index === RAG_EXPECTED.paragraph_index,
    `擴充功能算出第 ${loc.paragraph_index} 段，共 ${capture.paragraphs.length} 段`);

  // 2. 反白後 W1-02 按鈕與 W1-03 備用按鈕都出現
  userSelects(findTextRange(TARGET_TEXT));
  check("W1-02 「✦ Smart Highlight」按鈕出現", isVisible(findTrigger()));
  check("W1-03 「☆ 收藏」備用按鈕出現", isVisible(findOwnSave()));

  // 3. W1-02 三卡仍正常（兩邊的 onMessage listener 不互相干擾）
  findTrigger().click();
  const cardsShown = await waitFor(() => shadow()?.textContent.includes("離線示範"));
  check("W1-02 三卡固定回應正常顯示", Boolean(cardsShown));

  // 4. 收藏入口 A：卡片上原有的「收藏」按鈕
  check("卡片「收藏」按鈕寫入 IndexedDB，顯示「已收藏」",
    Boolean(await clickAndWaitToast(findCardSave(), "已收藏")));
  check("W1-02 三張卡的按鈕都變成「已收藏」",
    Boolean(await waitFor(() => cardSaveTexts().every((text) => text === "已收藏"))), cardSaveTexts().join("／"));

  // 5. 去重：同位置再收藏（備用按鈕、重新分析後的卡片按鈕）
  check("同位置用備用按鈕再收藏，顯示「已經收藏過」",
    Boolean(await selectAndSave(TARGET_TEXT, "已經收藏過")));
  await selectAndAnalyze(TARGET_TEXT);
  userSelects(findTextRange("北京使館區"));   // 分析完又反白別處
  check("分析完又反白別處，卡片仍收藏卡片上那一段（顯示「已經收藏過」）",
    Boolean(await clickAndWaitToast(findCardSave(), "已經收藏過")));

  let highlights = await storage.listHighlights();
  check("同位置收藏三次，資料庫只有一筆", highlights.length === 1, `目前 ${highlights.length} 筆`);

  // 6. 連點兩下（兩個請求同時送出）也只留一筆
  const [a, b] = await Promise.all([
    window.SmartHighlightCollect.save(findTextRange(TARGET_TEXT)),
    window.SmartHighlightCollect.save(findTextRange(TARGET_TEXT))
  ]);
  highlights = await storage.listHighlights();
  check("同時送出兩次收藏，仍只有一筆",
    highlights.length === 1 && a.status === "duplicate" && b.status === "duplicate",
    `${a.status} / ${b.status}`);

  // 7. 不同位置可以各自收藏，且共用同一份快照（沒開過三卡：先存，卡片稍後補）
  check("「☆ 收藏」沒開過三卡時先存，不等分析", Boolean(await selectAndSave("北京使館區", "稍後補上")));
  highlights = await storage.listHighlights();
  const snapshots = await storage.listSnapshots();
  check("不同位置新增第二筆，共用同一份快照",
    highlights.length === 2 && snapshots.length === 1,
    `收藏 ${highlights.length} 筆、快照 ${snapshots.length} 份`);

  // 8. 錯誤處理：反白不在段落內（標題）
  const heading = document.querySelector("#mw-content-text h2");
  const headingRange = document.createRange();
  headingRange.selectNodeContents(heading);
  const headingResult = await window.SmartHighlightCollect.save(headingRange);
  check("反白標題時回傳可辨識的錯誤", headingResult.ok === false && headingResult.code === "NOT_IN_PARAGRAPH",
    headingResult.code);

  // 9. 回讀：關閉資料庫再重新開啟（模擬重啟），資料仍在且核對通過
  await storage.close();
  const reopened = await storage.listHighlights();
  const target = reopened.find((h) => h.selected_text === TARGET_TEXT);
  const snapshot = target && await storage.getSnapshot(target.snapshot_id);
  check("重新開啟資料庫後仍找得到收藏", reopened.length === 2);
  check("回讀資料通過契約核對規則", Boolean(target) && contract.verifyHighlight(snapshot, target).ok);
  check("回讀資料保留語境與來源",
    Boolean(target?.context_before && target?.context_after && target?.url && target?.title),
    target ? `${target.title}｜${target.section}` : "");

  // 9-1. 完整正文存進本地資料庫：標題、清單等都在，RAG 段落與 paragraphs 一致
  const blockTypes = new Set((snapshot?.blocks || []).map((b) => b.type));
  const ragBlocks = (snapshot?.blocks || []).filter((b) => Number.isInteger(b.paragraph_index));
  check("快照存下完整正文（含標題、清單）",
    blockTypes.has("heading") && blockTypes.has("list_item") && snapshot.blocks.length > snapshot.paragraphs.length,
    `${snapshot?.blocks?.length} 個區塊（段落 ${snapshot?.paragraphs.length}）、${snapshot?.full_text?.length} 字、類型：${[...blockTypes].join("／")}`);
  check("正文裡的 RAG 段落與 paragraphs 一一對應、文字相同",
    ragBlocks.length === snapshot.paragraphs.length
      && ragBlocks.every((b) => snapshot.paragraphs[b.paragraph_index].text === b.text)
      && snapshot.full_text.includes(snapshot.paragraphs[RAG_EXPECTED.paragraph_index].text));

  // 10. 知識組：卡片按鈕存的是卡片上顯示的三卡；備用按鈕自己取得三卡
  const knowledgeList = await storage.listKnowledge();
  const targetKnowledge = target && await storage.getKnowledge(target.knowledge_id);
  const otherHighlight = reopened.find((h) => h.selected_text === "北京使館區");
  const otherKnowledge = otherHighlight && await storage.getKnowledge(otherHighlight.knowledge_id);
  check("每個詞各存一組知識組，同篇文章不重複",
    knowledgeList.length === 2 && reopened.every((h) => h.knowledge_id),
    `知識組 ${knowledgeList.length} 組`);
  check("卡片「收藏」存下卡片上顯示的三張小卡",
    targetKnowledge?.analysis_source === "mvp_cards"
      && contract.CARD_KEYS.every((key) => targetKnowledge.cards?.[key]?.title),
    targetKnowledge?.cards?.blue?.title || "");
  check("「☆ 收藏」存好後，背景補上三張小卡",
    otherKnowledge?.analysis_source === "analyze_on_save" && Boolean(otherKnowledge.cards),
    otherKnowledge?.analysis_source || "");

  // 11. 不同文章有相同的知識組 → 連到已存在的知識組，並反向索引到兩篇文章
  const otherArticle = {
    capture_method: "dom_selection",
    page: { url: "https://example.com/xinchou-treaty", title: "辛丑條約（另一篇文章）", oldid: "" },
    paragraphs: [{ text: `條約內容：${TARGET_TEXT}，分三十九年付清。`, section: "內容" }],
    locator: { paragraph_index: 0, char_start: 5, char_end: 5 + TARGET_TEXT.length },
    selected_text: TARGET_TEXT,
    analysis: { source: "mvp_cards", cards: { blue: { title: "另一篇的卡", body: "不應覆蓋", extra: "" },
      pupu: { title: "x", body: "x", extra: "" }, oji: { title: "x", body: "x", extra: "" } } }
  };
  const crossResult = await new Promise((resolve) =>
    chrome.runtime.sendMessage({ type: contract.MESSAGES.SAVE, payload: otherArticle }, resolve));
  check("另一篇文章收藏同一個詞 → 連到已存在的知識組",
    crossResult?.ok && crossResult.status === "created" && crossResult.knowledge_status === "linked"
      && crossResult.knowledge.knowledge_id === target.knowledge_id,
    `${crossResult?.knowledge_status}，共 ${crossResult?.article_count} 篇`);
  check("知識組沒有重複保存，也沒被另一篇的卡片覆蓋",
    (await storage.listKnowledge()).length === 2
      && (await storage.getKnowledge(target.knowledge_id)).cards.blue.title === targetKnowledge.cards.blue.title);

  const linked = await storage.listHighlightsBy("knowledge_id", target.knowledge_id);
  check("反向索引：這組知識連到兩篇文章", new Set(linked.map((h) => h.source_id)).size === 2,
    linked.map((h) => h.title).join("、"));

  // 12. 刪除：還有其他文章在用的知識組保留；沒人用了才刪
  await storage.deleteHighlight(crossResult.highlight.highlight_id);
  check("刪除其中一篇的收藏，知識組仍保留", Boolean(await storage.getKnowledge(target.knowledge_id)));
  await storage.deleteHighlight(otherHighlight.highlight_id);
  check("知識組沒有任何收藏後一併刪除", !(await storage.getKnowledge(otherHighlight.knowledge_id)));

  // 13. 把「北京使館區」收藏回來，測試跑完後 Dashboard 留有完整示範資料
  check("刪除後可以重新收藏「北京使館區」",
    Boolean(await selectAndSave("北京使館區", "已收藏"))
      && (await storage.listKnowledge()).length === 2);

  // 13b. 403 NOT_AUTHORIZED：用真的 background/api-client.js，只替身 fetch 回 403（S3）
  await loadScript("../../../extension/src/background/api-client.js");
  window.__useRealAnalyzeClient = true;
  const realFetch = window.fetch;
  const requests = [];
  const denial = (body) => {
    window.fetch = async (url, options) => {
      requests.push(JSON.parse(options.body));
      return new Response(JSON.stringify({ status: "error", code: "NOT_AUTHORIZED", retryable: false, error: "後端字串", ...body }),
        { status: 403, headers: { "Content-Type": "application/json" } });
    };
  };
  const panelTexts = () => [...shadow().querySelectorAll(".panel h2")].map((h) => h.textContent);
  const settingsButtons = () => [...shadow().querySelectorAll(".card .row .blocked-action")];
  const pageLinks = () => [...shadow().querySelectorAll("a")].filter((a) => !a.hidden && a.getAttribute("href"));
  const liveRegions = () => [...shadow().querySelectorAll('[role="status"]')].filter((el) => !el.dataset.role);
  const clickableSave = () => [...shadow().querySelectorAll(".sv")].every((b) => !b.disabled);

  for (const scenario of [
    { name: "CONSENT_REQUIRED／cloud_inference", body: { reason: "CONSENT_REQUIRED", purpose: "cloud_inference" },
      title: "需要你的同意", text: "雲端生成", link: "#settings-consent-cloud_inference" },
    { name: "CONSENT_REQUIRED／cloud_embedding", body: { reason: "CONSENT_REQUIRED", purpose: "cloud_embedding" },
      title: "需要你的同意", text: "雲端嵌入", link: "#settings-consent-cloud_embedding" },
    { name: "BACKEND_CLOUD_DISABLED", body: { reason: "BACKEND_CLOUD_DISABLED" },
      title: "雲端服務沒有開啟", text: "沒有開放雲端模型", link: null }
  ]) {
    denial(scenario.body);
    requests.length = 0;
    userSelects(findTextRange("中國賠銀四億五千萬兩"));
    findTrigger().click();
    const shown = await waitFor(() => panelTexts().includes(scenario.title) && panelTexts().length === 3);
    const body = shadow().querySelector(".panel p").textContent;
    const buttons = settingsButtons();
    const live = liveRegions().map((el) => el.textContent).filter(Boolean);
    const faces = [...shadow().querySelectorAll("[data-expression]")].map((el) => el.dataset.expression);

    check(`403 ${scenario.name}：三張卡都換成 blocked 提示`, Boolean(shown) && body.includes(scenario.text), body.slice(0, 40));
    check(`403 ${scenario.name}：不顯示後端字串、沒有「分析失敗」`, !shadow().textContent.includes("後端字串")
      && !panelTexts().includes("分析失敗"));
    check(`403 ${scenario.name}：請求有帶 consent（預設全 false）`,
      JSON.stringify(requests[0]?.consent) === JSON.stringify({ cloud_inference: false, cloud_embedding: false }),
      JSON.stringify(requests[0]?.consent));
    check(`403 ${scenario.name}：${scenario.link ? "「前往設定開啟」是按鈕（不是 chrome-extension:// 連結）" : "沒有設定按鈕"}`,
      scenario.link
        ? buttons.length === 3 && buttons.every((b) => b.tagName === "BUTTON" && b.textContent === "前往設定開啟（在新分頁開啟）")
        : buttons.length === 0,
      `${buttons.length} 個按鈕`);
    check(`403 ${scenario.name}：面板裡沒有指向 chrome-extension:// 的 <a href>（網頁會被 Chrome 擋）`,
      pageLinks().every((a) => !/^chrome-extension:|extension\//.test(a.getAttribute("href"))),
      pageLinks().map((a) => a.getAttribute("href")).join(",") || "無 <a href>");
    if (scenario.link) {
      const tabsBefore = window.__chromeStub.openedTabs.length;
      buttons[0].click();
      const opened = await waitFor(() => window.__chromeStub.openedTabs.length > tabsBefore);
      const url = window.__chromeStub.openedTabs[tabsBefore] || "";
      check(`403 ${scenario.name}：按下按鈕 → background 開 dashboard 分頁並帶對應開關的 hash`,
        Boolean(opened) && url.includes("src/dashboard/index.html") && url.endsWith(scenario.link), url);
    }
    check(`403 ${scenario.name}：沒有重試鈕`, ![...shadow().querySelectorAll("button")].some((b) => /重試|再試/.test(b.textContent)));
    check(`403 ${scenario.name}：收藏鈕可按`, clickableSave());
    check(`403 ${scenario.name}：role=status 只有一個且只播報這一則`, live.length === 1 && live[0].startsWith(scenario.title),
      `${live.length} 個`);
    check(`403 ${scenario.name}：吉祥物表情維持 idle`, faces.length > 0 && faces.every((f) => f === "idle"), faces.join("/"));
  }

  // 展開一張卡後表情仍是 idle，且按卡片上的「收藏」真的存得進去（沒有三卡也能收藏，B-2）
  // 還沒收藏過的一段文字：blocked 的三卡也要能收藏，而且真的新增一筆
  denial({ reason: "CONSENT_REQUIRED", purpose: "cloud_inference" });
  userSelects(findTextRange("師趙三多首次提出「扶清滅洋」"));
  findTrigger().click();
  await waitFor(() => panelTexts().includes("需要你的同意") && clickableSave());
  const mascot = () => shadow().querySelector('[aria-label="影響與案例"]');
  await waitFor(() => mascot()?.dataset.s === "cloud");
  mascot().click();
  const cardOpened = await waitFor(() => mascot()?.dataset.s === "card");
  await new Promise((resolve) => setTimeout(resolve, 900));   // 卡片展開動畫的表情計時器都跑完
  const openedFaces = [...shadow().querySelectorAll("[data-expression]")].map((el) => el.dataset.expression);
  check("403 blocked：展開卡片後表情仍維持 idle", Boolean(cardOpened) && openedFaces.length > 0 && openedFaces.every((f) => f === "idle"), openedFaces.join("/"));
  const beforeCount = (await storage.listHighlights()).length;
  hideToast();
  shadow().querySelector(".sv:not(:disabled)").click();
  const savedToast = await waitToast("已收藏");
  check("403 blocked：按卡片上的「收藏」存下反白，資料庫新增一筆（沒有三卡）",
    Boolean(savedToast) && (await storage.listHighlights()).length === beforeCount + 1,
    `${beforeCount} → ${(await storage.listHighlights()).length}｜toast=${toastElement()?.textContent}`);

  window.fetch = realFetch;
  window.__useRealAnalyzeClient = false;

  // 14. Dashboard 入口
  toastElement()?.querySelector("a")?.click();
  const opened = await waitFor(() => window.__chromeStub.openedTabs.length > 0);
  check("提示中的「開啟 Dashboard」送出開啟分頁", Boolean(opened), window.__chromeStub.openedTabs[0] || "");

  // 結果
  const status = document.getElementById("status");
  status.textContent = failures ? `${failures} 項失敗` : "全部通過";
  status.className = failures ? "fail" : "pass";
  window.__e2eResult = { failures, sample: target };
})().catch((error) => {
  document.getElementById("status").textContent = `測試中斷：${error.message}`;
  window.__e2eResult = { failures: -1, error: String(error.stack || error) };
});
