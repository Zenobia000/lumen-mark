@M2
Feature: 分類與偏好
  # 對應 PRD: Epic F — US-F1 收藏後自動分類、US-F2 手動修正標籤、US-F3 問卷與預設模式、US-F4 閱讀偏好設定
  # 0 → 1 只使用讀者明示的偏好，不依閱讀行為推測（PRD 第 4.4 節）

  @happy-path @US-F1
  Scenario: 收藏後得到建議標籤，沒把握的留待確認
    When 讀者成功收藏一篇文章
    Then 這筆收藏得到依內容建議的標籤
    And 系統沒把握的標籤標示為待讀者確認

  @sad-path @US-F1
  Scenario: 模型服務停用時仍可收藏並手動貼標
    Given 分類服務暫時無法使用
    When 讀者收藏一篇文章並手動加上標籤
    Then 收藏成功建立，手動標籤被保存

  @happy-path @US-F1 @measure
  Scenario: 以人工標記文章集量測分類精確率
    Given 一組人工標記過類別的文章集
    When 對每篇文章產生建議標籤
    Then 依類別紀錄精確率
    # 門檻：待確認（Q-002）

  @edge-case @US-F2
  Scenario: 人工移除的標籤不會被自動分類加回
    Given 讀者移除了一個自動建議的標籤
    When 系統對該收藏重試自動分類
    Then 被移除的標籤沒有再出現
    And 讀者手動新增或替換的標籤維持不變

  @happy-path @US-F3
  Scenario: 白話與專業模式的解釋深度不同
    Given 讀者 A 在問卷選擇白話，讀者 B 選擇專業
    When 兩人反白同一段文字並要求解釋
    Then 人工比對可看出兩份三卡的深度確實不同

  @happy-path @US-F3
  Scenario: 用讀者熟悉的領域作類比
    Given 讀者在問卷中填了熟悉的領域
    When 讀者要求解釋一段其他領域的文字
    Then 解釋中可見以讀者熟悉領域所作的類比

  @edge-case @US-F3
  Scenario: 略過問卷仍可正常使用
    Given 讀者略過問卷
    When 讀者反白一段文字並要求解釋
    Then 讀者以預設模式得到三張卡

  @happy-path @US-F4
  Scenario: 偏好重開後仍在，舊卡片維持原內容
    Given 讀者已有一筆以白話模式產生的收藏卡片
    When 讀者把偏好改為專業，並重新開啟 Chrome
    Then 偏好仍是專業
    And 新產生的三卡依專業模式產生
    And 舊收藏的卡片內容沒有改變

  @edge-case @US-F4
  Scenario: 暫時切換單次解釋風格
    Given 讀者的偏好是專業
    When 讀者只在這一次改用白話風格要求解釋
    Then 這次三卡以白話呈現
    And 之後的解釋仍以專業為預設

  @happy-path @US-F4
  Scenario: 清除偏好
    When 讀者清除自己的閱讀偏好
    Then 讀者查閱偏好時看到已回到預設
