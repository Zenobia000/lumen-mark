"""Turn dag.json into an ordered GitHub issue plan, and optionally publish it.

python -I scripts/task-dag/tickets.py dag.json plan.json            # build plan only (no GitHub writes)
python -I scripts/task-dag/tickets.py dag.json plan.json --publish  # create labels, milestones, issues (idempotent via map.json)
"""
import json, re, sys, subprocess, time, os
from collections import defaultdict

DAG, PLAN = sys.argv[1], sys.argv[2]
PUBLISH = '--publish' in sys.argv
R = 'Zenobia000/lumen-mark'
DOCS = f'https://github.com/{R}/blob/main/docs'
d = json.load(open(DAG, encoding='utf-8'))
T = {t['id']: t for t in d['tasks']}
S = {s['id']: s for s in d['slices']}
G = {g['id']: g for g in d['gates']}

MODNAME = {'A': 'A 反白三卡', 'B': 'B 收藏回讀', 'C': 'C 限定來源問答與引用', 'D': 'D 閱讀工作區介面',
           'E': 'E 帳號與資料', 'F': 'F 分類與偏好', 'G': 'G 長文導讀', 'H': 'H 圖像解讀',
           'I': 'I GraphRAG 關聯圖', 'J': 'J 1→100 擴充', 'S': 'S 共用底線'}
SRSFILE = {s['module']: s['srs'] for s in S.values()}
ROLEMAP = {'PM': 'role:PM', 'BE': 'role:BE', 'EXT': 'role:EXT', 'AI': 'role:AI', 'UX': 'role:UX',
           'QA': 'role:QA', 'ARCH': 'role:ARCH', 'USER': 'role:USER'}
MS_OF = {'M2': 'M2', 'M3': 'M3', 'M4': 'M4', '條件式': 'Backlog', 'Backlog': 'Backlog', 'MVP': 'W4', 'M1 結案': 'W4'}

def last_week(w):
    ws = re.findall(r'W\d', w)
    return ws[-1] if ws else 'W4'

def ttype(t):
    if t['id'] in ('5.1.6', '5.1.8'): return ['feat', 'bug']
    o = t['owner']
    if o.startswith('QA') or t['id'] in ('5.1.7', '5.2.2', '6.2.2'): return ['test']
    if o.startswith(('UX', 'ARCH')) and t['id'] not in ('6.1.2', '7.1.2'): return ['docs']
    if o.startswith(('PM', 'USER')) or t['id'] in ('6.1.2', '7.1.2', '7.1.5'): return ['chore']
    return ['feat']

def srs_link(mod):
    f = SRSFILE.get(mod)
    return f'[{os.path.basename(f)}]({DOCS}/{f[5:]})' if f else ''

issues = []   # ordered
def add(key, title, labels, milestone, body, parent=None, blocked=()):
    issues.append(dict(key=key, title=title, labels=sorted(set(labels)), milestone=milestone, body=body,
                       parent=parent, blocked=list(dict.fromkeys(blocked))))

FOOT = ('\n\n---\n來源：[WBS 開發計劃]({D}/16_wbs_development_plan.md)、[任務相依圖]({D}/16_wbs_task_dag.html)（下載後用瀏覽器開啟）。'
        '依賴以 GitHub 的 Blocked by 為準。').replace('{D}', DOCS)

# ---------- 1. module epics ----------
for m, name in MODNAME.items():
    sl = [s for s in S.values() if s['module'] == m]
    mvp = [s['id'] for s in sl if s['scope'] == 'mvp']; road = [s['id'] for s in sl if s['scope'] == 'roadmap']
    scope = ['scope:mvp'] if mvp else []
    scope += ['scope:roadmap'] if road else []
    body = (f'## 交付什麼\n\n模組 {name} 的所有切片。需求與 DoD 以 {srs_link(m)} §1.5 為準。\n\n'
            f'## 切片\n\n- MVP：{"、".join(mvp) or "無"}\n- Roadmap：{"、".join(road) or "無"}\n\n'
            '子票會掛在本票下。MVP 範圍的切片標 `scope:mvp`，之後的標 `scope:roadmap`。' + FOOT)
    add(f'EPIC-{m}', f'[{m}] {name}', ['epic', m] + scope, 'W4' if mvp else MS_OF.get(min(s['milestone'] for s in sl), 'Backlog'), body)

# ---------- 2. MVP slice parents (only slices with >= 2 open tasks) ----------
open_t = [t for t in d['tasks'] if t.get('ticket')]
by_slice = defaultdict(list)
for t in open_t: by_slice[t['slice']].append(t['id'])
slice_parent = {}
for sid, ids in by_slice.items():
    if sid not in S or len(ids) < 2: continue
    s = S[sid]
    body = (f'## 交付什麼\n\n{s["title"]}\n\n**DoD（可示範的行為）**：{s["dod"]}\n\n'
            f'## 對應\n\n- 需求：{s["reqs"]}\n- 規格：{srs_link(s["module"])} §1.5 切片 {sid}\n\n'
            f'## 完成條件\n\n- [ ] 本切片的子票全部關閉\n- [ ] DoD 示範通過，列出的 BDD 情境都跑過\n' + FOOT)
    add(f'SLICE-{sid}', f'[{sid}] {s["title"]}', ['slice', s['module'], sid, 'scope:mvp'],
        max(last_week(T[i]['week']) for i in ids), body, parent=f'EPIC-{s["module"]}')
    slice_parent[sid] = f'SLICE-{sid}'

# ---------- 3. MVP work packages, topological order ----------
done = {t['id'] for t in d['tasks'] if t['status'] == '完成'}
remaining = {t['id'] for t in open_t}
order = []
while remaining:
    ready = sorted([i for i in remaining if all(e['src'] in done or e['src'] in order or e['src'] not in remaining | set(order) for e in T[i]['deps'])],
                   key=lambda x: [int(p) for p in x.split('.')])
    assert ready, remaining
    for i in ready:
        if all(e['src'] not in remaining or e['src'] == i for e in T[i]['deps']):
            order.append(i); remaining.discard(i)
REVW = d['review_why']
for i in order:
    t = T[i]; s = S.get(t['slice'])
    mod = s['module'] if s else (t['slice'][0] if re.match(r'^[ABCS]-\d$', t['slice']) else None)
    roles = [ROLEMAP[o.strip()] for o in re.split('[、,]', t['owner']) if o.strip() in ROLEMAP]
    labels = roles + ttype(t) + ['scope:mvp']
    if mod: labels += [mod, t['slice']]
    if t.get('model'): labels += [f'model:{t["model"]}', f'effort:{t["effort"]}']
    if t.get('review'): labels += [f'review:{t["review"]}']
    deps_open = [e for e in t['deps'] if e['src'] not in done]
    dep_notes = [f'- {e["src"]}：{e["note"]}' for e in t['deps'] if e.get('note')]
    run = (f'{t["model"]}（effort {t["effort"]}），{t["dispatch"]}' if t.get('model')
           else ('使用者本人' if t['tier'] == 'HUMAN' else '小金（PM）'))
    rev = f'{t["review"]}：{REVW[t["review"]]}' if t.get('review') else '不經 PR 審查（人工或 PM 工作）'
    body = (f'## 交付什麼\n\n{t["title"]}\n\n'
            + (f'所屬切片 {t["slice"]} 的 DoD：{s["dod"]}\n\n' if s else '')
            + f'## 對應\n\n- WBS：{i}（負責 {t["owner"]}，估計 {t["days"]}d，{t["week"]}）\n'
            + (f'- 規格：{srs_link(mod)} §1.5 切片 {t["slice"]}，需求 {s["reqs"]}\n' if s else '')
            + f'\n## 執行與審查\n\n- 建議執行：{run}\n- 審查等級：{rev}（實際等級以 PR 改到的檔案判定，取較嚴者）\n'
            + ('\n## 依賴說明\n\n' + '\n'.join(dep_notes) + '\n' if dep_notes else '')
            + '\n## 完成條件\n\n- [ ] WBS 列項的內容完成\n- [ ] 實作者在同一張票內補齊單元與整合測試，`scripts/test.sh` 全綠\n'
            + '- [ ] 改動讓 docs 下已填寫的文件失真時，同一個 PR 一起改\n- [ ] PR 以 `Closes #本票` 關票\n' + FOOT)
    parent = slice_parent.get(t['slice']) or (f'EPIC-{mod}' if mod else None)
    add(i, f'[{i}] {t["title"]}', labels, last_week(t['week']), body, parent=parent, blocked=[e['src'] for e in deps_open])

# ---------- 4. M1-close slices (MVP scope, mapped to WBS) ----------
for sid in ('A-5', 'B-7', 'C-3', 'S1-4'):
    s = S[sid]
    body = (f'## 交付什麼\n\n{s["title"]}\n\n**DoD**：{s["dod"]}\n\n## 對應\n\n- 需求：{s["reqs"]}\n- 規格：{srs_link(s["module"])} §1.5 切片 {sid}（M1 結案）\n'
            f'- WBS 目前只部分涵蓋：{"、".join(s["wbs"])}。差額在本票補拆或併入上述工作包。\n\n'
            '## 完成條件\n\n- [ ] DoD 示範通過\n- [ ] 對應的 WBS 工作包關閉，差額有明確歸屬\n' + FOOT)
    add(f'SLICE-{sid}', f'[{sid}] {s["title"]}', ['slice', s['module'], 'scope:mvp', 'role:PM'], 'W4', body,
        parent=f'EPIC-{s["module"]}', blocked=s['wbs'])

# ---------- 5. gates ----------
GATE_EXTRA = {'GATE-M2': ['6.3.3', '5.3.4']}
for gid in ('GATE-M2', 'GATE-M3', 'GATE-I1F', 'GATE-COND'):
    g = G[gid]
    blocked = [x['src'] for x in g['deps']] + GATE_EXTRA.get(gid, [])
    body = (f'## 交付什麼\n\n{g["title"]}。這是啟動閘：條件滿足、本票關閉後，被它擋住的切片才開工。\n\n'
            '## 完成條件\n\n- [ ] 條件逐項有證據（決議、SIT 紀錄或 ADR）\n- [ ] 被擋住的切片在開工前拆成工作包\n' + FOOT)
    add(gid, f'[閘] {g["title"]}', ['gate', 'scope:roadmap', 'status:deferred', 'role:PM', 'role:USER'],
        MS_OF.get(g['milestone'], 'Backlog'), body, blocked=blocked)

# ---------- 6. roadmap slices, topological ----------
road = [s for s in S.values() if s['scope'] == 'roadmap']
placed, rest = set(), {s['id'] for s in road}
while rest:
    ready = sorted([i for i in rest if all(e['src'] not in rest for e in S[i]['deps'])])
    assert ready, rest
    for sid in ready:
        s = S[sid]; rest.discard(sid)
        body = (f'## 交付什麼\n\n{s["title"]}\n\n**DoD（可示範的行為）**：{s["dod"]}\n\n'
                f'## 對應\n\n- 需求：{s["reqs"]}\n- 規格：{srs_link(s["module"])} §1.5 切片 {sid}（SRS 排程：{s["when"]}）\n\n'
                '## 狀態\n\nRoadmap 票，**不在 MVP 範圍**。該里程碑開工前再拆成工作包，屆時才指定模型與審查等級。\n\n'
                + ('## 依賴說明\n\n' + '\n'.join(f'- {e["src"]}：{e.get("note", "")}' for e in s['deps']) + '\n' if s['deps'] else '')
                + FOOT)
        add(f'SLICE-{sid}', f'[{sid}] {s["title"]}', ['slice', s['module'], 'scope:roadmap', 'status:deferred',
            {'M2': 'M2', 'M3': 'M3', 'M4': 'M4'}.get(s['milestone'], 'conditional')],
            MS_OF[s['milestone']], body, parent=f'EPIC-{s["module"]}', blocked=[e['src'] for e in s['deps']])

# normalise blocked keys: slice ids map to SLICE-*, C-2 (MVP slice) maps to its parent
def keyof(x):
    if x in T or x.startswith(('GATE', 'EPIC', 'SLICE')): return x
    return f'SLICE-{x}'
keys = {i['key'] for i in issues}
for i in issues:
    i['blocked'] = [keyof(b) for b in i['blocked']]
    bad = [b for b in i['blocked'] if b not in keys]
    assert not bad, (i['key'], bad)
pos = {i['key']: n for n, i in enumerate(issues)}
for i in issues:
    for b in i['blocked'] + ([i['parent']] if i['parent'] else []):
        assert pos[b] < pos[i['key']], ('order', i['key'], b)
json.dump(issues, open(PLAN, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
labels_needed = sorted({l for i in issues for l in i['labels']})
ms_needed = sorted({i['milestone'] for i in issues})
print('issues', len(issues), {k: sum(1 for i in issues if i['key'].startswith(k)) for k in ('EPIC', 'SLICE', 'GATE')},
      'tasks', sum(1 for i in issues if i['key'][0].isdigit()))
print('labels', labels_needed)
print('milestones', ms_needed)
if not PUBLISH: sys.exit(0)

# ================= publish =================
def gh(*a, inp=None):
    r = subprocess.run(['gh', *a], input=inp, capture_output=True, text=True, encoding='utf-8')
    if r.returncode: raise RuntimeError(' '.join(a[:3]) + ' -> ' + r.stderr.strip())
    return r.stdout.strip()

COLORS = {'scope:mvp': '0e8a16', 'scope:roadmap': 'c5def5', 'status:deferred': 'cccccc', 'review:R0': '4fc1c6',
          'review:R1': 'f7e463', 'review:R2': 'e8452c', 'epic': '3b4fd8', 'slice': '5d6aa3', 'gate': 'b60205'}
DESC = {'scope:mvp': 'MVP（M1）範圍', 'scope:roadmap': 'MVP 之後的 roadmap', 'status:deferred': '延後，開工前再拆',
        'review:R0': '審查 R0：CI 綠燈自動合併', 'review:R1': '審查 R1：Codex＋PM 決定', 'review:R2': '審查 R2：人工審查',
        'epic': '模組母票', 'slice': '切片票', 'gate': '啟動閘', 'conditional': '條件式，依待決事項啟動'}
have = set(gh('label', 'list', '-R', R, '--limit', '300', '--json', 'name', '-q', '.[].name').splitlines())
for l in labels_needed:
    if l in have: continue
    col = COLORS.get(l) or ('d4c5f9' if l.startswith('model:') else 'fef2c0' if l.startswith('effort:') else
                            '1d76db' if len(l) == 1 else 'c5def5' if '-' in l else 'ededed')
    desc = DESC.get(l) or (f'模組 {MODNAME[l]}' if l in MODNAME else f'切片 {l}' if re.match(r'^[A-Z]\d?-\d+$', l) else l)
    gh('label', 'create', l, '-R', R, '--color', col, '--description', desc); print('label', l, flush=True)
msh = set(gh('api', f'repos/{R}/milestones?state=all&per_page=100', '-q', '.[].title').splitlines())
for m in ms_needed:
    if m not in msh:
        gh('api', f'repos/{R}/milestones', '-f', f'title={m}', '-f', f'description={ {"M2":"M2 閱讀工作區","M3":"M3 圖像與關聯圖","M4":"M4 個人化創作","Backlog":"條件式與待排"}.get(m, m)}')
        print('milestone', m, flush=True)

MAP = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'map.json')  # WBS key -> issue number
num = json.load(open(MAP, encoding='utf-8')) if os.path.exists(MAP) else {}
openi = json.loads(gh('issue', 'list', '-R', R, '--state', 'open', '--limit', '500', '--json', 'number,title'))
by_title = {x['title']: x['number'] for x in openi}
for i in issues:
    if i['key'] in num: continue
    if i['title'] in by_title:
        num[i['key']] = by_title[i['title']]; print('reuse', i['key'], num[i['key']], flush=True); continue
    args = ['issue', 'create', '-R', R, '--title', i['title'], '--body-file', '-', '--milestone', i['milestone'],
            '--label', ','.join(i['labels'])]
    if i['parent']: args += ['--parent', str(num[i['parent']])]
    if i['blocked']: args += ['--blocked-by', ','.join(str(num[b]) for b in i['blocked'])]
    for attempt in range(4):
        try:
            url = gh(*args, inp=i['body']); break
        except RuntimeError as e:
            if attempt == 3: raise
            print('retry', i['key'], e, flush=True); time.sleep(30 * (attempt + 1))
    num[i['key']] = int(url.rstrip('/').split('/')[-1])
    json.dump(num, open(MAP, 'w', encoding='utf-8'), indent=0)
    print(i['key'], '->', num[i['key']], flush=True)
    time.sleep(2)
print('DONE', len(num))
