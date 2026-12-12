@M1
Feature: 選材問答與引用
  # 對應 PRD: Epic C — US-C1 限定來源問答、US-C2 引用回查與複製、US-C3 同範圍追問
  # 答案只依據讀者當輪勾選的文章，每則引文都能回到保存版本的原段落

  Background:
    Given 讀者的收藏庫中有文章甲、文章乙、文章丙，且都已完成索引

  @happy-path @US-C1
  Scenario: 只針對勾選的文章提問
    Given 讀者勾選文章甲與文章乙作為本輪選材
    When 讀者提出一個問題
    Then 讀者得到附引文的回答
    And 每則引文都來自文章甲或文章乙

  @security @US-C1 @BLK-2
  Scenario: 同一題切換選材時，引文只來自當輪核准來源
    Given 讀者先以文章甲提問並得到回答
    When 讀者改為只勾選文章丙，再問同一題
    Then 新回答的引文只來自文章丙
    And 送往模型的佐證段落只來自文章丙

  @edge-case @US-C1
  Scenario: 證據不足時提示補選，不給無據結論
    Given 讀者勾選的文章中沒有足以回答問題的段落
    When 讀者提出該問題
    Then 讀者看到「依目前選材證據不足」的說明
    And 讀者被提示補選來源
    And 回答中沒有缺乏引文支持的結論

  @edge-case @US-C1
  Scenario: 索引未就緒時顯示可用範圍
    Given 讀者勾選文章甲與一篇尚未完成索引的文章丁
    When 讀者提出一個問題
    Then 讀者看到本輪實際可用的範圍只有文章甲
    And 讀者被告知文章丁的索引尚未就緒

  @edge-case @US-C1
  Scenario Outline: 資料狀態異常時清楚標示
    Given 讀者勾選的來源處於「<狀態>」
    When 讀者提出一個問題
    Then 讀者看到「<標示>」的說明
    And 回答不把受影響來源當成有效證據

    Examples:
      | 狀態             | 標示               |
      | 已被讀者取消勾選    | 此來源不在本輪範圍   |
      | 索引缺漏          | 此來源資料不完整     |
      | 原文已改版         | 引用依據為保存版本   |

  @happy-path @US-C2
  Scenario: 引文顯示出處並能回到快照原句
    Given 讀者得到一則附引文的回答
    When 讀者查看其中一則引文
    Then 引文顯示文章標題、段落與保存版本
    And 讀者可以開到該保存版本中被引用的原句
    And 讀者可以複製這則引文的出處

  @happy-path @US-C2 @measure
  Scenario: 每則引文都能開到正確段落
    Given 一組固定的授權題組
    When 對每題取得回答並逐一開啟引文
    Then 紀錄可定位至正確來源版本及段落的引文數與所有顯示的引文數
    # 引文定位正確率門檻：待確認（Q-002）

  @security @US-C2 @BLK-4
  Scenario: 無效的引用編號被擋下
    Given 模型回應中引用了不存在於本輪佐證段落的引用編號
    When 系統校驗該回應
    Then 該無效引文不會顯示給讀者
    And 讀者看到結果無法通過引文校驗的說明，且可重試

  @happy-path @US-C3
  Scenario: 同範圍追問每輪顯示當輪來源
    Given 讀者以文章甲與文章乙提問並得到回答
    When 讀者延續前文追問
    Then 系統重新檢索並回答
    And 讀者看到這一輪實際使用的來源清單

  @security @US-C3 @BLK-2
  Scenario: 取消勾選的文章不出現在下一輪
    Given 讀者以文章甲與文章乙提問並得到回答
    When 讀者取消勾選文章乙後追問
    Then 下一輪回答與引文都不包含文章乙
    And 當輪來源清單只列出文章甲
