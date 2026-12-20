#!/usr/bin/env python3
"""Make the public listing page of the steps and their keywords: specdeck/prompts/index.html

  python3 keywords/listing.py

A plain web page (no scripts, nothing to edit) made from keywords.json and generated.json, so it cannot go stale:
run it whenever keywords.json changes, together with apply.py and build.py.
"""
import html, json
from pathlib import Path

here = Path(__file__).resolve().parent
out = here.parent.parent / 'prompts' / 'index.html'
ops = json.loads((here / 'keywords.json').read_text(encoding='utf-8'))['operations']
gen = json.loads((here / 'generated.json').read_text(encoding='utf-8'))
e = html.escape

def docs_url(dotted):
    return f'https://pandas.pydata.org/docs/reference/api/{dotted}.html'

parts = ['''<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Spec Deck: steps and their keywords</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;max-width:52em;margin:2em auto;padding:0 1em;color:#222}
h1{margin-bottom:.2em}h2{margin:1.8em 0 .1em}table{border-collapse:collapse;width:100%;margin:.6em 0}
th,td{border:1px solid #ccc;padding:.35em .6em;text-align:left;vertical-align:top}th{background:#f2f2f2}
td:first-child{font-weight:600;white-space:nowrap}code{background:#f4f4f4;padding:0 .25em}.sub{color:#555;font-size:14px}
.box{background:#f6f6f6;border:1px solid #ddd;border-radius:4px;padding:.5em .8em;font:14px ui-monospace,monospace;white-space:pre}
</style>
<h1>Spec Deck: steps and their keywords</h1>
<p>In Spec Deck you describe each step of a data program as a box. When you add a step such as <b>Group by</b>, its box
starts with a few <b>keywords</b> to fill in: the words before the colons. The AI that writes your notebook reads them,
so use them as they are. <a href="../">Back to Spec Deck</a>.</p>
<p><b>input</b> and <b>output</b> say what a step takes in and what it makes. The word in parentheses is the kind of thing:
<code>input (dataframe): raw</code>, <code>output (number): p_value</code>. Older decks that use <code>from:</code> and
<code>new dataframe:</code> still work.</p>''']
for name, op in ops.items():
    g = gen[name]
    link = f'<a href="{e(docs_url(op["library"]))}">{e(op["library"])}</a>'
    parts.append(f'<h2>{e(name)}</h2><div class="sub">Uses {link} (from {e(g["library_version"])})</div>')
    if op['prefill'] and op['keywords']:
        box = '\n'.join(k['shown'] + ': ' for k in op['keywords'])
        parts.append(f'<p>A new box starts with:</p><div class="box">{e(box)}</div>')
        parts.append('<table><tr><th>Keyword</th><th>What to write</th><th>Library parameter</th></tr>')
        for k in op['keywords']:
            parts.append(f'<tr><td>{e(k["shown"])}:</td><td>{e(k["help"])}</td><td>{e(k["maps_to"]) if k["maps_to"] else ""}</td></tr>')
        parts.append('</table>')
    else:
        parts.append('<p>A box for this step starts empty: describe what you want in your own words, naming the columns exactly.</p>')
parts.append('<p class="sub" style="margin-top:2em">This page is made from the same keyword list the tool is built from.</p>')
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text('\n'.join(parts) + '\n', encoding='utf-8')
print('wrote', out)
