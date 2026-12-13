# scripts/task-dag

從 WBS（`docs/16_wbs_development_plan.md` §3）與各 SRS §1.5 切片表產生任務相依圖，並可據此開 GitHub 票。

| 檔案 | 做什麼 |
|---|---|
| `build_dag.py` | 解析 WBS 與 SRS，套用模型等級、審查等級，算平行波次與關鍵路徑，檢查無環，輸出 `dag.json` |
| `render.py` | 把 `dag.json`（和開票後的 `map.json`）塞進 `template.html`，產生 `docs/16_wbs_task_dag.html` |
| `tickets.py` | 由 `dag.json` 產生開票清單 `plan.json`；加 `--publish` 才會寫入 GitHub |

```bash
python -I scripts/task-dag/build_dag.py . /tmp/dag.json
python -I scripts/task-dag/render.py /tmp/dag.json scripts/task-dag/template.html docs/16_wbs_task_dag.html scripts/task-dag/map.json
python -I scripts/task-dag/tickets.py /tmp/dag.json /tmp/plan.json            # 只產出清單，不寫 GitHub
```

- 模型等級（`TIER`）、審查等級（`REVIEW`）、放寬的依賴（`RELAX`）寫在 `build_dag.py` 開頭，改等級改那裡。
- `tickets.py --publish` 是對外寫入：依 `sunnydata-to-tickets` 的硬閘，只在使用者核准清單後執行。它以 `map.json`（WBS 編號 → issue 號）與開啟中同名票做冪等，重跑不會重開。
- `map.json` 記錄 2026-12-13 第一次開票的對應，W1～W4 與 roadmap 共 153 張。
