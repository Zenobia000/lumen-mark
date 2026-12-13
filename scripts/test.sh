#!/usr/bin/env bash
# Single test entry point: unit -> integration, each split into backend / extension / scripts.
# Strategy and layer definitions: docs/07_test_strategy_and_plan.md
#
# Usage:
#   scripts/test.sh                        # all layers, all targets
#   scripts/test.sh --layer unit           # only tests/unit/*
#   scripts/test.sh --layer integration --target backend
#   scripts/test.sh --layer e2e            # browser page in headless Chrome (scripts/test-e2e.mjs)
#   scripts/test.sh --strict               # a suite with no tests counts as FAIL (use in CI)
#
# "all" means unit + integration. e2e runs only when asked: it needs Chrome and a downloaded fixture,
# and reports SKIP with download instructions when they are missing (FAIL under --strict).
#
# Each folder tests/<layer>/<target>/ may hold two kinds of suites:
#   test_*.py  -> python -m unittest discover   (PYTHONPATH=backend/src)
#   *.test.js  -> node --test                   (built-in runner, Node 18+)
#
# Exit codes: 0 all suites passed (or skipped), 1 any suite failed, 2 usage / environment error
#             (also: --layer e2e asked for but Chrome / fixture missing -> "RESULT: NOT RUN").
# Output is ASCII-only on purpose: this script also runs in Windows consoles (cp950).

set -uo pipefail

usage() { sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'; }

layer=all
target=all
strict=0
while [ $# -gt 0 ]; do
  case "$1" in
    --layer)  layer=${2:-}; shift 2 ;;
    --target) target=${2:-}; shift 2 ;;
    --strict) strict=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
done
case "$layer"  in unit|integration|e2e|all) ;; *) echo "--layer must be unit, integration, e2e or all" >&2; exit 2 ;; esac
case "$target" in backend|extension|scripts|all) ;; *) echo "--target must be backend, extension, scripts or all" >&2; exit 2 ;; esac

root=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "not inside a git checkout" >&2; exit 2; }
cd "$root" || exit 2

# --- toolchain ---------------------------------------------------------------
# On Windows, python3 may be the Microsoft Store stub; only accept an interpreter that runs.
py=${PYTHON:-}
if [ -z "$py" ]; then
  for c in python3 python; do
    if command -v "$c" >/dev/null 2>&1 && "$c" -c 'import sys' >/dev/null 2>&1; then py=$c; break; fi
  done
fi
node_bin=${NODE:-node}

# UTF-8 for Python I/O: unittest prints Chinese test docstrings and cp950 consoles crash on them.
export PYTHONUTF8=1
export PYTHONIOENCODING=utf-8
export PYTHONDONTWRITEBYTECODE=1
# Relative entry on purpose: no ':' vs ';' separator issue with Windows Python under Git Bash.
export PYTHONPATH=backend/src

echo "== test run"
echo "   commit : $(git rev-parse --short HEAD 2>/dev/null) ($(git branch --show-current 2>/dev/null))"
echo "   python : ${py:-<missing>} $([ -n "$py" ] && "$py" -c 'import platform; print(platform.python_version())')"
echo "   node   : $(command -v "$node_bin" >/dev/null 2>&1 && "$node_bin" --version || echo '<missing>')"
echo "   layer=$layer target=$target strict=$strict"

tmp=$(mktemp -d 2>/dev/null || mktemp -d -t lumen-test)
trap 'rm -rf "$tmp"' EXIT

summary=()
failed=0

record() {  # record <suite> <status> <detail>
  summary+=("$(printf '%-34s %-5s %s' "$1" "$2" "$3")")
  [ "$2" = FAIL ] && failed=1
  return 0
}

# Python unittest discovery silently skips sub-folders that are not packages.
# List every folder holding test_*.py that would be skipped, so a moved test cannot vanish quietly.
undiscoverable_py_dirs() {  # <start dir>
  local start=$1 f d
  while IFS= read -r f; do
    d=$(dirname "$f")
    while [ "$d" != "$start" ]; do
      if [ ! -f "$d/__init__.py" ]; then echo "$d"; break; fi
      d=$(dirname "$d")
    done
  done < <(find "$start" -name 'test_*.py' -type f | sort) | sort -u
}

run_python() {  # <dir> <suite name>
  local dir=$1 name=$2 log="$tmp/py.log" status ran fails errs skips bad
  if [ -z "$py" ]; then record "$name" FAIL "python not found"; return; fi
  bad=$(undiscoverable_py_dirs "$dir")
  if [ -n "$bad" ]; then
    echo "   these folders hold test_*.py but have no __init__.py, unittest would skip them:"
    printf '     %s\n' $bad
    record "$name" FAIL "undiscoverable test folders (add __init__.py)"
    return
  fi
  echo
  echo "-- $name: $py -m unittest discover -s $dir -p 'test_*.py'"
  "$py" -m unittest discover -s "$dir" -p 'test_*.py' 2>&1 | tee "$log"
  status=${PIPESTATUS[0]}
  ran=$(sed -n 's/^Ran \([0-9][0-9]*\) tests\{0,1\}.*/\1/p' "$log" | tail -1)
  fails=$(sed -n 's/.*failures=\([0-9][0-9]*\).*/\1/p' "$log" | tail -1)
  errs=$(sed -n 's/.*errors=\([0-9][0-9]*\).*/\1/p' "$log" | tail -1)
  skips=$(sed -n 's/.*skipped=\([0-9][0-9]*\).*/\1/p' "$log" | tail -1)
  ran=${ran:-0}; fails=${fails:-0}; errs=${errs:-0}; skips=${skips:-0}
  local detail="ran=$ran pass=$((ran - fails - errs - skips)) fail=$fails error=$errs skipped=$skips"
  if [ "$status" -eq 0 ]; then record "$name" PASS "$detail"
  elif [ "$status" -eq 5 ]; then record "$name" FAIL "unittest found no tests (exit 5)"
  else record "$name" FAIL "$detail exit=$status"; fi
}

run_node() {  # <dir> <suite name>
  local dir=$1 name=$2 log="$tmp/node.log" status total pass fail skips
  if ! command -v "$node_bin" >/dev/null 2>&1; then record "$name" FAIL "node not found"; return; fi
  echo
  echo "-- $name: node --test --test-reporter=spec $dir"
  "$node_bin" --test --test-reporter=spec "$dir" 2>&1 | tee "$log"
  status=${PIPESTATUS[0]}
  # spec reporter footer: "<info sign> tests 25" ... match on the word and the number only
  total=$(sed -n 's/.*[^a-z]tests \([0-9][0-9]*\)[[:space:]]*$/\1/p' "$log" | tail -1)
  pass=$(sed -n 's/.*[^a-z]pass \([0-9][0-9]*\)[[:space:]]*$/\1/p' "$log" | tail -1)
  fail=$(sed -n 's/.*[^a-z]fail \([0-9][0-9]*\)[[:space:]]*$/\1/p' "$log" | tail -1)
  skips=$(sed -n 's/.*[^a-z]skipped \([0-9][0-9]*\)[[:space:]]*$/\1/p' "$log" | tail -1)
  local detail="ran=${total:-?} pass=${pass:-?} fail=${fail:-?} skipped=${skips:-?}"
  if [ "$status" -eq 0 ] && [ "${total:-0}" -eq 0 ]; then
    if [ $strict -eq 1 ]; then record "$name" FAIL "node ran 0 tests (strict)"; else record "$name" SKIP "node ran 0 tests"; fi
  elif [ "$status" -eq 0 ]; then record "$name" PASS "$detail"
  else record "$name" FAIL "$detail exit=$status"; fi
}

run_e2e() {  # browser e2e through scripts/test-e2e.mjs (exit 0 pass, 1 fail, 3 prerequisite missing)
  local name="e2e/browser (chrome)" log="$tmp/e2e.log" status checks pass fail
  if ! command -v "$node_bin" >/dev/null 2>&1; then record "$name" FAIL "node not found"; return; fi
  echo
  echo "-- $name: node scripts/test-e2e.mjs"
  "$node_bin" scripts/test-e2e.mjs 2>&1 | tee "$log"
  status=${PIPESTATUS[0]}
  checks=$(sed -n 's/^summary: checks=\([0-9]*\) pass=\([0-9]*\) fail=\([0-9]*\).*/\1/p' "$log" | tail -1)
  pass=$(sed -n 's/^summary: checks=\([0-9]*\) pass=\([0-9]*\) fail=\([0-9]*\).*/\2/p' "$log" | tail -1)
  fail=$(sed -n 's/^summary: checks=\([0-9]*\) pass=\([0-9]*\) fail=\([0-9]*\).*/\3/p' "$log" | tail -1)
  local detail="ran=${checks:-?} pass=${pass:-?} fail=${fail:-?}"
  if [ "$status" -eq 0 ]; then record "$name" PASS "$detail"
  elif [ "$status" -eq 3 ]; then
    if [ $strict -eq 1 ]; then record "$name" FAIL "prerequisite missing (strict), see above"
    else record "$name" SKIP "prerequisite missing, see above"; e2e_not_run=1; fi
  else record "$name" FAIL "$detail exit=$status"; fi
}

if [ "$layer" = e2e ]; then
  e2e_not_run=0
  run_e2e
  echo
  echo "== summary"
  printf '   %s\n' "${summary[@]}"
  # Asked for e2e and nothing ran: not a pass. Exit 2 = environment, with the download hint above.
  if [ $e2e_not_run -eq 1 ]; then echo "== RESULT: NOT RUN"; exit 2; fi
  if [ $failed -eq 0 ]; then echo "== RESULT: PASS"; else echo "== RESULT: FAIL"; fi
  exit $failed
fi

layers=(unit integration); [ "$layer" != all ] && layers=("$layer")
targets=(backend extension scripts); [ "$target" != all ] && targets=("$target")

for l in "${layers[@]}"; do
  for t in "${targets[@]}"; do
    dir="tests/$l/$t"
    if [ ! -d "$dir" ]; then
      if [ $strict -eq 1 ]; then record "$l/$t" FAIL "folder missing (strict)"; else record "$l/$t" SKIP "folder missing"; fi
      continue
    fi
    has_py=$(find "$dir" -name 'test_*.py' -type f -print -quit)
    has_js=$(find "$dir" -name '*.test.js' -type f -print -quit)
    if [ -z "$has_py" ] && [ -z "$has_js" ]; then
      if [ $strict -eq 1 ]; then record "$l/$t" FAIL "no tests (strict)"; else record "$l/$t" SKIP "no tests"; fi
      continue
    fi
    [ -n "$has_py" ] && run_python "$dir" "$l/$t (python)"
    [ -n "$has_js" ] && run_node "$dir" "$l/$t (node)"
  done
done

echo
echo "== summary"
printf '   %s\n' "${summary[@]}"
if [ $failed -eq 0 ]; then echo "== RESULT: PASS"; else echo "== RESULT: FAIL"; fi
exit $failed
