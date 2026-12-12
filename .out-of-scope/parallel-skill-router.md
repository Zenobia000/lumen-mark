# 第二份 Skill 路由器（compass 類）

在 `skills/INDEX.md` 之外再放一個「該用哪個 skill」的路由 skill（例如 agent-skills-starter 的 `/compass`），讓使用者打指令問路。

## 為什麼不做

- 兩份路由表必然 drift，直接違反 `.claude/CLAUDE.md` 維護契約 #1「Router 不說謊」——改了 skill 只記得改一份，另一份就開始說謊。
- `compass` 的主流程（`/to-spec → /to-tickets → /implement`）綁的是 issue tracker 驅動的編排，本專案的主線是 `sunnydata-design` 兩階段＋原生 task，路由語意不相容。
- `INDEX.md` 已由 `scripts/check-skill-map.sh` 機械檢查同步；第二份路由器只會多一個要檢查的對象。

## 先例

- 2026-12-12 引入 agent-skills-starter 時審視並拒絕；只取 `check-skill-map.sh` 來守 `INDEX.md`。

## 替代出口

不知道用哪個 skill → 讀 `.claude/skills/INDEX.md` 的情境路由表。
