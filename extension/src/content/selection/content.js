
(function () {
  "use strict";

  if (window.__smartHighlightLoaded) return;
  window.__smartHighlightLoaded = true;

  const host = document.createElement("div");
  host.id = "smart-highlight-root";
  host.style.position = "fixed";
  host.style.inset = "0";
  host.style.zIndex = "2147483647";
  host.style.pointerEvents = "none";
  host.style.visibility = "visible";

  const shadow = host.attachShadow({ mode: "open" });

  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = chrome.runtime.getURL("src/content/cards-panel/mascots.css");
  shadow.appendChild(css);

  const page = document.createElement("div");
  page.id = "page";
  page.style.visibility = "hidden";
  shadow.appendChild(page);

  const trigger = document.createElement("button");

  trigger.type = "button";
  trigger.textContent = "\u2726 Smart Highlight";

  trigger.style.cssText = `
    position: fixed;
    display: none;
    z-index: 2147483647;
    pointer-events: auto;
    border: 0;
    border-radius: 999px;
    padding: 10px 15px;
    background: #243b65;
    color: white;
    font: 14px system-ui, sans-serif;
    cursor: pointer;
    box-shadow: 0 4px 16px #0003;
  `;

  shadow.appendChild(trigger);

  document.documentElement.appendChild(host);

  const mascots = window.SmartHighlightMascots(shadow);

  function revealWhenReady() {
    /* CSS ready; mascots stay hidden */
  }

  if (css.sheet) {
    revealWhenReady();
  } else {
    css.addEventListener(
      "load",
      revealWhenReady,
      { once: true }
    );
  }

  let snapshot = null;
  let requestSerial = 0;

  // ==========================================
  // W1-02: Current knowledge group
  // ==========================================

  let currentKnowledge = null;

  function buildKnowledge(payload, data) {

    return {
      selected_text: payload.selected_text,

      context: {
        paragraph: payload.context.paragraph,
        before: payload.context.before,
        after: payload.context.after
      },

      page: {
        title: payload.page.title,
        url: payload.page.url
      },

      cards: {
        blue: { ...data.cards.blue },
        pupu: { ...data.cards.pupu },
        oji: { ...data.cards.oji }
      },

      sources: Array.isArray(data.sources)
        ? structuredClone(data.sources)
        : []
    };

  }

  function hasValidCards(data) {

    if (!data || !data.cards) return false;

    return ["blue", "pupu", "oji"].every(key => {

      const card = data.cards[key];

      return card &&
        typeof card.title === "string" &&
        typeof card.body === "string" &&
        typeof card.extra === "string";

    });

  }

  // ==========================================
  // W1-02: Collection integration interface
  // ==========================================

  async function saveCurrentKnowledge() {

    if (!currentKnowledge) {

      return {
        ok: false,
        error: "目前沒有可收藏的分析結果。"
      };

    }

    const knowledge = structuredClone(currentKnowledge);

    // W1-02: Temporary collection payload debugging.
    // Remove before final delivery.


    // TODO W1-03:
    // Replace this temporary handler with the
    // agreed IndexedDB collection interface.
    //
    // The knowledge object contains the complete
    // analysis data required for integration.
    //
    // Do not report success before storage
    // has actually completed.

    return {
      ok: false,
      error: "收藏服務尚未接通。"
    };

  }

  mascots.setSaveHandler(saveCurrentKnowledge);

  // ==========================================
  // Article context extraction
  // ==========================================

  function getContext(selection) {

    const node = selection.anchorNode;

    const element = node?.nodeType === Node.ELEMENT_NODE
      ? node
      : node?.parentElement;

    const paragraph = element?.closest(
      "p, li, blockquote"
    );

    if (!paragraph) {

      return {
        paragraph: "",
        before: "",
        after: ""
      };

    }

    const article = paragraph.closest(
      "article, main, [role='main'], #mw-content-text"
    );

    if (!article) {

      return {
        paragraph: paragraph.innerText
          .trim()
          .slice(0, 1500),

        before: "",
        after: ""
      };

    }

    const blocks = Array.from(
      article.querySelectorAll("p, li, blockquote")
    ).filter(item => item.innerText.trim());

    const index = blocks.indexOf(paragraph);

    return {

      paragraph: paragraph.innerText
        .trim()
        .slice(0, 1500),

      before: index > 0
        ? blocks[index - 1].innerText
            .trim()
            .slice(0, 1000)
        : "",

      after: index >= 0 && index < blocks.length - 1
        ? blocks[index + 1].innerText
            .trim()
            .slice(0, 1000)
        : ""

    };

  }

  // ==========================================
  // Capture selected text
  // ==========================================

  document.addEventListener("mouseup", function () {

    const selection = window.getSelection();

    if (
      !selection ||
      selection.isCollapsed ||
      !selection.rangeCount
    ) return;

    const text = selection.toString().trim();

    if (!text) return;

    const rect = selection
      .getRangeAt(0)
      .getBoundingClientRect();

    snapshot = {

      rect: {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height
      },

      payload: {

        selected_text: text,

        context: getContext(selection),

        page: {
          title: document.title,
          url: location.href
        }

      }

    };

    trigger.style.left = Math.max(
      8,
      Math.min(rect.right + 8, innerWidth - 175)
    ) + "px";

    trigger.style.top = Math.max(
      8,
      Math.min(rect.bottom + 8, innerHeight - 50)
    ) + "px";

    trigger.style.display = "block";

  });

  // ==========================================
  // Send analysis request
  // ==========================================

  trigger.addEventListener("click", function () {

    if (!snapshot) return;

    const current = snapshot;
    const serial = ++requestSerial;

    // Never reuse the previous analysis result.
    currentKnowledge = null;

    trigger.style.display = "none";
    page.style.visibility = "visible";

    mascots.show(current.rect);

    chrome.runtime.sendMessage({

      type: "SMART_HIGHLIGHT_ANALYZE",
      payload: current.payload

    }, function (result) {

      const runtimeError = chrome.runtime.lastError;

      // Ignore outdated analysis responses.
      if (serial !== requestSerial) return;

      if (runtimeError) {

        currentKnowledge = null;

        mascots.error(
          "本機服務無法連線，請確認擴充功能與 API 狀態。"
        );

        return;

      }

      if (result && !result.ok && result.state === "blocked") {

        currentKnowledge = null;

        mascots.blocked({
          title: result.title,
          message: result.message,
          // 網頁裡不能放 chrome-extension:// 連結（會被 Chrome 擋）；改成按鈕，請 background 開分頁
          link: result.needsSettings
            ? {
                text: "前往設定開啟（在新分頁開啟）",
                onClick: function () {
                  chrome.runtime.sendMessage({
                    type: window.SmartHighlightContract.MESSAGES.OPEN_DASHBOARD,
                    hash: result.settingsHash
                  });
                }
              }
            : null
        });

        return;

      }

      if (!result || !result.ok) {

        currentKnowledge = null;

        mascots.error(
          result?.error || "分析服務回應異常。"
        );

        return;

      }

      if (!hasValidCards(result.data)) {

        currentKnowledge = null;

        mascots.error("API 回傳的三卡資料不完整。");

        return;

      }

      // W1-02:
      // Combine the original request with
      // the current successful API response.

      currentKnowledge = buildKnowledge(
        current.payload,
        result.data
      );

      // Existing mascot rendering.
      mascots.update(result.data);

    });

  });

  // ==========================================
  // Dismiss trigger
  // ==========================================

  document.addEventListener(
    "mousedown",
    function (event) {

      if (!host.contains(event.target)) {

        trigger.style.display = "none";

      }

    }
  );

  // ==========================================
  // Escape: cancel current analysis session
  // ==========================================

  document.addEventListener(
    "keydown",
    function (event) {

      if (event.key === "Escape") {

        ++requestSerial;

        currentKnowledge = null;

        trigger.style.display = "none";

        mascots.hide();

      }

    }
  );

})();
