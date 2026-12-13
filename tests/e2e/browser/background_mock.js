// Smart Highlight — offline bridge for Mac/Windows Chrome.
// This is the ONLY JavaScript runtime replacement; original content.js / mascots.js / CSS are unchanged.
// No fetch(), Flask server, OpenAI request, or API key is used.
function mockAnalyze(payload) {
  const selection = String(payload?.selected_text ?? "").trim().slice(0, 120);
  const paragraph = String(payload?.context?.paragraph ?? "").trim().slice(0, 220);
  const word = selection || "這個詞";
  const context = paragraph ? `選取文字所在段落：${paragraph}` : "這個網頁沒有擷取到段落上下文。";
  return {ok: true, data: {
    selected_text: word,
    cards: {
      blue: {title:"概念解析｜離線示範", body:`你剛剛反白了「${word}」。這張卡片使用固定模板，沒有 AI 分析。`,extra:context},
      pupu: {title:"影響與案例｜離線示範", body:`可以觀察「${word}」在文章中的用法與案例。`,extra:"這是示範文字；正式版本會依文章內容生成相關案例。"},
      oji: {title:"延伸思考｜離線示範", body:`「${word}」是否在其他情境中有不同意思？`,extra:"這是示範問題，不是即時 AI 推理。"}
    }
  }};
}

// 與 background_analyze.js 相同的介面
self.SmartHighlightAnalyze = async (payload) => mockAnalyze(payload);

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type !== "SMART_HIGHLIGHT_ANALYZE") return false;
  if (self.__useRealAnalyzeClient) return false;   // 讓真的 api-client.js 回應（403 測試用）
  sendResponse(mockAnalyze(message.payload));
  return false;
});
