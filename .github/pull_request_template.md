<!--
PR 標題 = squash 後的 commit subject，請用：type(SRS-ID): 祈使句 subject
  例：feat(A2): add three-card panel states
  type：feat fix docs refactor test chore；SRS-ID 填功能代號（A2、C2、S1…），跨多個或無對應填 area（docs、harness）。
  不要手寫 PR 編號，squash 後 GitHub 會自動附上 (#PR)。
文字裡提到編號一律帶前綴：issue #12、PR #45。
-->

## 對應
- SRS／功能 ID：<!-- A2、MVP-07 … -->
- Closes #<!-- issue 編號。必須是「Closes #編號」才會自動關閉 issue；沒有就整行改寫「無對應 issue」 -->

## 背景
<!-- 為什麼要做：問題、觸發原因、動機。 -->

## 變更
<!-- 關鍵決策與取捨，不是檔案清單。為什麼選 A 不選 B。 -->

## 影響
<!-- Breaking change、migration、受影響模組。沒有就寫：No breaking changes. -->

## 測試結果
| 項目 | 指令／步驟 | 結果 | 備註 |
|---|---|---|---|
|  |  |  |  |

未驗證的項目與殘餘風險：

## 截圖／錄影
<!-- UI 變更必附；無則寫「不適用」。 -->

## Release note
<!-- 給使用者看的一句話；內部變更寫 NONE。 -->

## 檢查
- [ ] 改動讓 `docs/` 下已填寫的文件失真時，已在本 PR 一起更新
- [ ] 無金鑰、`.env`、私人資料進版控
- [ ] diff 已自我 review，無 debug 殘留
