"""測試替身：固定三卡，不呼叫任何模型（SMART_HIGHLIGHT_CARD_MODE=mock，預設）。"""

from smart_highlight.infrastructure.web.schemas import AnalyzeRequest, CardCollection, KnowledgeCard


def generate_mock_cards(payload: AnalyzeRequest) -> CardCollection:
    selected_text = payload.selected_text
    paragraph = payload.context.paragraph.strip()

    context_message = (
        f"文章語境：{paragraph}"
        if paragraph
        else "目前沒有提供文章語境。"
    )

    return CardCollection(
        blue=KnowledgeCard(
            title="概念解析",
            body=f"你選取的詞彙是：{selected_text}",
            extra=context_message,
        ),
        pupu=KnowledgeCard(
            title="影響與案例",
            body=f"探索「{selected_text}」的實際影響。",
            extra="未來由 AI 提供相關案例。",
        ),
        oji=KnowledgeCard(
            title="延伸思考",
            body=f"「{selected_text}」還有哪些值得思考的問題？",
            extra="未來由 AI 提供延伸方向。",
        ),
    )
