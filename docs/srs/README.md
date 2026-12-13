# SRS 索引

每個功能模組一份 SRS，格式依模板 [18](../../VibeCoding_Workflow_Templates/18_ai_module_srs_template.md)。SRS 的用途是**追蹤與推進切片**：每條需求屬於一個切片，切片有週次、DoD 與狀態。

| 模組 | SRS | 里程碑 | 切片進度 |
| --- | --- | --- | --- |
| A 反白三卡 | [SRS-A](SRS-A_highlight_cards.md) | M1（MVP） | 0／8 |
| B 收藏回讀 | [SRS-B](SRS-B_save_and_reread.md) | M1（MVP） | 0／10 |
| C 限定來源問答與引用 | [SRS-C](SRS-C_scoped_qa_citation.md) | M1（MVP） | 0／6 |
| S 共用能力 S1–S4 | [SRS-S](SRS-S_cross_cutting.md) | 各階段（MVP 底線） | 0／9 |
| D 介面與工作區 | [SRS-D](SRS-D_workspace_ui.md) | M2 | 0／4 |
| E 帳號與資料 | [SRS-E](SRS-E_account_and_data.md) | M2／條件式 | 0／6 |
| F 分類與偏好 | [SRS-F](SRS-F_classification_preferences.md) | M2 | 0／5 |
| G 長文理解 | [SRS-G](SRS-G_long_article.md) | M2 | 0／4 |
| H 圖像理解 | [SRS-H](SRS-H_image_interpretation.md) | M3 | 0／5 |
| I GraphRAG | [SRS-I](SRS-I_graphrag.md) | M3 | 0／5 |
| J 1→100 擴充 | [SRS-J](SRS-J_expansion.md) | M4／條件式 | 0／7 |

- **[mvp/](mvp/README.md)**：4 週 MVP 的跨模組排程、端到端驗收腳本與待確認事項。
- **[full/](full/)**：各模組完整版細節（ODD、狀態圖、測試矩陣、TBD 全表）。精簡版各節有連結指過去。未經一致性審查。

推進時：切片完成 → 改該 SRS §1.5 的狀態、§3.4 對應 FR 的狀態、§0 的切片進度，以及本表的進度欄。
