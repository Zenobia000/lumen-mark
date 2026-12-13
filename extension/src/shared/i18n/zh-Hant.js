/*
 * 繁中文案表（key 與 docs/ux/m1-ui-states-and-gaps.md §7.4 一致）。
 * 目前只有雲端外送同意與 blocked 提示；其他文案之後再搬進來。
 */
(function (root) {
  "use strict";

  const messages = Object.freeze({
    "consent.legend": "雲端外送",
    "consent.desc": "你的收藏、快照和三張卡都只存在這台電腦的瀏覽器裡。下面兩個開關只管「需要雲端模型時，可以送出哪一小段文字」，而且只送當次用到的段落，不會送出你的整個收藏。兩個開關預設都是關閉，隨時可以關回去。",
    "consent.inference.label": "允許用雲端模型產生三張卡和問答的回答",
    "consent.inference.desc": "會送出：你反白的文字和它所在的那一段；提問時，送出問題和從你勾選的文章中找到的相關段落。不會送出：其他段落、其他分頁、沒勾選的收藏。",
    "consent.embedding.label": "允許把收藏的段落送到雲端建立搜尋索引",
    "consent.embedding.desc": "會送出：你收藏的那篇文章被切成的段落（用來建立索引），以及提問時的問題本身。不會送出：三張卡、你的筆記、其他文章。",
    "consent.on": "已開啟",
    "consent.off": "已關閉",
    "consent.name.cloud_inference": "雲端生成",
    "consent.name.cloud_embedding": "雲端嵌入",
    "consent.saved": "{state}{name}",
    "consent.saveFailed": "設定沒有存好，請再試一次。",
    "blocked.backend.title": "雲端服務沒有開啟",
    "blocked.backend.body": "這台電腦的本機服務目前沒有開放雲端模型，所以沒有送出任何資料。需要的話，請由管理這台電腦的人開啟後再試。",
    "blocked.consent.title": "需要你的同意",
    "blocked.consent.inference.body": "產生解釋或回答時，要把相關段落送到雲端模型。你還沒有開啟「雲端生成」，所以這次沒有送出任何資料。",
    "blocked.consent.embedding.body": "建立索引或搜尋時，要把段落送到雲端。你還沒有開啟「雲端嵌入」，所以這次沒有送出任何資料。",
    "blocked.consent.action": "前往設定開啟",
    "blocked.consent.actionNewTab": "前往設定開啟（在新分頁開啟）",
    "index.notAuthorized": "未建立索引：尚未同意雲端嵌入"
  });

  /** t("consent.saved", { state: "已開啟", name: "雲端生成" }) */
  function t(key, params) {
    const text = messages[key];
    if (text === undefined) throw new Error(`缺少文案 key：${key}`);
    return text.replace(/\{(\w+)\}/g, (_, name) => params?.[name] ?? "");
  }

  const api = Object.freeze({ messages, t });
  root.SmartHighlightI18n = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : self);
