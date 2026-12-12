@M2
Feature: 長文理解
  # 對應 PRD: Epic G — US-G1 長文摘要、US-G2 文章段落導讀

  @happy-path @US-G1
  Scenario: 分章重點附佐證章節
    Given 讀者在一篇有明確章節的長文
    When 讀者要求長文摘要
    Then 讀者看到分章重點
    And 每項重點都標出佐證章節，並可跳回該章節

  @happy-path @US-G1 @measure
  Scenario: 摘要對照人工大綱
    Given 一組附人工大綱的長文
    When 對每篇產生摘要並人工比對
    Then 紀錄開頭、中段、結尾的關鍵論點是否涵蓋
    And 紀錄是否出現原文不支持的細節

  @edge-case @US-G1
  Scenario: 只擷取部分內容時標示涵蓋範圍
    Given 系統只取得文章的部分內容
    When 讀者要求長文摘要
    Then 摘要標示實際涵蓋的範圍

  @happy-path @US-G2
  Scenario: 依原文順序導讀並能跳到段落
    When 讀者要求段落導讀
    Then 讀者依原文順序看到各段的作用說明
    And 每項導讀都能開到對應章節

  @edge-case @US-G2
  Scenario: 缺少標題時明示限制
    Given 文章沒有章節標題
    When 讀者要求段落導讀
    Then 讀者看到導讀因缺少標題而受限的說明
