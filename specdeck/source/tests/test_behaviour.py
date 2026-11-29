"""Behaviour test: run the same scripted session on two builds and compare everything it produces.

  python3 tests/test_behaviour.py OLD.html NEW.html      # fails if anything differs
Needs: pip install playwright, and Google Chrome (set CHROME to its path).
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright

CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
MODES = {'notebook': (True,), 'tab': (False,)}.get(os.environ.get('MODE'), (True, False))
DECK = """# Test deck
- Goal: aim @(40,0) 220x130
  compare things
- Data: source @(0,230) 260x220
  - Source @(20,300) 220x130
    a csv file
- Process: clean @(320,230) 220x140
- Data viz: charts @(580,230) 280x410
  - chart one @(600,300) 220x150
    stacked bar
  - chart two (collapsed) @(600,466) 220x130

Flow: source → clean
Flow: clean → charts
"""
PARENT = """<style>body{margin:0}</style><iframe id=f allow="clipboard-write" style="width:1200px;height:800px;border:0"></iframe><script>
const f=document.getElementById('f');window.last='';addEventListener('message',e=>{if(e.data.specdeck==='ready')f.contentWindow.postMessage({specdeck:'load',text:DECK},'*');else if(e.data.specdeck==='decks')window.last=e.data.text});f.src='/page.html?nb=1'</script>"""

def tidy(s):
    s = re.sub(r'\d{4}-\d\d-\d\dT[\d:.]+Z', 'TIME', s or '')
    s = re.sub(r'\d{1,2}:\d\d(:\d\d)? ?[AP]M', 'TIME', s)
    return re.sub(r'"(id|parent|a|b)": ?"[^"]*"', r'"\1": "ID"', s)

SNAP = """() => ({
  boxes: [...document.querySelectorAll('#world > [data-id]')].map(e => [e.className, e.style.left, e.style.top, e.style.width, e.style.height, e.innerText.replace(/\\s+/g, ' ')].join('|')).sort(),
  arrows: [...document.querySelectorAll('#links line[marker-end]')].map(l => ['x1','y1','x2','y2'].map(a => Math.round(l.getAttribute(a))).join(',')).sort(),
  bar: (b => b && !b.hidden ? b.innerText : '')(document.getElementById('bar')),
  typing: [...document.querySelectorAll('#world textarea, #world input, #world [contenteditable]')].map(t => t.value ?? t.textContent),
  view: document.getElementById('world').style.transform,
  out: (document.getElementById('out') || {}).value || ''
})"""

def session(browser, html, embedded):
    trace, errors = [], []
    ctx = browser.new_context(viewport={'width': 1200, 'height': 800}, permissions=['clipboard-read', 'clipboard-write'])
    ctx.set_default_timeout(5000)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    parent = PARENT.replace('DECK', json.dumps(DECK))
    ctx.route('http://localhost/**', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=html if 'page.html' in r.request.url else parent))
    page.goto('http://localhost/' if embedded else 'http://localhost/page.html')
    page.wait_for_timeout(1200)
    frame = page.frames[1] if embedded else page.main_frame
    L = frame.locator
    def wait(ms=650): page.wait_for_timeout(ms)
    def box(name):
        return L('#world > [data-id]').filter(has=L('.ttl', has_text=re.compile('^' + re.escape(name) + '$'))).first
    def rect(name): return box(name).bounding_box()
    def mid(name, dy=.5, dx=.5):
        r = rect(name); return r['x'] + r['width'] * dx, r['y'] + r['height'] * dy
    def drag(a, b):
        page.mouse.move(*a); page.mouse.down(); page.mouse.move(*b, steps=10); wait(150)
        trace.append(('during drag', L('.droptgt').count())); page.mouse.up()
    def fit(): L('#fit').click(); wait()
    def menu(name): box(name).locator('.ttl').click(button='right'); wait()
    def step(label, fn):
        try:
            fn(); wait()
            s = frame.evaluate(SNAP)
            s['out'] = tidy(s['out'])
            s['saved'] = tidy(page.evaluate('window.last')) if embedded else ''
            trace.append((label, s))
        except Exception as e:
            trace.append((label, 'STEP FAILED: ' + str(e).split('\n')[0][:200]))
    def load_text():
        L('#menu summary').click(); L('#txtBtn').click(); L('#txt').fill(DECK); L('#addj').click(); wait(); L('#dlgx').click()
    if not embedded:
        step('load deck from text', load_text)
    step('fit', fit)
    step('click selects', lambda: page.mouse.click(*mid('clean')))
    step('right click menu', lambda: menu('clean'))
    step('more', lambda: L('#more').click())
    step('label', lambda: L('#f-label').select_option('Data'))
    step('step number', lambda: (L('#f-step').fill('2'), L('#f-step').press('Tab')))
    step('copy box for gemini', lambda: L('#code').click())
    trace.append(('clipboard', tidy(frame.evaluate('navigator.clipboard.readText()'))))
    step('duplicate', lambda: L('#dup').click())
    step('delete key', lambda: page.keyboard.press('Delete'))
    step('undo', lambda: L('#undo').click())
    step('redo', lambda: L('#redo').click())
    step('fit again', fit)
    step('drag onto plain box', lambda: drag(mid('aim'), mid('clean')))
    step('fit', fit)
    step('drag out', lambda: drag(mid('aim'), (1100, 150)))
    step('fit', fit)
    step('drag into box with boxes', lambda: drag(mid('aim'), mid('source', .82, .55)))
    step('fit', fit)
    step('dblclick inside to describe', lambda: page.mouse.dblclick(rect('charts')['x'] + rect('charts')['width'] - 12, rect('charts')['y'] + rect('charts')['height'] * .6))
    step('type description', lambda: page.keyboard.type('three charts'))
    step('escape', lambda: page.keyboard.press('Escape'))
    step('fit', fit)
    step('dblclick empty adds', lambda: page.mouse.dblclick(1050, 120))
    step('name it', lambda: (page.keyboard.type('fresh'), page.keyboard.press('Enter')))
    step('write body', lambda: (page.keyboard.type('some words that go in the body of the box'), page.keyboard.press('Escape')))
    step('fit', fit)
    step('plus box button', lambda: L('#addCard').click())
    step('name', lambda: (page.keyboard.type('beside'), page.keyboard.press('Enter'), page.keyboard.press('Escape')))
    step('fit', fit)
    step('box plus inside', lambda: box('fresh').locator('[data-add]').click())
    step('name inner', lambda: (page.keyboard.type('inner'), page.keyboard.press('Enter'), page.keyboard.press('Escape')))
    step('fit', fit)
    step('prompts menu', lambda: box('clean').locator('[data-det]').click())
    step('pick prompt', lambda: L('#detmenu button').first.click())
    step('escape', lambda: page.keyboard.press('Escape'))
    step('fit', fit)
    step('menu inside', lambda: menu('fresh'))
    step('menu + inside', lambda: L('#inside').click())
    step('escape', lambda: (page.keyboard.press('Escape'), page.keyboard.press('Escape')))
    step('fit', fit)
    step('wrap', lambda: (menu('beside'), L('#more').click(), L('#wrap').click(), page.keyboard.press('Escape')))
    step('fit', fit)
    step('move into', lambda: (menu('aim'), L('#more').click(), L('#f-par').select_option(label='charts')))
    step('move to top', lambda: L('#f-par').select_option('__top') if L('#f-par').is_visible() else (L('#more').click(), L('#f-par').select_option('__top')))
    step('fit', fit)
    step('fit to its boxes', lambda: (menu('charts'), L('#more').click(), L('#fitbox').click()))
    step('delete with confirm', lambda: (menu('fresh'), L('#del').click(), L('#del').click()))
    step('fit', fit)
    step('collapse one', lambda: box('charts').locator('[data-toggle]').first.click())
    step('expand one', lambda: box('charts').locator('[data-toggle]').first.click())
    step('collapse all', lambda: L('#colAll').click())
    step('expand all', lambda: L('#expAll').click())
    step('fit', fit)
    def arrow():
        page.mouse.click(*mid('aim')); wait(); h = L('.h.link').bounding_box(); drag((h['x'] + h['width'] / 2, h['y'] + h['height'] / 2), mid('clean'))
    step('draw arrow', arrow)
    def pick_arrow():
        # a point on some arrow that no box covers
        pt = frame.evaluate("""() => { for (const l of document.querySelectorAll('[data-lk]')) for (let k = 1; k < 20; k++){
            const m = l.getScreenCTM(), x = +l.getAttribute('x1') + (l.getAttribute('x2') - l.getAttribute('x1')) * k / 20, y = +l.getAttribute('y1') + (l.getAttribute('y2') - l.getAttribute('y1')) * k / 20;
            const sx = m.a * x + m.e, sy = m.d * y + m.f; if (document.elementFromPoint(sx, sy) === l) return [sx, sy]; } return null; }""")
        page.mouse.click(*pt)
    step('pick arrow', pick_arrow)
    step('reverse arrow', lambda: L('#rev').click())
    step('pick arrow again', pick_arrow)
    step('delete arrow', lambda: L('#del').click())
    step('nudge', lambda: (page.mouse.click(*mid('clean')), page.keyboard.press('ArrowRight'), page.keyboard.press('Shift+ArrowDown')))
    def resize():
        h = L('.h[data-h="se"]').bounding_box(); drag((h['x'] + 4, h['y'] + 4), (h['x'] + 60, h['y'] + 40))
    step('resize', resize)
    step('zoom out', lambda: L('#zo').click())
    step('zoom in', lambda: L('#zi').click())
    step('pan', lambda: drag((1150, 700), (1000, 650)))
    step('fit', fit)
    step('copy for ai', lambda: L('#toAI').click())
    for mode in frame.evaluate("[...document.getElementById('mode').options].map(o => o.value)"):
        step('mode ' + mode, lambda: L('#mode').select_option(mode))
    if not embedded:
        step('with request', lambda: (L('#mode').select_option('whole'), L('#hdr').check()))
    step('close', lambda: L('#dlgx').click())
    if not embedded:
        step('home', lambda: L('#homeBtn').click())
        trace.append(('home screen', frame.evaluate("document.getElementById('homeSvg').textContent")))
        trace.append(('stored', tidy(frame.evaluate("Object.entries(localStorage).map(e => e.join('=')).join()"))))
        def download():
            with page.expect_download() as d:
                L('#homeSvg g.deck').first.click(); L('#dlDeck2').click()
            trace.append(('deck file', tidy(open(d.value.path(), encoding='utf-8').read())))
        step('download deck', download)
        def copy_of_page():
            with page.expect_download() as d:
                L('#saveBtn').click()
            saved = open(d.value.path(), encoding='utf-8').read()
            other = browser.new_page(); bad = []
            other.on('pageerror', lambda e: bad.append(str(e)))
            other.route('http://localhost/**', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=saved))
            other.goto('http://localhost/copy.html'); other.wait_for_timeout(900)
            trace.append(('saved copy opens', [len(bad), other.locator('#world > [data-id], #homeSvg g.deck').count()])); other.close()
        step('save a copy of the page', copy_of_page)
    ctx.close()
    return trace, errors

def main(old_path, new_path):
    old, new = (open(p, encoding='utf-8').read() for p in (old_path, new_path))
    bad = 0
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        for embedded in MODES:
            (a, ea), (b, eb) = session(browser, old, embedded), session(browser, new, embedded)
            diffs = [x[0] for x, y in zip(a, b) if json.dumps(x) != json.dumps(y)]
            failed = [x[0] for x in b if isinstance(x[1], str) and x[1].startswith('STEP FAILED')]
            print('in a notebook' if embedded else 'in a browser tab', '| checks', len(a), len(b), '| differ', diffs[:8], len(diffs), '| steps that could not run', failed, '| page errors', ea, eb)
            bad += len(diffs) + abs(len(a) - len(b)) + len(failed) + len(eb)
        browser.close()
    print('PASS' if not bad else 'FAIL')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main(*sys.argv[1:3])
