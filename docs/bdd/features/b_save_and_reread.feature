@M1
Feature: 收藏與回讀
  # 對應 PRD: Epic B — US-B1 快照與一鍵收藏、US-B2 去重、重開、定位
  # 收藏時保存文章當下的版本，之後回讀永遠回到同一版本的同一段落

  Background:
    Given 讀者在一篇文章中反白了一段文字

  @happy-path @US-B1
  Scenario: 一鍵收藏保存當下版本、反白段落與卡片
    Given 該段落已產生三張解釋卡
    When 讀者收藏這段反白
    Then 收藏庫出現一筆新收藏
    And 這筆收藏包含文章當下的保存版本、反白段落、擷取範圍與三張卡
    And 讀者看到這筆收藏的索引狀態

  @happy-path @US-B1
  Scenario: 重開 Chrome 後回到原段落
    Given 讀者已收藏一段反白
    And 讀者關閉並重新開啟 Chrome
    When 讀者開啟這筆收藏
    Then 讀者看到保存版本的文章
    And 畫面定位到當初反白的段落，反白標示仍在

  @sad-path @US-B1
  Scenario Outline: 三卡或嵌入失敗時仍可收藏與回讀
    Given <失敗項目>
    When 讀者收藏這段反白
    Then 收藏仍成功建立，並可回讀到原段落
    And 讀者看到「<狀態>」與重試選項

    Examples:
      | 失敗項目               | 狀態             |
      | 三卡產生失敗            | 卡片未產生，可重試 |
      | 建立索引時嵌入服務失敗    | 索引失敗，可重試   |

  @edge-case @US-B1 @security
  Scenario: 未授權雲端嵌入時仍保留收藏
    Given 讀者未授權此類內容送往雲端嵌入
    When 讀者收藏這段反白
    Then 收藏成功建立並可回讀
    And 讀者看到此收藏尚未建立索引的狀態
    And 系統沒有把這段內容送往嵌入服務

  @happy-path @US-B1
  Scenario: 重試後同一份快照完成索引
    Given 一筆收藏的索引曾經失敗
    When 讀者對這筆收藏重試建立索引
    Then 索引狀態變為已完成
    And 索引對應的仍是同一份保存版本，沒有產生第二份快照

  @edge-case @US-B2
  Scenario: 連按收藏只產生一筆紀錄
    When 讀者在同一版本、同一位置連續收藏多次
    Then 收藏庫中這段反白只有一筆紀錄
    And 讀者看到「已收藏」的狀態

  @edge-case @US-B2
  Scenario: 原網頁改版後，快照中的反白仍在原段落
    Given 讀者已收藏一段反白
    And 原網頁之後修改了內容
    When 讀者開啟這筆收藏
    Then 讀者看到的是收藏時的保存版本，而不是改版後的網頁
    And 反白仍標示在原本的段落與文字上

  @edge-case @US-B2
  Scenario: 同一段落在不同版本各自保存
    Given 讀者曾在舊版文章收藏某段落
    And 原網頁改版後讀者在新版再次收藏同一段落
    When 讀者查看收藏庫
    Then 兩筆收藏各自標示其保存版本
