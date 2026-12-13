/*
 * 測試用 chrome API 替身：把 content script 送出的訊息
 * 依序交給 background 註冊的 onMessage listener（和 Chrome 的行為相同）。
 */
(function () {
  "use strict";

  const listeners = [];
  const openedTabs = [];
  const store = {};   // chrome.storage.local 替身（api-config、consent 用）

  /** 依序詢問每個 listener，第一個回應的為準。 */
  function dispatch(message, callback) {
    let answered = false;
    const reply = (response) => {
      if (answered) return;
      answered = true;
      callback?.(response);
    };

    for (const listener of listeners) {
      const keepsChannelOpen = listener(message, { id: "e2e" }, reply);
      if (keepsChannelOpen === true || answered) return;
    }

    chrome.runtime.lastError = { message: "Could not establish connection. Receiving end does not exist." };
    reply(undefined);
    chrome.runtime.lastError = null;
  }

  window.chrome = {
    runtime: {
      id: "e2e-test",
      lastError: null,
      getURL: (path) => `../../../extension/${path}`,
      onMessage: { addListener: (fn) => listeners.push(fn) },
      sendMessage: (message, callback) => setTimeout(() => dispatch(message, callback), 0)
    },
    storage: { local: { get: async (key) => (key in store ? { [key]: store[key] } : {}), set: async (items) => Object.assign(store, items) } },
    action: { onClicked: { addListener() {} } },
    tabs: { create: async (options) => { openedTabs.push(options.url); } }
  };

  window.__chromeStub = { openedTabs };
})();
