@M2
Feature: 介面與工作區
  # 對應 PRD: Epic D — US-D1 三卡 UI／UX、US-D2 Dashboard 收藏庫、US-D3 研究工作區

  @happy-path @US-D1
  Scenario: 三卡顯示載入、部分結果與已收藏狀態
    Given 讀者反白一段文字並要求解釋
    When 三卡正在產生、部分完成，以及讀者收藏後
    Then 讀者依序看得出「載入中」「部分結果」「已收藏」的狀態

  @a11y @US-D1
  Scenario: 只用鍵盤完成開啟、閱讀、收藏與關閉
    Given 讀者只使用鍵盤
    When 讀者開啟三卡、逐張閱讀、收藏並關閉
    Then 每一步都能完成，且目前焦點位置始終可見
    And 輔助技術能讀出每個可操作項目的名稱
    And 關閉後讀者回到原本的閱讀位置

  @happy-path @US-D2
  Scenario Outline: 在收藏庫找到收藏
    Given 收藏庫中有多筆收藏
    When 讀者以「<方式>」尋找
    Then 讀者找到符合條件的收藏，並可開啟其保存內容

    Examples:
      | 方式     |
      | 關鍵字搜尋 |
      | 標籤篩選   |

  @edge-case @US-D2
  Scenario: 找不到符合的收藏
    When 讀者以收藏庫中不存在的關鍵字搜尋
    Then 讀者看到沒有符合結果的說明

  @happy-path @US-D2
  Scenario: 管理收藏：改標籤與刪除
    Given 收藏庫中有一筆收藏
    When 讀者修改它的標籤
    Then 以新標籤篩選時能找到它
    When 讀者刪除這筆收藏
    Then 收藏庫與後續選材中都不再出現它

  @happy-path @US-D3
  Scenario: 在研究工作區從兩篇收藏完成提問與回查
    Given 讀者在研究工作區看到自己的收藏
    When 讀者勾選兩篇收藏並提問
    Then 讀者在同一畫面看到回答與引文預覽
    And 讀者可以由引文回到保存版本的段落並複製出處
