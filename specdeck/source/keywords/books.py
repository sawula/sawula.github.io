#!/usr/bin/env python3
"""Make books.json: which library functions the Python Data Science Handbook and the Data 8 textbook call, how often,
and whether each one is already a step in keywords.json, could be added as one (it is in inventory.json), or is missing.

  python3 keywords/books.py HANDBOOK_NOTEBOOKS_DIR DATA8_DIR

Reads the code cells of every .ipynb under the two folders (names only: nothing of the books is copied).
A call like np.random.choice(...) is a function; a call like table.where(...) is a method, matched by its name
against the libraries the book uses.
"""
import ast, builtins, json, re, sys
from collections import Counter, defaultdict
from pathlib import Path

here = Path(__file__).resolve().parent
inv = json.loads((here / 'inventory.json').read_text(encoding='utf-8'))
ops = json.loads((here / 'keywords.json').read_text(encoding='utf-8'))['operations']

ALIASES = {'pandas': 'pandas', 'numpy': 'numpy', 'scipy': 'scipy', 'sklearn': 'sklearn', 'altair': 'altair'}
LIB_OF = {'pandas': 'pandas', 'sklearn': 'scikit-learn', 'altair': 'altair', 'keras': 'keras', 'numpy': 'numpy', 'scipy': 'scipy', 'datascience': 'datascience'}
# which libraries a book's method calls are looked for in, in order
PREFER = {'handbook': ['pandas', 'scikit-learn', 'numpy', 'scipy'], 'data8': ['datascience', 'numpy', 'scipy', 'pandas']}
NOT_PLANNED = ('matplotlib', 'seaborn', 'IPython', 'mpl_toolkits', 'plotly', 'bokeh', 'holoviews')   # charts are drawn with Altair; the rest is the notebook tool, not the analysis
PYTHON_NAMES = set(dir(builtins)) | set(dir(str)) | set(dir(list)) | set(dir(dict)) | set(dir(set)) | set(dir(tuple))

# Calls decided by hand after looking at every 'missing' name (12-21). Method names are matched without their object.
MPL_METHODS = set('''plot text scatter axis savefig imshow set_title subplots_adjust set_major_formatter set_ylim set_xlim annotate legend
set_ylabel add_subplot set_major_locator set_visible add_patch add_axes set_xlabel scatter3D grid view_init contour set_label
set_minor_locator hlines get_xlim get_ylim get_ticklines add_artist set_minor_formatter set_color set_zlabel plot_surface plot_trisurf
suptitle contourf pcolorfast vlines set_alpha get_supported_filetypes invert_yaxis invert_xaxis get_major_locator get_minor_locator
get_major_formatter get_minor_formatter set_axisbelow tick_bottom tick_left tick_params get_xticklabels get_yticklabels plot3D contour3D
plot_wireframe set_zlim set_axis_labels set_xticklabels set_ylabels add_legend set_clim semilogx add_collection3d set_facecolor
set_zlim3d colorbar set_ticks fill_between add_collection map_table'''.split())    # drawing and styling: charts are Altair here
OWN_CODE = set('_repr_html_ _gauss_basis evaluate decode read findall toarray'.split())    # a student's own helper or plain Python, not a step
D8_PREDICATES = set('equal_to not_equal_to above below above_or_equal_to below_or_equal_to not_below containing contained_in'.split())  # the condition in Filter rows

def short(path):
    return path.rsplit('.', 1)[-1]

known = {}                       # path -> library, for every inventory item
by_short = defaultdict(list)     # method name -> [(library, path)]
for lib, v in inv.items():
    for it in v['items']:
        known[it['name']] = lib
        by_short[short(it['name'])].append((lib, it['name']))
stepped = {op['library'] for op in ops.values()}

def cells(path):
    nb = json.loads(path.read_text(encoding='utf-8'))
    for c in nb.get('cells', []):
        if c.get('cell_type') == 'code':
            src = ''.join(c['source']) if isinstance(c['source'], list) else c['source']
            yield '\n'.join('' if re.match(r'\s*[%!?]', l) or l.rstrip().endswith('?') else l for l in src.split('\n'))

def scan(folder, book):
    calls, skipped, ncells = Counter(), 0, 0
    first = {}
    for nb in sorted(Path(folder).rglob('*.ipynb')):
        if '.ipynb_checkpoints' in str(nb):
            continue
        try:
            gen = list(cells(nb))
        except Exception:
            continue
        mods = {}                # alias -> dotted module   (import numpy as np)
        direct = {}              # name -> dotted path      (from sklearn.cluster import KMeans)
        star = set()             # modules imported with *
        for src in gen:
            ncells += 1
            try:
                tree = ast.parse(src)
            except SyntaxError:
                skipped += 1
                continue
            for n in ast.walk(tree):
                if isinstance(n, ast.Import):
                    for a in n.names:
                        mods[a.asname or a.name.split('.')[0]] = a.name if a.asname else a.name.split('.')[0]
                elif isinstance(n, ast.ImportFrom) and n.module:
                    for a in n.names:
                        if a.name == '*':
                            star.add(n.module)
                        else:
                            direct[a.asname or a.name] = n.module + '.' + a.name
            for n in ast.walk(tree):
                if not isinstance(n, ast.Call):
                    continue
                f = n.func
                key = None
                if isinstance(f, ast.Name):
                    if f.id in direct:
                        key = ('function', direct[f.id])
                    elif any(f.id in dir_of(m) for m in star):
                        key = ('function', next(m for m in star if f.id in dir_of(m)) + '.' + f.id)
                elif isinstance(f, ast.Attribute):
                    chain, cur = [f.attr], f.value
                    while isinstance(cur, ast.Attribute):
                        chain.append(cur.attr)
                        cur = cur.value
                    if isinstance(cur, ast.Name) and (cur.id in mods or cur.id in direct):
                        root = mods.get(cur.id) or direct[cur.id]
                        key = ('function', '.'.join([root] + chain[::-1]))
                    else:
                        key = ('method', '.' + f.attr)
                if key:
                    calls[key] += 1
                    first.setdefault(key, nb.name)
    return calls, first, ncells, skipped

_dir_cache = {}
def dir_of(mod):
    if mod not in _dir_cache:
        try:
            _dir_cache[mod] = set(dir(__import__(mod, fromlist=['_'])))
        except Exception:
            _dir_cache[mod] = set()
    return _dir_cache[mod]

def classify(kind, name, book):
    """-> (status, library, path): step, add (in the inventory), missing, or not planned / python itself"""
    if kind == 'function':
        if name == 'pandas.datetime':     # removed from pandas; the notebook means Python's datetime
            return 'python', '', name
        root = name.split('.')[0]
        if root in NOT_PLANNED:
            return 'not planned', root, name
        top = {'sklearn': 'sklearn', 'pandas': 'pandas', 'numpy': 'numpy', 'scipy': 'scipy', 'altair': 'altair', 'keras': 'keras', 'datascience': 'datascience'}.get(root)
        if not top:
            return 'python', '', name
        path = name
        if path in known or path.replace('sklearn.', 'sklearn.') in known:
            return ('step' if path in stepped else 'add'), LIB_OF[top], path
        # a function that lives deeper than where the book imports it from (sklearn.linear_model.LinearRegression) or re-exported
        tail = [p for lib, p in by_short[short(name)] if p.split('.')[0] == top or LIB_OF.get(top) == lib]
        if tail:
            return ('step' if any(p in stepped for p in tail) else 'add'), LIB_OF[top], tail[0]
        return 'missing', LIB_OF[top], name
    n = name[1:]
    if n in MPL_METHODS:
        return 'not planned', 'matplotlib', name
    if n in OWN_CODE:
        return 'python', '', name
    if book == 'data8' and n in D8_PREDICATES:
        return 'add', 'datascience', 'datascience.are.' + n
    cand = [(lib, p) for lib, p in by_short.get(n, []) if lib in PREFER[book]]
    cand.sort(key=lambda c: PREFER[book].index(c[0]))
    if cand:
        return ('step' if any(p in stepped for _, p in cand) else 'add'), cand[0][0], cand[0][1]
    if n in PYTHON_NAMES:
        return 'python', '', name
    return 'missing', '', name

def main(hb, d8):
    out, summary = {}, {}
    for book, folder in (('handbook', hb), ('data8', d8)):
        calls, first, ncells, skipped = scan(folder, book)
        rows = []
        for (kind, name), n in calls.most_common():
            status, lib, path = classify(kind, name, book)
            rows.append({'name': name, 'kind': kind, 'count': n, 'status': status, 'library': lib, 'path': path, 'in': first[(kind, name)]})
        out[book] = rows
        c = Counter()
        for r in rows:
            c[r['status']] += r['count']
        distinct = Counter(r['status'] for r in rows)
        summary[book] = {'cells': ncells, 'cells_not_parsed': skipped, 'calls': dict(c), 'distinct': dict(distinct)}
    (here / 'books.json').write_text(json.dumps({'summary': summary, 'books': out}, ensure_ascii=False, indent=0) + '\n', encoding='utf-8')
    print(json.dumps(summary, indent=1))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
