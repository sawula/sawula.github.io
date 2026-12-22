#!/usr/bin/env python3
"""Make generated.json: for each step in keywords.json, the library function's parameters, taken from inventory.json.

  python3 keywords/generate.py

Run keywords/inventory.py first (needs the libraries installed) if you want newer library versions; this script itself
only reads files. generated.json is a snapshot; do not edit it. Edit keywords.json instead.
"""
import json
from pathlib import Path

here = Path(__file__).resolve().parent
ops = json.loads((here / 'keywords.json').read_text(encoding='utf-8'))['operations']
inv = json.loads((here / 'inventory.json').read_text(encoding='utf-8'))
index = {i['name']: (lib, v['version'], i) for lib, v in inv.items() for i in v['items']}

result = {}
for name, op in ops.items():
    if op['library'] not in index:
        raise SystemExit(f"keywords.json: step '{name}' uses {op['library']}, which is not in inventory.json (run inventory.py, or check the name)")
    lib, version, item = index[op['library']]
    result[name] = {'library': op['library'], 'library_version': f'{lib} {version}',
                    'parameters': [{'name': p[0], 'default': p[1], 'doc': p[2]} for p in item['params']]}
(here / 'generated.json').write_text(json.dumps(result, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
print('wrote generated.json:', ', '.join(f"{n} ({len(v['parameters'])} parameters)" for n, v in result.items()))
