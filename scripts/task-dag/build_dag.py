"""Build the MVP + roadmap task DAG from docs/16 (WBS) and docs/srs/SRS-*.md §1.5.

Usage: python -I scripts/task-dag/build_dag.py . dag.json
"""
import json, re, sys, glob, os
from collections import defaultdict, deque

ROOT, OUT = sys.argv[1], sys.argv[2]

def cells(line):
    return [c.strip() for c in line.strip().strip('|').split('|')]

# ---------- MVP: WBS §3 ----------
wbs = open(os.path.join(ROOT, 'docs/16_wbs_development_plan.md'), encoding='utf-8').read().splitlines()
tasks = {}
for ln in wbs:
    if re.match(r'^\| \d+\.\d+\.\d+ \|', ln):
        c = cells(ln)
        if len(c) < 7: continue   # §8 summary tables reuse the id column
        tid, title, owner, eff, status, week, deps = c[:7]
        tasks[tid] = dict(id=tid, title=re.sub(r'`', '', title), owner=owner, days=float(eff.rstrip('d')),
                          status=status, week=week, deps_raw=deps)

def parse_deps(s):
    """'4.2.1～4.2.3、4.2.5' -> ids; ranges expand on the last number."""
    out = []
    for a, b in re.findall(r'(\d+\.\d+\.\d+)(?:～(\d+\.\d+\.\d+))?', s):
        out.append(a)
        if b:
            pre, lo, hi = a.rsplit('.', 1)[0], int(a.rsplit('.', 1)[1]), int(b.rsplit('.', 1)[1])
            out += [f'{pre}.{k}' for k in range(lo + 1, hi + 1)]
    return out

def is_contract(s, d):
    return bool(re.search(re.escape(d) + r'（契約）', s))

# Slice of a work package: x.y -> slice id
SLICE = {'2.1': 'A-1', '2.2': 'A-2', '2.3': 'A-3', '2.4': 'A-4',
         '3.1': 'B-1', '3.2': 'B-2', '3.3': 'B-3', '3.4': 'B-4', '3.5': 'B-5', '3.6': 'B-6',
         '4.1': 'C-1', '4.2': 'C-2', '5.1': 'S-1', '5.2': 'S-2', '5.3': 'S-3', '5.4': 'S-4',
         '1.1': 'PM', '1.2': 'PM', '6.1': 'QA', '6.2': 'QA', '6.3': 'QA', '7.1': 'DEL'}

# ---- plan §1: relaxations (contract-first) and additions ----
RELAX = {  # task: (old hard dep, new contract dep, join point)
    '2.3.4': ('2.3.2', '2.3.1', '2.3.5'),
    '3.5.5': ('3.5.3', '3.5.1', '3.5.8'),
    '3.5.4': ('3.5.2', '3.5.1', '3.5.8'),
    '4.1.6': ('4.1.5', '4.1.3', '4.1.7'),
    '4.2.2': ('4.2.1', '4.1.3', '4.2.10'),
    '4.2.9': ('4.2.8', '4.2.7', '4.2.10'),
}
ADD = {'2.3.6': ['2.3.2', '2.3.3']}           # smoke needs the new contract
JOIN_EXTRA = {  # QA acceptance tickets wait for every implementation ticket in their slice
    '2.3.5': ['2.3.2', '2.3.3'], '3.2.3': ['3.2.1'], '3.5.8': ['3.5.3', '3.5.4', '3.5.7'],
    '4.1.7': ['4.1.4', '4.1.5'], '4.2.10': ['4.2.1', '4.2.2', '4.2.3', '4.2.5', '4.2.6', '4.2.8'],
    '5.2.2': ['5.2.1'], '6.3.2': ['4.1.7'],
}
MOVE_WEEK = {'4.1.3': 'W1', '4.2.7': 'W1', '4.2.4': 'W1', '6.1.2': 'W1', '4.2.2': 'W1', '6.2.2': 'W2–W4'}

# ---- plan §2: model tier; plan §3: review tier; dispatch ----
TIER = {}
for t in '2.3.1 3.5.1 4.1.3 4.2.7 6.2.1 5.1.4 5.1.6 3.6.1 4.1.4 4.2.3 5.2.1 3.6.2 6.3.2'.split(): TIER[t] = 'H'
for t in ('2.2.2 2.3.2 2.3.3 2.3.4 2.3.5 2.4.2 2.4.3 2.4.4 2.4.5 3.2.2 3.5.2 3.5.3 3.5.4 3.5.5 3.5.7 3.5.8 '
          '4.1.5 4.1.6 4.1.7 4.2.1 4.2.2 4.2.5 4.2.6 4.2.8 4.2.9 4.2.10 5.3.1 5.3.2 5.3.3 5.3.4 5.4.1 6.2.2 '
          '7.1.2 7.1.5 7.1.6').split(): TIER[t] = 'M'
for t in '2.1.2 2.2.1 2.2.3 2.4.1 3.1.2 3.2.1 3.2.3 3.3.2 3.5.6 4.2.4 5.1.5 5.1.7 5.1.8 5.2.2 6.1.2'.split(): TIER[t] = 'L'
for t in '1.1.3 6.3.1 7.1.4'.split(): TIER[t] = 'XL'
for t in '1.2.1 2.3.6 3.4.2 5.4.2 6.3.3 7.1.3'.split(): TIER[t] = 'HUMAN'
for t in '1.1.2 1.1.4'.split(): TIER[t] = 'PM'
MODEL = {'H': ('opus', 'high'), 'M': ('sonnet', 'medium'), 'L': ('sonnet', 'low'), 'XL': ('haiku', 'low'),
         'HUMAN': (None, None), 'PM': (None, None)}

REVIEW = {}
for t in ('2.3.1 3.5.1 4.1.3 4.2.7 6.2.1 3.5.2 3.5.3 3.6.1 4.1.4 4.2.8 5.1.4 5.1.5 5.1.6 5.1.7 5.1.8 '
          '5.3.3 6.1.2').split(): REVIEW[t] = 'R2'
for t in ('2.1.2 2.2.1 2.2.3 2.3.5 2.3.6 2.4.1 2.4.5 3.1.2 3.2.3 3.3.2 3.5.6 3.5.8 4.1.7 4.2.4 5.2.2 5.3.2 '
          '5.3.4 6.2.2 6.3.1 1.1.3 7.1.4').split(): REVIEW[t] = 'R0'
REVIEW_WHY = {
    'R2': '契約／架構、授權、外送、金鑰、預算或 CI／harness',
    'R1': '一般程式碼，Codex 審、PM 決定',
    'R0': '只動測試、文件、文案或題組，CI 綠燈即可',
}

open_ids = [t for t, v in tasks.items() if v['status'] != '完成']
for tid, v in tasks.items():
    deps = [d for d in parse_deps(v['deps_raw']) if d in tasks]
    edges = []
    for d in deps:
        if is_contract(v['deps_raw'], d):
            r = RELAX.get(tid)
            edges.append(dict(src=d, kind='contract', note=f'原依賴 {r[0]} 放寬為契約依賴，於 {r[2]} 匯合' if r else '契約依賴'))
        elif tid in RELAX and d == RELAX[tid][0]:
            edges.append(dict(src=RELAX[tid][1], kind='contract', note=f'原依賴 {d} 放寬為契約依賴，於 {RELAX[tid][2]} 匯合'))
        elif d in ADD.get(tid, []) + JOIN_EXTRA.get(tid, []):
            edges.append(dict(src=d, kind='added', note='補上 WBS v0.2 漏掉的依賴' if tid in ADD else '匯合點：等實作完成才驗'))
        else:
            edges.append(dict(src=d, kind='hard'))
    for d in ADD.get(tid, []) + JOIN_EXTRA.get(tid, []):
        if d not in [e['src'] for e in edges]:
            edges.append(dict(src=d, kind='added', note='補上 WBS 漏掉的依賴' if tid in ADD else '匯合點：等實作完成才驗'))
    v['deps'] = edges
    v['week'] = MOVE_WEEK.get(tid, v['week'])
    v['moved'] = tid in MOVE_WEEK
    v['slice'] = SLICE['.'.join(tid.split('.')[:2])]
    v['scope'] = 'mvp'
    if v['status'] != '完成':
        tier = TIER.get(tid)
        assert tier, f'no tier for {tid}'
        v['tier'] = tier
        v['model'], v['effort'] = MODEL[tier]
        v['review'] = None if tier in ('HUMAN', 'PM') else REVIEW.get(tid, 'R1')
        v['dispatch'] = {'H': '常駐 session（/model opus）', 'HUMAN': '使用者', 'PM': '小金（PM）'}.get(tier, 'subagent（worktree）')
    v['ticket'] = v['status'] != '完成' and tid not in ('1.1.2',)

# ---------- longest path (critical path) over open MVP tasks ----------
def topo(nodes, preds):
    indeg = {n: 0 for n in nodes}
    succ = defaultdict(list)
    for n in nodes:
        for p in preds[n]:
            if p in indeg:
                indeg[n] += 1; succ[p].append(n)
    q = deque([n for n in nodes if indeg[n] == 0]); order = []
    while q:
        n = q.popleft(); order.append(n)
        for s in succ[n]:
            indeg[s] -= 1
            if indeg[s] == 0: q.append(s)
    assert len(order) == len(nodes), 'cycle detected: ' + str(set(nodes) - set(order))
    return order

preds = {t: [e['src'] for e in tasks[t]['deps'] if tasks[e['src']]['status'] != '完成'] for t in open_ids}
order = topo(open_ids, preds)
finish, best = {}, {}
for n in order:
    start = max([finish[p] for p in preds[n]], default=0.0)
    finish[n] = start + tasks[n]['days']
    best[n] = max(preds[n], key=lambda p: finish[p], default=None)
    tasks[n]['wave'] = 0 if not preds[n] else max(tasks[p]['wave'] for p in preds[n]) + 1
    tasks[n]['earliest_start_d'] = start
end = max(open_ids, key=lambda n: finish[n])
cp, n = [], end
while n: cp.append(n); n = best[n]
cp.reverse()

# same computation on the original WBS deps, for comparison
orig_preds = {t: [RELAX[t][0] if (t in RELAX and d == RELAX[t][1]) else d for d in parse_deps(tasks[t]['deps_raw']) + ADD.get(t, []) + JOIN_EXTRA.get(t, []) if d in tasks and tasks[d]['status'] != '完成'] for t in open_ids}
of = {}
for n in topo(open_ids, orig_preds):
    of[n] = max([of[p] for p in orig_preds[n]], default=0.0) + tasks[n]['days']

# ---------- SRS §1.5 slices ----------
slices = {}
for f in sorted(glob.glob(os.path.join(ROOT, 'docs/srs/SRS-*.md'))):
    mod = os.path.basename(f)[4]
    for ln in open(f, encoding='utf-8').read().splitlines():
        m = re.match(r'^\| \*\*([A-Z][0-9]?-\d+)\*\* \|', ln)
        if m:
            c = cells(ln)
            sid = m.group(1)
            slices[sid] = dict(id=sid, module=mod, title=c[1], reqs=c[2], when=c[3], dod=c[4], status=c[-1],
                               srs=os.path.relpath(f, ROOT).replace('\\', '/'))

MVP_SLICES = {s for s in SLICE.values() if re.match(r'^[ABCS]-\d$', s)}
M1_CLOSE = {'A-5': ['5.3.2', '5.3.4'], 'B-7': ['3.4.2', '5.3.4'], 'C-3': ['2.4.2', '7.1.6'], 'S1-4': ['5.1.4', '2.4.2', '7.1.6']}

def milestone(s):
    w = s['when']
    if s['id'] in MVP_SLICES: return 'MVP'
    if s['id'] in M1_CLOSE: return 'M1 結案'
    if '條件式' in w: return '條件式'
    for m in ('M4', 'M3', 'M2'):
        if m in w: return m
    if 'MVP 後' in w: return 'M2'
    return 'Backlog'
for s in slices.values():
    s['milestone'] = milestone(s)
    s['scope'] = 'mvp' if s['milestone'] in ('MVP', 'M1 結案') else 'roadmap'
    s['wbs'] = [t for t, v in tasks.items() if v['slice'] == s['id']] if s['milestone'] == 'MVP' else M1_CLOSE.get(s['id'], [])
    s['deps'] = []
S = slices
GATES = {
    'GATE-M2': dict(title='M2 啟動條件：OpenAI 基線、真實嵌入與 SQLite 重啟複驗、核心 SIT 無 BLK、Q-004 決議', milestone='M2'),
    'GATE-M3': dict(title='M3 啟動條件（PRD §4.1）', milestone='M3'),
    'GATE-I1F': dict(title='I-1 關係與佐證欄位定稿（以 ADR-008 為準，補架構文件 ER）', milestone='M3'),
    'GATE-COND': dict(title='條件式啟動：Q-002／Q-003／Q-006／Q-008 決議', milestone='條件式'),
}
def dep(sid, src, note): S[sid]['deps'].append(dict(src=src, kind='gate' if src.startswith('GATE') else 'hard', note=note))
for s in S.values():
    m = s['milestone']
    if m == 'M2' and s['id'] != 'E-0': dep(s['id'], 'GATE-M2', 'M2 啟動條件')
    if m == 'M3' and s['id'] != 'I-1': dep(s['id'], 'GATE-M3', 'M3 啟動條件')
    if m == '條件式': dep(s['id'], 'GATE-COND', '條件式')
dep('E-0', 'GATE-M2', 'M2 啟動條件')
for x in ('E-1',): dep(x, 'E-0', 'SRS-E：E-1 起須先有 E-0 決議')
for x in ('E-2', 'E-3', 'B-9', 'C-5', 'S3-6', 'F-5', 'D-4', 'G-3'): dep(x, 'E-1', '需要帳號隔離（E-1）')
dep('I-1', 'GATE-M3', 'M3 啟動條件'); dep('I-1', 'GATE-I1F', 'SRS-I 阻擋 #1')
for x in ('I-2', 'I-3', 'I-4', 'I-5', 'E-4'): dep(x, 'I-1', '需要關係索引（I-1）')
for x in ('J-1', 'J-2'):
    dep(x, 'E-1', 'SRS-J 阻擋 #1'); dep(x, 'I-1', 'SRS-J 阻擋 #1'); dep(x, 'GATE-M3', 'M4 在 M3 之後')
for x in ('J-3', 'J-4'): dep(x, 'J-1', '先有成稿')
dep('D-1', 'C-2', 'MVP-Q2 極簡問答頁已交付')

# ---------- checks ----------
snodes = list(S) + list(GATES)
spreds = {n: [d['src'] for d in S[n]['deps']] if n in S else [] for n in snodes}
spreds['GATE-M3'] = ['GATE-M2']; spreds['GATE-I1F'] = ['GATE-M2']
topo(snodes, spreds)
for v in tasks.values():
    for e in v['deps']: assert e['src'] in tasks, (v['id'], e)
missing = [t for t in open_ids if 'tier' not in tasks[t]]
assert not missing, missing

load = defaultdict(lambda: defaultdict(float))
for t in open_ids:
    v = tasks[t]
    owners = [o.strip() for o in re.split('[、,]', v['owner'])]
    for o in owners:
        for w in re.findall(r'W\d', v['week']) or ['-']:
            load[o][w] += v['days'] / len(owners) / max(1, len(re.findall(r'W\d', v['week'])))

out = dict(
    generated='2026-12-13', source='docs/16_wbs_development_plan.md v0.2 + docs/srs/SRS-*.md §1.5',
    tasks=list(tasks.values()), slices=list(S.values()),
    gates=[dict(id=k, **v, deps=[dict(src=s, kind='gate') for s in spreds[k]]) for k, v in GATES.items()],
    critical_path=cp, critical_days=finish[end], critical_days_original=max(of.values()),
    relax=RELAX, review_why=REVIEW_WHY,
    load={o: dict(w) for o, w in load.items()},
)
json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# ---------- report ----------
tk = [t for t in open_ids if tasks[t]['ticket']]
print('open tasks', len(open_ids), 'ticketable', len(tk))
from collections import Counter
print('tier', Counter(tasks[t]['tier'] for t in open_ids))
print('review', Counter(tasks[t]['review'] for t in open_ids))
print('waves', Counter(tasks[t]['wave'] for t in open_ids))
print('critical path', ' -> '.join(cp), finish[end], 'd  (original deps:', max(of.values()), 'd)')
print('slices', len(S), Counter(s['milestone'] for s in S.values()))
print('roadmap slices', sum(s['scope'] == 'roadmap' for s in S.values()))
print('mvp slices w/o wbs', [s['id'] for s in S.values() if s['scope'] == 'mvp' and not s['wbs']])
print('load', {o: {w: round(d, 2) for w, d in sorted(ws.items())} for o, ws in load.items()})
