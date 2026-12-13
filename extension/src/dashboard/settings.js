/*
 * API 設定視窗：設定 W1-01 API 在哪台電腦，並實際送一次分析確認連得到。
 * 用本機伺服器開 Dashboard 時沒有擴充功能環境，按鈕不顯示。
 */
(function () {
  "use strict";

  if (typeof chrome === "undefined" || !chrome.storage?.local) return;

  const config = window.SmartHighlightApiConfig;
  const consent = window.SmartHighlightConsent;
  const { MESSAGES } = window.SmartHighlightContract;

  const $ = (id) => document.getElementById(id);
  const ui = {
    openButton: $("settings"),
    dialog: $("api-dialog"),
    form: $("api-form"),
    input: $("api-url"),
    submit: $("api-submit"),
    close: $("api-close"),
    status: $("api-status"),
    consentStatus: $("consent-status"),
    consentAlert: $("consent-alert")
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

  const { t } = window.SmartHighlightI18n;
  const CONSENT_SWITCHES = [
    { key: "cloud_inference", box: $("consent-inference"), state: $("consent-inference-state"), id: "inference" },
    { key: "cloud_embedding", box: $("consent-embedding"), state: $("consent-embedding-state"), id: "embedding" }
  ];

  // 文案（docs/ux §7.4）：靜態字串由文案表填入，不寫死在 HTML
  $("consent-legend").textContent = t("consent.legend");
  $("consent-desc").textContent = t("consent.desc");
  for (const { id } of CONSENT_SWITCHES) {
    $(`consent-${id}-label`).textContent = t(`consent.${id}.label`);
    $(`consent-${id}-desc`).textContent = t(`consent.${id}.desc`);
  }

  function renderSwitch({ box, state }) {
    state.textContent = t(box.checked ? "consent.on" : "consent.off");  // 不只靠顏色
  }

  async function showConsent() {
    const current = await consent.get();
    for (const sw of CONSENT_SWITCHES) {
      sw.box.checked = current[sw.key];
      renderSwitch(sw);
    }
    ui.consentStatus.textContent = "";
    ui.consentAlert.textContent = "";
  }

  for (const sw of CONSENT_SWITCHES) {
    sw.box.addEventListener("change", async () => {
      const wanted = sw.box.checked;
      ui.consentStatus.textContent = "";
      ui.consentAlert.textContent = "";
      try {
        await consent.set({ [sw.key]: wanted });
        renderSwitch(sw);
        ui.consentStatus.textContent = t("consent.saved", {
          state: t(wanted ? "consent.on" : "consent.off"),
          name: consent.purposeName(sw.key)
        });
      } catch {
        sw.box.checked = !wanted;   // 寫入失敗：退回原狀態
        renderSwitch(sw);
        ui.consentAlert.textContent = t("consent.saveFailed");
      }
    });
  }

  let opener = null;

  /** purpose 指定時，焦點直接落在對應的開關。 */
  async function openDialog(purpose = null, from = ui.openButton) {
    opener = from;
    ui.input.value = await config.getBaseUrl();
    ui.status.textContent = "";
    await showConsent();
    ui.dialog.showModal();
    CONSENT_SWITCHES.find((sw) => sw.key === purpose)?.box.focus();
  }

  // Esc、「關閉」鈕都讓焦點回到開啟設定的按鈕
  ui.dialog.addEventListener("close", () => opener?.focus?.());

  ui.openButton.hidden = false;
  ui.openButton.addEventListener("click", () => openDialog());
  // 給 Dashboard 內的「前往設定開啟」按鈕用（ask.js）；不必知道設定視窗怎麼開
  window.addEventListener("smart-highlight:open-settings", (event) => openDialog(event.detail?.purpose, event.detail?.from));
  const entry = consent.parseSettingsHash(location.hash);
  if (entry.open) openDialog(entry.purpose, ui.openButton);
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
