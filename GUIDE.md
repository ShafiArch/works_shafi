# Works_Shafi: site guide

Plain HTML, CSS and JavaScript on GitHub Pages. No build step, no framework, no package manager. Every change is an edit to a text file followed by a commit.

## 1. Where things live

| Path | What it is |
|---|---|
| `manage.html` | The site manager: add, edit and remove works, choose where each appears, pick the live front page style, edit the top bar and settings. Not linked from the site. |
| `layout.html` | The layout editor: arrange each of the three front page styles, and the project pages. Not linked from the site. |
| `covers.html` | The cover animation editor: the line drawings, for each front page style. Not linked from the site. |
| `book.html` | The book effect editor, for the bookshelf. Not linked from the site. |
| `texts.html` | The text editor: every text on the site in one place (section 3). |
| `logos/` | The logos in the timeline circles, one file per item or work (`logos/kybele.svg`). Replace one with your own design under the same name; see `logos/README.md`. `content/logos.json` lists them (written for you). |
| `content/site.json` | Name, top bar links, `works` (everything, in work list order), `carousel` (the books on the shelf), `contents` (the cards), `timeline`, cover and book settings, footer text. |
| `projects/<folder>/project.json` | One project: title, subtitle, year, category, facts, introduction and the content blocks. |
| `projects/<folder>/*.webp` | That project's pages, `01.webp`, `02.webp` and on. The `w/` folder beside them holds the light copies the pages show (made for you, see section 12). |
| `projects/_template/project.json` | A copy-ready example that uses every block type. It is not on the site. |
| `themes/themes.js`, `themes/*.css` | Which theme is live, the list of themes, and one file per theme. |
| `assets/` | The code: `front.js` picks the front page style, `shelf.js`, `contents.js` and `timeline.js` draw the three styles, `project.js` the project pages, `covers.js` the drawings, `site.css` the layout and motion. The tools: `manage.js`, `layout.js`, `covers-editor.js`, `book-editor.js`, and `repo.js` (reading GitHub, and saving: the commit issue or the zip). |
| `tools/health.mjs`, `.github/workflows/health.yml` | Site upkeep: light copies of new images, then the health check. |
| `tools/images.py` | Exports PSD, TIF, PNG or JPG to WebP, makes book covers, makes the light copies. |
| `_archive/` | The old portfolio cover and blank filler pages, kept out of the site. |
| `.nojekyll` | Tells GitHub Pages to serve files as they are. Keep it. |

## 2. Saving your changes, and the site upkeep

### Save changes: commit on GitHub, or download a zip

The tools hold no token and never write to GitHub by themselves. Your work stays in your browser as a draft (you can close the tab and come back) until you save it. Press **Save changes** in any tool (in the site manager, the **Save** tab). It compares your draft with what is on GitHub now and lists what changed. In `content/site.json` only the parts you changed are yours; everything else keeps what is on GitHub, so one tool never undoes another. If something you changed was also changed on GitHub since you opened the tool, it says so and asks before going on. Then choose one of two ways; both commit under your own name.

**Commit on GitHub** (for text changes: the front page, the timeline, works, top bar, settings, cover and book settings, project text and layout):

1. Press **Commit on GitHub**. GitHub opens in a new tab with a new issue already filled in: a title, a list of what changes, and a block of code holding the change.
2. Signed in as yourself, press **Create** (in some layouts *Submit new issue*). Change nothing in the text.
3. Stay in the tool. The workflow *Commit from the site tools* applies the change, checks the site, commits it under your name and closes the issue with a link to the commit, usually within a minute. The tool notices, clears your draft and says so. The site updates about a minute after the commit.

If something is wrong (the site check found a problem, or the text was edited), the commit does not happen: the issue stays open with the reason. Fix it in the tool and save again, or reopen the issue to try the same change again. Only issues you open count; anyone else's issue is ignored. Very long changes do not fit in the address: the tool then puts the text on your clipboard and asks you to paste it into the description box before pressing Create.

**Download the zip** (always works, and the only way for images):

1. Press **Download the zip**. You get `works-<tool>-<date>.zip`, holding only the changed files and a short `UPLOAD-NOTES.txt`.
2. Unzip it. Open the upload page the tool links to (*Open GitHub upload*, which is https://github.com/ShafiArch/works_shafi/upload/main), drag the unzipped folders (`content`, `projects`; not the zip) into the page, write a short note and press **Commit changes**. Files with the same path are replaced; nothing else in the repository changes.
3. Back in the tool, press **I have uploaded it**. The tool checks GitHub; once it sees your files it clears the draft and starts from them.

When you remove a project in the site manager, **Commit on GitHub** also deletes its folder. An upload cannot delete files, so with the zip the tool tells you which folder to delete by hand on GitHub (open the folder, the menu with three dots, **Delete directory**, commit).

A draft kept from an earlier visit is restored **over the newest version on GitHub**: only what you changed comes back, so it never undoes what changed on GitHub meanwhile (where both changed the same thing, yours is kept and the tool says where).

### The site upkeep

After every commit, every Monday morning, and by hand (the **Site upkeep** workflow in the repository's **Actions** tab, *Run workflow*), GitHub:

* makes the light copy of every new or replaced project image (section 12), lists the files in the `logos` folder for the timeline, and commits that under your name, and
* checks the whole site: JSON files the site cannot read; works, shelf, cards, timeline items or timeline groups pointing at missing works; timeline years that are neither a year nor a range such as 2024-25; images referenced but not uploaded; logo files missing or not yet listed; colours that are not colours; unknown block types or drawings; an unknown front page style; pages loading different script versions; dead links (weekly); heavy images; images without their light copy; long dashes; and timeline years still marked to confirm when the timeline is the live front page.

When it finds errors (or, on the weekly run, warnings) it opens an issue labelled **site-health**, and GitHub emails you. Fix the problem, and the next clear check closes the issue by itself. Run it on your computer with `node tools/health.mjs` (add `--offline` to skip the links).

## 3. The text editor (change texts quickly)

Open **https://shafiarch.github.io/works_shafi/texts.html** (also linked from every tool's top bar as *Texts*). Every text on the site is here as a plain field; nothing else can change, so it is the quick way for everyday edits.

* **Left:** the parts of the site. *Site* (name, tagline, footer text, top bar labels), *Timeline* (title and line, the All projects button and page, and each item's title, year and lines), *Contents cards*, *Websites* (title, description, category and year of works that open another site), then **each project** (title, description, category, year, introduction, facts, buttons, and the headings, text, quotes and captions of its blocks). On a phone the parts are a menu at the top.
* **Find a text** (top) searches every field at once; click a result's heading to open that part.
* A changed field is marked in orange, with **Undo** beside it; the left shows how many texts changed in each part. **Undo all** goes back to the published texts. Your changes stay in the browser until you save.
* **Save changes** saves as in section 2. *Commit on GitHub* suits text changes best: press it, then **Create** on GitHub, and the site shows the new text a minute or two later.
* Empty timeline titles and lines use the work's own; *Open the page* shows the part on the site.
* Long dashes are flagged as you type (the writing rule).

## 4. The site manager

Open **https://shafiarch.github.io/works_shafi/manage.html**. It reads the site as it is on GitHub, lets you change it, and saves it with a commit on GitHub or a zip (section 2).

* **Works:** every entry in work list order. Drag rows or use the arrows. Each row has two toggles, **Shelf** (a book on the bookshelf) and **All projects** (listed in the timeline's All projects view, at its year), shows the timeline items and contents cards that include it, and a choice of *On the site* or *Hidden* (hidden takes it off everything). Edit opens the editor; *Layout* opens its page in the layout editor; Remove asks once more, and also takes the work off the timeline, out of its groups and out of the cards.
* **Add a work:** choose the type first, and the form changes to suit it.
  * *Project*: a folder in this repository. Folder name, title, description, category, year, buttons under the title, facts, introduction, images (converted to WebP and resized in the browser; export PSD files to JPG or PNG first) and the page content blocks.
  * *Website*: a web address, opened in a new tab or inside the site.
  * *Repository*: a GitHub address; *Fill details from GitHub* reads the name, description and year.
  * *Project from another site*: the address of a folder with a project.json on another GitHub Pages site.
  * *Where it appears*: on the site or hidden, a book on the shelf, listed in All projects. The timeline's front page items are chosen in the layout editor.
  * The book settings: spine text, spine colour, cover (line drawing, image with crop, or title only), cover title and cover description, with a live preview.
* **Buttons under a project title:** *Buttons under the title* takes one per line, `Label | https://address` (the first is filled). Target2Plan uses it for its web app, source and project site.
* **Images on white that should sit on the page:** add `"blend": true` to an image or gallery block in `project.json`. The white of the image takes the page colour (light themes; in Night the image stays as it is).
* **Front page:** the three styles, **Bookshelf**, **Contents cards** and **Timeline**. The one marked *Front page now* is what visitors see; *Make it the front page* switches (live once saved). *Arrange* opens that style in the layout editor. Below, a table shows where each work appears: its year, the shelf, the timeline items that show it, All projects, and the cards. To look at a style without changing anything, add `?front=shelf`, `?front=contents` or `?front=timeline` to the address.
* **Top bar:** add, remove and reorder links. Web addresses open in a new tab; *Add the Work list link* adds the link that opens the list.
* **Site settings:** name, tagline, footer text, the repository the tools read from.
* **Save:** checks for problems, lists the changed files, then **Save changes** (section 2).

Images added in the manager live only in that browser tab until you save them (with the zip), so save before closing it.

## 5. The layout editor

Open **https://shafiarch.github.io/works_shafi/layout.html** (or press *Arrange* or *Layout* in the site manager). It opens on a choice of what to arrange: the three front page styles, each with a small picture and *Front page now* on the live one, and the project pages. The switch at the top moves between **Bookshelf**, **Cards**, **Timeline** and **Project pages** at any time (a dot marks the live style).

The right side is the real page; the buttons above it show it as Wide screen (1920 px, about the size of your own monitor), Desktop, Laptop, Half screen, Tablet landscape and portrait, and Phone landscape and portrait. Click anything in the preview to select it on the left. Every style keeps its own arrangement, so you can prepare one while another is live; **Make this the front page** switches.

* **Bookshelf:** the books on the shelf, left to right (drag, arrows, × takes one off, *Put a work on the shelf* adds one); how many seconds before the shelf turns to the next book (0 stops it); the Work list button under the front page. The look of the books is in the book effect editor.
* **Contents cards:** the heading; cards in a row (Auto, or 4 to 8 on wide screens; tablets show four and phones two); where the numbers sit (alternate, all at the top, all at the bottom); the drafting grid on or off. The cards: drag to reorder, add, duplicate, delete; for the selected card its title, drawing, up to three lines, and what it opens: tick one work to open it directly, several to open a page of their own cards (`index.html?group=<card id>`), or fill a web address. A card with nothing to open and no lines shows *In preparation*.
* **Timeline** (the front page now): after the project steps infographic, a few highlights on a time bar, and a button, top right, to **All projects**, every work by year. *Preview* at the top switches the preview between the front page, All projects and the page of each group (Graduate Studies, Undergraduate Studies).
  * *Page:* the title and the line under it; the order (**As listed**, the order you arrange; or newest or oldest first by year); most items in a row (Auto keeps seven in one row on a wide screen, even rows on smaller screens, two on a phone); the **spacing between projects**, from one project to the next, in pixels on a wide screen (120 to 400, slider or box), or *Fill the width* to spread them across the page as before. With a set spacing the timeline, its title and the button take the width the projects need, centred on the page; projects that no longer fit start a new row, so check with *Wide screen* and *Desktop* above the preview. Phones always fill the width, and All projects uses the same spacing. Then the heading for items without a year (empty shows none); the All projects button and its text.
  * *Front page items:* drag them or use the arrows. Add a work, **a group** (several works behind one circle, such as Graduate Studies: it opens its own timeline of those works), **a link** (any web address, such as the Flipbook) or a milestone. For the selected item: what it opens (one work, a group with its works ticked, a web address, or nothing), title, year, up to three lines, drawing, the circle (extra small, small, medium, large, extra large), its **logo** (automatic, or any file in the logos folder; *Download the drawing as SVG* gives a start for a design of your own) and the line down from the bar, in pixels with the slider (0 to 600) or *Auto*, which staggers the items. Hide, duplicate or delete it.
  * *Circles and lines* (for every circle): **Filled** or **Outline** (a ring, the logo in the ring's colour); the **colour** (Accent, a swatch, or any colour with the last swatch); the **line opacity** of the dashed lines from the bar to the circles (100% solid, lower fades them, 0 hides them); **inside the circles**, the logos from the `logos` folder or the animated drawings; and **logo colours**, *Match the circle* (each logo used as a stencil: white in a filled circle, the ring's colour in an outline) or *As designed* (the file's own colours).
  * *Years* are written as a year, `2021`, or a range with a hyphen, `2024-25` or `2014-2020`. An item for one work uses the work's year when its own is empty.
  * *Group pages:* the page a group opens (Graduate Studies, Undergraduate Studies). Choose the group under *Preview* at the top, under *Group* in this section, or with *Arrange its page* on the group's front page item; the preview then shows its page. Here you set the line under its title (empty uses the group's lines from the front page), newest or oldest first, and the heading for works without a year. Then click a project in the preview, or choose it in the *Project* list, to give it its own settings on that page, exactly as in All projects: title, year, lines, a web address instead, drawing, circle size, logo, the line down from the bar, and *Move left* and *Move right* within its year. *Back to automatic* clears them; *Take out of the group* removes the work from the group (tick it again under *Works in the group* on the front page item). The group's title, year and works stay with its front page item: *Select the group* takes you there.
  * *All projects:* its title and line, newest or oldest first, the heading for works without a year, and the works left out (Awards by default). Every other work shows, with its own year, drawing and description.
  * *A project in All projects:* click a project in the preview (with *Preview* on All projects), or choose it in the *Project* list, to give it its own settings on that page, like a front page item: title, year (it moves the project on that page only), lines, a web address instead, drawing, circle size (*Auto* keeps the pattern by place), logo and the line down from the bar. *Move left* and *Move right* change its place among the projects of the same year. *Back to automatic* clears its settings; *Leave out* takes it off the page (untick it under *Left out of All projects* to bring it back). These settings are for All projects only: the work itself, its page, the front page and the group pages (Graduate Studies, Undergraduate Studies) keep their own (see *Group pages* above). Titles and lines set here also appear in the text editor, under Timeline.
  * *Phases* (optional) are written in the bar over the years they span: a label, from and to. Without phases the bar is a thin line.
* **Project pages:** pick a project at the top.
  * *Header:* title left or centred; facts beside the introduction or below it in columns; introduction size and alignment; the title, description, category, year, introduction and facts.
  * *Blocks:* drag to reorder, add new blocks after the selected one, duplicate, hide or delete, and edit each block's text, captions and image files.
  * *Layout of a block,* all from fixed choices so a page cannot break: width (Full, Wide, Two thirds, Half, Third), row (a new row, or beside the block before when the widths fit), position in the row, vertical alignment, space above; images: original shape or cropped, with the part to keep in view; galleries: **Separate** or **Joined, as a spread** (two pages side by side with no gap, like the book; on phones they stack); text: heading beside or above, size, paragraph alignment.
  * *What adapts by itself:* on half screens and tablets, Third becomes Half and anything wider becomes Full; on phones every block is full width and stacked. These rules are in `assets/site.css`, so content can never override them.
* **For every style** (at the end of each front page panel): the **accent colour**, one per theme. Pick Trace, Night or Clay (the preview switches to it), then a swatch, or any colour with the last swatch; *Back to the theme's own* undoes it. The accent colours the timeline, links and the live part of each drawing on every page. Also the Work list button.
* **Undo and redo** with the arrows or Ctrl+Z / Ctrl+Shift+Z. *Revert* goes back to the published version of the style or project you are on. **Save changes** saves as in section 2.

In `project.json` the layout is stored as a `layout` object on each block, for example `"layout": { "width": "half", "beside": true }`; a spread is `{ "type": "gallery", "columns": 2, "joined": true, "items": [...] }`.

## 6. The cover animation editor

Open **https://shafiarch.github.io/works_shafi/covers.html**. The same line drawings appear in all three front page styles, each with its own settings: pick **Bookshelf** (the book covers), **Cards** (the contents cards) or **Timeline** (the circles) at the top. It shows every drawing of that style, animating as on the site, plus a large view of the selected one. The theme buttons let you check each theme.

* **All** (the first item on the left) sets the default for every drawing of that style.
* **One item:** click it. Changing a value gives that one its own setting (marked *own*); the arrow beside a value returns it to the default; *Use the defaults* clears all of its own settings.
* **Drawing:** *Size* (40 to 200 percent), *Move left or right* and *Move up or down* (in percent of the box width), *Speed* (0 holds a still frame, 100 is normal, up to 300).
* **Lines (ink)** and **Accent**, each on its own: *Thickness* (20 to 400 percent) and *Opacity*.
* Undo and redo, *Revert all*, and **Save changes**: only the `covers` part of `content/site.json` changes.
* The timeline circles show the logos from the `logos` folder (or, if you choose, small outline drawings); size and position apply to both, speed and lines to the drawings only. The list shows the front page items, then the works that are only in All projects.

In `content/site.json` the settings look like `"covers": { "default": {...}, "books": { "lego-city": { "size": 1.3 } }, "contents": { "default": {...}, "items": {...} }, "timeline": { "default": { "size": 0.62, "ink": { "weight": 0.9 } }, "items": {...} } }`.

## 7. The book effect editor

Open **https://shafiarch.github.io/works_shafi/book.html**. It shapes the books of the **Bookshelf** front page. The right side is the real bookshelf, even while another style is the live front page (a note says so); click books in it to see them turn, and use the screen size and theme buttons to check each case.

* **Book effect** (the master slider): 0 is a flat block, like a card; 65 is the look the site was designed with; 100 is a full book with a rounded spine. Presets: Block, Soft, Book, Full book.
* **Opening:** *Turn of the open book* and *Perspective*. **Surface:** *Spine edge fillet*, *Rounded spine*, *Cover crease*, *Floor shadow*, *Corner rounding*. **Proportion and motion:** *Spine width*, *Cover width*, *Space between books*, *Lift on hover*, *Turning time*.
* Each value has an arrow that returns it to the designed value. Undo and redo, *Revert*, and **Save changes** (only the `book` part of `content/site.json` changes).

## 8. Add a project by hand

1. Make a folder in `projects/`, lowercase with hyphens, for example `projects/seattle-library/`.
2. Put the pages in it as `01.webp`, `02.webp` and on (see section 12 for exporting from Photoshop). A double page spread is easiest cut into its two pages; show them again as a joined gallery.
3. Copy `projects/_template/project.json` into the folder and edit it. Delete any blocks you do not need.
4. Add one line to the `works` list in `content/site.json`, where you want it in the work list: `{ "project": "seattle-library" },`. Add the folder name to `carousel` for a book on the shelf. It shows in the timeline's All projects by itself (at its `year`); for the timeline's front page add an item to `timeline.items` (`{ "id": "seattle-library", "work": "seattle-library" }`) or put it in a group's `works`. The site manager and the layout editor do all of this for you.
5. Commit. The upkeep workflow makes the light copies a minute later.

## 9. Remove, hide or reorder

* **Reorder:** the order of `works` is the work list order (and the previous / next links on project pages). The shelf, cards and timeline have their own order, set in the layout editor.
* **Hide for now:** `"hidden": true` on the line in `works`. The folder stays; the work disappears from every front page and the work list.
* **Remove for good:** remove it in the site manager (it also leaves the shelf, cards, timeline and groups). *Commit on GitHub* deletes the folder too; with the zip, delete the folder on GitHub by hand.
* A line that points to a missing folder is skipped quietly, so the site never breaks.

## 10. Change what is inside a project

Everything below the introduction is the `blocks` list in that project's `project.json`, drawn top to bottom. Any block can take `"hidden": true`.

| Block | Fields |
|---|---|
| `image` | `src`, optional `caption`, `alt`, `blend` |
| `gallery` | `items` (list of `{ src, caption, alt }` or plain file names), `columns` (1 to 4), optional `joined` (a spread), `caption`, `blend` |
| `text` | optional `heading`, `body` |
| `quote` | `text`, optional `by` |
| `video` | `src` (an mp4 in the folder) with optional `poster` and `autoplay`; or `youtube` / `vimeo` with the video id |
| `embed` | `url` of any web page, optional `ratio` such as `"16 / 9"`, `caption` |
| `links` | optional `heading`, `items` (list of `{ label, url }`) |
| `spacer` | no fields; adds extra space |

Writing in `intro` and `body`: a blank line (`\n\n` in the JSON) starts a new paragraph, `**bold**`, `*italic*`, `[label](https://address)`.

`meta` is the list of facts beside the introduction, as pairs: `["Site", "Makoko, Lagos"]`.

The `shelf` part of `project.json` controls the book:

| Field | Meaning |
|---|---|
| `art` | The drawn, animated cover, also used on the cards and the timeline. Drawings made for the projects: `lego`, `flyover`, `healing`, `homestead`, `interior`, `target2plan`, `kybele`, `fabrication`, `simulation`, `handloom`, `roofing`, `gallery`, `loft`, `sentience`, `residence`, `renovation`, `hotel`, `courtyard`, `office`, `restaurant`, `transport`; general ones: `graph`, `web`, `repo`, `tower`, `plan`, `award`, `book` (an open book, used for the Flipbook). New drawings go in `assets/covers.js`. |
| `cover` | Image shown when the book opens if there is no `art`. Leave both empty for a typographic cover. |
| `tone` | Spine colour from the theme: `light`, `mid`, `dark`, `accent`, or `auto`. |
| `spine` | Shorter text for the spine, if the title is long. |
| `spineColor`, `spineInk` | A fixed spine colour for this one book (any CSS colour). |
| `coverText`, `coverNote` | Text for the cover. |

## 11. Put another website or repository on the site

An entry in `works` does not have to be a project folder. Give it an `id` and a `type` (`website` or `repository`):

```json
{
  "id": "kybele",
  "type": "website",
  "title": "Kybele",
  "subtitle": "A Grasshopper plugin for greenhouse lighting simulation",
  "category": "Tool",
  "year": "2026",
  "url": "https://shafiarch.github.io/Kybele/",
  "open": "tab",
  "shelf": { "art": "kybele", "tone": "light", "spine": "Kybele" }
}
```

* `"open": "tab"` opens the site in a new tab. `"open": "embed"` shows it inside the portfolio with a header and a back link.
* **A project kept in another repository:** if that repository publishes a folder with a `project.json` on GitHub Pages, use its address as the project: `{ "project": "https://shafiarch.github.io/Another_Repo/my-project/" }`.

## 12. Images

The web wants WebP or JPG, not PSD. Either export from Photoshop (File, Export, Export As, WebP or JPG, about 3000 to 5000 px on the long edge), or let the tool do it:

```
pip install pillow psd-tools
python tools/images.py web  path/to/psd_folder  --out projects/seattle-library
python tools/images.py cover projects/seattle-library/01.webp --focus 0.6 0.5 --zoom 1.3
python tools/images.py copies
```

* `web` converts every PSD, TIF, PNG or JPG in a folder to WebP (4000 px long edge, quality 82). Keep the PSDs out of the repository; GitHub warns above 50 MB per file.
* `cover` crops a portrait cover image.
* **Light copies:** `copies` makes `projects/<folder>/w/<name>.webp`, at most 2000 px wide, for every page, and lists them in `content/web-copies.json`. The pages show the light copy, so they load quickly on phones; clicking a page opens it full screen, and clicking again loads the full file to read the fine print. You never need to run it yourself: the upkeep workflow does it after every commit. A page without a copy simply shows the full file.

## 13. Themes

Each theme is one file in `themes/`. They define the same tokens (`--bg`, `--ink`, `--ink-2`, `--rule`, `--accent`, the typefaces, and `--tone-*-bg` / `--tone-*-ink` for the four spine tones). All three use Archivo throughout. The accent colour of each theme can be changed without touching these files: the layout editor, *For every style*, Accent colour (it is kept in `content/site.json` as `"accent": { "trace": "#d9622b" }`). Included:

* `trace` (the default): trace paper, black ink, burnt orange accent; it follows the visitor's dark mode.
* `night`: black room, grey and charcoal spines; its accent is white (no orange), so the timeline circles are white.
* `clay`: warm paper and earth tones.

**The switch:** the Trace / Night / Clay buttons in the header change the theme on the spot, and each visitor's choice is remembered. `?theme=night` in an address opens a page in that theme. **Change the default:** edit `DEFAULT` in `themes/themes.js`. **Add or remove a theme:** copy a theme file, change the values, and add it to `THEMES` in `themes/themes.js`.

## 14. Publish and preview

* **Pages:** in the repository, Settings, Pages, Source "Deploy from a branch", branch `main`, folder `/ (root)`. The site appears at https://shafiarch.github.io/works_shafi/ a minute or two after each commit.
* **Cache rule:** the pages load the scripts and styles with `?v=41`. When you change a `.js` or `.css` file, raise that number in all eight pages (`studio.html` is the eighth) (`index.html`, `project.html`, `manage.html`, `layout.html`, `covers.html`, `book.html`, `texts.html`) so visitors get the new file. JSON content is never cached, so content edits need nothing extra.
* **Local preview:** the pages read JSON, which browsers block from a file opened directly. In the repository folder run `python -m http.server 8000` and open http://localhost:8000. Opened this way, the tools read the local files instead of GitHub.

## 15. Writing

No em dashes or en dashes anywhere; use commas, semicolons, parentheses or periods.

## Animated drawings in the timeline circles (December 2026)

The circles on the front page, in All projects and on the Graduate Studies and Undergraduate Studies pages now show small animated line drawings, in black ink only, like the previews of the Grasshopper collection. Each one fills its circle and keeps a small margin from the ring.

* **Which drawing a project shows:** layout editor, Timeline, pick the item (or a project in All projects or in a group), *Drawing*.
* **New drawings:** Mesh draped over a sphere (Grasshopper collection), Bubble diagram to plan (Target2Plan), Flyover in section (Space Under Flyover), Turning screen panels (Parametric Screening), Glasshouse, minimal (Kybele), Folded panels, light (Fabrication Works), Mortarboard (Graduate Studies), Compasses on a sheet (Undergraduate Studies).
* **Size, position, speed and line thickness:** Cover animation tool, Timeline. *All* sets every circle; a single item can have its own values. Size 1 fills the circle.
* **Your own logo in one circle** (a university mark, for example): upload the file to the `logos` folder, then in the layout editor pick the item and choose that file under *Logo*. A logo chosen this way shows instead of the drawing, for that circle only.
* **Back to logos everywhere:** layout editor, Timeline, *Circles and lines*, *Inside the circles: Logos*.

## Line colour and weight of the circle drawings, and a page's own colours (December 2026)

Both are in the **Site manager** (`manage.html`).

**Line colour and weight of every circle drawing.** *Front page* tab, at the bottom, *Drawings in the circles*.

* *Line colour*: *Automatic* (black on light pages, light on Night, right in every theme) or *Own colour* (click the swatch, or type a code such as #1f3fc4). An own colour stays the same in every theme.
* *Line weight*: the slider, 0.3 (hairline) to 3 (heavy). 1 is the weight as drawn.
* The four circles beside it show the result at once. Then *Save*, as for any change.
* One drawing can still be thinner or heavier than the rest: Cover animation tool, Timeline, pick the item.

**A project page with its own colours.** *Works* tab, *Edit* on a project, *Page colours*.

* *As the site*: the page follows the theme the visitor chose (how every page worked until now).
* *Trace*, *Night*, *Clay*: that theme, fixed for this page.
* *Pure white*: a white page with black text.
* *Own colour*: any background. Click the swatch, type a code, or choose one of the project's images and click the colour you want in it. The text turns black or near white by itself, whichever reads better on your colour; the sample above shows it.
* On a page with fixed colours the Trace / Night / Clay switch is hidden. The rest of the site keeps the visitor's theme.
* Set already: Space Under Flyover is Night, Handloom is pure white.

## Studio: one start page for the tools (December 2026)

Open **`studio.html`** (https://shafiarch.github.io/works_shafi/studio.html) and bookmark it. It lists everything that changes the site in four areas, each line a link straight to the right place:

* **Projects:** add, edit, reorder or remove a project; change any text; arrange a project page.
* **Front page:** arrange the timeline; see where each work appears.
* **Look:** line colour and weight of the drawings, circle style and colour, accent colours, each drawing's size and speed, a page's own colours.
* **Site:** name, tagline, footer, top bar links, save.

The top bar of every tool now reads the same: *Works* (the site), *Studio* (this start page), the tool's name, then the four areas.

The Bookshelf and Cards styles are folded away while the Timeline is the front page: on the Studio page and on the layout editor's start screen they are under *Other front styles*, and the style buttons in the layout editor and the Cover animation tool show only the Timeline (and a style you have opened). Nothing was removed; choosing another front page style still works from the layout editor's start screen.

The Site manager's *Front page* tab no longer repeats the three style cards. It says which style is live, links to arrange it, and keeps the table of where each work appears and the line settings.

## The lab: trying new versions of the tools (December 2026)

* **Address:** https://shafiarch.github.io/works_shafi/lab/studio.html. Every lab page has a small orange *LAB* tag in the bottom left corner.
* **What it is:** the branch `management_studio`, published beside the site. The site itself is still the `main` branch; nothing in the lab changes it.
* **One setting, once:** on GitHub, Settings, Pages, *Build and deployment*, Source: **GitHub Actions**. From then on the site and the lab are published together by the workflow *Publish the site* (about a minute after each change).
* **Careful with Save in the lab:** the tools there are the new versions, but they read and save the real site content. Look and click freely; save only when you mean it.
* **To go back to the old way of publishing:** the same setting, Source: *Deploy from a branch*, `main`, `/ (root)`. The site works either way; only the lab needs GitHub Actions.

## The new editor, a trial in the lab (December 2026)

Open https://shafiarch.github.io/works_shafi/lab/editor.html (or *Try the new editor* on the lab's Studio page). The front page fills the window and you work on it directly:

* **Select:** click an item. A small dark toolbar appears above its circle: move left, move right, duplicate, hide, delete. The arrow keys and Delete do the same.
* **Type:** double click the heading, the line under it, an item's title or one of its grey lines. Enter keeps it, Esc cancels.
* **Move:** drag an item sideways to change the order, up or down to change the length of its line.
* **Right panel:** the selected item's title, year, lines, circle size, line length and drawing.
* **Left icons:** *Add* (a project, a link, a milestone, or a hidden item back), *Look* (circles, drawing colour and weight, the dashed lines), *Page* (heading, order, items in a row, spacing).
* **Top bar:** screen widths, undo and redo (Ctrl+Z), *Revert*, *Save* (the same Commit on GitHub or zip as the other tools).
* Hover over a label or button to read what it does.

**Project pages** (choose one in the box at the top left):

* **Select:** click the header, the introduction or any block. A block gets the toolbar: up, down, duplicate, hide, delete.
* **Type:** double click the title, the line under it, a fact, a caption, a heading or a quote. A double click on a long text (the introduction, a text block) puts the cursor in its box in the right panel.
* **Move:** drag a block; an orange line shows where it will land.
* **Above the title:** an image (or any block) can open the page, before the title. Press the up arrow on the first block, drag a block onto the title, or tick *Above the title* in the right panel. The down arrow brings it back.
* **Right panel:** the block's content and place (width, beside the block before, position, space above, image shape).
* **Left icons:** *Add* (image, gallery, text, quote, links, video, embedded page, space), *Look* (the page's own colours: as the site, a theme, pure white or your own colour; *Pick from the page* then a click on an image takes that colour), *Page* (title, category, year, introduction, facts).

**Projects and the site** (two icons in the left rail, on every page):

* **Projects:** every work in the order of the work list. Click a project's name to open its page. The small buttons on each row: earlier, later, hide or show, remove (click twice). *New project* asks for a title, a folder name, a category and a year, and opens its empty page.
* **Images:** on a project page, *Add*, *Upload images*. They are prepared in your browser, wait there until you save, and land on the page as image blocks.
* **Site:** name, tagline, footer, the About text and the links of the top bar.

It saves the real site, so save only when you mean it. One *Save* covers everything you changed. A save with new images goes by the zip (images cannot go through *Commit on GitHub*). Websites and repositories are still added in the Site manager; All projects and the group pages are still in the layout editor.

**Styling any part** (lab editor):

* Click a part of the page: a title, a number, the year labels, a caption, the introduction. Its style opens at the top of the right panel: **size** (percent of the designed size), **colour**, **weight**.
* **The hanging lines:** click a line itself (it glows when the pointer is on it). Its colour, thickness, dashed, solid or dotted, and opacity open in the right panel, for all lines or only that item's. A selected item also lists *Style of its parts* in the right panel.
* Parts that are hard to click are listed under *Look*, *Style a part*: the hanging lines (colour, thickness, dashed, solid or dotted, opacity), the time bar (colour, height), the circles (circle colour, drawing colour), the site name and the top bar links.
* *Applies to* chooses how far it reaches: on the front page **All items** or **This item**; on a project page **This block**, **This page** or **All pages**.
* *Back to the design* takes the settings away. A part with an own colour keeps it in every theme, so check Night.
