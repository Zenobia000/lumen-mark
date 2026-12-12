#!/usr/bin/env bash
# PreToolUse hook (matcher: Bash|PowerShell). Blocks git commands the repo's skills forbid.
# Contract: exit 2 = block the tool call; stderr goes back to the model as the reason.

# 讀 PreToolUse stdin JSON 的 tool_input.command。優先 jq；沒有 jq 就退到 Python
#（本專案 Windows 機器預設沒裝 jq——上游版本在那裡會靜默放行全部指令）。
# 兩者都不可用時在 stderr 留一行警告後放行（fail-open：寧可漏擋，不鎖死整個 shell）。
read_cmd() {
  local input py
  input=$(cat)
  if command -v jq >/dev/null 2>&1; then
    printf '%s' "$input" | jq -r '.tool_input.command // empty' 2>/dev/null
    return
  fi
  for py in python python3; do
    # Windows 的 python3 可能是 Store 佔位程式：以實際執行成功為準，不以 command -v 為準
    if printf '%s' "$input" | PYTHONIOENCODING=utf-8 "$py" -I -c \
      'import sys,json; d=json.loads(sys.stdin.buffer.read().decode("utf-8")); print((d.get("tool_input") or {}).get("command") or "")' \
      2>/dev/null; then
      return
    fi
  done
  echo "guard: 找不到 jq 或 python，無法解析 hook 輸入，本次未檢查。" >&2
}

cmd=$(read_cmd)
[ -z "$cmd" ] && exit 0

deny() { printf '%s\n' "$1" >&2; exit 2; }

# Rules match only at command position (line start or after && || ; | $( ),
# so prose *mentioning* a forbidden command — PR bodies, commit messages,
# markdown backticks — does not trip them.
P='(^|&&|\|\||[;|]|\$\()[[:space:]]*'

if printf '%s\n' "$cmd" | grep -qE "${P}git[[:space:]]+add[[:space:]]+([^;|&]*[[:space:]])?(-A|--all)([[:space:]]|;|\)|$)" \
   || printf '%s\n' "$cmd" | grep -qE "${P}git[[:space:]]+add[[:space:]]+\.([[:space:]]|;|\)|$)"; then
  deny "Blocked: bulk 'git add'. The staging area is a boundary the user draws — never stage everything on their behalf. Stage specific files the user asked for, or report what is unstaged and ask."
fi

if printf '%s\n' "$cmd" | grep -qE "${P}git[[:space:]]+push[^;|&]*[[:space:]](-f|--force)"; then
  deny "Blocked: force push. A rejected push means the remote has history you have not seen. Report the situation; forcing is the user's call, typed by the user."
fi

# 'git reset --hard': two exact forms pass —
#   'git reset --hard HEAD'           drops uncommitted changes without moving the
#                                     branch pointer (the sunnydata-refactor retreat);
#   'git reset --hard backup/<name>'  the recovery path .claude/rules/git-workflow.md
#                                     prescribes after tagging a safety snapshot.
# Any other target (bare, HEAD~1, a sha, origin/main) rewrites history → blocked.
if printf '%s\n' "$cmd" | grep -qE "${P}git[[:space:]]+reset[^;|&]*--hard"; then
  if printf '%s\n' "$cmd" | tr ';&|' '\n' | sed -E 's/^[[:space:]]*(\$\()?[[:space:]]*//' \
     | grep -E "^git[[:space:]]+reset([[:space:]]|$)" | grep -e '--hard' \
     | grep -qvE "^git[[:space:]]+reset[[:space:]]+--hard[[:space:]]+(HEAD|backup/[A-Za-z0-9._/-]+)[[:space:]]*$"; then
    deny "Blocked: 'git reset --hard' with any target other than exactly HEAD discards commits irreversibly. Allowed forms: 'git reset --hard HEAD' (drops uncommitted changes only) and 'git reset --hard backup/<tag>' (the recovery path in .claude/rules/git-workflow.md). Moving the branch pointer is the user's call."
  fi
fi

if printf '%s\n' "$cmd" | grep -qE "${P}git[[:space:]]+commit[^;|&]*[[:space:]](--no-verify|-n)([[:space:]]|;|\)|$)"; then
  deny "Blocked: commit with hooks bypassed. A failing hook is a signal to fix, not to mute. Investigate the failure; bypassing is the user's call."
fi

# Merging a PR lands code on a shared branch and can trigger deploys — the one
# button in the whole flow that nobody can un-press. 'gh pr merge' is the front
# door; a PUT to the REST merge endpoint is the same act through the back one.
if printf '%s\n' "$cmd" | grep -qE "${P}gh[[:space:]]+pr[[:space:]]+merge([[:space:]]|;|\)|$)"; then
  deny "Blocked: merging a PR. Opening the PR is the agent's job; pressing merge is the user's, typed by the user. Report the PR URL and its check status, then stop."
fi

if printf '%s\n' "$cmd" | grep -qE "${P}gh[[:space:]]+api[^;|&]*/merge([[:space:]]|'|\"|;|\)|$)"; then
  deny "Blocked: merging a PR through the REST API. Going around 'gh pr merge' does not change what it is — the merge button belongs to the user. Report the PR URL and stop."
fi

exit 0
