/* Dashboard 與原文視窗共用的畫面小工具。 */
(function (root) {
  "use strict";

  /** el("p", { className: "x" }, "文字", childNode)；陣列會攤平，null / undefined / false 會略過。 */
  function el(tag, props = {}, ...children) {
    const element = Object.assign(document.createElement(tag), props);
    element.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
    return element;
  }

  function formatTime(iso) {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? String(iso) : date.toLocaleString("zh-TW", { hour12: false });
  }

  root.DashboardDom = Object.freeze({ el, formatTime });
})(window);
