Feature: 帳號與資料
  # 對應 PRD: Epic E — US-E1 登入與個人資料（M2）、US-E2 公共池與分享同意（條件式）
  # 登入方式與既有收藏歸屬待確認（Q-004）；以下情境不假設特定登入服務

  @M2 @happy-path @US-E1
  Scenario: 登入、工作階段恢復與登出
    Given 讀者已登入自己的帳號
    When 讀者的工作階段到期後重新驗證
    Then 讀者恢復存取自己的收藏與偏好
    When 讀者登出
    Then 畫面上不再顯示該帳號的任何私人資料

  @M2 @security @US-E1 @BLK-1
  Scenario Outline: 同一瀏覽器切換帳號後只看到自己的資料
    Given 帳號甲與帳號乙在同一瀏覽器各有自己的收藏
    And 目前登入的是帳號甲
    When 改以帳號乙登入並使用「<範圍>」
    Then 結果只包含帳號乙有權存取的資料
    And 看不到帳號甲的任何收藏、偏好或衍生結果

    Examples:
      | 範圍       |
      | 收藏庫畫面   |
      | 本機搜尋     |
      | 選材問答     |
      | 文章關聯圖   |
      | 快取結果     |

  @M2 @security @edge-case @US-E1 @BLK-1
  Scenario: 索引工作未完成時切換帳號
    Given 帳號甲有一筆收藏正在建立索引
    When 切換為帳號乙
    Then 帳號乙的搜尋與選材不會出現該筆收藏或其索引結果
    And 切回帳號甲後，該筆收藏的索引狀態仍屬於帳號甲

  @M2 @security @edge-case @US-E1
  Scenario: 驗證過期時切換帳號
    Given 帳號甲的驗證已過期
    When 讀者在同一瀏覽器改以帳號乙登入
    Then 帳號乙只看到自己的資料
    And 帳號甲的資料在重新驗證前不可存取

  @M2 @security @US-E1 @BLK-2
  Scenario: 撤回雲端授權後不再外送
    Given 帳號甲已授權雲端解釋與嵌入
    When 帳號甲撤回該授權
    Then 之後的新請求不再把帳號甲的相關資料送往雲端
    And 讀者看到需要授權才能使用的說明

  @M2 @edge-case @US-E1
  Scenario: 既有收藏的歸屬
    Given M1 期間已有單一本機使用者的收藏
    When 首次以帳號登入
    Then 既有收藏依團隊決議的方式歸屬（待確認，Q-004）

  @conditional @security @US-E2
  Scenario: 未同意者不納入公共池彙總
    Given 讀者未同意貢獻閱讀訊號
    When 公共池進行彙總
    Then 彙總結果不包含該讀者的任何訊號

  @conditional @security @US-E2
  Scenario: 撤回同意後重算並使快取失效
    Given 讀者曾同意貢獻閱讀訊號
    When 讀者撤回同意
    Then 公共池重算彙總，不再包含該讀者的訊號
    And 受影響的快取結果不再被回傳

  @conditional @security @edge-case @US-E2
  Scenario: 低樣本與個別歷程不公開
    When 某項彙總的樣本數低於門檻（門檻待確認，Q-006／Q-007）
    Then 該結果不公開
    And 任何人都無法由公共池查得個別讀者的閱讀歷程

  @conditional @happy-path @US-E2
  Scenario: 核可目錄只含核可的公開資料
    When 查看公共池的公開文章目錄
    Then 目錄中每篇文章都已通過來源審查（審查主責待確認，Q-006）
