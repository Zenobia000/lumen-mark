<#
Single test entry point: unit -> integration, each split into backend / extension / scripts.
Same behaviour as scripts/test.sh. Strategy: docs/07_test_strategy_and_plan.md

Usage (from anywhere inside the checkout):
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test.ps1
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test.ps1 -Layer unit
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test.ps1 -Layer integration -Target backend
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test.ps1 -Layer e2e   # headless Chrome

"all" means unit + integration. e2e runs only when asked: it needs Chrome and a downloaded fixture,
and reports SKIP with download instructions when they are missing (FAIL under -Strict).
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test.ps1 -Strict   # empty suite = FAIL (CI)

Each folder tests/<layer>/<target>/ may hold two kinds of suites:
  test_*.py  -> python -m unittest discover   (PYTHONPATH=backend/src)
  *.test.js  -> node --test                   (built-in runner, Node 18+)

Exit codes: 0 all suites passed (or skipped), 1 any suite failed, 2 usage / environment error
            (also: -Layer e2e asked for but Chrome / fixture missing -> "RESULT: NOT RUN").
Written for Windows PowerShell 5.1: no ?: / ?? / && operators; ASCII-only so it parses without a BOM.
#>
[CmdletBinding()]
param(
  [string] $Layer = 'all',
  [string] $Target = 'all',
  [switch] $Strict
)

# Validated by hand (not ValidateSet) so a bad value exits 2 like test.sh, not 1 from the binder.
if (@('unit', 'integration', 'e2e', 'all') -notcontains $Layer) { Write-Host '-Layer must be unit, integration, e2e or all'; exit 2 }
if (@('backend', 'extension', 'scripts', 'all') -notcontains $Target) { Write-Host '-Target must be backend, extension, scripts or all'; exit 2 }

# Native tools write progress to stderr; with 'Stop' PowerShell 5.1 would turn that into exceptions.
$ErrorActionPreference = 'Continue'

$root = (& git rev-parse --show-toplevel 2>$null)
if (-not $root) { Write-Host 'not inside a git checkout'; exit 2 }
Set-Location -LiteralPath $root

# Decode child output as UTF-8 (Python is forced to UTF-8 below; node writes UTF-8).
$prevOutEnc = [Console]::OutputEncoding
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# --- toolchain ---------------------------------------------------------------
function Test-Interpreter([string] $cmd) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) { return $false }
  & $cmd -c 'import sys' 2>$null | Out-Null
  return ($LASTEXITCODE -eq 0)
}
$py = $env:PYTHON
if (-not $py) {
  # 'python' first on Windows: python3 is often the Microsoft Store stub.
  foreach ($c in @('python', 'python3')) { if (Test-Interpreter $c) { $py = $c; break } }
}
$nodeBin = $env:NODE
if (-not $nodeBin) { $nodeBin = 'node' }
$hasNode = [bool](Get-Command $nodeBin -ErrorAction SilentlyContinue)

$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
$env:PYTHONDONTWRITEBYTECODE = '1'
$env:PYTHONPATH = 'backend/src'

$pyVersion = '<missing>'
if ($py) { $pyVersion = "$py " + (& $py -c 'import platform; print(platform.python_version())') }
$nodeVersion = '<missing>'
if ($hasNode) { $nodeVersion = (& $nodeBin --version) }
$sha = (& git rev-parse --short HEAD)
$branch = (& git branch --show-current)

Write-Host '== test run'
Write-Host "   commit : $sha ($branch)"
Write-Host "   python : $pyVersion"
Write-Host "   node   : $nodeVersion"
Write-Host "   layer=$Layer target=$Target strict=$([bool]$Strict)"

$summary = New-Object System.Collections.Generic.List[string]
$script:failed = $false

function Add-Result([string] $suite, [string] $status, [string] $detail) {
  $summary.Add(('{0,-34} {1,-5} {2}' -f $suite, $status, $detail))
  if ($status -eq 'FAIL') { $script:failed = $true }
}

function Add-Empty([string] $suite, [string] $why) {
  if ($Strict) { Add-Result $suite 'FAIL' "$why (strict)" } else { Add-Result $suite 'SKIP' $why }
}

# Run a native command, echo its output live, return the lines and exit code.
function Invoke-Native([string] $exe, [string[]] $argList) {
  $lines = New-Object System.Collections.Generic.List[string]
  & $exe @argList 2>&1 | ForEach-Object {
    $s = "$_"
    Write-Host $s
    $lines.Add($s)
  }
  return @{ Lines = $lines; Code = $LASTEXITCODE }
}

function Get-LastNumber([System.Collections.Generic.List[string]] $lines, [string] $pattern) {
  $value = $null
  foreach ($l in $lines) { $m = [regex]::Match($l, $pattern); if ($m.Success) { $value = [int]$m.Groups[1].Value } }
  return $value
}

function Get-RelPath([string] $full) {
  return $full.Substring($root.Length).TrimStart('\', '/').Replace('\', '/')
}

# unittest discovery silently skips sub-folders that are not packages: list them so a moved test cannot vanish.
function Get-UndiscoverableDirs([string] $start) {
  $startFull = (Resolve-Path -LiteralPath $start).Path.TrimEnd('\')
  $bad = @{}
  Get-ChildItem -LiteralPath $start -Recurse -File -Filter 'test_*.py' | ForEach-Object {
    $d = $_.DirectoryName
    while ($d.TrimEnd('\') -ne $startFull) {
      if (-not (Test-Path -LiteralPath (Join-Path $d '__init__.py'))) { $bad[$d] = $true; break }
      $d = Split-Path -Parent $d
    }
  }
  return @($bad.Keys | Sort-Object)
}

function Invoke-PythonSuite([string] $dir, [string] $name) {
  if (-not $py) { Add-Result $name 'FAIL' 'python not found'; return }
  $bad = Get-UndiscoverableDirs $dir
  if ($bad.Count -gt 0) {
    Write-Host '   these folders hold test_*.py but have no __init__.py, unittest would skip them:'
    foreach ($b in $bad) { Write-Host "     $(Get-RelPath $b)" }
    Add-Result $name 'FAIL' 'undiscoverable test folders (add __init__.py)'
    return
  }
  Write-Host ''
  Write-Host "-- ${name}: $py -m unittest discover -s $dir -p 'test_*.py'"
  $r = Invoke-Native $py @('-m', 'unittest', 'discover', '-s', $dir, '-p', 'test_*.py')
  $ran = Get-LastNumber $r.Lines '^Ran (\d+) tests?'
  $fails = Get-LastNumber $r.Lines 'failures=(\d+)'
  $errs = Get-LastNumber $r.Lines 'errors=(\d+)'
  $skips = Get-LastNumber $r.Lines 'skipped=(\d+)'
  if ($null -eq $ran) { $ran = 0 }; if ($null -eq $fails) { $fails = 0 }
  if ($null -eq $errs) { $errs = 0 }; if ($null -eq $skips) { $skips = 0 }
  $detail = "ran=$ran pass=$($ran - $fails - $errs - $skips) fail=$fails error=$errs skipped=$skips"
  if ($r.Code -eq 0) { Add-Result $name 'PASS' $detail }
  elseif ($r.Code -eq 5) { Add-Result $name 'FAIL' 'unittest found no tests (exit 5)' }
  else { Add-Result $name 'FAIL' "$detail exit=$($r.Code)" }
}

function Invoke-NodeSuite([string] $dir, [string] $name) {
  if (-not $hasNode) { Add-Result $name 'FAIL' 'node not found'; return }
  Write-Host ''
  Write-Host "-- ${name}: node --test --test-reporter=spec $dir"
  $r = Invoke-Native $nodeBin @('--test', '--test-reporter=spec', $dir)
  # spec reporter footer: "<info sign> tests 25"; match the word and number only (the sign may not decode).
  $total = Get-LastNumber $r.Lines '(?:^|[^a-z])tests (\d+)\s*$'
  $pass = Get-LastNumber $r.Lines '(?:^|[^a-z])pass (\d+)\s*$'
  $fail = Get-LastNumber $r.Lines '(?:^|[^a-z])fail (\d+)\s*$'
  $skips = Get-LastNumber $r.Lines '(?:^|[^a-z])skipped (\d+)\s*$'
  $detail = "ran=$total pass=$pass fail=$fail skipped=$skips"
  if ($r.Code -eq 0 -and ($null -eq $total -or $total -eq 0)) { Add-Empty $name 'node ran 0 tests' }
  elseif ($r.Code -eq 0) { Add-Result $name 'PASS' $detail }
  else { Add-Result $name 'FAIL' "$detail exit=$($r.Code)" }
}

# Browser e2e through scripts/test-e2e.mjs (exit 0 pass, 1 fail, 3 prerequisite missing).
function Invoke-E2eSuite {
  $name = 'e2e/browser (chrome)'
  if (-not $hasNode) { Add-Result $name 'FAIL' 'node not found'; return }
  Write-Host ''
  Write-Host "-- ${name}: node scripts/test-e2e.mjs"
  $r = Invoke-Native $nodeBin @('scripts/test-e2e.mjs')
  $checks = Get-LastNumber $r.Lines '^summary: checks=(\d+)'
  $pass = Get-LastNumber $r.Lines '^summary: checks=\d+ pass=(\d+)'
  $fail = Get-LastNumber $r.Lines '^summary: checks=\d+ pass=\d+ fail=(\d+)'
  $detail = "ran=$checks pass=$pass fail=$fail"
  if ($r.Code -eq 0) { Add-Result $name 'PASS' $detail }
  elseif ($r.Code -eq 3) {
    Add-Empty $name 'prerequisite missing, see above'
    if (-not $Strict) { $script:e2eNotRun = $true }
  }
  else { Add-Result $name 'FAIL' "$detail exit=$($r.Code)" }
}

$layers = @('unit', 'integration'); if ($Layer -ne 'all') { $layers = @($Layer) }
$script:e2eNotRun = $false
if ($Layer -eq 'e2e') { $layers = @() ; Invoke-E2eSuite }
$targets = @('backend', 'extension', 'scripts'); if ($Target -ne 'all') { $targets = @($Target) }

foreach ($l in $layers) {
  foreach ($t in $targets) {
    $dir = "tests/$l/$t"
    if (-not (Test-Path -LiteralPath $dir -PathType Container)) { Add-Empty "$l/$t" 'folder missing'; continue }
    $hasPy = @(Get-ChildItem -LiteralPath $dir -Recurse -File -Filter 'test_*.py').Count -gt 0
    $hasJs = @(Get-ChildItem -LiteralPath $dir -Recurse -File -Filter '*.test.js').Count -gt 0
    if (-not $hasPy -and -not $hasJs) { Add-Empty "$l/$t" 'no tests'; continue }
    if ($hasPy) { Invoke-PythonSuite $dir "$l/$t (python)" }
    if ($hasJs) { Invoke-NodeSuite $dir "$l/$t (node)" }
  }
}

Write-Host ''
Write-Host '== summary'
foreach ($s in $summary) { Write-Host "   $s" }
[Console]::OutputEncoding = $prevOutEnc
# Asked for e2e and nothing ran: not a pass. Exit 2 = environment, with the download hint above.
if ($script:e2eNotRun) { Write-Host '== RESULT: NOT RUN'; exit 2 }
if ($script:failed) { Write-Host '== RESULT: FAIL'; exit 1 }
Write-Host '== RESULT: PASS'
exit 0
