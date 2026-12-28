# Game manuals and controls

What each button does in a game, taken from its real manual, and where to find a scan of that manual.

| File | What it holds |
|---|---|
| `v1/index.json` | Each console's file, with its version, sha256, size and record count. Read this first. |
| `v1/<console>.json` | One record per game edition. The console ids are those of [`../v1/systems.json`](../v1/systems.json). |
| `games/<console>/<id>.json` | The files people edit. `v1` is built from them and from `sets/`. |
| `sets/*.json` | Long lists of scans that have no controls yet, one manual on each line. A game's own file in `games/` replaces its line here. |
| `buttons.json` | Each console's buttons, named as the console prints them. |

Address: `https://raw.githubusercontent.com/adamPlusPlus/emulator-catalogue/main/manuals/v1/index.json`

## A record

| Field | Meaning |
|---|---|
| `id`, `title`, `alt`, `region`, `serial` | The game's edition. `alt` lists other names it goes by. `region` is missing when the scan's region hasn't been looked at. |
| `manual` | A scan on archive.org: `archive` (the item), `file` (when the item holds many manuals), `cover` and `pages` (scan pictures, counted from 0), `coverSide` (when that picture shows the back cover too, the half with the front), `spreads` (true: two pages in one picture; missing: not looked at, so compare a picture's shape with the cover's), `lang`. |
| `controls` | `button` is the line to print. `press` lists the same buttons one by one, `how` says hold, twice or together, `mode` says when it applies, and `does` says what happens. |
| `sections` | Short facts from the manual, in our own words. |
| `sources` | The scan pictures the controls and sections were read from. |
| `checks`, `checked` | How the controls were confirmed. **Print controls only when `checked` is true.** |

One picture: `https://archive.org/download/<archive>/page/n<number>_w1000.jpg`, or for an item with a `file`,
`https://archive.org/download/<archive>/<file without .pdf>/page/n<number>_w1000.jpg`. Write spaces as `%20` and leave
parentheses as they are: archive.org answers 404 to `%28` and `%29`.

Scans of all the US PlayStation 2 and Super Nintendo manuals listed here are Kirkland's Manual Labor sets. The PlayStation list holds only scans whose first picture was looked at and is the manual's front cover.

## What "checked" means

Someone read the controls from a picture of the manual's page, and one of these agreed: the same page in another
language, the scan's text (OCR), a second source, or the game itself. The build works `checked` out; nobody writes it.

The page's picture is required because the easier sources get buttons wrong. Reading Metroid Fusion's OCR text alone
muddled missiles with Power Bombs. For Gunstar Super Heroes, a guide site gives R as a second weapon switch; in the
manual, R fires the Supercharge.

## Add a game

1. Find a scan on archive.org and add `games/<console>/<id>.json`. A record with only a `manual` is welcome.
2. For controls, read them from the page's picture and write them in your own words.
3. Run `node scripts/build-manuals.js`, then open a pull request with the new `v1` files.

Or [open an issue](https://github.com/adamPlusPlus/emulator-catalogue/issues/new?template=game-manual.yml) with a link.

Manuals belong to their publishers. This folder links to scans and never holds pages, pictures or copied text.
