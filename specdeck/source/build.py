#!/usr/bin/env python3
"""Put the source files together into the one file that gets published.

  python3 build.py                    # writes index.html, stamped with today's date and time
  python3 build.py out.html NAME      # writes out.html with build name NAME
"""
import json, sys, time
from pathlib import Path

here = Path(__file__).resolve().parent
read = lambda p: (here / p).read_text(encoding='utf-8')

def build(name):
    kit = json.loads(read('prompts.json'))
    kit_js = json.dumps(kit, separators=(',', ':'), ensure_ascii=False).replace('</', '<\\/')
    scripts = ''.join(read(p.relative_to(here)) for p in sorted((here / 'js').glob('*.js')))
    assert scripts.count('__PROMPTS__') == 1, 'js/ must contain __PROMPTS__ exactly once'
    scripts = '(function(){\n' + scripts.replace('__PROMPTS__', kit_js, 1) + '})();'
    page = read('page.html').replace('/*BUILD*/', name)
    page = page.replace('/*STYLE*/', read('style.css').rstrip('\n'), 1)
    return page.replace('/*SCRIPT*/', scripts, 1)

if __name__ == '__main__':
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else here / 'index.html'
    name = sys.argv[2] if len(sys.argv) > 2 else time.strftime('web-%m%d-%H%M')
    out.write_text(build(name), encoding='utf-8')
    print('wrote', out, 'build', name)
