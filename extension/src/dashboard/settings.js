/*
 * API 設定視窗：設定 W1-01 API 在哪台電腦，並實際送一次分析確認連得到。
 * 用本機伺服器開 Dashboard 時沒有擴充功能環境，按鈕不顯示。
 */
(function () {
  "use strict";

  if (typeof chrome === "undefined" || !chrome.storage?.local) return;

  const config = window.SmartHighlightApiConfig;
  const { MESSAGES } = window.SmartHighlightContract;

  const $ = (id) => document.getElementById(id);
  const ui = {
    openButton: $("settings"),
    dialog: $("api-dialog"),
    form: $("api-form"),
    input: $("api-url"),
    submit: $("api-submit"),
    close: $("api-close"),
    status: $("api-status")
  };

  const TEST_PAYLOAD = Object.freeze({
    selected_text: "碳洩漏",
    context: { paragraph: "工廠遷往排放管制較寬鬆的地區。", before: "", after: "" },
    page: { title: "連線測試", url: "https://example.com/" }
  });

  async function saveAndTest() {
    ui.input.value = await config.setBaseUrl(ui.input.value);
    ui.status.textContent = "已儲存，正在測試連線…（AI 分析可能要等一兩分鐘）";

    const result = await chrome.runtime.sendMessage({ type: MESSAGES.ANALYZE, payload: TEST_PAYLOAD });
    if (!result?.ok) throw new Error(result?.error || "擴充功能沒有回應，請重新載入");
    ui.status.textContent = `✓ 連線成功。測試回應：${result.data.cards.blue.body}`;
  }

  ui.openButton.hidden = false;
  ui.openButton.addEventListener("click", async () => {
    ui.input.value = await config.getBaseUrl();
    ui.status.textContent = "";
    ui.dialog.showModal();
  });
  ui.close.addEventListener("click", () => ui.dialog.close());

  ui.form.addEventListener("submit", async (event) => {
    event.preventDefault();
    ui.submit.disabled = true;
    try {
      await saveAndTest();
    } catch (error) {
      ui.status.textContent = `✗ ${error.message}`;
    } finally {
      ui.submit.disabled = false;
    }
  });
})();
