#!/usr/bin/env python3
"""Write the pre-filled keyword lines of each step into ../prompts.json, from keywords.json.

  python3 keywords/apply.py           # update prompts.json
  python3 keywords/apply.py --check   # change nothing; exit 1 if prompts.json is out of step with keywords.json

Only the text after ':=' in entries like "Group by:=from: \\ngroup: ..." is touched. Nothing else in prompts.json changes.
"""
import json, re, sys
from pathlib import Path

here = Path(__file__).resolve().parent
path = here.parent / 'prompts.json'
ops = json.loads((here / 'keywords.json').read_text(encoding='utf-8'))['operations']

ROLES = {'in': ('input', 'from'), 'out': ('output', 'new dataframe')}   # the words js/07-drawing.js and js/12-ai-text.js read (older decks: from, new dataframe)

def prefill(op):
    for k in op['keywords']:
        role = k.get('role')
        base = re.sub(r'\s*\(.*\)\s*$', '', k['shown']).strip().lower()
        if role and base not in ROLES[role]:
            raise SystemExit(f"keywords.json: '{k['shown']}' is read by the tool's code, so it must start with one of {ROLES[role]} (any word in brackets after it is free)")
        if not role and base in sum(ROLES.values(), ()):
            raise SystemExit(f"keywords.json: '{k['shown']}' is a word the tool's code reads: give it role 'in' or 'out'")
    return _prefill(op)

def _prefill(op):
    return '\n'.join(k['shown'] + ': ' for k in op['keywords'])

def fix(entry):
    m = re.match(r'^([^:=]+):=(.*)$', entry, re.S)
    if not m or m.group(1) not in ops:
        return entry
    op = ops[m.group(1)]
    if not op['prefill'] or not op['keywords']:
        raise SystemExit(f"{m.group(1)} has a pre-fill in prompts.json but keywords.json says prefill: false or no keywords")
    return m.group(1) + ':=' + prefill(op)

def walk(x):
    if isinstance(x, list):
        return [fix(i) if isinstance(i, str) else walk(i) for i in x]
    if isinstance(x, dict):
        return {k: walk(v) for k, v in x.items()}
    return x

old = path.read_text(encoding='utf-8')
new_obj = walk(json.loads(old))
# prompts.json is written with a fixed style: reuse the old text and swap only the changed strings
new = old
def swap(o, n):
    global new
    if isinstance(o, list):
        for x, y in zip(o, n):
            swap(x, y)
    elif isinstance(o, dict):
        for k in o:
            swap(o[k], n[k])
    elif isinstance(o, str) and o != n:
        a, b = json.dumps(o, ensure_ascii=False), json.dumps(n, ensure_ascii=False)
        assert a in new or b in new, 'cannot find the old text to replace'
        new = new.replace(a, b)
swap(json.loads(old), new_obj)
in_menu = set(re.findall(r'"([^"]*?):=', old))
for name, o in ops.items():
    if o['prefill'] and o['keywords'] and name not in in_menu:
        print(f"note: step '{name}' has keywords but is not in any box type's list in prompts.json, so it will not appear in the tool's menu yet")
if '--check' in sys.argv:
    print('prompts.json is in step with keywords.json' if new == old else 'prompts.json is OUT of step: run keywords/apply.py')
    sys.exit(0 if new == old else 1)
path.write_text(new, encoding='utf-8')
print('prompts.json updated' if new != old else 'prompts.json already in step (no change)')
