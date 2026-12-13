# Third-party notices

本 repo 有部分檔案**衍生自**下列 MIT 授權的專案。依 MIT License 的要求，各 copyright notice 與 permission notice 必須隨本專案保留——**不要刪這份檔**。

| 本 repo 的檔案 | 直接來源 |
|---|---|
| `.claude/skills/sunnydata-prototype/`、`sunnydata-wizard/`（含 `template.sh`）、`sunnydata-refactor/`、`sunnydata-handoff/` | agent-skills-starter 的 `prototype`、`wizard`、`refactor`、`handoff` |
| `.claude/hooks/guard-git.sh`、`guard-secrets.sh`、`test-guard-*.sh` | agent-skills-starter 的 `.claude/hooks/` 與 `setup-skills/hooks/` |
| `.githooks/pre-commit`、`.githooks/pre-push` | agent-skills-starter 的 `.githooks/` |
| `scripts/check.sh`、`scripts/check-skill-map.sh`、`scripts/test-check-skill-map.sh` | agent-skills-starter 的 `scripts/` |
| `.claude/skills/sunnydata-to-tickets/` | [mattpocock/skills](https://github.com/mattpocock/skills) 的 `skills/engineering/to-tickets`，commit `255351f`（2026-12-13 擷取），直接引入；授權聲明見下方「mattpocock/skills」節 |

取自 [Zenobia000/agent-skills-starter](https://github.com/Zenobia000/agent-skills-starter) commit `11dce48`（2026-12-12 擷取）。已修改：改名 `sunnydata-*`、正文改繁體中文並改接本專案的 skill 與規則、guard 解析改為 jq→Python 退路、放行 `reset --hard backup/*`、`check-skill-map.sh` 支援無斜線的路由寫法。完整修改說明見 `.claude/skills/INDEX.md` 的「已引入的外部來源」。

`.claude/skills/community-caveman/` 取自 [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman) commit `c5fea1e`，依 **Apache License 2.0** 使用，授權全文在該資料夾的 `LICENSE`。已修改：`name` 改為 `community-caveman`、`ultracave`／`megacave` 兩個 skill 併入 `references/`、別名指向改寫；未收錄 plugin hooks。

其他經 mattpocock/skills 概念引用的內容（`sunnydata-codebase-design` 等）早於本次引入，來源記錄在同一張表。

---

## agent-skills-starter

    MIT License
    
    Copyright (c) 2026 Zenobia000
    
    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:
    
    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.
    
    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.
    
    ## Attribution
    
    This repository incorporates the following components:
    
    ### Agent Customization Harnesses
    The teaching material and its working harness live on the `antigravity` and
    `claude` branches, under .agents/ and .claude/ respectively. This branch
    carries only navigation and the shared Git hooks.
    
    ### Linus Development Philosophy
    The development principles and technical debt prevention strategies
    are inspired by Linus Torvalds' development philosophy.
    
    ## Usage Rights
    
    You are free to:
    - Use this template for personal and commercial projects
    - Modify and customize the template according to your needs
    - Distribute modified versions of the template
    - Create derivative works based on this template
    
    ## Attribution Requirements
    
    When using this template, please consider:
    - Keeping this LICENSE file in derivative works
    - Acknowledging the template source in your project documentation
    - Contributing improvements back to the template community (optional but appreciated)
    
    ## Disclaimer
    
    This template is provided for educational and productivity purposes.
    Users are responsible for:
    - Ensuring compliance with their organization's development policies
    - Properly configuring API keys and security settings
    - Maintaining the security and integrity of their projects
    - Following applicable laws and regulations in their jurisdiction
---

## luca-skills

    MIT License

    Copyright (c) 2026 Luca (Luca0x5755)

    Permission is hereby granted, free of charge, to any person obtaining a
    copy of this software and associated documentation files (the "Software"),
    to deal in the Software without restriction, including without limitation
    the rights to use, copy, modify, merge, publish, distribute, sublicense,
    and/or sell copies of the Software, and to permit persons to whom the
    Software is furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included
    in all copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
    OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
    MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
    IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
    CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
    TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
    SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

---

## mattpocock/skills（luca-skills 的上游）

luca-skills 中部分技能文字，以及本 repo 的 `.claude/skills/sunnydata-to-tickets/`，改寫自 [mattpocock/skills](https://github.com/mattpocock/skills)，
依 MIT License 使用。此聲明隨副本一併保留：

    MIT License

    Copyright (c) 2026 Matt Pocock

    Permission is hereby granted, free of charge, to any person obtaining a
    copy of this software and associated documentation files (the "Software"),
    to deal in the Software without restriction, including without limitation
    the rights to use, copy, modify, merge, publish, distribute, sublicense,
    and/or sell copies of the Software, and to permit persons to whom the
    Software is furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included
    in all copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
    OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
    MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
    IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
    CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
    TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
    SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

