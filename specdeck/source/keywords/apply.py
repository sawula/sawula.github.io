#!/usr/bin/env python3
"""Write the pre-filled keyword lines of each step into ../prompts.json, from keywords.json.

  python3 keywords/apply.py           # update prompts.json
  python3 keywords/apply.py --check   # change nothing; exit 1 if prompts.json is out of step with keywords.json

Only the text after ':=' in entries like "Group by:=input (dataframe): \\ngroup: ..." is touched. Nothing else in prompts.json changes.
"""
import json, re, sys
from pathlib import Path

here = Path(__file__).resolve().parent
path = here.parent / 'prompts.json'
ops = json.loads((here / 'keywords.json').read_text(encoding='utf-8'))['operations']

ROLES = {'in': 'input', 'out': 'output'}   # the words js/07-drawing.js and js/12-ai-text.js read

def prefill(op):
    for k in op['keywords']:
        role = k.get('role')
        base = re.sub(r'\s*\(.*\)\s*$', '', k['shown']).strip().lower()
        if role and base != ROLES[role]:
            raise SystemExit(f"keywords.json: '{k['shown']}' is read by the tool's code, so it must start with {ROLES[role]} (any word in brackets after it is free)")
        if not role and base in ROLES.values():
            raise SystemExit(f"keywords.json: '{k['shown']}' is a word the tool's code reads: give it role 'in' or 'out'")
    return _prefill(op)

def _prefill(op):
    return '\n'.join(k['shown'] + ': ' + k.get('value', '') for k in op['keywords'])   # "value": what the line starts out saying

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
kit = walk(json.loads(old))
# each kind of step is a box label; its menu ("*") lists that kind's steps, in keywords.json order, then a Check box
spec = json.loads((here / 'keywords.json').read_text(encoding='utf-8'))
EMOJI = {'DATA': '🟦', 'PREPROCESS': '🟩', 'SUMMARIZE': '🟨', 'VISUALIZE': '🟪', 'MODEL': '🟧', 'CHECK': '🟫'}
CHECK = '>Check|CHECK=' + '\n'.join(k['shown'] + ': ' for k in ops['Check']['keywords'] if not k.get('role'))
for kind in spec['kinds']:
    kit['prompts'].pop(kind.lower(), None)
kit['prompts'].pop('step', None)
for op in ops.values():
    if op.get('parent'):
        kit['prompts'].pop(op['parent'].lower(), None)
steps = {n: op for n, op in ops.items() if not op.get('parent')}   # a step with a "parent" is a part of that step (a box inside it), not a step of its own
used = [k for k in spec['kinds'] if any(op['kind'] == k for op in steps.values())]
for kind in used:
    kit['prompts'][kind.lower()] = [name + ':=' + prefill(op) if op['prefill'] and op['keywords'] else name + ':' for name, op in steps.items() if op['kind'] == kind] + ([] if kind == 'CHECK' else [CHECK])
for parent in sorted({op['parent'] for op in ops.values() if op.get('parent')}):
    assert parent in steps, parent + ' has parts but is not a step'
    kit['prompts'][parent.lower()] = ['>' + name + '|' + op['kind'] + '=' + prefill(op) for name, op in ops.items() if op.get('parent') == parent] + [CHECK]
kit['prompts']['function'] = [CHECK if p.startswith('>Check') else p for p in kit['prompts']['function']]
labels = [l for l in kit['labels'] if l[0] != 'Step' and l[0] not in spec['kinds']]
kit['labels'] = [[k, spec['kinds'][k], EMOJI[k]] for k in used] + labels
# which kind a step is, for filling a box's label when a step is picked
kit.pop('family', None); kit.pop('stepFamily', None)
kit['kinds'] = spec['kinds']
kit['stepKind'] = {name.lower(): op['kind'] for name, op in steps.items()}
assert all(k in spec['kinds'] for k in kit['stepKind'].values()), 'a step has a kind that is not in "kinds"'
new = json.dumps(kit, indent=1, ensure_ascii=False)
if '--check' in sys.argv:
    print('prompts.json is in step with keywords.json' if new == old else 'prompts.json is OUT of step: run keywords/apply.py')
    sys.exit(0 if new == old else 1)
path.write_text(new, encoding='utf-8')
print('prompts.json updated' if new != old else 'prompts.json already in step (no change)')
