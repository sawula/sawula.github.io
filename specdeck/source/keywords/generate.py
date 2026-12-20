#!/usr/bin/env python3
"""Read parameter names, defaults and one-line descriptions from the libraries into generated.json.

  python3 keywords/generate.py

Needs the libraries installed (pandas, ...). The result is not edited by hand: it is a snapshot of what the
installed version offers. Edit keywords.json instead.
"""
import importlib, inspect, json, re, sys
from pathlib import Path

here = Path(__file__).resolve().parent
ops = json.loads((here / 'keywords.json').read_text(encoding='utf-8'))['operations']

def resolve(dotted):
    parts = dotted.split('.')
    for i in range(len(parts) - 1, 0, -1):
        try:
            obj = importlib.import_module('.'.join(parts[:i]))
        except ImportError:
            continue
        for p in parts[i:]:
            obj = getattr(obj, p)
        return obj
    raise ImportError(dotted)

def docs(obj):
    """{parameter: first sentence of its description} from a numpydoc 'Parameters' section."""
    text = inspect.getdoc(obj) or ''
    m = re.search(r'\nParameters\n-+\n(.*?)(?:\n\w[\w ]*\n-{3,}\n|\Z)', '\n' + text, re.S)
    out, name, buf = {}, None, []
    def flush():
        if name:
            s = ' '.join(buf).strip()
            out[name] = re.split(r'(?<=[.!?])\s', s)[0] if s else ''
    for line in (m.group(1) if m else '').split('\n'):
        head = re.match(r'^(\*{0,2}\w+)(?:\s*:\s*.*)?$', line)
        if head and not line.startswith(' '):
            flush(); name, buf = head.group(1), []
        elif name and line.strip():
            buf.append(line.strip())
    flush()
    return out

def snapshot(dotted):
    obj = resolve(dotted)
    lib = dotted.split('.')[0]
    version = importlib.import_module(lib).__version__
    d = docs(obj)
    params = []
    for p in inspect.signature(obj).parameters.values():
        if p.name == 'self':
            continue
        key = ('**' if p.kind is p.VAR_KEYWORD else '*' if p.kind is p.VAR_POSITIONAL else '') + p.name
        default = None if p.default is p.empty else repr(p.default)
        params.append({'name': key, 'default': default, 'doc': d.get(key) or d.get(p.name, '')})
    return {'library_version': f'{lib} {version}', 'parameters': params}

if __name__ == '__main__':
    result = {name: dict(library=o['library'], **snapshot(o['library'])) for name, o in ops.items()}
    (here / 'generated.json').write_text(json.dumps(result, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    print('wrote generated.json:', ', '.join(f"{n} ({len(v['parameters'])} parameters)" for n, v in result.items()))
