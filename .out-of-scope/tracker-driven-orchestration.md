# Issue tracker 驅動的編排 skills

一組以 issue tracker 為狀態源的使用者觸發 skill：`/setup-skills` 登記追蹤器 → `/to-spec` 發 spec issue → `/feasibility`、`/to-architecture` 掛 comment → `/to-tickets` 開切片票 → `/implement`／`/implement-all` 逐票建置 → `/triage` 分診外來議題（agent-skills-starter／luca-skills）。

## 為什麼不做

- 本專案的需求與決策真相源是 `docs/`（PRD、BDD feature、ADR）；再把 spec 與票放進 tracker 是第二套狀態，與 `hook-driven-project-state.md` 拒絕的理由同源——兩份必然 drift。
- 切片與執行已由 `sunnydata-design` Phase 2／3 加原生 task 處理；`sunnydata-wayfind`、`sunnydata-questionnaire` 已是同一上游（mattpocock）概念的移植。
- 這組 skill 依賴 `docs/agents/` 組態與 tracker 權限，POC 期沒有 tracker，裝了也跑不動。

同批審視的 `git-commit`／`git-pr`／`git-merge` 另有直接衝突：上游規定「只提交使用者 stage 的內容」並把 push、PR 拆成獨立指令，與 `rules/git-workflow.md` 的「commit → push → PR 一氣呵成」相反。

## 先例

- 2026-12-12 引入 agent-skills-starter 時審視並拒絕；只取無 tracker 依賴的 `prototype`、`wizard`、`refactor`、`handoff`。

## 替代出口

規格 → `docs/02_project_brief_and_prd.md`；切片與執行 → `sunnydata-design`；分支收尾 → `sunnydata-branch-lifecycle`。若日後真的導入 tracker 且有多人協作，帶這兩點新論據再翻案。
