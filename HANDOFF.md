# Works_Shafi: project handoff

A complete briefing for continuing this project in a fresh session (another Claude account, or any collaborator). Current as of 30 November 2026 (evening). Read this first, then `GUIDE.md` for the user-facing instructions.

## 1. What this is

- **Owner:** Shafiul Islam (goes by Shafi; GitHub `ShafiArch`), architectural and computational designer. Advanced Grasshopper user. MS Design Technology, University of Washington.
- **Repository:** https://github.com/ShafiArch/works_shafi (public, branch `main`). Formerly named `Portfolio_Architecture`; renamed by the owner on 4 Nov 2026. Old links to `/Portfolio_Architecture/` no longer work.
- **Live site:** https://shafiarch.github.io/works_shafi/ (GitHub Pages, deployed from the root of `main`).
- **Tools (not linked from the site):**
  - Site manager: https://shafiarch.github.io/works_shafi/manage.html
  - Layout editor: https://shafiarch.github.io/works_shafi/layout.html
  - Cover animation editor: https://shafiarch.github.io/works_shafi/covers.html
  - Book effect editor: https://shafiarch.github.io/works_shafi/book.html
- **Sister sites** (each its own repository, linked from this one): the Grasshopper collection (`Grasshopper`, https://shafiarch.github.io/Grasshopper/, its own `HANDOFF.md`), the portfolio flipbook (`works_flipbook`, the same spreads as a book), Fabrication Works (`works_fabrications`), Kybele (`Kybele`), Simulation Workflows (`simulation_workflows`), the Target2Plan project site (`works_Target2Plan`) and Transport Visualization (`works_transport_visualization`). This site's visual language (Archivo, trace paper, ink lines, one orange live element) comes from the Grasshopper site.
- **Purpose:** a personal architecture portfolio. The front page takes one of **three styles**: a bookshelf carousel (every work a book, the open one shows a cover with a small animated line drawing), contents cards, or a timeline. **The timeline is live** (since 30 November 2026): seven highlights from the owner's annotated reference, with a button to *All projects*, every work by year. Each project has its own page built from content blocks.

No build step, no framework, no package manager. Plain HTML, CSS and JavaScript.

## 2. Starting a new session

Paste something like this into the new chat:

> Read HANDOFF.md and GUIDE.md in https://github.com/ShafiArch/works_shafi, then help me with: ...

**Publishing by the owner: never tokens.** The owner does not want GitHub tokens in his tools. Every tool keeps work as a draft in the browser; *Save changes* offers two ways, both under his own GitHub sign-in (section 7): **Commit on GitHub** opens a new issue with the change filled in, he presses *Create*, and the workflow `commit-from-tools.yml` commits it under his name and closes the issue (text changes only); **Download the zip** gives only the changed files to upload on GitHub (Add file, Upload files) and *I have uploaded it* checks GitHub (works for images too). Either way the tool then clears the draft. Claude sessions push with git as below.

**Access.** For a Claude session to push, the Claude GitHub App must be installed on the ShafiArch account with access to `works_shafi` and GitHub connected in claude.ai settings. Without it, the fallback is a zip of changed files for the owner to upload. Repository settings (rename, Pages settings, About box) cannot be changed from a Claude session; the owner does those on GitHub.

**Commits** are authored and committed as `Shafiul Islam <145989139+ShafiArch@users.noreply.github.com>`, with no AI co-author, session or "generated with" lines, and pushed straight to `main`. The owner wants his account to be the only contributor. The upkeep workflow's commits use the same name.

**Deploying.** Every push to `main` runs GitHub's "pages build and deployment" (about 40 seconds) and the **Site upkeep** workflow (light copies of new images, then the health check). If a Pages run hangs, cancel it and push an empty commit (`git commit --allow-empty -m "Trigger Pages deploy"`).

**Cache rule (important).** All pages load scripts and styles with `?v=N` (currently `v=27`) in `index.html`, `project.html`, `manage.html`, `layout.html`, `covers.html`, `book.html` and `texts.html`. Whenever any `.js` or `.css` changes, raise N in all seven (and the number quoted in the Publish section of `GUIDE.md`). JSON content is fetched with `no-cache` and needs nothing.

**Testing locally.** `python3 -m http.server 8765` in the repo root (pages fetch JSON, so `file://` does not work). On a local server the tools read the local files instead of GitHub, so a downloaded zip can be applied to a copy of the repo and *I have uploaded it* checked against it. *Commit on GitHub* can be tested without GitHub: stub `window.open` to capture the issue address, take its `body` parameter, and run `BODY="$(cat body.md)" node tools/apply-commit.mjs` in a copy of the repo. Previous sessions tested with Playwright: screenshot all three front styles at 1440 and 390 px (check `document.documentElement.scrollWidth` equals the viewport width), click through books, cards and timeline items, open project pages (scroll first, images are lazy), and drive each tool end to end. Google Fonts are blocked in the Claude sandbox, so screenshots show fallback fonts.

## 3. File map

| Path | Role |
|---|---|
| `index.html` | Front page shell: header, the three front style sections (`[data-shelf]`, `[data-contents]`, `[data-timeline]`), work list, footer. |
| `project.html` | Project page shell. `?p=<folder>` a project; `?e=<id>` a website entry shown inside the site; `?p=..&preview=1` preview mode for the layout editor. |
| `assets/front.js` | Loads `site.json`, picks the front style (`Site.frontStyle`), builds it, the Work list, and the preview protocol for the tools (section 5). |
| `assets/shelf.js` | `window.Shelf.build(root, site, books, opts)`: the bookshelf carousel; returns `{ relayout, select, destroy }`. |
| `assets/contents.js` | `window.Contents.build(root, site, works, groupId, opts)`: the contents cards and `?group=` pages. |
| `assets/timeline.js` | `window.Timeline.build(root, site, works, opts)` and `Timeline.resolve(site, works, view)`: the timeline, its All projects view and group views; `Timeline.years()` reads a year or a range. |
| `assets/core.js` | `window.Site`: JSON loading (tools read through `Repo`), entry resolution (`loadSite` returns `{works, books}`), markdown-lite, header and footer, theme switch, typographic cover, `FRONTS`, `FRONT_NAMES`, `frontStyle(site)`, `liveFront(site)`, `coverStyle(site, id, place)`, `applyCoverBox`, `BOOK`, `bookValues`, `applyBook`, `webCopies()`, `backLabel(site)`. |
| `assets/covers.js` | `window.Covers`: the canvas line drawing engine, the drawings (`ART`) and their names for the tools (`LABELS`). |
| `assets/project.js` | Project page: header, facts, 12 column block grid, block renderers (gallery `joined` spreads), light copies, lightbox, preview mode. |
| `assets/site.css` | All layout and motion of the site; reads theme tokens only, never sets colours. |
| `manage.html` + `assets/manage.js`, `assets/manage.css` | Site manager (section 7). `manage.css` also holds the shared tool controls and the zip dialog styles (`.rp-*`). |
| `layout.html` + `assets/layout.js`, `assets/layout.css` | Layout editor (section 7). |
| `covers.html` + `assets/covers-editor.js`, `assets/covers-editor.css` | Cover animation editor (section 7). |
| `book.html` + `assets/book-editor.js` | Book effect editor (section 7). |
| `texts.html` + `assets/texts.js`, `assets/texts.css` | The text editor (section 7): every text of the site and the projects as plain fields, with search. |
| `logos/` + `content/logos.json` | The logos in the timeline circles, one file per item or work id (`logos/kybele.svg`; `logos/README.md` for the owner). The list is written by `tools/images.py logos` (the upkeep workflow runs it). The first set was exported from the line drawings with `Covers.svg`. |
| `assets/repo.js` | `window.Repo`: token free reads of the repository, three-way merge, the save dialog (Commit on GitHub through a prefilled issue, or the zip with upload steps), and the check that GitHub has the change. |
| `assets/zip.js` | `window.Zip.make(entries)`: minimal stored zip writer. |
| `themes/themes.js` | `window.SITE_THEMES`: default theme, theme list, `set()` to switch live. |
| `themes/trace.css`, `night.css`, `clay.css` | Theme tokens. |
| `content/site.json` | Site content: name, nav, works, carousel, contents cards, timeline, covers, book, settings. |
| `content/web-copies.json` | Written by `tools/images.py copies`: every project image, its size, and its light copy. |
| `projects/<folder>/project.json` | One project; its pages beside it (`01.webp` ...), light copies in `w/`, and for the older projects a `cover.webp` crop kept as a fallback cover. |
| `projects/_template/project.json` | Example using every block type; not on the site. |
| `tools/images.py` | Python: `web` exports PSD/TIF/PNG/JPG to WebP; `cover` makes a portrait cover crop; `copies` makes the light copies and the manifest; `logos` lists the logo files in `content/logos.json`. |
| `tools/health.mjs` + `.github/workflows/health.yml` | Site upkeep: light copies, then the health check (section 7). |
| `tools/apply-commit.mjs` + `.github/workflows/commit-from-tools.yml` | Commit from the tools: applies the change in an issue opened by *Commit on GitHub* and commits it under the owner's name (section 7). |
| `_archive/` | Original portfolio cover page and three blank filler pages, kept out of the site. |
| `GUIDE.md` | The owner's manual. Keep it in step with any change. |
| `.nojekyll` | Keep it. |

**Projects on the site** (A3 landscape pages, 4961 x 3508 WebP, numbered `01.webp` on): `target2plan` (gifs), `lego-city` (9 pages), `handloom-dwelling` (7), `space-under-flyover` (4), `metal-roofing` (5), `architects-center` (2), `workshop-sessions` (3), `natural-healing`, `sundar-bari`, `ida-interior` (1 each), `sentience` (3), `parametric-screening` (1), `shakharia-residence` (4), `mazharul-residence` (4), `golf-hotel` (2), `hasan-residence`, `ari-office`, `gulshan-restaurant`, `awards` (1 each). Website entries: `kybele`, `fabrication-works`, `simulation-workflows`, `grasshopper-collection`, `transport-visualization`. The pages came from the double page spreads of the portfolio book (also in `works_flipbook`), cut into single pages; a spread shows again as a joined gallery.

## 4. Data model

### content/site.json

```jsonc
{
  "name": "Shafiul Islam",
  "repo": "ShafiArch/works_shafi",       // where the tools read from, open the commit issue and upload the zip
  "tagline": "...",
  "shelfTitle": "Selected Work",        // not shown; screen readers only
  "front": "timeline",                  // "shelf" | "contents" | "timeline"; ?front= previews another
  "autoplaySeconds": 3.5,               // the shelf; 0 = no autoplay
  "showIndex": true,                    // the Work list button under every front style
  "nav": [{ "label": "Work", "href": "index.html#index" }, ...],
  "works": [ ...entries, in work list order... ],
  "carousel": [ ...entry ids, the books on the shelf, in shelf order... ],
  "contents": { "title": "Contents", "columns": "auto", "numbers": "alternate", "grid": true, "cards": [
    { "id": "undergraduate", "title": "Undergraduate", "art": "lego", "lines": ["...", "..."], "works": ["lego-city", "..."], "url": "" }
  ] },                                  // one work opens it; several open index.html?group=<id>; url wins; nothing and no lines = In preparation
  "timeline": {
    "title": "Timeline", "subtitle": "Selected works", "order": "listed", "perRow": "auto", "otherLabel": "",
    "spacing": 190,                     // optional: px from one project to the next (120 to 400); none = share the width
    "allButton": "All projects",        // the button to index.html?all=1; "" hides it
    "circle": { "style": "fill", "color": "", "content": "logos", "logoColors": "auto" },
    "line": { "opacity": 0.35 },        // optional: the dashed stems, 0 (hidden) to 1 (solid, the default)
    "all": { "title": "All projects", "subtitle": "Every work, newest first", "order": "newest", "otherLabel": "Other works", "hide": ["awards"],
             "items": { "kybele": { "size": "xl", "drop": 250, "title": "...", "lines": ["..."], "year": "2026", "art": "...", "logo": "logos/...", "url": "..." } },
             "sequence": ["mazharul-residence", "shakharia-residence", "..."] },   // both optional, All projects only
    "phases": [],                       // optional labels in the bar: { "label", "from", "to" }
    "items": [
      { "id": "target2plan", "work": "target2plan", "year": "2026", "size": "l", "drop": 24 },
      { "id": "grad-works", "title": "Grad Works", "year": "2024-26", "works": ["target2plan", "kybele", "..."], "art": "graph", "lines": ["..."], "size": "l", "drop": 150 },
      { "id": "flipbook", "title": "Flipbook", "url": "https://shafiarch.github.io/works_flipbook/", "art": "book", "size": "m", "drop": 300 }
    ]
  },
  "about": "footer text, markdown-lite",
  "footer": "Shafiul Islam",
  "covers": {                           // cover animation editor; all optional
    "default": { ... }, "books": { "<work id>": { ... } },          // bookshelf
    "contents": { "default": { ... }, "items": { "<card id>": { ... } } },
    "timeline": { "default": { ... }, "items": { "<item id>": { ... } } }
  },
  "book": { "angle": 64, ... },         // book effect editor; only changed keys are saved
  "accent": { "trace": "#d9622b" }     // optional: a theme's accent replaced (also its cover and spine accents)
}
```

- **Works and placement.** An entry left out of `carousel` is not a book. `"hidden": true` hides it everywhere. Without `carousel`, every entry is a book. Older files used `shelf` instead of `works`; still accepted.
- **Entry types and ids:** `{ "project": "lego-city" }` (id = folder); `{ "project": "https://.../folder/" }` (a project.json published elsewhere; id = the address); `{ "id", "type": "website" | "repository", "title", "subtitle", "category", "year", "url", "open": "tab" | "embed", "shelf": {...} }`. Fields on a project entry override the project.json.
- **Previous/next** on project pages follow `works` order.
- **contents:** `columns` "auto" or 3 to 8 (auto: up to eight in one row, or two even rows; five or fewer sit at the right at their natural width); `numbers` "alternate" | "top" | "bottom"; `grid` false hides the drafting grid.
- **timeline items** (the front page): what an item opens decides its kind. `work`: one work (title, year, drawing, lines and link come from it unless the item says otherwise; a `url` still wins for the link). `works` (two or more): a **group**, which opens `index.html?group=<id>`, a timeline of those works (newest first); its default line is the number of works. `url` alone: a link. None: a milestone. `year` is text: `2021`, or a range with a hyphen, `2024-25` or `2014-2020` (it overrides the work's year); `size` xs | s | m | l | xl (circle 44, 58, 82, 108, 136 px on a wide screen); `logo` a file to show instead of the automatic one; `drop` the dashed line in px on a wide screen (0 to 600; smaller screens scale it, phones cap it at 150) or auto (staggered by place; the old short | medium | long still read); `lines` up to three; `art` a drawing; `hidden`. `order` is `listed` (as arranged, the default), `newest` (by the last year of a range) or `oldest` (by the first). Items without a year take `otherLabel` as their heading, none when empty. `"draft": true` is an old mark for a year to confirm (none left).
- **timeline.circle:** `style` fill (the logo in the page colour) | outline (a 1.5 px ring, the logo in the ring's colour); `color` a hex colour or empty for the accent (it also colours the stems and year marks); `content` logos | drawings; `logoColors` auto (the logo is a CSS mask: only its shapes count, painted in the mark colour) | original (shown as an image). A circle's logo is `item.logo`, else `logos.json[item id]`, else `logos.json[work id]`; without one it shows the animated drawing.
- **timeline.spacing and timeline.line** (every timeline view: front page, All projects, groups): `spacing` absent or "auto" shares the row out, at most 1560 px wide (`WRAP`); a number (120 to 400, `Timeline.SPACING`) sets the px from one project to the next on a wide screen (times 0.86 under 900 px; ignored under 560 px, where the projects share the width). Rows then fit as many as the width between the page margins allows (even rows, `perRow` still caps), each row's grid is `repeat(n, minmax(0, --step))`, and `.tl-wrap` gets an inline `max-width` of n × step (at least 480 px), so the timeline with its header and button is as wide as its rows, centred, and may be wider than 1560 px. `line.opacity` (0 to 1; a number over 1 reads as percent) sets `--tl-line`, the stems' `opacity`. The page writes the spacing it shows (px on a wide screen) to `.tl-wrap[data-step]`; the layout editor starts its slider there when *Fill the width* is unticked, so the page does not jump.
- **accent:** per theme, a hex colour that replaces `--accent`, `--cover-accent` and `--tone-accent-bg` for that theme (`Site.applyAccent`, again on every theme change). Themes without one keep their own; Night's own is white.
- **All projects** (`index.html?all=1`, the button top right of the front page): every shown work except those in `timeline.all.hide`, each as its own item with the work's year, drawing, category and description, sorted by `all.order`; works without a year go last under `all.otherLabel`. Circle sizes and drops follow a pattern by place (`Timeline.AUTO_SIZE`, `Timeline.AUTO`) unless `all.items[work id]` says otherwise: `size`, `drop`, `title`, `lines`, `year` (also moves it), `art`, `logo` and `url`, read like a front page item's (`fromWork(w, k, own)`); missing keys stay automatic. Within the same years the order is `all.sequence` (work ids, written whole by the editor's *Move left* and *Move right*), then the works list. Group pages (`?group=`) use none of this: they stay automatic. The site manager's *All projects* toggle edits `all.hide`.
- **covers:** `size` scales the drawing box (0.4 to 2), `x` and `y` move it in percent of the box width (x -45 to 45, y -60 to 20), `speed` 0 to 4 (0 = still), per ink `weight` 0.2 to 4 and `opacity` 0 to 1. Each front style has its own default and items. Size and offset are CSS variables on the canvas (`--art-size`, `--art-x`, `--art-y`; cards and circles use container units); speed and inks go to `Covers.mount(canvas, art, i, style)` / `Covers.setStyle`.
- **book:** ranges in `Site.BOOK`. `applyBook(.shelf, book)` sets CSS variables on the shelf: `--open-angle`, `--persp-k`, `--edge`, `--curve`, `--crease`, `--shadow`, `--lift`, `--radius`, `--spine-k`, `--cover-ratio`, `--gap-k`, `--dur`.

### projects/<folder>/project.json

```jsonc
{
  "title": "...", "subtitle": "...", "year": "2021", "category": "Competition",
  "actions": [{ "label": "Open the web app", "url": "https://..." }],     // buttons under the title, the first filled
  "shelf": { "art": "lego", "cover": "cover.webp", "tone": "light", "spine": "", "coverText": "", "coverNote": "", "spineColor": "", "spineInk": "" },
  "meta": [["Site", "Makoko, Lagos"], ["Team", "..."]],
  "intro": "Paragraphs separated by a blank line. **bold**, *italic*, [label](https://...)",
  "layout": { "header": "left|center", "facts": "side|below", "intro": "xsmall|small|normal|large|xlarge", "introAlign": "left|center|right|justify" },
  "blocks": [
    { "type": "image", "src": "01.webp", "caption": "", "alt": "", "blend": false, "layout": { ... } },
    { "type": "gallery", "columns": 2, "joined": true, "items": [{ "src": "02.webp", "alt": "" }, { "src": "03.webp", "alt": "" }], "caption": "" },
    { "type": "text", "heading": "", "body": "" },
    { "type": "quote", "text": "", "by": "" },
    { "type": "video", "src": "x.mp4" | "youtube": "id" | "vimeo": "id", "poster": "", "autoplay": false, "caption": "" },
    { "type": "embed", "url": "https://...", "ratio": "16 / 10", "caption": "" },
    { "type": "links", "heading": "", "items": [{ "label": "", "url": "" }] },
    { "type": "spacer" }
  ]
}
```

- **Shelf fields:** `art` (drawn cover, takes priority) > `cover` (image) > typographic cover. `tone`: `light | mid | dark | accent | auto`. `coverNote` defaults to `subtitle` on drawn covers.
- **Block `layout`** (all optional, fixed values only): `width` `full|wide|twothirds|half|third` (12/10/8/6/4 of 12 columns); `beside` true to sit next to the previous block when the spans fit in 12; `align` `start|center|end`; `valign` `start|center|end`; `space` `none|small|normal|large`; images and galleries: `ratio` and `focus`; text blocks: `text` `side|stacked`, `size`, `textAlign`. Any block may have `"hidden": true`.
- **Spreads:** the portfolio pages are single pages; a spread is a gallery of two with `"joined": true` (no gap on wide screens, stacked on phones). A single page in a multi page project is an image at `width: half, align: center`; a one page project shows its page at full width.
- **Light copies:** `tools/images.py copies` writes `projects/<folder>/w/<name>.webp` (2000 px wide at most) for every page and lists them in `content/web-copies.json`. `project.js` shows the copy, with the original's width and height (no layout shift); the lightbox opens the copy, and its second click loads the original (stretched copy first, so nothing jumps). Gifs and `cover.webp` get no copy. An image without a copy simply shows the original.

## 5. How the front end works

- **Choosing the style (front.js).** `Site.frontStyle(site)`: `?front=` in the address; else `?all=1` means the timeline; else `?group=<id>` means the style that has a group of that id (a timeline item with `works`, or a contents card; both: the live one); else `site.front`; else shelf. front.js hides the other two sections, builds the chosen one, and the Work list (if `showIndex`). Each module returns `destroy()` so the page can redraw. The timeline's *All projects*, group items and back link change view in place (`history.pushState`, the timeline calls `opts.navigate(href)`); the browser's back button redraws through `popstate`.
- **Preview protocol (tools).** `index.html?front=<style>&preview=1` in a frame: the tool posts `{ type: "works-front", site, front, select, view }` to redraw with its draft (debounced; `view` is `front`, `all` or `group:<id>`, timeline only), `{ type: "works-front-select", index }` to mark an item (`select` and `index` are a work id when the timeline shows All projects), `{ type: "works-book", book }` to apply the book effect live; the page posts `works-front-ready` (and `works-book-ready`) once drawn and `works-front-pick` `{ front, index, view, id }` when an item is clicked (cards: card index; timeline: index in `timeline.items` with `view` front, or the work id in `id` with `view` all; shelf: book index). Links do nothing in preview; the shelf does not autoplay there.
- **Shelf (shelf.js + site.css).** Each book is an `<a class="book">` with a 3D `.book-3d` holding a spine face and a cover face. The active book rotates by `--open-angle` about the hinge; JS computes the open width and translates the track so the active book is centred. Autoplay with a progress line; pauses on hover; arrows, swipe, keyboard.
- **Contents (contents.js + site.css `.ct-*`).** Cards per row from `contents.columns` (`--ct-cols`); four under 1180 px, two under 760 px. Each card: `.ct-block` (light grey, `--card-block` if a theme sets it), the number, a `.ct-canvas` drawing in the page ink, a bold right aligned title and italic lines. The page gets a 56 px drafting grid unless `grid` is false.
- **Timeline (timeline.js + site.css `.tl-*`).** After the owner's "project steps" infographic reference: a header (title, small uppercase line, and the *All projects* pill button on the right; in All projects and group views a back link), then rows of items: as many as fit at 150 px each, or at `spacing` when set (at least two, at most `perRow`), then evened out (seven on 1280 px and wider; on narrower screens four and three, not six and one). Each row: the year labels underlined in the accent (`.tl-year`, merged over neighbours with the same label; no underline when blank), a thin grey bar (`.tl-bar`, 7 px; taller with a phase label), and the items: a dashed accent stem (`--drop`), an accent circle (`.tl-dot`, `--size`) holding a small **logo** from `logos/` (a `.tl-logo` span with the file as a CSS mask, painted `--tl-mark`; or an `img` for original colours) or, without one, a small line drawing (`--cover-center: 1` centres it, `--cover-line: 1` draws outlines only with fine lines, no face shading); default size 0.62 and line weight 0.9 in `covers.timeline.default`. The look comes from `.tl-look` variables: `--tl-color` (accent or `circle.color`), `--tl-fill` and `--tl-mark` (swapped by `.is-outline`), a big two digit number, a bold title (two lines) and grey lines. Only drawings on screen animate (IntersectionObserver). Night's accent is white, so its circles are white with black drawings.
- **Drawn covers (covers.js).** 3D points projected with an orbiting camera, ink lines plus items marked `c: "accent"`. Each drawing is sampled once to find its extent, then scaled to fit its box (bottom left, or centred with `--cover-center`). Drawings: `lego, flyover, healing, homestead, interior, graph`, general `web, repo, tower, plan`, thick wall axonometrics `target2plan, kybele, fabrication, simulation, courtyard` (faces with `layer` draw first; `nrm` gives the shading), for the November 2026 projects `handloom, roofing, gallery, loft, sentience, residence, renovation, hotel, office, restaurant, transport, award`, and `book` (an open book turning a page, for the Flipbook). Add new ones to `ART` and to `LABELS`. `Covers.svg(art, { id })` writes one frame as an SVG logo (the fullest of 24 moments, fitted to a 100 unit square, outlines of solid faces clipped where later faces cover them, lines and dots on top); the layout editor offers it as *Download the drawing as SVG*. `--cover-line: 1` on a canvas draws outlines only (faces still hide what is behind them).
- **Cover layout:** bold title top left; drawing box bottom left; footer row with the description (three lines max) and the orange `Category · Year` tag.
- **Project page (project.js).** Blocks are grouped into rows on a 12 column grid inside `.p-blocks`, a size container. Responsive rules live only in site.css: under 1000 px Third becomes Half and wider spans Full; under 620 px everything stacks. The back link names the live front style (Shelf, Contents, Timeline).
- **Themes.** `themes/themes.js` writes the active theme's stylesheet before paint (default `trace`; the visitor's choice is kept in `localStorage` `site-theme`; `?theme=night` forces one). Tokens: `--bg --ink --ink-2 --rule --accent`, fonts, `--tone-*`, `--cover-bg --cover-ink --cover-accent`, `--floor-shadow`, `--spine-shade`.

## 6. Design decisions (do not undo by accident)

- **Writing:** never use em dashes or en dashes (organisation rule); use commas, semicolons, parentheses or periods. Applies to code comments, docs and site text. The tools warn about dashes.
- **One accent colour per page,** orange red in Trace, on a plain paper like canvas; no card look on pages. **Night has no orange** (its accent is white). Clay keeps its brick accent.
- **One typeface, Archivo,** in every theme, everywhere.
- **Three front styles, one live at a time,** each with its own arrangement kept in `site.json`, switchable in the layout editor or the site manager. The owner made the **timeline the default** on 30 November 2026, with seven highlights from his annotated reference (newest first, left to right): 01 Target2Plan 2026, 02 Kybele 2025, 03 Fabrication Works 2024-25, 04 Grad Works 2024-26 (a group), 05 Simulation Workflows 2018-24, 06 Under Grad Works 2014-2020 (a group), 07 Flipbook (no year, far right, hanging lowest on a long line); circles of different sizes at staggered heights. Everything else is one click away under *All projects*.
- **Bookshelf** modelled on a "Favorite books" reference video; **Contents cards** on a contents page reference (here light grey blocks); **Timeline** on a project steps infographic (month row with red underlines, grey bars, dashed red lines to red icon circles of different sizes, big numbers, bold titles, grey text, staggered heights): here years, the theme accent, and the project drawings in the circles, kept very small and as line drawings (the owner's words: "keep the logo very small line drawing type").
- **Spine shading** is a flat face with a thin darker strip at each edge; **no orange spine**; **no "Selected Work" heading**; **Work list** is a small collapsed button.
- **Covers:** small animated line drawings instead of photographs.
- **No tokens.** The owner disliked the GitHub token system; the tools hold no token and never write to GitHub themselves. They prepare the change (merged with what is on GitHub so tools never undo each other) and he commits it: through a prefilled issue that a workflow commits under his name, or by uploading a zip.
- **Layout safety:** layout options are fixed choices on a 12 column grid; screen-size behaviour is decided by CSS, never by content.
- **Commits under his name only** (section 2).

## 7. The tools

All four tools share a top bar (tool name, links to the others, undo/redo, status, *Revert*, *Save changes*), keep a draft in `localStorage`, read the repository through `Repo`, and save through `Repo.save` (below). The three front styles appear with the same names and pictograms in each.

**Saving (repo.js).** `Repo.read(path)`: on the Pages site, one call to `api.github.com/repos/<repo>/commits/main` (sha only, cached a minute) and the file of exactly that commit from `raw.githubusercontent.com`, so a tool never starts from a copy the site has not caught up with; if GitHub cannot be reached, the published site; on a local server, the local file. `Repo.list(prefix)` uses one call to the recursive git tree. `Repo.save(opts)`: re-reads each JSON file from GitHub, merges by top level key (`merge(base, mine, fresh)`: keys the tool did not change take GitHub's version; keys it changed take its version, and are reported when GitHub changed them too, with a tick to proceed), lists what changes (files, and the top level keys of `site.json`), then offers two buttons. **Commit on GitHub** (text changes only; disabled when images are part of it): the payload `{ v: 1, tool, message, files: [{ path, mode: "keys", set, del } | { path, mode: "whole", json }], remove: [folders] }` is compressed (deflate-raw, base64url, `z:` prefix; `j:` plain when the browser cannot compress) into a ```` ```works-commit ```` block under the marker `<!-- works-commit:v1 -->`, and `https://github.com/<repo>/issues/new?title=...&body=...` opens in a new tab (prepared before the click, so it is not blocked; over 7800 characters the text goes to the clipboard to paste). The dialog then watches GitHub every 15 seconds for about four minutes and finishes when every changed key reads back the same (key order aside). **Download the zip**: `works-<tool>-<date>.zip` (with `UPLOAD-NOTES.txt`), the upload steps with a link to `https://github.com/<repo>/upload/main`, and *I have uploaded it*, the same check. Either way `done` gets the merged files (new baseline, draft cleared). Images go into the zip as they are; folders to delete (`opts.remove`) are deleted by the commit, or listed for deleting by hand.

**Drafts and restoring (repo.js `rebase`, `findBase`).** Each tool keeps its draft in `localStorage` together with the published version it started from (`base`, and `bases` per project). On the next visit the draft is not taken as it is: `Repo.rebase(base, draft, now)` applies only the draft's own changes over the current version, all the way down (objects key by key, lists of equal length item by item; where both changed a value the draft wins and the place is reported in words). A draft from before this existed has no base: `Repo.findBase(path, draft)` takes the closest of the last eight versions of the file on GitHub (one API call). Without this an old draft silently reverted newer work on save (seen 30 November 2026: a layout draft from the morning would have undone the Graduate Studies rename).

**Editor pages that fill the window (`page-layout`: layout, covers, book).** The body is `100vh` with `overflow: hidden`, so the page itself must never have overflow: hidden radio inputs (`.l-seg`, `.l-tc`, `.m-seg`, `.m-chip`, `.m-type`) sit `inset: 0` inside their own `position: relative` label, and `.l-side` is positioned. A loose absolute input once sat far below the window; clicking its button scrolled the whole page there, and the wheel could not bring it back. Panels scroll with `reveal()` (the side panel only), previews with `window.scrollTo` (never `scrollIntoView`, which also scrolls the tool around the frame), and core.js resets any page scroll on these pages.

**Commit from the tools (`.github/workflows/commit-from-tools.yml`).** On an issue opened (or reopened) whose body has the marker and whose author is the owner, a member or a collaborator (any other issue is ignored): `node tools/apply-commit.mjs` reads the block from `BODY` (an environment variable, never pasted into the shell), refuses anything but `content/site.json`, `projects/<folder>/project.json` and deleting `projects/<folder>`, replaces only the given top level keys in the file as it is now, writes the message; `node tools/health.mjs --offline` must pass; then a commit as Shafiul Islam (`From the <tool> (#<issue>)`), push (replayed on top if main moved), a Pages build request, a comment with the commit link, the label `site-tools`, and the issue closed. On failure the issue gets the reason (and the health report) and stays open; reopening it runs the same change again.

**Text editor (texts.js).** Reads `site.json` and every local project.json through `Repo`. Parts: Site (name, tagline, about, footer, nav labels), Timeline (front page texts and each item's title, year, lines; All projects texts), Contents cards, Websites (non project works), then each project (title, subtitle, category, year, intro, meta pairs, action labels, block headings, text, quotes, captions, link labels). Fields are generated from paths into the documents; empty optional fields are deleted so fallbacks apply. Search across all parts; per field changed mark and Undo; Undo all. Saves through `Repo.save` (tool `texts`, message `Texts: <parts>`). Draft key `works-texts-draft-v1`. Linked as *Texts* from every tool.

**Site manager (manage.js).** Loads `site.json` and every local project.json. Tabs: Works (order by drag or arrows; per row *Shelf* and *All projects* toggles, the timeline items and cards that include it, shown or hidden, Edit, Layout, Remove with confirm; removing a work also takes it off the timeline, out of groups and cards), Front page (the three styles, which is live, *Make it the front page*, *Arrange* in the layout editor, and a table of where each work appears: year, shelf, timeline items, All projects, cards), Top bar, Site settings, Save (checks, changed files, *Save changes*). The editor drawer changes with the type (project, website, repository with "Fill from GitHub", remote project) and has *Where it appears*: shown or hidden, a book on the shelf, listed in All projects. Renaming a work's id follows it into timeline items, groups, All projects and cards. Images are converted to WebP in the browser; image covers are cropped at 900 x 1216. Draft key `works-manager-draft-v1`.

**Layout editor (layout.js).** Opens on a choice: the three front styles (pictogram, description, *Front page now* on the live one) and the project pages. The top bar switches between Bookshelf, Cards, Timeline and Project pages (the live style has a dot). The right side is the real page in a device-sized frame (Desktop 1440x900 to Phone 390x844, buttons above the frame). Panels:
- *Bookshelf*: books on the shelf (drag, arrows, take off, put on), autoplay seconds, Work list button; links to the book effect and cover tools.
- *Contents cards*: heading, cards in a row, numbers, drafting grid; the cards (drag, add, duplicate, delete) and the selected card's title, drawing, lines, the works it opens or a web address.
- *Timeline*: a *Preview* switch (Front page or All projects); page title, line under it, order (As listed, Newest first, Oldest first), items per row, spacing between projects (slider and px box, 120 to 400, or Fill the width), heading for items without a year, the All projects button and its text; the front page items (as listed: drag and arrows; sorted: grouped by year, arrows within a year; add a work, a group, a link or a milestone) and the selected item: what it opens (One work, A group with work chips, A web address, Nothing), title, year (text, ranges with a hyphen, checked as typed), lines, drawing, circle size, line length (slider and px box, 0 to 600, or Auto), hide, duplicate, delete. A *Circles and lines* section (filled or outline, the colour, the line opacity in %, logos or drawings, logo colours) and, per item, five sizes and the *Logo* (automatic or a file; *Download the drawing as SVG*). Then *All projects* (title, line, order, heading for works without a year), *A project in All projects* (a picker, or click a project in the preview with Preview on All projects: title, year, lines, web address, drawing, circle with Auto, logo, line down with Auto, Move left and right within its year, Back to automatic, Leave out), the works left out, optional phases, and *For every style*: the accent colour per theme (swatches, a free picker, back to the theme's own; picking a theme switches the preview's theme) and the Work list button. The same *For every style* section closes the Bookshelf and Cards panels.
- *Project pages*: the header (title position, facts, introduction size and alignment, texts and facts) and blocks (drag, add after selection, duplicate, hide, delete; width, row, position, vertical alignment, space above, image shape and focus, *Images: Separate / Joined, as a spread* for galleries, text heading, size and alignment, content fields).
Clicking an item in the preview selects it. *Make this the front page* sets `front`. Undo and redo keep up to 200 steps per document (the site, or a project); typing in one field is one step. Saving writes `content/site.json` (only the keys it changed: front, carousel, autoplaySeconds, showIndex, contents, timeline) and each changed project.json. Draft key `works-layout-draft-v2` (it also remembers the device and the timeline preview).

**Cover animation editor (covers-editor.js).** A switch for Bookshelf, Cards and Timeline (from `?front=`, else the live style). It shows every drawing of that style live (book covers, card figures, timeline circles) plus a large view of the selected one, with Trace / Night / Clay buttons. Left: *All* (the style's default) and each item (its own values; the arrow removes one); for the timeline, the front page items and then the works only in All projects (circle settings are keyed by item id, which for single-work items is the work id, so both views share them); the circles show the logos as the site does, and for logos only size and position matter. Sliders with number boxes for size, left/right, up/down, speed, and thickness and opacity for each ink. Undo/redo, revert, save (only `covers` changes). Draft key `works-covers-draft-v2`.

**Book effect editor (book-editor.js).** For the Bookshelf style. The preview is always `index.html?front=shelf&preview=1`, whichever style is live (a note says when the shelf is not live). A master slider maps 0 to 100 onto the surface settings (65 reproduces the defaults; 100 adds a rounded spine and corner rounding); proportions and speed are set individually. Draft key `works-book-draft-v1`. Saves `site.json` with only `book` changed.

**Site upkeep (`.github/workflows/health.yml`).** On every push to main, Mondays 15:17 UTC and by hand: (1) `python3 tools/images.py copies` and `python3 tools/images.py logos` (the list of logo files), committed back under the owner's name if anything changed, with a Pages build requested; (2) `node tools/health.mjs` (Node 20, no dependencies). Errors: invalid JSON, works without a folder or project.json, carousel ids, card works, timeline works or group works not in works, a group without an id, unknown drawings, timeline years that are neither four digits nor a range such as 2024-25, an unknown `front`, missing referenced files, unknown block types, different `?v=` numbers, files over 50 MB, repository over 900 MB. Warnings: external links that fail (401, 403, 429 and 999 only noted), images over 1.5 MB (light copies excepted), images without an up to date light copy, repository over 700 MB, long dashes, hidden books still on the shelf, work years the timeline cannot sort, odd sizes or line lengths, a timeline spacing or line opacity out of range, logo files not yet listed, colours that are not hex colours, years marked to confirm when the timeline is live (a note otherwise). Errors open or update an issue labelled `site-health` (warnings only on scheduled or manual runs); a clear run closes it.

## 8. Open items

- **Years, all confirmed by the owner (30 November 2026)** and written in each project.json: Architect's Center 2017, Handloom 2019, Space Under Flyover 2020, Metal Roofing 2021, Golf Hotel 2021 (site: Patenga, Chattogram), Shakharia 2022, Mazharul 2022, ARI Office 2022, Workshop Sessions 2022, Gulshan-1 2023, Hasan 2023, Parametric Screening 2024, Sentience 2025; also Natural Healing, Sundar Bari, IDA Interior 2020; Lego City 2021; Target2Plan 2026. Website entries: Kybele 2025, Fabrication Works 2024-25, Simulation Workflows 2018-24; the Grasshopper collection and Transport Visualization have no year (they sit under Other works in All projects).
- **Graduate Studies** (id `graduate-studies`, was Grad Works) groups Target2Plan, Kybele, Sentience, Parametric Screening, Fabrication Works and the Grasshopper collection; **Undergraduate Studies** (`undergraduate-studies`, was Under Grad Works) the seven undergraduate projects. Membership is a first guess from the reference. Other names offered to the owner: Graduate Work / Undergraduate Work, Master's Projects / Bachelor's Projects.
- **Logos:** the files in `logos/` are exports of the drawings, waiting for the owner's own designs.
- **Commit on GitHub** needs the workflow file on `main` (it is) and Issues switched on in the repository settings (they are). The first real use is worth watching under Actions.
- Card grouping is a first draft: Undergraduate now has seven projects, Other Projects holds the residences, hotel, interiors, roofing research, workshop and transport renders.
- The footer "about" text is a placeholder; the owner has not written a bio. The Awards and Sketches page is in the work list only.
- The repository About box on GitHub has no description or website yet (owner's job). A custom domain was discussed but not set up.
- New projects added through the site manager get a general drawing (`tower`, `plan`, `web`, `repo`); a bespoke drawing needs code in `covers.js`.

## 9. History in brief

1. Repo started as loose A3 portfolio pages at the root, moved into `projects/<folder>/`; the site was built and merged in pull request #1.
2. Repo renamed to `works_shafi`.
3. Visual changes per section 6; drawn covers added and refined.
4. Site manager; `site.json` moved to `works` + `carousel`.
5. Layout editor and the 12 column project grid; five text sizes and four alignments.
6. Cover animation editor; book effect editor.
7. Publish from every tool with a token (later removed), and the weekly health check.
8. Second front page, the contents cards, and the thick wall drawings for Target2Plan, Kybele, Fabrication and Simulation.
9. November 2026: the owner uploaded the portfolio book's 31 spreads. They were cut into single pages and organised into 13 new project folders (Handloom, Metal Roofing, Architect's Center, Workshop, Sentience, Parametric Screening, Shakharia, Mazharul, Golf Hotel, Hasan, ARI Office, Gulshan-1, Awards) and the updated Lego City (9 pages) and Flyover (4); IDA Interior and Natural Healing took the book's standalone single pages; spreads show as joined galleries; light copies and the upkeep workflow added. Twelve new drawings. The third front style, the timeline, built after the owner's reference. The layout editor rebuilt around the three styles (start screen, a panel per style, project pages kept); the site manager, cover and book tools made consistent with them. Token publishing replaced by zip downloads (`repo.js`), at the owner's request. Website entries for Kybele, Simulation Workflows and Transport Visualization, and a Portfolio book link in the top bar.
10. 30 November 2026: the timeline became the front page, with the seven highlights of the owner's annotated reference (two of them groups that open their own timeline, and the Flipbook with a new `book` drawing) and an *All projects* button showing every work by year in place. Year ranges (2024-25), a listed order, line lengths in px, small outline drawings in the circles (`--cover-line`). The owner's confirmed years written into the project pages. Saving got a second, token free way: *Commit on GitHub*, a prefilled issue that `commit-from-tools.yml` commits under his name. All four tools updated; `?v=23`.
11. 30 November 2026, evening: the timeline header reads Selected Works over TIMELINE; the groups are Graduate Studies and Undergraduate Studies. Five circle sizes; filled or outlined circles in any colour; logos from a `logos/` folder (exported from the drawings, for the owner to replace) shown as recoloured stencils; an accent colour per theme in `site.json`. A text editor (`texts.html`) for everyday text changes. `?v=24`.
12. 30 November 2026, night: the editors could jump and stick half way up the window (a hidden radio input outside its scrolling panel); fixed for every tool. Drafts now remember their starting version and are restored over the newest one (`Repo.rebase`), so an old draft cannot undo newer work. `?v=25`.
13. 30 November 2026, late: the owner asked to set the spacing between the timeline's projects and the transparency of the dashed lines. `timeline.spacing` (px from one project to the next, or fill the width) and `timeline.line.opacity`, with a slider for each in the layout editor (*Page*; *Circles and lines*), and a *Wide screen* (1920 px) preview size. One drag of a slider is now one undo step. `?v=26`.
14. 30 November 2026, late: the owner asked to select the projects in All projects and change them like the front page items. `timeline.all.items` (per work: size, line, logo, drawing, title, lines, year, web address) and `timeline.all.sequence` (order within a year), a project panel in the layout editor that opens from a click in the preview, and their titles and lines in the text editor. `?v=27`.
