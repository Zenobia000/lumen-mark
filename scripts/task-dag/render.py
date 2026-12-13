"""Render the task DAG page: python -I render.py dag.json template.html out.html [map.json]"""
import json, sys, os
dag, tpl, out = sys.argv[1:4]
d = json.load(open(dag, encoding='utf-8'))
for t in d['tasks']: t.pop('deps_raw', None)
for s in d['slices']: s['dod'] = s['dod'][:220]
if len(sys.argv) > 4 and os.path.exists(sys.argv[4]):
    d['issues'] = json.load(open(sys.argv[4], encoding='utf-8'))
j = json.dumps(d, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
open(out, 'w', encoding='utf-8', newline='\n').write(open(tpl, encoding='utf-8').read().replace('__DATA__', j))
print('wrote', out, len(d.get('issues', {})), 'issue links')
