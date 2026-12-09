#!/usr/bin/env node
/* Site health check. Runs on GitHub (.github/workflows/health.yml) after every
   commit and every Monday; also runs locally:  node tools/health.mjs [--offline]

   Errors (the site is or will be broken): unreadable JSON, works, shelf, contents
   card or timeline entries (and timeline groups) pointing at nothing, timeline
   years that are not 2021 or a range such as 2024-25, missing images, unknown block types
   or cover drawings, an unknown front page style, pages loading different script
   versions, repository near its size limit.
   Warnings (worth fixing): dead external links, heavy images, long dashes, images
   without their light copy, timeline years still marked to confirm on a live timeline.

   Writes a Markdown report (--report file), and on GitHub sets the output
   "status" to ok, warnings or errors. Exit code 1 when there are errors. */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const args = process.argv.slice(2);
const OFFLINE = args.includes("--offline");
const REPORT = args.includes("--report") ? args[args.indexOf("--report") + 1] : null;

const errors = [], warnings = [], notes = [];
const rel = (p) => path.relative(ROOT, p).split(path.sep).join("/");
const exists = (p) => fs.existsSync(path.join(ROOT, p));

function readJSON(p) {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8")); }
  catch (e) { errors.push(`\`${p}\` is not valid JSON (${e.message.split("\n")[0]}). The site cannot read it.`); return null; }
}
function walk(dir, out = []) {
  for (const n of fs.readdirSync(dir)) {
    if (n === ".git" || n === "node_modules") continue;
    const p = path.join(dir, n), s = fs.statSync(p);
    if (s.isDirectory()) walk(p, out); else out.push({ path: rel(p), size: s.size });
  }
  return out;
}
const isURL = (s) => /^https?:\/\//i.test(s || "");
const slugOK = (s) => /^[a-z0-9][a-z0-9-]*$/.test(s);

/* ---------- what the code knows ---------- */
const coversJs = fs.readFileSync(path.join(ROOT, "assets/covers.js"), "utf8");
const ART = new Set([...coversJs.matchAll(/ART\.(\w+)\s*=/g)].map((m) => m[1]));
const BLOCKS = new Set(["image", "gallery", "text", "quote", "video", "embed", "links", "spacer"]);

/* ---------- site.json ---------- */
const site = readJSON("content/site.json");
const links = [];   // [url, where]
const projects = {};
if (site) {
  const works = site.works || site.shelf;
  if (!Array.isArray(works)) errors.push("`content/site.json` has no `works` list.");
  const ids = new Map();
  (works || []).forEach((e, i) => {
    const where = `works item ${i + 1}`;
    if (!e || typeof e !== "object") { errors.push(`${where} in \`content/site.json\` is empty.`); return; }
    const id = e.project || e.id || (e.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (ids.has(id)) errors.push(`Two works share the id \`${id}\` (items ${ids.get(id) + 1} and ${i + 1}).`);
    ids.set(id, i);
    if (e.project && !isURL(e.project)) {
      if (!slugOK(e.project)) errors.push(`Folder name \`${e.project}\` (${where}) should use lowercase letters, numbers and hyphens.`);
      if (!exists(`projects/${e.project}/project.json`)) errors.push(`\`${e.project}\` is in the works list but \`projects/${e.project}/project.json\` does not exist. Its book and page are missing from the site.`);
      else projects[e.project] = true;
    } else if (e.project) {
      links.push([e.project.replace(/\/?$/, "/") + "project.json", `the project from another site in ${where}`]);
    } else {
      if (!isURL(e.url)) errors.push(`\`${e.title || id}\` (${where}) has no web address starting with https://.`);
      else links.push([e.url, `\`${e.title || id}\``]);
      if (e.shelf && e.shelf.cover && !exists("content/" + e.shelf.cover)) errors.push(`Cover image \`content/${e.shelf.cover}\` for \`${e.title || id}\` is missing.`);
    }
    if (e.shelf && e.shelf.art && !ART.has(e.shelf.art)) errors.push(`\`${e.title || id}\` asks for the cover drawing \`${e.shelf.art}\`, which does not exist. Known drawings: ${[...ART].join(", ")}.`);
  });
  if (Array.isArray(site.carousel)) {
    site.carousel.forEach((id) => { if (!ids.has(id)) errors.push(`The shelf lists \`${id}\`, which is not in the works list. That book is skipped.`); });
    const hidden = (works || []).filter((e) => e && e.hidden).map((e) => e.project || e.id);
    site.carousel.filter((id) => hidden.includes(id)).forEach((id) => warnings.push(`\`${id}\` is on the shelf but hidden, so it does not show.`));
  }
  const FRONTS = ["shelf", "contents", "timeline"];
  if (site.front && !FRONTS.includes(site.front)) errors.push(`\`front\` in \`content/site.json\` is \`${site.front}\`; use \`shelf\`, \`contents\` or \`timeline\`.`);
  notes.push(`Front page style: ${site.front || "shelf"}.`);
  const cards = (site.contents && site.contents.cards) || [];
  if (site.front === "contents" && !cards.length) errors.push("The front page is set to contents, but there are no cards. Add them in the layout editor, Contents cards.");
  const cardIds = new Set();
  cards.forEach((c, i) => {
    const where = `contents card ${i + 1} (\`${c.title || c.id}\`)`;
    if (!c.id) errors.push(`${where} has no id.`);
    else if (cardIds.has(c.id)) errors.push(`Two contents cards share the id \`${c.id}\`.`);
    cardIds.add(c.id);
    if (c.art && !ART.has(c.art)) errors.push(`${where} asks for the drawing \`${c.art}\`, which does not exist.`);
    (c.works || []).forEach((id) => { if (!ids.has(id)) errors.push(`${where} opens \`${id}\`, which is not in the works list.`); });
    if (c.url) { if (!isURL(c.url)) errors.push(`${where} has a web address that does not start with https://.`); else links.push([c.url, where]); }
  });
  /* the timeline: the front page items, its groups, and the All projects list */
  const tl = site.timeline || {};
  const items = Array.isArray(tl.items) ? tl.items : [];
  const YEAR = /^\d{4}(-(\d{2}|\d{4}))?$/;   // 2021, 2024-25 or 2014-2020
  if (site.front === "timeline" && !items.length) errors.push("The front page is set to the timeline, but it has no items. Add them in the layout editor, Timeline.");
  if (tl.order && !["listed", "newest", "oldest"].includes(tl.order)) warnings.push(`The timeline order is \`${tl.order}\`; use listed, newest or oldest.`);
  const itemIds = new Set();
  items.forEach((it, i) => {
    const where = `timeline item ${i + 1} (\`${it.title || it.work || it.id}\`)`;
    if (it.id) { if (itemIds.has(it.id)) warnings.push(`Two timeline items share the id \`${it.id}\`; their cover settings and group pages are shared.`); itemIds.add(it.id); }
    if (it.work && !ids.has(it.work)) errors.push(`${where} points at \`${it.work}\`, which is not in the works list. It is skipped.`);
    if (it.works !== undefined) {
      if (!Array.isArray(it.works)) errors.push(`${where} has \`works\` that is not a list.`);
      else {
        it.works.forEach((id) => { if (!ids.has(id)) errors.push(`${where} groups \`${id}\`, which is not in the works list.`); });
        if (it.works.length > 1 && !it.id) errors.push(`${where} groups several works but has no id, so its page (index.html?group=...) has no address.`);
        if (it.work && it.works.length) warnings.push(`${where} has both \`work\` and \`works\`; the single work wins.`);
      }
    }
    if (it.art && !ART.has(it.art)) errors.push(`${where} asks for the drawing \`${it.art}\`, which does not exist.`);
    if (it.year !== undefined && it.year !== "" && !YEAR.test(String(it.year))) errors.push(`${where} has the year \`${it.year}\`; use four digits such as 2021, or a range with a hyphen such as 2024-25.`);
    if (it.url) { if (!isURL(it.url) && !/\.html/.test(it.url)) errors.push(`${where} has a web address that does not start with https://.`); else if (isURL(it.url)) links.push([it.url, where]); }
    if (it.size && !["xs", "s", "m", "l", "xl"].includes(it.size)) warnings.push(`${where} has the size \`${it.size}\`; use xs, s, m, l or xl.`);
    if (it.logo && !exists(it.logo)) errors.push(`${where} asks for the logo \`${it.logo}\`, which is not in the repository.`);
    if (it.drop !== undefined && !["auto", "short", "medium", "long"].includes(it.drop) && !(Number(it.drop) >= 0 && Number(it.drop) <= 600)) warnings.push(`${where} has the line length \`${it.drop}\`; use auto, or a number of pixels from 0 to 600.`);
  });
  (works || []).forEach((e, i) => {
    if (e && e.year !== undefined && e.year !== "" && !YEAR.test(String(e.year))) warnings.push(`\`${e.title || e.project || e.id}\` (works item ${i + 1}) has the year \`${e.year}\`; the timeline sorts by four digit years or ranges such as 2024-25.`);
  });
  /* the circles, the logos and the accent colours */
  const HEX = /^#[0-9a-f]{6}$/i, circle = tl.circle || {};
  if (circle.style && !["fill", "outline"].includes(circle.style)) warnings.push(`The timeline circle style is \`${circle.style}\`; use fill or outline.`);
  if (circle.color && !HEX.test(circle.color)) errors.push(`The timeline circle colour \`${circle.color}\` is not a colour like #c4512f.`);
  if (circle.ink && !HEX.test(circle.ink)) errors.push(`The line colour of the timeline drawings \`${circle.ink}\` is not a colour like #c4512f.`);
  if (circle.content && !["logos", "drawings"].includes(circle.content)) warnings.push(`The timeline circles show \`${circle.content}\`; use logos or drawings.`);
  if (tl.spacing !== undefined && tl.spacing !== "auto" && !(Number(tl.spacing) >= 120 && Number(tl.spacing) <= 400)) warnings.push(`The timeline spacing is \`${tl.spacing}\`; use auto, or a number of pixels from 120 to 400.`);
  if (tl.line !== undefined) {
    const isObj = tl.line && typeof tl.line === "object" && !Array.isArray(tl.line), op = isObj ? tl.line.opacity : undefined;
    if (!isObj) warnings.push("`timeline.line` should look like { \"opacity\": 0.6 }.");
    else if (op !== undefined && !(typeof op === "number" && op >= 0 && op <= 1)) warnings.push(`The timeline line opacity is \`${op}\`; use a number from 0 (hidden) to 1 (solid).`);
  }
  if (site.accent !== undefined) {
    if (!site.accent || typeof site.accent !== "object" || Array.isArray(site.accent)) errors.push("`accent` in `content/site.json` should be one colour per theme, such as { \"trace\": \"#c4512f\" }.");
    else Object.entries(site.accent).forEach(([th, c]) => { if (!HEX.test(String(c))) errors.push(`The accent colour for \`${th}\` is \`${c}\`, not a colour like #c4512f.`); if (!exists(`themes/${th}.css`)) warnings.push(`There is an accent colour for \`${th}\`, which is not a theme.`); });
  }
  const logoMan = exists("content/logos.json") ? readJSON("content/logos.json") : null, logoFiles = (logoMan && logoMan.files) || {};
  Object.entries(logoFiles).forEach(([id, f]) => { if (!exists(f)) errors.push(`\`content/logos.json\` lists \`${f}\` for \`${id}\`, but the file is missing. The upkeep workflow rewrites the list after the next commit.`); });
  if (exists("logos")) {
    const listed = new Set(Object.values(logoFiles));
    fs.readdirSync(path.join(ROOT, "logos")).filter((n) => /\.(svg|png|webp|jpe?g)$/i.test(n) && !listed.has("logos/" + n)).forEach((n) => {
      const stem = n.replace(/\.[^.]+$/, "");
      if (logoFiles[stem]) notes.push(`\`logos/${n}\` is not used: \`${logoFiles[stem]}\` has the same name and wins (SVG first). Delete the one you do not want.`);
      else warnings.push(`\`logos/${n}\` is not in \`content/logos.json\` yet, so it does not show. The upkeep workflow adds it after the next commit (or run \`python3 tools/images.py logos\`).`);
    });
  }
  if (circle.content !== "drawings") {
    const without = items.filter((it) => !it.hidden && !it.logo && !logoFiles[it.id] && !(it.work && logoFiles[it.work])).map((it) => it.id || it.work);
    if (without.length) notes.push(`Timeline items without a logo show their animated drawing: ${without.join(", ")}.`);
  }
  const all = tl.all || {};
  if (all.hide !== undefined && !Array.isArray(all.hide)) errors.push("`timeline.all.hide` should be a list of work ids.");
  (Array.isArray(all.hide) ? all.hide : []).forEach((id) => { if (!ids.has(id)) notes.push(`All projects hides \`${id}\`, which is not in the works list (harmless).`); });
  /* a page of works with their own settings: All projects, and the page of each group */
  const pages = [[all, "All projects", "timeline.all"]];
  (tl.items || []).forEach((it) => {
    if (!it || it.page === undefined) return;
    const name = `The page of the group \`${it.id || it.title || "?"}\``;
    if (!it.page || typeof it.page !== "object" || Array.isArray(it.page)) { errors.push(`${name}: \`page\` should be an object.`); return; }
    if (!Array.isArray(it.works)) notes.push(`${name} has settings, but the item is not a group (harmless).`);
    if (it.page.order !== undefined && !["newest", "oldest"].includes(it.page.order)) warnings.push(`${name} has the order \`${it.page.order}\`; use newest or oldest.`);
    pages.push([it.page, name, "Its page"]);
  });
  for (const [pg, pageName, key] of pages) {
  if (pg.items !== undefined) {
    if (!pg.items || typeof pg.items !== "object" || Array.isArray(pg.items)) errors.push(`\`${key}.items\` should give work ids their settings, such as { "kybele": { "size": "s" } }.`);
    else Object.entries(pg.items).forEach(([id, o]) => {
      const where = `${pageName}, \`${id}\``;
      if (!ids.has(id)) notes.push(`${where} has settings but is not in the works list (harmless).`);
      if (!o || typeof o !== "object" || Array.isArray(o)) { errors.push(`${where}: its settings should be an object.`); return; }
      if (o.size && !["xs", "s", "m", "l", "xl"].includes(o.size)) warnings.push(`${where} has the size \`${o.size}\`; use xs, s, m, l or xl.`);
      if (o.drop !== undefined && !["auto", "short", "medium", "long"].includes(o.drop) && !(Number(o.drop) >= 0 && Number(o.drop) <= 600)) warnings.push(`${where} has the line length \`${o.drop}\`; use auto, or a number of pixels from 0 to 600.`);
      if (o.year !== undefined && o.year !== "" && !YEAR.test(String(o.year))) errors.push(`${where} has the year \`${o.year}\`; use four digits such as 2021, or a range with a hyphen such as 2024-25.`);
      if (o.art && !ART.has(o.art)) errors.push(`${where} asks for the drawing \`${o.art}\`, which does not exist.`);
      if (o.logo && !exists(o.logo)) errors.push(`${where} asks for the logo \`${o.logo}\`, which is not in the repository.`);
      if (o.url) { if (!isURL(o.url) && !/\.html/.test(o.url)) errors.push(`${where} has a web address that does not start with https://.`); else if (isURL(o.url)) links.push([o.url, where]); }
    });
  }
  if (pg.sequence !== undefined && !(Array.isArray(pg.sequence) && pg.sequence.every((x) => typeof x === "string"))) warnings.push(`\`${key}.sequence\` should be a list of work ids (the order within a year).`);
  }
  (tl.phases || []).forEach((ph, i) => {
    if (!/^\d{4}$/.test(String(ph.from))) errors.push(`Timeline phase ${i + 1} (\`${ph.label || ""}\`) needs a four digit \`from\` year.`);
  });
  const drafts = items.filter((it) => it.draft).length + (tl.phases || []).filter((p) => p.draft).length;
  if (drafts) (site.front === "timeline" ? warnings : notes).push(`${drafts} timeline year${drafts === 1 ? " is" : "s are"} marked to confirm (\`"draft": true\`). Check them in the layout editor, Timeline, and untick the mark.`);

  (site.nav || []).forEach((n, i) => {
    if (!n.label || !n.href) errors.push(`Top bar link ${i + 1} needs both a label and an address.`);
    else if (isURL(n.href)) links.push([n.href, `the top bar link \`${n.label}\``]);
  });
  const cv = site.covers || {};
  if (cv.books) Object.keys(cv.books).forEach((id) => { if (!ids.has(id)) warnings.push(`Cover settings exist for \`${id}\`, which is not in the works list (harmless; remove them in the cover tool if it is gone for good).`); });
  if (cv.contents && cv.contents.items) Object.keys(cv.contents.items).forEach((id) => { if (!cardIds.has(id)) notes.push(`Card cover settings exist for \`${id}\`, which is not a card any more (harmless).`); });
  if (cv.timeline && cv.timeline.items) {
    const tlIds = new Set(items.map((it) => it.id || it.work).concat([...ids.keys()]));
    Object.keys(cv.timeline.items).forEach((id) => { if (!tlIds.has(id)) notes.push(`Timeline cover settings exist for \`${id}\`, which is neither a timeline item nor a work any more (harmless).`); });
  }
}

/* ---------- projects ---------- */
const projDirs = fs.existsSync(path.join(ROOT, "projects")) ? fs.readdirSync(path.join(ROOT, "projects")).filter((d) => fs.statSync(path.join(ROOT, "projects", d)).isDirectory()) : [];
for (const slug of projDirs) {
  if (slug.startsWith("_")) continue;
  const file = `projects/${slug}/project.json`;
  if (!exists(file)) { warnings.push(`Folder \`projects/${slug}/\` has no project.json.`); continue; }
  const p = readJSON(file);
  if (!p) continue;
  if (!projects[slug]) notes.push(`\`projects/${slug}/\` is not in the works list (not on the site). Delete it if it is not needed.`);
  if (!p.title) errors.push(`\`${file}\` has no title.`);
  if (p.look !== undefined) {
    const l = p.look;
    if (!l || typeof l !== "object" || Array.isArray(l)) errors.push(`\`${p.title || slug}\`: \`look\` should be { "theme": "night" } or { "bg": "#2f7f86" }.`);
    else if (l.theme ? !exists(`themes/${l.theme}.css`) : !/^#[0-9a-f]{6}$/i.test(String(l.bg || ""))) errors.push(`\`${p.title || slug}\`: the page colours ask for ${l.theme ? "the theme `" + l.theme + "`, which does not exist" : "the background `" + l.bg + "`, which is not a colour like #2f7f86"}.`);
  }
  const need = (src, what) => { if (src && !isURL(src) && !exists(`projects/${slug}/${src}`)) errors.push(`\`${p.title || slug}\`: ${what} \`${src}\` is not in \`projects/${slug}/\`.`); };
  if (p.shelf) { need(p.shelf.cover, "the cover image"); if (p.shelf.art && !ART.has(p.shelf.art)) errors.push(`\`${p.title || slug}\` asks for the cover drawing \`${p.shelf.art}\`, which does not exist.`); }
  (p.blocks || []).forEach((b, i) => {
    if (!b || !BLOCKS.has(b.type)) { errors.push(`\`${p.title || slug}\`: block ${i + 1} has the unknown type \`${b && b.type}\` and is skipped.`); return; }
    if (b.hidden) return;
    if (b.type === "image") { if (!b.src) warnings.push(`\`${p.title || slug}\`: image block ${i + 1} has no file.`); need(b.src, "the image"); }
    if (b.type === "gallery") (b.items || []).forEach((x) => need(typeof x === "string" ? x : x && x.src, "the gallery image"));
    if (b.type === "video") { need(b.src, "the video"); need(b.poster, "the video poster"); }
    if (b.type === "embed" && isURL(b.url)) links.push([b.url, `\`${p.title || slug}\`, embedded page`]);
    if (b.type === "links") (b.items || []).forEach((l) => { if (isURL(l.url)) links.push([l.url, `\`${p.title || slug}\`, links block`]); });
  });
}

/* ---------- light copies of project images (tools/images.py copies) ---------- */
let copies = {};
try { copies = JSON.parse(fs.readFileSync(path.join(ROOT, "content/web-copies.json"), "utf8")).files || {}; } catch (e) { copies = {}; }
const noCopy = [];
for (const slug of projDirs) {
  if (slug.startsWith("_")) continue;
  const dir = path.join(ROOT, "projects", slug);
  for (const n of fs.readdirSync(dir)) {
    if (!/\.(webp|jpe?g|png)$/i.test(n) || n === "cover.webp") continue;
    const key = `projects/${slug}/${n}`, c = copies[key];
    if (!c || !exists(c.copy) || c.bytes !== fs.statSync(path.join(dir, n)).size) noCopy.push(key);
  }
}
if (noCopy.length) warnings.push(`${noCopy.length} project image${noCopy.length === 1 ? " has" : "s have"} no up to date light copy (${noCopy.slice(0, 6).map((x) => "`" + x + "`").join(", ")}${noCopy.length > 6 ? ", ..." : ""}). The page shows the full file meanwhile. The site upkeep workflow makes the copies after the next push, or run \`python3 tools/images.py copies\`.`);

/* ---------- files: sizes, dashes, versions ---------- */
const files = walk(ROOT);
const total = files.reduce((n, f) => n + f.size, 0);
const MB = (n) => (n / 1048576).toFixed(1) + " MB";
if (total > 900 * 1048576) errors.push(`The repository is ${MB(total)}. GitHub Pages stops at 1 GB; move originals out and keep web-size images only.`);
else if (total > 700 * 1048576) warnings.push(`The repository is ${MB(total)}, nearing the 1 GB GitHub Pages limit.`);
notes.push(`Repository size: ${MB(total)} of the 1 GB GitHub Pages limit.`);
files.filter((f) => /\.(webp|jpe?g|png|gif|avif)$/i.test(f.path) && !f.path.startsWith("_archive/") && !/\/w\//.test(f.path) && f.size > 1.5 * 1048576)
  .forEach((f) => warnings.push(`\`${f.path}\` is ${MB(f.size)}. Web images load faster under about 1 MB (export at 2400 to 3000 px).`));
files.filter((f) => f.size > 50 * 1048576).forEach((f) => errors.push(`\`${f.path}\` is ${MB(f.size)}; GitHub refuses files over 100 MB and warns above 50 MB.`));

const dashFiles = files.filter((f) => /\.(json|md|html|js|css|mjs)$/i.test(f.path)).filter((f) => /[\u2013\u2014]/.test(fs.readFileSync(path.join(ROOT, f.path), "utf8")));
if (dashFiles.length) warnings.push(`Long dashes (en or em) appear in ${dashFiles.map((f) => "`" + f.path + "`").join(", ")}. The writing rule is commas, semicolons, parentheses or periods.`);

const pages = files.filter((f) => /^[^/]+\.html$/.test(f.path));
const versions = new Map();
pages.forEach((f) => { const v = new Set([...fs.readFileSync(path.join(ROOT, f.path), "utf8").matchAll(/\?v=(\d+)/g)].map((m) => m[1])); versions.set(f.path, [...v]); });
const allV = new Set([...versions.values()].flat());
if (allV.size > 1) errors.push(`Pages load different script versions (${[...versions].map(([p, v]) => `${p}: ${v.join("/")}`).join("; ")}). Raise \`?v=\` to the same number everywhere, or some visitors get old files.`);

/* ---------- external links ---------- */
async function check(url) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
  const opts = { redirect: "follow", signal: ctl.signal, headers: { "user-agent": "works-site-health-check" } };
  try {
    let r = await fetch(url, { ...opts, method: "HEAD" });
    if (r.status === 405 || r.status === 403 || r.status === 400) r = await fetch(url, { ...opts, method: "GET" });
    return r.status;
  } catch (e) { return e.name === "AbortError" ? "timeout" : e.cause?.code || e.message; }
  finally { clearTimeout(t); }
}
async function checkLinks() {
  const unique = [...new Map(links.map(([u, w]) => [u, w]))];
  if (OFFLINE) { notes.push(`${unique.length} external links not checked (offline).`); return; }
  const results = await Promise.all(unique.map(async ([u, w]) => [u, w, await check(u)]));
  // some sites refuse automated checks; those are not counted as broken
  const blocked = new Set([401, 403, 429, 999]);
  let ok = 0;
  results.forEach(([u, w, s]) => {
    if (typeof s === "number" && s < 400) ok++;
    else if (typeof s === "number" && blocked.has(s)) notes.push(`${u} (${w}) refused the automated check (${s}); open it by hand if in doubt.`);
    else warnings.push(`Link may be broken: ${u} (${w}) answered ${s}.`);
  });
  notes.push(`${ok} of ${unique.length} external links answered normally.`);
}

await checkLinks();

/* ---------- report ---------- */
const status = errors.length ? "errors" : warnings.length ? "warnings" : "ok";
const list = (xs) => xs.map((x) => `- ${x}`).join("\n");
const report = [
  `## Site health: ${status === "ok" ? "all clear" : status === "warnings" ? "warnings" : "problems found"}`,
  "",
  errors.length ? `### Errors (${errors.length})\nThese break part of the site.\n\n${list(errors)}\n` : "",
  warnings.length ? `### Warnings (${warnings.length})\n\n${list(warnings)}\n` : "",
  notes.length ? `### Notes\n\n${list(notes)}\n` : "",
  `_Checked ${files.length} files on ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC._`
].filter(Boolean).join("\n");

console.log(report);
if (REPORT) fs.writeFileSync(REPORT, report + "\n");
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + "\n");
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `status=${status}\n`);
process.exit(errors.length ? 1 : 0);
