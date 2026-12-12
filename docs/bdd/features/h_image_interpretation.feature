@M3
Feature: 圖像理解
  # 對應 PRD: Epic H — US-H1 圖像辨識與解讀、US-H2 時代與主題背景、US-H3 作品與延伸閱讀
  # 驗收使用小型已授權圖集（Q-001）

  Background:
    Given 讀者已允許把選取的圖片與圖說送往雲端解讀

  @happy-path @US-H1
  Scenario: 解讀區分可見細節、可能解讀與不確定處
    When 讀者選取一張圖片並要求解讀
    Then 回覆分成「可見細節」「可能解讀」「不確定處」
    And 所有推測都有標示

  @happy-path @US-H1 @measure
  Scenario Outline: 以已授權圖集測試已知與難辨識案例
    Given 一張屬於「<案例類型>」的已授權圖片
    When 讀者要求解讀
    Then 紀錄觀察是否正確、推測是否都有標示

    Examples:
      | 案例類型   |
      | 已知案例   |
      | 難辨識案例 |

  @edge-case @sad-path @US-H1
  Scenario Outline: 圖片解讀的異常處理
    Given <情境>
    When 讀者要求解讀
    Then 讀者看到「<提示>」的明確說明

    Examples:
      | 情境               | 提示           |
      | 讀者沒有選取圖片      | 請先選取圖片     |
      | 圖片格式不支援        | 此格式不支援     |
      | 解讀服務逾時          | 回應逾時，可重試 |

  @happy-path @US-H2
  Scenario: 背景說明區分已確認與推測
    When 讀者查看圖片的時代與題材背景
    Then 已確認的敘述能對回圖說或來源
    And 缺乏依據的敘述標示為「可能」或「待確認」

  @happy-path @US-H3
  Scenario: 延伸閱讀說明關聯並附可查證連結
    When 讀者查看相似作品與延伸閱讀建議
    Then 每項建議都說明與圖片主題的關聯
    And 有來源的建議附上可查證的連結

  @edge-case @US-H3
  Scenario: 只是風格相似時標為比較線索
    Given 一項建議與圖片只有風格相似
    When 讀者查看該建議
    Then 該建議標示為比較線索，而不是同主題作品
