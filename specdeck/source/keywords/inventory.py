#!/usr/bin/env python3
"""Make inventory.json: every public function and class of pandas, scikit-learn, Altair, Keras, NumPy, SciPy (stats) and datascience (Data 8's Table), with parameter
names, defaults and one-line descriptions. The editor searches this to add a step from any function.

  python3 keywords/inventory.py

Needs the libraries installed (`pip install datascience` for Data 8's) (Keras needs a backend: KERAS_BACKEND=jax with jax installed is enough).
The result is a snapshot of the installed versions; do not edit it. Edit keywords.json instead.
"""
import importlib, inspect, json, os, re, warnings
from pathlib import Path

os.environ.setdefault('KERAS_BACKEND', 'jax')
warnings.filterwarnings('ignore')
here = Path(__file__).resolve().parent

def first_sentence(text, limit=220):
    text = re.sub(r'\s+', ' ', (text or '').strip())
    text = re.sub(r'^default \S+ ', '', text)                       # numpydoc "default 'inner' Type of ..." run-on
    text = re.sub(r':\w+:`~?([^`]+)`', r'\1', text)                  # :class:`MarkDef` -> MarkDef
    text = re.sub(r'`([^`<]+?)(?: <[^>]*>)?`_{0,2}', r'\1', text)    # `name <url>`__ -> name
    s = re.split(r'(?<=[.!?])\s', text)[0] if text else ''
    return s if len(s) <= limit else s[:limit - 1].rstrip() + '…'

def param_docs(obj):
    """{parameter: first sentence} from a numpydoc 'Parameters' section or a Google-style 'Args:' section."""
    text = inspect.getdoc(obj) or ''
    out = {}
    m = re.search(r'\n(?:Parameters\n-+|Args:)\n(.*?)(?:\n\w[\w ]*\n-{3,}\n|\n(?:Returns|Raises|Example|Examples|Notes|Attributes|Call arguments|Input shape|Output shape|Reference|References|Methods?)\b|\Z)', '\n' + text, re.S)
    if not m:
        return out
    name, buf = None, []
    def flush():
        if name:
            out[name] = first_sentence(' '.join(buf))
    for line in m.group(1).split('\n'):
        numpy_head = re.match(r'^(\*{0,2}\w+)(?:\s*:\s*.*)?$', line)
        google_head = re.match(r'^ {0,4}(\*{0,2}\w+)(?: \([^)]*\))?: ?(.*)$', line)
        if numpy_head and not line.startswith(' '):
            flush(); name, buf = numpy_head.group(1), []
        elif google_head and (len(line) - len(line.lstrip())) <= 4 and not (name and numpy_style):
            flush(); name, buf = google_head.group(1), [google_head.group(2)]
        elif name and line.strip():
            buf.append(line.strip())
    flush()
    return out

numpy_style = False

def describe(path, obj):
    global numpy_style
    target = obj.__init__ if inspect.isclass(obj) else obj
    try:
        sig = inspect.signature(obj if inspect.isclass(obj) else target)
    except (TypeError, ValueError):
        return None
    doc = inspect.getdoc(obj) or ''
    numpy_style = bool(re.search(r'\nParameters\n-+\n', '\n' + doc)) or bool(re.search(r'\nParameters\n-+\n', '\n' + (inspect.getdoc(target) or '')))
    pd_ = param_docs(obj) or param_docs(target)
    params = []
    for p in sig.parameters.values():
        if p.name in ('self', 'cls'):
            continue
        key = ('**' if p.kind is p.VAR_KEYWORD else '*' if p.kind is p.VAR_POSITIONAL else '') + p.name
        d = None if p.default is p.empty else repr(p.default)
        if d and (d.startswith('<') or 'Undefined' in d):
            d = None
        params.append([key, d, pd_.get(key) or pd_.get(p.name, '')])
    summary = first_sentence(doc.split('\n\n')[0].replace('\n', ' '))
    return {'name': path, 'doc': summary, 'params': params, 'class': inspect.isclass(obj)}

def public(obj):
    return [n for n in dir(obj) if not n.startswith('_')]

def collect(label, roots):
    """roots: list of (prefix, object, only_callables_from_module_or_None)"""
    items, seen = [], set()
    for prefix, obj, kind in roots:
        for n in public(obj):
            try:
                member = getattr(obj, n)
            except Exception:
                continue
            if kind == 'functions' and not inspect.isfunction(member):
                continue
            if kind == 'methods' and not (callable(member) and not inspect.isclass(member)):
                continue
            if kind == 'classes' and not inspect.isclass(member):
                continue
            if kind == 'both' and not (inspect.isfunction(member) or inspect.isclass(member)):
                continue
            if kind == 'callables' and not (callable(member) and not isinstance(member, type(inspect)) and (inspect.isroutine(member) or inspect.isclass(member) or hasattr(member, 'reduce'))):
                continue
            path = f'{prefix}.{n}'
            if path in seen:
                continue
            seen.add(path)
            d = describe(path, member)
            if d and d['params']:
                items.append(d)
    return items

def build():
    result = {}
    import pandas as pd
    from pandas.api.typing import DataFrameGroupBy
    result['pandas'] = {'version': pd.__version__, 'items':
        collect('pandas', [('pandas', pd, 'functions'), ('pandas', pd, 'classes'), ('pandas.DataFrame', pd.DataFrame, 'methods'),
                           ('pandas.Series', pd.Series, 'methods'), ('pandas.core.groupby.DataFrameGroupBy', DataFrameGroupBy, 'methods')])}
    import sklearn
    from sklearn.utils import all_estimators
    est = [(f'sklearn.{cls.__module__.split(".")[1]}.{name}', cls) for name, cls in all_estimators()]
    items = [d for path, cls in est if (d := describe(path, cls)) and d['params']]
    mods = ['metrics', 'model_selection', 'preprocessing', 'feature_selection', 'inspection', 'datasets']
    for m in mods:
        mod = importlib.import_module(f'sklearn.{m}')
        items += collect(f'sklearn.{m}', [(f'sklearn.{m}', mod, 'functions')])
    # the methods every estimator has (fit, predict, ...), shown once under sklearn.estimator
    from sklearn.linear_model import LogisticRegression
    from sklearn.decomposition import PCA
    items += collect('sklearn.estimator', [('sklearn.estimator', LogisticRegression, 'methods'), ('sklearn.estimator', PCA, 'methods')])
    result['scikit-learn'] = {'version': sklearn.__version__, 'items': items}
    import altair as alt
    chart = [('altair.Chart', alt.Chart, 'methods'), ('altair', alt, 'functions')]
    items = collect('altair', chart)
    for ch in ['X', 'Y', 'Color', 'Size', 'Shape', 'Opacity', 'Tooltip', 'Text', 'Row', 'Column', 'Facet', 'Detail', 'Order', 'X2', 'Y2', 'Theta', 'Radius', 'Angle', 'Fill', 'Stroke', 'StrokeWidth', 'StrokeDash', 'Href', 'Latitude', 'Longitude']:
        c = getattr(alt, ch, None)
        if c and (d := describe(f'altair.{ch}', c)) and d['params']:
            items.append(d)
    result['altair'] = {'version': alt.__version__, 'items': items}
    import keras
    ks = []
    for sub in ['layers', 'models', 'optimizers', 'losses', 'metrics', 'callbacks', 'regularizers', 'initializers', 'activations', 'preprocessing', 'utils']:
        mod = getattr(keras, sub, None) or importlib.import_module(f'keras.{sub}')
        ks += collect(f'keras.{sub}', [(f'keras.{sub}', mod, 'both')])
    result['keras'] = {'version': keras.__version__, 'items': ks}
    import numpy as np
    items = collect('numpy', [('numpy', np, 'callables'), ('numpy.random', np.random, 'methods'), ('numpy.ndarray', np.ndarray, 'methods')])
    items += collect('numpy', [('numpy.random.Generator', np.random.Generator, 'methods')])
    result['numpy'] = {'version': np.__version__, 'items': items}
    import scipy, scipy.stats
    result['scipy'] = {'version': scipy.__version__, 'items': collect('scipy.stats', [('scipy.stats', scipy.stats, 'functions')])}
    import datascience as ds
    result['datascience'] = {'version': ds.__version__, 'items':
        collect('datascience', [('datascience.Table', ds.Table, 'methods'), ('datascience', ds, 'both'), ('datascience.are', ds.predicates, 'functions')])}
    return result

if __name__ == '__main__':
    inv = build()
    (here / 'inventory.json').write_text(json.dumps(inv, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    for lib, v in inv.items():
        print(f"{lib} {v['version']}: {len(v['items'])} functions/classes, {sum(len(i['params']) for i in v['items'])} parameters")
    print('inventory.json', (here / 'inventory.json').stat().st_size // 1024, 'KB')
