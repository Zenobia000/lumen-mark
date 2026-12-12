@M3
Feature: GraphRAG 跨文關聯
  # 對應 PRD: Epic I — US-I1 關係索引、US-I2 文章關聯圖、US-I3 跨文閱讀指引

  Background:
    Given 讀者勾選了多篇已收藏且獲准建立關係的文章

  @happy-path @US-I1
  Scenario: 每條關係都保留來源版本與佐證段落
    When 系統從所選段落抽出文章之間的關係
    Then 每條關係都標示來源文章的保存版本與佐證段落

  @happy-path @US-I1 @measure
  Scenario: 關係與人工標記樣本比對
    Given 一組人工標記關係的樣本
    When 對樣本抽出關係
    Then 紀錄與人工標記一致與不一致的關係

  @edge-case @US-I1
  Scenario Outline: 來源改版或刪除後只保留有效證據的連線
    Given 某條關係的佐證段落來自文章甲
    When 文章甲「<變動>」
    Then 失去有效證據的連線不再出現在關聯圖與搜尋結果
    And 讀者可以確認舊證據已失效
    And 仍有其他有效證據的連線保留

    Examples:
      | 變動     |
      | 被改版   |
      | 被刪除   |

  @happy-path @US-I2
  Scenario: 由連線回查兩邊的佐證段落
    Given 讀者以一篇文章為起點查看小範圍關聯圖
    When 讀者查看兩篇文章之間的一條連線
    Then 讀者看到這條連線的相關原因
    And 讀者可以分別開到兩邊文章的佐證段落
    And 讀者能用自己的話說明兩篇為何相連

  @happy-path @US-I2
  Scenario: 關聯圖提供清單檢視
    When 讀者改用清單檢視
    Then 讀者看到與關聯圖相同的關係與原因

  @happy-path @US-I3
  Scenario: 依關聯得到建議閱讀順序與理由
    When 讀者要求跨文閱讀指引
    Then 讀者得到建議順序（例如背景 → 核心概念 → 應用）
    And 每一步都說明排序理由

  @edge-case @US-I3
  Scenario: 證據不足時不推斷先備關係
    Given 兩篇文章之間沒有足夠證據顯示先後關係
    When 讀者要求跨文閱讀指引
    Then 指引不把其中一篇標為另一篇的先備
    And 讀者看到證據不足的標示

  @happy-path @US-I3 @measure
  Scenario: 閱讀指引與人工編排、純文字檢索對照
    Given 同一組題目的人工編排順序與純文字檢索結果
    When 產生跨文閱讀指引
    Then 紀錄指引與人工編排、純文字檢索的差異
