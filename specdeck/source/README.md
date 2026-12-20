# Spec Deck

Students lay out nested boxes to specify a data-science program before writing code. The layout becomes a plain-text
outline that an AI turns into a notebook.

The published tool is **one self-contained HTML file** (no server, no libraries), so it can be opened from a link, saved
to disk, or shown inside a Colab notebook. This folder is the source it is built from.

## Build and test

    python3 build.py ../index.html       # assemble the page that gets published
    python3 tests/test_behaviour.py OLD.html NEW.html

Do not edit the built `index.html` by hand.

The test runs the same scripted session (clicking, dragging, typing, every "Copy for AI" mode) on two builds, once in a
browser tab and once embedded in a page, and fails on any difference. Use it to show that a tidy-up changed nothing; when
a change in behaviour is intended, check that the differences it lists are the intended ones and no others.
It needs Playwright for Python and Google Chrome.

## Keywords of the steps (Group by, Pivot table ...)

`keywords/keywords.json` is the one place that says which steps exist (the menu of the `*` button on a Step box, in this order), which keywords each step's box starts with (`input (dataframe):`, `rows:` ...),
which library parameter each stands for, and what it means. Edit it, then:

    python3 keywords/inventory.py    # every public function of pandas, scikit-learn, Altair, Keras (inventory.json; needs those installed; KERAS_BACKEND=jax with jax)
    python3 keywords/generate.py     # the parameters of the steps in keywords.json, from inventory.json (generated.json; do not edit)
    python3 keywords/apply.py        # writes the pre-filled lines into prompts.json (--check only compares)
    python3 keywords/report.py       # keywords-editor.html: open it in a browser, edit the keywords or find any function to add as a step, Download keywords.json
    python3 keywords/listing.py      # specdeck/prompts/index.html: the public, read-only listing (run with apply.py and build.py)

`input` and `output` must stay exactly as written (any words in parentheses after them are free) (the arrows and the order of the code read them). A changed
keyword changes what the AI is asked, so run a deck through it before publishing.

## Layout

| File | What is in it |
|---|---|
| `page.html`, `style.css` | the page's markup and styles |
| `prompts.json` | labels, prompts and all the wording sent to the AI (edit here, no code needed) |
| `js/01-setup.js` | constants and small helpers |
| `js/02-text-format.js` | reading the plain-text outline |
| `js/03-box-structure.js` | which box is inside which, sizes, making room |
| `js/04-text-to-canvas.js`, `js/05-canvas-to-text.js` | converting between outline and canvas |
| `js/06-saving-and-undo.js` | browser storage and history |
| `js/07-drawing.js` | drawing boxes and arrows |
| `js/08-mouse-and-touch.js` | clicking, dragging, zooming |
| `js/09-nesting.js`, `js/10-adding-boxes.js` | moving boxes into boxes, adding boxes |
| `js/11-box-menu.js` | the menu of a selected box |
| `js/12-ai-text.js` | the text for the AI, loading and importing decks |
| `js/13-toolbar-and-decks-screen.js` | top bar and the screen listing decks |
| `js/14-downloads.js` | saving files and pictures |
| `js/15-notebook-bridge.js` | talking to the notebook that embeds the page |
| `js/16-boot.js` | start-up |

The files are joined in number order inside one function, so they share one scope. They are not independent modules.

## Words used in the code

On screen everything is a **box**. In the code, `item` is any box, `card` is a box with nothing inside, `frame` is a box
that has boxes inside, and a "Detail" box is the small box a prompt adds.

## Known limits

- Shared state and one scope across files; some functions are long and build HTML as strings.
- Tested automatically in Chrome only. Safari and touch screens are not covered.
- The notebook's launcher cell lives in `specdeck-starter.ipynb`; notebooks keep their own copy of it.
