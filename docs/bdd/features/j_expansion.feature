Feature: 1 → 100 擴充
  # 對應 PRD: Epic J — US-J1 MCP 唯讀介面（條件式）、US-J2 閱讀推薦（條件式）、US-J3 個人化創作輸出（M4）
  # 啟動前另依來源第 6.6 節確認資料來源、權限與依賴；以下僅列驗收骨架

  @M4 @happy-path @US-J3
  Scenario: 成稿回存後可與收藏一併選材與引用
    Given 作者以「碳洩漏」案例從收藏與自己的觀點產出草稿
    And 草稿中待查證的主張已被標示
    When 作者審稿後存回知識庫，並在下次登入時一併勾選成稿與收藏提問
    Then 作者重開後能找回成稿及其引文
    And 回答可同時引用成稿與收藏
    And 關聯圖的連線可跳回正確成稿版本的段落

  @M4 @security @US-J3 @BLK-3
  Scenario Outline: 公開前、更新與下架後的可見範圍
    Given 作者的一篇成稿處於「<狀態>」
    When 一位未登入的讀者嘗試閱讀
    Then 讀者「<結果>」
    And 私人收藏與草稿始終不可被讀到

    Examples:
      | 狀態           | 結果                 |
      | 尚未確認公開     | 讀不到任何內容         |
      | 已公開          | 讀到已發布版本         |
      | 已公開後更新     | 讀到更新後的已發布版本  |
      | 已下架          | 讀不到該文章           |

  @conditional @happy-path @US-J2
  Scenario: 依主題得到可回溯的閱讀推薦
    Given 讀者未授權使用私人選材
    When 讀者依當次主題要求推薦
    Then 讀者得到公開文章推薦與推薦理由
    And 每項推薦都能回到其來源

  @conditional @security @US-J2 @BLK-2
  Scenario: 私人查詢不留在推薦服務
    Given 讀者授權以私人選材取得推薦
    When 讀者取得推薦
    Then 推薦資料庫與快取中沒有該讀者的私人查詢向量

  @conditional @edge-case @US-J2
  Scenario: 公開文章異動時更新候選
    When 一篇公開文章被新增、改版或移除
    Then 後續推薦反映該異動（候選維護方式待確認，Q-006）

  @conditional @security @US-J1 @BLK-1
  Scenario Outline: MCP 唯讀存取只限核准項目
    Given 讀者授權一個外部 AI 工具唯讀存取指定收藏
    When 該工具以「<請求>」讀取
    Then 請求「<結果>」

    Examples:
      | 請求               | 結果   |
      | 核准範圍內的收藏      | 被允許 |
      | 核准範圍外的收藏      | 被拒絕 |
      | 其他帳號的收藏        | 被拒絕 |
      | 已到期的授權          | 被拒絕 |
      | 已撤回的授權          | 被拒絕 |
    # 資料取得路徑（匯出或同步）待確認（Q-008）
