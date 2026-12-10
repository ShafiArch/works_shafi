/* The editor (editor.html): the page itself is the workspace.

   Click a thing on the page to select it; a small toolbar appears on it (move, duplicate,
   hide, delete). Double click a text to type in place (Enter keeps, Esc cancels). Drag to
   move. The right panel holds the selected thing's settings; the left rail opens Add, Look
   and Page. The top bar picks the page: the front page (the timeline) or a project page.

   Front page: index.html?front=timeline&preview=1 in a frame, with front.js's messages
   (works-front, works-front-pick). Dragging an item sideways reorders it, up or down sets
   the length of its line.
   Project page: project.html?p=<folder>&preview=1, with project.js's messages (works-layout,
   works-layout-pick). The header, the introduction and every block can be selected; blocks
   are dragged into a new place; Look sets the page's own colours.

   The frame is the same origin, so selection marks, the toolbar and typing in place are
   done in its document. Saving goes through Repo.save (Commit on GitHub, or the zip):
   content/site.json and each changed projects/<folder>/project.json. */
(function () {
  "use strict";
  var S = window.Site, Repo = window.Repo, TL = window.Timeline;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = S.esc || function (t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var DRAFT_KEY = "works-editor-draft-v1";
  // the parts of content/site.json the editor changes: the timeline, the list of works, the site's own texts
  var KEYS = ["timeline", "covers", "works", "carousel", "contents", "name", "tagline", "about", "footer", "nav", "styles"];
  var DEVICES = [["full", "Full", 0], ["laptop", "1440", 1440], ["tablet", "820", 820], ["phone", "390", 390]];
  var SIZES = ["xs", "s", "m", "l", "xl"], SIZE_PX = { xs: 44, s: 58, m: 82, l: 108, xl: 136 };
  var ICON = {
    add: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
    look: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.6-1-2 0-3 .8-.8 2-.5 3.500-.5A3.500 3.500 0 0 0 21 12a9 9 0 0 0-9-9z"/><circle cx="8" cy="11" r="1"/><circle cx="12" cy="7.500" r="1"/><circle cx="16" cy="10" r="1"/></svg>',
    page: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
    projects: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/><circle cx="19" cy="18" r="1.500"/></svg>',
    site: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>',
    tools: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.500"/><rect x="14" y="3" width="7" height="7" rx="1.500"/><rect x="3" y="14" width="7" height="7" rx="1.500"/><rect x="14" y="14" width="7" height="7" rx="1.500"/></svg>'
  };
  Object.keys(ICON).forEach(function (k) { ICON[k] = ICON[k].replace(/\.500/g, ".5"); });

  var st = { site: null, draft: null, works: [], byId: {}, sel: null, hist: {}, device: "full", fly: "", ready: false, editing: false,
    page: "front", proj: {}, files: {}, slugs: [], titles: {}, picking: false, saved: null, blobs: {}, blobUrls: {}, removed: {}, part: null };
  var frame = $("[data-page]"), fdoc = null, fwin = null, bar = null, sendT = null;

  /* ---------- load ---------- */
  Repo.read("content/site.json").then(function (t) { if (t == null) throw new Error("content/site.json not found"); return JSON.parse(t); }).then(function (site) {
    Repo.setName(site.repo); st.site = site; st.draft = clone(site);
    return S.loadSite(site);
  }).then(function (r) {
    st.works = r.works; r.works.forEach(function (w) { st.byId[w.id] = w; });
    var saved = null; try { saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch (e) {}
    st.saved = saved || {};
    if (saved) st.device = saved.device || "full";
    if (!saved || !saved.site) return "";
    if (saved.base && Repo.pretty(saved.base) === Repo.pretty(st.site)) { st.draft = saved.site; return ""; }
    // the site moved on since this draft: keep only what the draft itself changed
    return (saved.base ? Promise.resolve(saved.base) : Repo.findBase("content/site.json", saved.site)).then(function (b) {
      if (!b) { st.draft = saved.site; return ""; }
      st.draft = Repo.rebase(b, saved.site, st.site).value; return "Your unsaved changes are back, over the newest version";
    });
  }).then(function (note) {
    st.removed = st.saved.removed || {};
    listSlugs();
    // projects with unsaved changes from an earlier visit are read now, so Save knows about them
    var waiting = Object.keys(st.saved.proj || {}).filter(function (s) { return st.slugs.indexOf(s) > -1; });
    return Promise.all(waiting.map(function (s) { return loadProj(s).catch(function () {}); }).concat([Blobs.all().then(function (list) {
      list.forEach(function (x) { st.blobs[x.k] = x.blob; st.blobUrls[x.k] = URL.createObjectURL(x.blob); });
    }).catch(function () {})])).then(function () { listSlugs(); return note; });
  }).then(function (note) {
    start(); if (note) toast(note);
  }).catch(function (err) {
    $("[data-side]").innerHTML = '<p class="m-error">Could not load the site (' + esc(err.message) + ").</p>";
  });

  function isLocal(e) { return !!e && typeof e.project === "string" && !/^https?:/i.test(e.project); }
  function listSlugs() {
    st.slugs = (st.draft.works || []).filter(isLocal).map(function (e) { return e.project; });
    st.slugs.forEach(function (s) { st.titles[s] = (st.proj[s] && st.proj[s].draft.title) || (st.byId[s] || {}).title || st.titles[s] || s; });
  }
  /* images added in the editor wait in the browser (IndexedDB) until they are saved */
  var Blobs = (function () {
    function db() { return new Promise(function (ok, no) { var r = indexedDB.open("works-editor", 1); r.onupgradeneeded = function () { r.result.createObjectStore("blobs"); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; }); }
    function run(mode, fn) { return db().then(function (d) { return new Promise(function (ok, no) { var tx = d.transaction("blobs", mode), out = fn(tx.objectStore("blobs")); tx.oncomplete = function () { ok(out && out.result); }; tx.onerror = function () { no(tx.error); }; }); }); }
    return {
      put: function (k, blob) { return run("readwrite", function (s) { s.put(blob, k); }).catch(function () {}); },
      del: function (k) { return run("readwrite", function (s) { s.delete(k); }).catch(function () {}); },
      clear: function () { return run("readwrite", function (s) { s.clear(); }).catch(function () {}); },
      all: function () { return db().then(function (d) { return new Promise(function (ok) { var out = [], c = d.transaction("blobs").objectStore("blobs").openCursor(); c.onsuccess = function () { var cur = c.result; if (cur) { out.push({ k: cur.key, blob: cur.value }); cur.continue(); } else ok(out); }; c.onerror = function () { ok(out); }; }); }); }
    };
  })();
  function T() { st.draft.timeline = st.draft.timeline || {}; st.draft.timeline.items = st.draft.timeline.items || []; return st.draft.timeline; }
  function items() { return T().items; }
  function item() { return st.sel == null ? null : items()[st.sel] || null; }
  function front() { return st.page === "front"; }
  function P() { return st.proj[st.page].draft; }
  function doc() { return front() ? st.draft : P(); }
  function H() { return st.hist[st.page] || (st.hist[st.page] = { undo: [], redo: [] }); }
  function siteChanged() { return KEYS.some(function (k) { return JSON.stringify(st.site[k]) !== JSON.stringify(st.draft[k]); }); }
  function projChanged(s) { var p = st.proj[s]; return !!p && JSON.stringify(p.live) !== JSON.stringify(p.draft); }
  function changedSlugs() { return Object.keys(st.proj).filter(projChanged); }
  function blobPaths() { return Object.keys(st.blobs).filter(function (p) { return st.slugs.indexOf(p.split("/")[1]) > -1; }); }
  function changed() { return siteChanged() || changedSlugs().length > 0 || blobPaths().length > 0; }
  function pageChanged() { return front() ? siteChanged() : projChanged(st.page); }
  function keep() {
    var o = { device: st.device, page: st.page, proj: {}, removed: st.removed };
    if (siteChanged()) { o.site = st.draft; o.base = st.site; }
    // drafts of projects not opened in this visit stay as they were
    Object.keys(st.saved.proj || {}).forEach(function (s) { if (!st.proj[s]) o.proj[s] = st.saved.proj[s]; });
    changedSlugs().forEach(function (s) { o.proj[s] = { draft: st.proj[s].draft, base: st.proj[s].live }; });
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(o)); } catch (e) {}
  }

  /* every change goes through here: one undo step, the page redrawn, the panels in step.
     quiet: the panel that made the change keeps its fields (no redraw under the cursor). */
  var lastTag = "", lastAt = 0;
  function change(fn, tag, quiet) {
    var now = Date.now(), merge = tag && tag === lastTag && now - lastAt < 1200;   // one drag of a slider, one step
    var h = H();
    if (!merge) { h.undo.push(JSON.stringify(doc())); if (h.undo.length > 200) h.undo.shift(); h.redo = []; }
    lastTag = tag || ""; lastAt = now;
    fn(doc());
    after(quiet);
  }
  function after(quiet) { if (front()) listSlugs(); keep(); status(); send(); if (!quiet) { if (front()) drawPick(); drawSide(); drawFly(); } }
  function setDoc(v) { if (front()) st.draft = v; else st.proj[st.page].draft = v; }
  function undo() { var h = H(); if (!h.undo.length) return; h.redo.push(JSON.stringify(doc())); setDoc(JSON.parse(h.undo.pop())); lastTag = ""; fixSel(); after(); }
  function redo() { var h = H(); if (!h.redo.length) return; h.undo.push(JSON.stringify(doc())); setDoc(JSON.parse(h.redo.pop())); lastTag = ""; fixSel(); after(); }
  function fixSel() {
    if (st.sel == null) return;
    if (front() ? !items()[st.sel] : typeof st.sel === "number" && !(P().blocks || [])[st.sel]) st.sel = null;
  }
  function status() {
    var n = changedSlugs().length + (siteChanged() ? 1 : 0), h = H();
    $("[data-status]").textContent = n ? "Unsaved changes" + (n > 1 ? " on " + n + " pages" : "") : changed() ? "Unsaved images" : "Saved";
    $("[data-undo]").disabled = !h.undo.length; $("[data-redo]").disabled = !h.redo.length;
    $("[data-revert]").disabled = !pageChanged(); $("[data-save]").disabled = !changed();
  }
  function toast(msg, bad) { if (Repo.toast) return Repo.toast(msg, bad); }

  /* ---------- the frame ---------- */
  function start() {
    $("[data-rail]").innerHTML =
      '<button type="button" data-fly-open="projects" aria-label="Projects">' + ICON.projects + "</button>" +
      '<button type="button" data-fly-open="add" data-tip="Add to the timeline" aria-label="Add">' + ICON.add + "</button>" +
      '<button type="button" data-fly-open="look" data-tip="Look: circles and lines" aria-label="Look">' + ICON.look + "</button>" +
      '<button type="button" data-fly-open="page" data-tip="Page: heading, order, spacing" aria-label="Page">' + ICON.page + "</button>" +
      '<button type="button" data-fly-open="site" aria-label="Site">' + ICON.site + "</button>" +
      '<a class="e-rail-end" href="studio.html" data-tip="All tools (Studio)" aria-label="All tools">' + ICON.tools + "</a>";
    $$("[data-fly-open]").forEach(function (b) { b.onclick = function () { st.fly = st.fly === b.dataset.flyOpen ? "" : b.dataset.flyOpen; drawFly(); }; });
    $("[data-devices]").innerHTML = DEVICES.map(function (d) { return '<button type="button" data-device="' + d[0] + '" data-tip="' + (d[2] ? d[2] + " px wide" : "The whole window") + '">' + d[1] + "</button>"; }).join("");
    $$("[data-device]").forEach(function (b) { b.onclick = function () { st.device = b.dataset.device; keep(); fit(); }; });
    $("[data-undo]").onclick = undo; $("[data-redo]").onclick = redo; $("[data-save]").onclick = save;
    $("[data-revert]").onclick = function () {
      if (this.dataset.sure !== "1") { var b = this; b.dataset.sure = "1"; b.textContent = "Sure?"; setTimeout(function () { b.dataset.sure = ""; b.textContent = "Revert"; }, 3000); return; }
      this.dataset.sure = ""; this.textContent = "Revert";
      st.sel = null;
      if (front()) change(function (d) { KEYS.forEach(function (k) { if (st.site[k] === undefined) delete d[k]; else d[k] = clone(st.site[k]); }); });
      else if (!st.proj[st.page].live) toast("This project is new. Projects, Remove takes it away.");
      else { var live = st.proj[st.page].live; change(function (d) { Object.keys(d).forEach(function (k) { delete d[k]; }); Object.keys(live).forEach(function (k) { d[k] = clone(live[k]); }); }); }
    };
    var pick = $("[data-pick]");
    drawPick(); pick.onchange = function () { open(pick.value); };
    document.addEventListener("keydown", keys);
    window.addEventListener("message", function (e) {
      if (e.origin !== location.origin || !e.data) return;
      if (e.data.type === "works-front-ready" && front()) { st.ready = true; hook(); send(); }
      if (e.data.type === "works-front-pick" && e.data.view === "front" && front() && e.data.index !== st.sel) select(e.data.index);
      if (e.data.type === "works-layout-ready" && !front()) { st.ready = true; hook(); send(); }
      if (e.data.type === "works-layout-pick" && !front() && !st.picking) { var i = e.data.index; i = i === "header" || i === "intro" ? i : +i; if (i !== st.sel) select(i); }
    });
    var ask = new URLSearchParams(location.search).get("p"), first = st.slugs.indexOf(ask) > -1 ? ask : st.slugs.indexOf(st.saved.page) > -1 ? st.saved.page : "front";
    fit(); open(first);
  }
  /* the page to work on: the front page, or one project (its file is read on first use) */
  function open(page) {
    st.ready = false; st.sel = null; st.fly = ""; st.editing = false; st.picking = false; st.part = null; fdoc = null; bar = null;
    $("[data-pick]").value = page;
    if (page === "front") { st.page = page; show(); return; }
    loadProj(page).then(function () { st.page = page; show(); }).catch(function (err) { toast("Could not open that project (" + err.message + ").", true); $("[data-pick]").value = st.page; });
  }
  function drawPick() {
    var pick = $("[data-pick]");
    pick.innerHTML = '<option value="front">Front page</option><optgroup label="Project pages">' + st.slugs.map(function (s) { return '<option value="' + attr(s) + '">' + esc(st.titles[s]) + "</option>"; }).join("") + "</optgroup>";
    pick.value = st.page;
  }
  function loadProj(page) {
    if (st.proj[page]) return Promise.resolve();
    return Repo.read("projects/" + page + "/project.json").then(function (t) {
      var sv = (st.saved.proj || {})[page];
      if (t == null) {   // not on GitHub: a project made here and not saved yet
        if (!sv || !sv.draft) throw new Error("not found");
        st.proj[page] = { live: null, draft: sv.draft }; st.files[page] = Object.keys(st.blobs).filter(function (k) { return k.indexOf("projects/" + page + "/") === 0; }).map(function (k) { return k.split("/")[2]; });
        return;
      }
      var live = JSON.parse(t), draft = clone(live);
      // an unsaved draft from an earlier visit: only its own changes, over the version on GitHub now
      if (sv && sv.draft) draft = sv.base && Repo.pretty(sv.base) !== Repo.pretty(live) ? Repo.rebase(sv.base, sv.draft, live).value : sv.draft;
      st.proj[page] = { live: live, draft: draft };
      return Repo.list("projects/" + page + "/").then(function (paths) {
        st.files[page] = (paths || []).map(function (x) { return x.replace("projects/" + page + "/", ""); }).filter(function (n) { return n.indexOf("/") < 0 && /\.(webp|png|jpe?g|gif|avif|svg)$/i.test(n); });
        Object.keys(st.blobs).forEach(function (k) { var m = k.split("/"); if (m[1] === page && st.files[page].indexOf(m[2]) < 0) st.files[page].push(m[2]); });
        st.files[page].sort();
      }).catch(function () { st.files[page] = []; });
    });
  }
  function show() {
    history.replaceState(null, "", front() ? location.pathname : "?p=" + encodeURIComponent(st.page));
    $$("[data-fly-open]").forEach(function (b) { b.setAttribute("data-tip", TIPS[front() ? 0 : 1][b.dataset.flyOpen]); });
    frame.src = front() ? "index.html?front=timeline&preview=1" : "project.html?p=" + encodeURIComponent(st.page) + "&preview=1";
    keep(); status(); drawSide(); drawFly();
  }
  var TIPS = [{ projects: "Projects: open, add, hide, remove", site: "Site: name, footer, top bar", add: "Add to the timeline", look: "Look: circles and lines", page: "Page: heading, order, spacing" },
    { projects: "Projects: open, add, hide, remove", site: "Site: name, footer, top bar", add: "Add a block or images", look: "Look: the page's colours", page: "Page: title, introduction, facts" }];
  function fit() {
    var d = DEVICES.filter(function (x) { return x[0] === st.device; })[0] || DEVICES[0], f = $("[data-frame]");
    f.style.width = d[2] ? d[2] + "px" : "100%"; f.classList.toggle("is-device", !!d[2]);
    $$("[data-device]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.device === d[0])); });
  }
  function send() {
    if (!st.ready) return;
    clearTimeout(sendT);
    sendT = setTimeout(function () {
      var w = frame.contentWindow;
      if (front()) w.postMessage({ type: "works-front", site: st.draft, front: "timeline", select: st.sel, view: "front" }, location.origin);
      else { w.postMessage({ type: "works-layout", project: P() }, location.origin); w.postMessage({ type: "works-layout-select", index: st.sel == null ? "" : st.sel }, location.origin); }
    }, 20);
  }
  function select(k, quiet) {
    if (front()) st.sel = k == null || !items()[k] ? null : k;
    else st.sel = k === "header" || k === "intro" ? k : typeof k === "number" && (P().blocks || [])[k] ? k : null;
    if (st.ready) frame.contentWindow.postMessage(front() ? { type: "works-front-select", index: st.sel == null ? -1 : st.sel } : { type: "works-layout-select", index: st.sel == null ? "" : st.sel }, location.origin);
    placeBar(); if (!quiet) drawSide();
  }
  function hasSel() { return front() ? !!item() : typeof st.sel === "number"; }
  function keys(e) {
    var inField = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || "") || st.editing;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { if (inField) return; e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (inField) return;
    if (e.key === "Escape") {
      if (st.picking) { st.picking = false; if (fdoc) fdoc.body.classList.remove("ed-pick"); st.fly = "look"; drawFly(); }
      else if (st.fly) { st.fly = ""; drawFly(); } else select(null);
    }
    if (!hasSel()) return;
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); act("delete"); }
    if (e.key === (front() ? "ArrowLeft" : "ArrowUp")) { e.preventDefault(); act("left"); }
    if (e.key === (front() ? "ArrowRight" : "ArrowDown")) { e.preventDefault(); act("right"); }
  }

  /* things done to the selected item, from the toolbar, the panel or the keyboard */
  function listed() { var o = T().order; return o !== "newest" && o !== "oldest"; }
  function visibleNeighbour(k, dir) { var a = items(); for (var i = k + dir; i >= 0 && i < a.length; i += dir) if (!a[i].hidden) return i; return -1; }
  function act(what) {
    if (!front()) return actBlock(what);
    var k = st.sel, a = items(); if (k == null || !a[k]) return;
    if (what === "left" || what === "right") {
      var me = a[k];
      change(function () {
        byHand(); var at = a.indexOf(me), to = visibleNeighbour(at, what === "left" ? -1 : 1);
        if (to >= 0) { a.splice(at, 1); a.splice(to, 0, me); } st.sel = a.indexOf(me);
      }); send(); drawSide();
    }
    if (what === "duplicate") { change(function () { var c = clone(a[k]); if (c.id) c.id = uniqueId(c.id + "-copy"); a.splice(k + 1, 0, c); }); st.sel = k + 1; send(); drawSide(); }
    if (what === "hide") { st.sel = null; change(function () { a[k].hidden = true; }); toast("Hidden. Add, Hidden items brings it back."); }
    if (what === "delete") { st.sel = null; change(function () { a.splice(k, 1); }); toast("Removed from the timeline. Ctrl+Z brings it back."); }
  }
  /* When the order is by year, moving an item by hand first keeps the order now on the page
     and switches the timeline to "as listed". */
  function byHand() {
    if (listed()) return false;
    var a = items(), shown = $$(".tl-item", fdoc).map(function (el) { return a[+el.dataset.k]; }), rest = a.filter(function (it) { return shown.indexOf(it) < 0; });
    a.length = 0; shown.concat(rest).forEach(function (it) { a.push(it); });
    T().order = "listed"; toast("The order is now by hand (it was by year).");
    return true;
  }
  function uniqueId(id) { var n = id, i = 2, has = function (x) { return items().some(function (it) { return (it.id || it.work) === x; }); }; while (has(n)) n = id + "-" + i++; return n; }

  /* ---------- inside the page: toolbar, typing in place, dragging ---------- */
  var CSS = ".ed-bar{position:absolute;z-index:999;display:flex;gap:1px;padding:3px;border-radius:9px;background:#111;box-shadow:0 6px 22px -8px rgba(0,0,0,.55);font:500 12px/1 Archivo,Arial,sans-serif;transform:translate(-50%,-100%)}" +
    ".ed-bar button{position:relative;width:28px;height:26px;border:0;border-radius:6px;background:none;color:#fff;font:inherit;font-size:14px;cursor:pointer}.ed-bar button:hover{background:rgba(255,255,255,.18)}" +
    ".ed-bar button[data-tip]:hover::after{content:attr(data-tip);position:absolute;left:50%;top:calc(100% + 8px);transform:translateX(-50%);padding:4px 7px;border-radius:5px;background:#111;color:#fff;font-size:11px;white-space:nowrap;pointer-events:none}" +
    ".ed-bar i{width:1px;margin:4px 3px;background:rgba(255,255,255,.25)}" +
    ".is-front-preview .tl-item{cursor:grab;touch-action:none;-webkit-user-drag:none;user-select:none}.is-front-preview .tl-item [contenteditable]{user-select:text}.is-front-preview .tl-item.is-selected{outline-offset:6px}" +
    ".is-front-preview [data-ed]{cursor:text;border-radius:3px}.is-front-preview [data-ed]:hover{box-shadow:0 0 0 1px var(--accent)}" +
    ".is-front-preview [data-ed][contenteditable]{box-shadow:0 0 0 2px var(--accent);outline:0;background:var(--bg);-webkit-line-clamp:unset;overflow:visible;display:block;white-space:normal;min-width:2ch;position:relative;z-index:5}" +
    ".ed-drop{position:absolute;z-index:998;min-width:2px;min-height:2px;background:var(--accent);border-radius:2px;pointer-events:none}" +
    ".is-preview .p-cell[data-block]{cursor:grab;-webkit-user-drag:none;user-select:none}.is-preview .p-cell[data-block] img,.is-preview .p-cell[data-block] a{-webkit-user-drag:none}" +
    ".is-preview [data-ed]{cursor:text;border-radius:3px}.is-preview [data-ed]:hover{box-shadow:0 0 0 1px var(--accent)}" +
    ".is-preview [data-ed][contenteditable]{box-shadow:0 0 0 2px var(--accent);outline:0;user-select:text;min-width:2ch}" +
    "[data-ed-part]{outline:1.5px dotted var(--accent)!important;outline-offset:3px}.tl-stem[data-ed-part]{outline-offset:5px}" +
    ".is-front-preview .tl-stem{position:relative}.is-front-preview .tl-stem::after{content:'';position:absolute;left:-12px;top:0;width:22px;height:100%;cursor:pointer}" +
    ".is-front-preview .tl-stem:hover{filter:drop-shadow(0 0 3px var(--accent))}.is-front-preview .tl-bar,.is-front-preview .tl-year,.is-front-preview .tl-dot{cursor:pointer}" +
    ".is-preview [data-ed-long]{cursor:text}body.ed-pick,body.ed-pick *{cursor:crosshair!important}" +
    ".ed-dragging{opacity:.55}.ed-dragging *{pointer-events:none}" +
    "body.ed-busy,body.ed-busy *{cursor:grabbing!important;user-select:none}";
  function hook() {
    fwin = frame.contentWindow; fdoc = frame.contentDocument;
    siteStylesToFrame();
    if (fdoc.getElementById("ed-style")) return;
    var s = fdoc.createElement("style"); s.id = "ed-style"; s.textContent = CSS; fdoc.head.appendChild(s);
    bar = fdoc.createElement("div"); bar.className = "ed-bar"; bar.hidden = true;
    bar.innerHTML = [front() ? ["left", "&#8592;", "Move left"] : ["left", "&#8593;", "Move up"], front() ? ["right", "&#8594;", "Move right"] : ["right", "&#8595;", "Move down"], 0, ["duplicate", "&#10697;", "Duplicate"], ["hide", "&#9676;", "Hide"], ["delete", "&#215;", "Delete"]].map(function (b) {
      return b ? '<button type="button" data-act="' + b[0] + '" data-tip="' + b[2] + '" aria-label="' + b[2] + '">' + b[1] + "</button>" : "<i></i>";
    }).join("");
    fdoc.body.appendChild(bar);
    bar.addEventListener("click", function (e) { var b = e.target.closest("[data-act]"); if (b) { e.stopPropagation(); act(b.dataset.act); } });
    bar.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    // the page rebuilds its rows after every change and on resize: mark and place again
    new MutationObserver(function () { clearTimeout(hook.t); hook.t = setTimeout(sync, 30); }).observe(fdoc.body, { childList: true, subtree: true });
    fwin.addEventListener("resize", function () { setTimeout(sync, 80); });
    fdoc.addEventListener("dblclick", typeIn);
    fdoc.addEventListener("pointerdown", grab);
    fdoc.addEventListener("dragstart", function (e) { e.preventDefault(); });   // items are links: no browser link dragging
    fdoc.addEventListener("click", function (e) { if (st.picking) return pickColour(e); if (st.dragged) return;
      if (!e.target.closest(".ed-bar, [contenteditable]")) { setPart(partAt(e.target)); setTimeout(function () { fixPart(); drawSide(); sync(); }, 40); }
      if (!e.target.closest(".tl-item, [data-block], .ed-bar, [contenteditable]")) select(null); }, true);
    fwin.addEventListener("scroll", placeBar, { passive: true });
    fdoc.addEventListener("keydown", function (e) { if (!st.editing) keys(e); });
    sync();
  }
  /* marks what can be typed into, and puts the toolbar on the selected item */
  function sync() {
    if (!fdoc || st.editing) return;
    var short = front() ? ".tl-head h1, .tl-head-text > p, .tl-item .tl-title, .tl-item .tl-lines > span"
      : ".p-title, .p-sub, .p-meta dt, .p-meta dd, .blk-image figcaption, .blk-gallery figcaption, .blk-video figcaption, .blk-caption, .blk-text h2, .blk-links h2, .blk-quote p, .blk-quote cite";
    $$(short, fdoc).forEach(function (el) { el.setAttribute("data-ed", ""); });
    if (!front()) $$(".p-intro, .blk-text .prose", fdoc).forEach(function (el) { el.setAttribute("data-ed-long", ""); });
    if (!front()) $$(".p-blocks img", fdoc).forEach(function (img) {   // an image added here and not saved yet
      var m = (img.getAttribute("src") || "").match(/projects\/([^/]+)\/(?:w\/)?([^/?#]+)$/), u = m && st.blobUrls["projects/" + m[1] + "/" + m[2]];
      if (u && img.getAttribute("src") !== u) { img.removeAttribute("width"); img.removeAttribute("height"); img.setAttribute("src", u); }
    });
    $$("[data-ed-part]", fdoc).forEach(function (el) { el.removeAttribute("data-ed-part"); });
    if (st.part) try { $$(partScopeSel(), fdoc).forEach(function (el) { el.setAttribute("data-ed-part", ""); }); } catch (e) {}
    placeBar();
  }
  function selEl() {
    if (st.sel == null || !fdoc) return null;
    return front() ? fdoc.querySelector('.tl-item[data-k="' + st.sel + '"]') : fdoc.querySelector('[data-block="' + st.sel + '"]');
  }
  function placeBar() {
    if (!bar || !fdoc) return;
    var el = selEl(); bar.hidden = !el || st.editing || !hasSel(); if (bar.hidden) return;
    var half = 82, w = fdoc.documentElement.clientWidth, r, x, y;
    if (front()) { r = (el.querySelector(".tl-dot") || el).getBoundingClientRect(); x = r.left + r.width / 2; y = r.top - 10; }
    else { r = el.getBoundingClientRect(); x = r.left + r.width / 2; y = Math.max(r.top - 8, 40); if (r.bottom < 60) y = r.bottom; }   // stays in view on a tall block
    bar.style.left = Math.max(half + 6, Math.min(w - half - 6, x)) + fwin.scrollX + "px"; bar.style.top = Math.max(34, y + fwin.scrollY) + "px";
  }

  /* typing in place. On the timeline: the heading, the line under it, an item's title and
     lines. On a project page: the title, the line under it, the facts, captions, headings and
     quotes. A text that takes **bold** or [links](..) shows its source while it is typed in. */
  function fieldOf(el) {
    if (front()) {
      var it = el.closest(".tl-item"), k = it ? +it.dataset.k : null;
      return { sel: it ? k : undefined, set: function (d, now) {
        var t = d.timeline;
        if (el.matches(".tl-head h1")) t.title = now;
        else if (el.matches(".tl-head-text > p")) t.subtitle = now;
        else if (el.matches(".tl-title")) setTitle(t.items[k], now);
        else { var all = $$(".tl-lines > span", it).map(function (s) { return s === el ? now : s.textContent.trim(); }); t.items[k].lines = all.filter(Boolean); }
      } };
    }
    function put(o, key) { return { raw: o[key] || "", set: function (d, now) { if (now) o[key] = now; else delete o[key]; } }; }
    var p = P(), cell = el.closest(".p-cell[data-block]"), f;
    if (el.matches(".p-title")) { f = put(p, "title"); f.sel = "header"; f.must = true; return f; }
    if (el.matches(".p-sub")) { f = put(p, "subtitle"); f.sel = "header"; return f; }
    if (el.matches(".p-meta dt, .p-meta dd")) {
      var shown = (p.meta || []).filter(function (m) { return m && m[1]; }), m = shown[$$(".p-meta > div", fdoc).indexOf(el.parentNode)], at = el.tagName === "DT" ? 0 : 1;
      if (!m) return null;
      return { sel: "intro", raw: m[at] || "", must: true, set: function (d, now) { m[at] = now; } };
    }
    if (!cell) return null;
    var b = p.blocks[+cell.dataset.block];
    if (el.matches(".blk-gallery figcaption")) {
      var n = $$(".blk-gallery figure", cell).indexOf(el.closest("figure"));
      if (typeof b.items[n] === "string") b.items[n] = { src: b.items[n] };
      f = put(b.items[n], "caption");
    } else if (el.matches("figcaption, .blk-caption")) f = put(b, "caption");
    else if (el.matches("h2")) f = put(b, "heading");
    else if (el.matches(".blk-quote p")) { f = put(b, "text"); f.must = true; }
    else if (el.matches("cite")) f = put(b, "by");
    if (f) f.sel = +cell.dataset.block;
    return f || null;
  }
  function typeIn(e) {
    if (st.editing) return;
    var long = !front() && e.target.closest("[data-ed-long]");
    if (long && !e.target.closest("[data-ed]")) {   // a long text is typed in the panel, where its paragraphs and links stay whole
      var blk = long.closest("[data-block]"); select(blk.dataset.block === "intro" ? "intro" : +blk.dataset.block);
      var ta = $("[data-side] textarea"); if (ta) { ta.focus(); ta.select(); }
      return;
    }
    var el = e.target.closest("[data-ed]"); if (!el) return;
    var f = fieldOf(el); if (!f) return;
    e.preventDefault();
    var shownWas = el.innerHTML, was = f.raw != null ? f.raw : el.textContent;
    if (f.sel !== undefined) select(f.sel, true);
    st.editing = true; placeBar();
    if (f.raw != null) el.textContent = f.raw;
    el.setAttribute("contenteditable", "plaintext-only"); if (el.contentEditable !== "plaintext-only") el.setAttribute("contenteditable", "true");
    el.focus(); var rg = fdoc.createRange(); rg.selectNodeContents(el); var sl = fwin.getSelection(); sl.removeAllRanges(); sl.addRange(rg);
    function done(keepIt) {
      el.removeEventListener("blur", onBlur); el.removeEventListener("keydown", onKey);
      el.removeAttribute("contenteditable"); st.editing = false;
      var now = el.textContent.replace(/\s+/g, " ").trim();
      if (!keepIt || now === was.trim() || (f.must && !now)) { el.innerHTML = shownWas; sync(); drawSide(); return; }
      change(function (d) { f.set(d, now); });
    }
    function onBlur() { done(true); }
    function onKey(ev) { ev.stopPropagation(); if (ev.key === "Enter") { ev.preventDefault(); el.blur(); } if (ev.key === "Escape") { ev.preventDefault(); done(false); } }
    el.addEventListener("blur", onBlur); el.addEventListener("keydown", onKey);
  }
  function ownTitle(it) { var w = it.work ? st.byId[it.work] : null; return w ? w.title : ""; }
  function setTitle(it, v) { if (!v || v === ownTitle(it)) delete it.title; else it.title = v; }

  /* dragging an item: sideways reorders it, up and down changes the length of its line */
  function grab(e) {
    if (!front()) return grabBlock(e);
    var el = e.target.closest(".tl-item"); if (!el || st.editing || e.button || e.target.closest(".ed-bar")) return;
    var k = +el.dataset.k, x0 = e.clientX, y0 = e.clientY, mode = "", marker = null, target = null, drop0 = parseFloat(el.style.getPropertyValue("--drop")) || 0, dropNow = drop0;
    var size = parseFloat(el.style.getPropertyValue("--size")) || 82, kf = size / (SIZE_PX[items()[k].size] || 82);   // how much this screen scales the wide screen sizes
    function move(ev) {
      var dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!mode) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        mode = Math.abs(dx) > Math.abs(dy) ? "order" : "drop";
        select(k, true); bar.hidden = true; fdoc.body.classList.add("ed-busy");
        if (mode === "order") { el.classList.add("ed-dragging"); marker = fdoc.createElement("div"); marker.className = "ed-drop"; fdoc.body.appendChild(marker); }
      }
      if (mode === "drop") { dropNow = Math.max(0, Math.min(600 * kf, drop0 + dy)); el.style.setProperty("--drop", dropNow + "px"); return; }
      // the nearest gap between items, rows included
      var best = null;
      $$(".tl-item", fdoc).forEach(function (o) {
        var r = o.getBoundingClientRect(); if (ev.clientY < r.top - 60 || ev.clientY > r.bottom + 60) return;
        [[r.left, o, "before"], [r.right, o, "after"]].forEach(function (c) { var d = Math.abs(ev.clientX - c[0]); if (!best || d < best.d) best = { d: d, el: c[1], side: c[2], r: r }; });
      });
      target = best;
      if (best) { marker.style.width = "2px"; marker.style.left = (best.side === "before" ? best.r.left - 6 : best.r.right + 4) + fwin.scrollX + "px"; marker.style.top = best.r.top + fwin.scrollY + "px"; marker.style.height = Math.min(best.r.height, 260) + "px"; }
    }
    function stop() {
      fdoc.removeEventListener("pointermove", move); fdoc.removeEventListener("pointerup", up); fdoc.removeEventListener("pointercancel", up);
      fdoc.body.classList.remove("ed-busy"); el.classList.remove("ed-dragging"); if (marker) marker.remove();
    }
    function up() {
      stop();
      if (mode) {   // a drag is not a click: swallow the click that may follow it, and nothing later
        var once = function (c) { c.stopPropagation(); c.preventDefault(); };
        st.dragged = true; fdoc.addEventListener("click", once, true); setTimeout(function () { st.dragged = false; fdoc.removeEventListener("click", once, true); }, 60);
      }
      if (mode === "drop" && Math.round(dropNow) !== Math.round(drop0)) change(function (d) { d.timeline.items[k].drop = Math.round(dropNow / kf); });
      else if (mode === "order" && target) {
        var a = items(), moved = a[k], tk = +target.el.dataset.k, ref = a[tk];
        if (ref !== moved) change(function () { byHand(); a.splice(a.indexOf(moved), 1); var i = a.indexOf(ref); a.splice(target.side === "before" ? i : i + 1, 0, moved); st.sel = a.indexOf(moved); });
        else placeBar();
      } else placeBar();
      if (mode) drawSide();
    }
    fdoc.addEventListener("pointermove", move); fdoc.addEventListener("pointerup", up); fdoc.addEventListener("pointercancel", up);
  }

  /* ---------- project pages: blocks ---------- */
  function blocks() { var p = P(); p.blocks = p.blocks || []; return p.blocks; }
  function nextShown(k, dir) { var a = blocks(); for (var i = k + dir; i >= 0 && i < a.length; i += dir) if (a[i] && !a[i].hidden) return i; return -1; }
  function actBlock(what) {
    var k = st.sel, a = blocks(); if (typeof k !== "number" || !a[k]) return;
    if (what === "left" || what === "right") {
      // the blocks above the title come first in the list; a step past that edge crosses the title
      var up = what === "left", b = a[k], to = nextShown(k, up ? -1 : 1);
      if (up && !b.top && (to < 0 || a[to].top)) { setTop(k, true); toast("Now above the title."); return; }
      if (!up && b.top && (to < 0 || !a[to].top)) { setTop(k, false); return; }
      if (to < 0) return;
      change(function () { var m = a.splice(k, 1)[0]; a.splice(to, 0, m); st.sel = to; }); drawSide(); scrollToSel();
    }
    if (what === "duplicate") { change(function () { a.splice(k + 1, 0, clone(a[k])); st.sel = k + 1; }); drawSide(); }
    if (what === "hide") { st.sel = null; change(function () { a[k].hidden = true; }); toast("Hidden. Add, Hidden blocks brings it back."); }
    if (what === "delete") { st.sel = null; change(function () { a.splice(k, 1); }); toast("Block deleted. Ctrl+Z brings it back."); }
  }
  /* above the title or back in the page; blocks above the title are kept first in the list */
  function tops() { return blocks().filter(function (b) { return b && b.top; }).length; }
  function setTop(k, on) {
    change(function () {
      var a = blocks(), m = a.splice(k, 1)[0], n = a.filter(function (b) { return b && b.top; }).length;
      if (on) m.top = true; else delete m.top;
      a.splice(n, 0, m); st.sel = n;
    });
    drawSide(); scrollToSel();
  }
  function scrollToSel() { setTimeout(function () { if (st.ready) frame.contentWindow.postMessage({ type: "works-layout-select", index: st.sel, scroll: true }, location.origin); }, 120); }

  /* dragging a block to a new place: a line shows where it will land */
  function grabBlock(e) {
    var el = e.target.closest(".p-cell[data-block]"); if (!el || st.editing || st.picking || e.button || e.target.closest(".ed-bar")) return;
    var k = +el.dataset.block, x0 = e.clientX, y0 = e.clientY, on = false, marker = null, target = null, lastY = y0, timer = null;
    function find(x, y) {
      var best = null;
      $$(".p-cell[data-block]", fdoc).forEach(function (o) {
        var r = o.getBoundingClientRect(), dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0, dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0, d = dx + dy;
        if (!best || d < best.d) best = { d: d, el: o, r: r };
      });
      var head = fdoc.querySelector(".p-head"), hr = head && head.getBoundingClientRect();
      if (hr && y < hr.bottom && (!best || best.d > 0 || y > best.r.bottom)) {   // on the title: it lands above it
        var lead = $$(".p-lead .p-cell[data-block]", fdoc).pop();
        return lead ? { el: lead, r: lead.getBoundingClientRect(), side: "after", across: false, top: true } : { el: head, r: hr, side: "before", across: false, top: true, head: true };
      }
      if (!best) return null;
      var across = best.el.parentNode.children.length > 1, r = best.r;   // beside another block: land left or right of it
      best.side = across ? (x < r.left + r.width / 2 ? "before" : "after") : (y < r.top + r.height / 2 ? "before" : "after");
      best.across = across;
      return best;
    }
    function draw() {
      if (!target) return;
      var r = target.el.getBoundingClientRect(), sx = fwin.scrollX, sy = fwin.scrollY;
      if (target.across) { marker.style.width = "3px"; marker.style.height = r.height + "px"; marker.style.top = r.top + sy + "px"; marker.style.left = (target.side === "before" ? r.left - 8 : r.right + 5) + sx + "px"; }
      else { marker.style.height = "3px"; marker.style.width = r.width + "px"; marker.style.left = r.left + sx + "px"; marker.style.top = (target.side === "before" ? r.top - 10 : r.bottom + 7) + sy + "px"; }
    }
    function move(ev) {
      if (!on) {
        if (Math.abs(ev.clientX - x0) < 6 && Math.abs(ev.clientY - y0) < 6) return;
        on = true; select(k, true); bar.hidden = true; fdoc.body.classList.add("ed-busy"); el.classList.add("ed-dragging");
        marker = fdoc.createElement("div"); marker.className = "ed-drop"; fdoc.body.appendChild(marker);
        timer = setInterval(function () {   // near the top or bottom edge the page scrolls along
          var h = fwin.innerHeight, v = lastY < 70 ? -14 : lastY > h - 70 ? 14 : 0;
          if (v) { fwin.scrollBy(0, v); draw(); }
        }, 16);
      }
      lastY = ev.clientY; target = find(ev.clientX, ev.clientY); draw();
    }
    function up() {
      fdoc.removeEventListener("pointermove", move); fdoc.removeEventListener("pointerup", up); fdoc.removeEventListener("pointercancel", up);
      clearInterval(timer); fdoc.body.classList.remove("ed-busy"); el.classList.remove("ed-dragging"); if (marker) marker.remove();
      if (!on) return;
      var once = function (c) { c.stopPropagation(); c.preventDefault(); };
      st.dragged = true; fdoc.addEventListener("click", once, true); setTimeout(function () { st.dragged = false; fdoc.removeEventListener("click", once, true); }, 60);
      var a = blocks(), moved = a[k], ref = target && !target.head ? a[+target.el.dataset.block] : null;
      if (target && target.head) { if (!moved.top) setTop(k, true); else placeBar(); }
      else if (ref && ref !== moved) change(function () {
        if (ref.top) moved.top = true; else delete moved.top;      // it joins the part of the page it is dropped in
        a.splice(a.indexOf(moved), 1); var i = a.indexOf(ref); a.splice(target.side === "before" ? i : i + 1, 0, moved); st.sel = a.indexOf(moved);
      });
      else placeBar();
      drawSide();
    }
    fdoc.addEventListener("pointermove", move); fdoc.addEventListener("pointerup", up); fdoc.addEventListener("pointercancel", up);
  }

  /* Look, Pick from the page: the next click on an image takes the colour under the pointer */
  function pickColour(e) {
    e.preventDefault(); e.stopPropagation();
    var img = e.target.tagName === "IMG" ? e.target : (e.target.closest("figure") || fdoc.createElement("i")).querySelector("img");
    st.picking = false; fdoc.body.classList.remove("ed-pick"); st.fly = "look";
    if (!img || !img.naturalWidth) { toast("Click on an image of the page to take its colour."); drawFly(); return; }
    try {
      var r = img.getBoundingClientRect(), w = Math.min(1000, img.naturalWidth), h = Math.round(img.naturalHeight * w / img.naturalWidth);
      var cv = document.createElement("canvas"); cv.width = w; cv.height = h; var cx = cv.getContext("2d"); cx.drawImage(img, 0, 0, w, h);
      var x = Math.floor((e.clientX - r.left) / r.width * w), y = Math.floor((e.clientY - r.top) / r.height * h);
      var d = cx.getImageData(Math.max(0, x - 2), Math.max(0, y - 2), 5, 5).data, n = d.length / 4, sum = [0, 0, 0];
      for (var i = 0; i < d.length; i += 4) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; }
      var hex = "#" + sum.map(function (v) { return ("0" + Math.round(v / n).toString(16)).slice(-2); }).join("");
      change(function (p) { p.look = { bg: hex }; });
    } catch (err) { toast("That image could not be read.", true); drawFly(); }
  }

  /* ---------- project pages: the right panel ---------- */
  var L_DEF = { beside: false, align: "start", valign: "start", space: "normal", ratio: "original", focus: "center", text: "side", size: "normal", textAlign: "left" };
  var TYPE_NAME = { image: "Image", gallery: "Gallery", text: "Text", quote: "Quote", video: "Video", embed: "Embedded page", links: "Links", spacer: "Space" };
  function setL(b, k, v) {
    b.layout = b.layout || {};
    if (k !== "width" && L_DEF[k] === v) delete b.layout[k]; else b.layout[k] = v;
    if (k === "ratio" && v === "original") delete b.layout.focus;
    if (!Object.keys(b.layout).length) delete b.layout;
  }
  function chip(name, on, label, tip) { return '<button type="button" class="e-chip" data-c="' + name + '" aria-pressed="' + !!on + '"' + (tip ? ' data-tip="' + attr(tip) + '"' : "") + ">" + label + "</button>"; }
  function onChip(root, name, fn) { var b = $('[data-c="' + name + '"]', root); if (b) b.onclick = function () { var v = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(v)); fn(v); }; }
  function inp(name, val, ph) { return '<input class="e-in" data-f="' + name + '" value="' + attr(val || "") + '"' + (ph ? ' placeholder="' + attr(ph) + '"' : "") + ">"; }
  function area(name, val, rows) { return '<textarea class="e-area" data-f="' + name + '" rows="' + (rows || 6) + '">' + esc(val || "") + "</textarea>"; }
  function imgSelect(name, val) {
    var files = (st.files[st.page] || []).slice(); if (val && files.indexOf(val) < 0) files.unshift(val);
    return '<select class="e-in" data-f="' + name + '">' + files.map(function (n) { return '<option value="' + attr(n) + '"' + (n === val ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("") + "</select>";
  }
  /* key: a field of the block (or of the project); empty deletes it */
  function bindText(root, name, target, key, tag) { onText(root, name, function (v) { change(function () { var o = target(); if (v.trim()) o[key] = v; else delete o[key]; }, tag + name, true); }); }

  function headFields() {
    var p = P(), pl = p.layout || {}, meta = p.meta || [];
    return '<p class="e-sub">Header</p>' +
      row("Title", inp("title", p.title)) + row("Under it", inp("subtitle", p.subtitle)) +
      row("Category", inp("category", p.category)) + row("Year", inp("year", p.year)) +
      row("Position", seg("header", [["left", "Left"], ["center", "Centre"]], pl.header === "center" ? "center" : "left")) +
      '<p class="e-sub">Introduction</p>' +
      '<div class="e-row is-top">' + area("intro", p.intro, 8) + "</div>" +
      row("Size", seg("intro-size", [["xsmall", "XS"], ["small", "S"], ["normal", "M"], ["large", "L"], ["xlarge", "XL"]], pl.intro || "normal")) +
      row("Align", seg("introAlign", [["left", "Left"], ["center", "Centre"], ["right", "Right"], ["justify", "Just."]], pl.introAlign || "left")) +
      '<p class="e-sub">Facts</p>' +
      row("Place", seg("facts", [["side", "Beside"], ["below", "Below"]], pl.facts === "below" ? "below" : "side"), "Beside the introduction, or under it") +
      meta.map(function (m, i) { return '<div class="e-pair"><input class="e-in" data-meta="' + i + ':0" value="' + attr(m[0]) + '" placeholder="Label"><input class="e-in" data-meta="' + i + ':1" value="' + attr(m[1]) + '" placeholder="Text"><button type="button" class="e-x" data-meta-x="' + i + '" data-tip="Remove" aria-label="Remove">&#215;</button></div>'; }).join("") +
      '<div class="e-row"><button type="button" class="e-chip" data-meta-add>Add a fact</button></div>';
  }
  function wireHead(root, redraw) {
    function lay(k, v, def) { change(function (p) { p.layout = p.layout || {}; if (v === def) delete p.layout[k]; else p.layout[k] = v; if (!Object.keys(p.layout).length) delete p.layout; }, "lay" + k, true); }
    onText(root, "title", function (v) { if (v.trim()) change(function (p) { p.title = v; }, "htitle", true); });
    ["subtitle", "category", "year", "intro"].forEach(function (f) { bindText(root, f, P, f, "h"); });
    onSeg(root, "header", function (v) { lay("header", v, "left"); });
    onSeg(root, "intro-size", function (v) { lay("intro", v, "normal"); });
    onSeg(root, "introAlign", function (v) { lay("introAlign", v, "left"); });
    onSeg(root, "facts", function (v) { lay("facts", v, "side"); });
    $$("[data-meta]", root).forEach(function (el) { el.oninput = function () { var at = el.dataset.meta.split(":"); change(function (p) { p.meta[+at[0]][+at[1]] = el.value; }, "meta" + el.dataset.meta, true); }; });
    $$("[data-meta-x]", root).forEach(function (b) { b.onclick = function () { change(function (p) { p.meta.splice(+b.dataset.metaX, 1); }, "", true); redraw(); }; });
    $("[data-meta-add]", root).onclick = function () { change(function (p) { p.meta = p.meta || []; p.meta.push(["Label", "Text"]); }, "", true); redraw(); };
  }

  function sideProject(side) {
    var p = P(), k = st.sel;
    side.classList.toggle("is-empty", k == null);
    if (k == null) { side.innerHTML = '<p class="e-empty">Click a part of the page.<br>Double click a text to type.<br>Drag a block to move it.</p>'; return; }
    if (k === "header" || k === "intro") {
      side.innerHTML = '<h2 class="e-h">' + esc(p.title || st.page) + "<small>Page</small></h2>" + headFields(); wireHead(side, drawSide); return;
    }
    var b = blocks()[k], l = b.layout || {}, media = /^(image|gallery|video|embed)$/.test(b.type), pic = b.type === "image" || b.type === "gallery";
    var width = l.width || (media && b.width === "wide" ? "wide" : media && b.width === "text" ? "twothirds" : "full"), h = "";
    if (b.type === "image") h += row("Image", imgSelect("src", b.src)) + row("Caption", inp("caption", b.caption)) + row("Describes", inp("alt", b.alt), "For screen readers and search; not shown");
    if (b.type === "gallery") {
      h += (b.items || []).map(function (it, i) { return '<div class="e-row"><label>' + (i ? "" : "Images") + "</label>" + imgSelect("gi" + i, typeof it === "string" ? it : it.src) + '<button type="button" class="e-x" data-gx="' + i + '" data-tip="Take out" aria-label="Take out">&#215;</button></div>'; }).join("") +
        '<div class="e-row"><label></label><button type="button" class="e-chip" data-gadd>Add an image</button></div>' +
        row("In a row", seg("columns", [[1, "1"], [2, "2"], [3, "3"], [4, "4"]], b.columns || 2)) +
        row("", chip("joined", b.joined, "Joined, as a spread", "No gap between the images")) + row("Caption", inp("caption", b.caption));
    }
    if (b.type === "text") h += row("Heading", inp("heading", b.heading)) + '<div class="e-row is-top">' + area("body", b.body, 9) + "</div>" +
      row("Size", seg("l-size", [["xsmall", "XS"], ["small", "S"], ["normal", "M"], ["large", "L"], ["xlarge", "XL"]], l.size || "normal")) +
      row("Align", seg("l-textAlign", [["left", "Left"], ["center", "Centre"], ["right", "Right"], ["justify", "Just."]], l.textAlign || "left")) +
      row("Heading", seg("l-text", [["side", "Beside"], ["stacked", "Above"]], l.text || "side"), "The heading beside the text, or above it");
    if (b.type === "quote") h += '<div class="e-row is-top">' + area("text", b.text, 4) + "</div>" + row("By", inp("by", b.by));
    if (b.type === "video") h += row("File", inp("src", b.src, "film.mp4")) + row("YouTube", inp("youtube", b.youtube, "the video's id")) + row("Vimeo", inp("vimeo", b.vimeo, "the video's id")) + row("Caption", inp("caption", b.caption));
    if (b.type === "embed") h += row("Address", inp("url", b.url, "https://")) + row("Shape", inp("ratio", b.ratio, "16 / 10"), "Width / height") + row("Caption", inp("caption", b.caption));
    if (b.type === "links") h += row("Heading", inp("heading", b.heading)) +
      (b.items || []).map(function (it, i) { return '<div class="e-pair"><input class="e-in" data-link="' + i + ':label" value="' + attr(it.label) + '" placeholder="Label"><input class="e-in" data-link="' + i + ':url" value="' + attr(it.url) + '" placeholder="https://"><button type="button" class="e-x" data-link-x="' + i + '" aria-label="Remove">&#215;</button></div>'; }).join("") +
      '<div class="e-row"><button type="button" class="e-chip" data-link-add>Add a link</button></div>';
    side.innerHTML = '<h2 class="e-h">' + TYPE_NAME[b.type] + "<small>Block " + (k + 1) + "</small></h2>" + (h ? '<p class="e-sub">Content</p>' + h : "") +
      (b.type === "spacer" ? "" : '<p class="e-sub">Place</p>' +
        row("Width", seg("l-width", [["full", "Full"], ["wide", "Wide"], ["twothirds", "2/3"], ["half", "1/2"], ["third", "1/3"]], width), "Of the 12 columns: 12, 10, 8, 6, 4") +
        row("", chip("beside", l.beside, "Beside the block before", "Sits in the same row when both fit")) +
        row("", chip("top", b.top, "Above the title", "At the very top of the page, before the title")) +
        row("Position", seg("l-align", [["start", "Left"], ["center", "Centre"], ["end", "Right"]], l.align || "start")) +
        (l.beside ? row("In the row", seg("l-valign", [["start", "Top"], ["center", "Middle"], ["end", "Bottom"]], l.valign || "start")) : "")) +
      row("Space", seg("l-space", [["none", "None"], ["small", "S"], ["normal", "M"], ["large", "L"]], l.space || "normal"), "The space above it") +
      (pic ? '<p class="e-sub">Image</p>' + row("Shape", seg("l-ratio", [["original", "Own"], ["16/9", "16:9"], ["3/2", "3:2"], ["4/3", "4:3"], ["1/1", "1:1"], ["3/4", "3:4"]], l.ratio || "original"), "Other shapes crop the image") +
        (l.ratio && l.ratio !== "original" ? row("Keep", seg("l-focus", [["center", "Mid"], ["top", "Top"], ["bottom", "Bot."], ["left", "Left"], ["right", "Right"]], l.focus || "center"), "The part that stays in view") : "") +
        row("", chip("blend", b.blend, "Blend white into the page", "For drawings on white")) : "") +
      '<p class="e-sub">Block</p><div class="e-row"><button type="button" class="e-chip" data-do="duplicate">Duplicate</button><button type="button" class="e-chip" data-do="hide">Hide</button><button type="button" class="e-chip is-danger" data-do="delete">Delete</button></div>';
    var B = function () { return blocks()[k]; }, tag = "b" + k;
    ["caption", "alt", "heading", "body", "text", "by", "src", "youtube", "vimeo", "url", "ratio"].forEach(function (f) { if (b.type === "image" && f === "src") return; bindText(side, f, B, f, tag); });
    if (b.type === "image") $('[data-f="src"]', side).onchange = function () { var v = this.value; change(function () { B().src = v; }, "", true); };
    $$('[data-f^="gi"]', side).forEach(function (sl) { sl.onchange = function () { var i = +sl.dataset.f.slice(2), v = sl.value; change(function () { var it = B().items[i]; if (typeof it === "string") B().items[i] = v; else it.src = v; }, "", true); }; });
    $$("[data-gx]", side).forEach(function (x) { x.onclick = function () { change(function () { B().items.splice(+x.dataset.gx, 1); }, "", true); drawSide(); }; });
    var ga = $("[data-gadd]", side); if (ga) ga.onclick = function () { var f = st.files[st.page] || []; if (!f.length) return toast("This project has no images yet."); change(function () { B().items = B().items || []; B().items.push({ src: f[Math.min(B().items.length, f.length - 1)] }); }, "", true); drawSide(); };
    onSeg(side, "columns", function (v) { change(function () { B().columns = +v; }, "", true); });
    onChip(side, "joined", function (v) { change(function () { if (v) B().joined = true; else delete B().joined; }, "", true); });
    onChip(side, "blend", function (v) { change(function () { if (v) B().blend = true; else delete B().blend; }, "", true); });
    onChip(side, "top", function (v) { setTop(k, v); });
    onChip(side, "beside", function (v) { change(function () { setL(B(), "beside", v); }, "", true); drawSide(); });
    ["width", "align", "valign", "space", "ratio", "focus", "size", "textAlign", "text"].forEach(function (f) { onSeg(side, "l-" + f, function (v) { change(function () { setL(B(), f, v); }, "", true); if (f === "ratio") drawSide(); }); });
    $$("[data-link]", side).forEach(function (el) { el.oninput = function () { var at = el.dataset.link.split(":"); change(function () { B().items[+at[0]][at[1]] = el.value; }, tag + el.dataset.link, true); }; });
    $$("[data-link-x]", side).forEach(function (x) { x.onclick = function () { change(function () { B().items.splice(+x.dataset.linkX, 1); }, "", true); drawSide(); }; });
    var la = $("[data-link-add]", side); if (la) la.onclick = function () { change(function () { B().items = B().items || []; B().items.push({ label: "Label", url: "https://" }); }, "", true); drawSide(); };
    $$("[data-do]", side).forEach(function (x) { x.onclick = function () { act(x.dataset.do); }; });
  }

  /* ---------- project pages: the flyouts ---------- */
  function flyBlocks(fly) {
    var f = st.files[st.page] || [], hidden = blocks().map(function (b, i) { return [b, i]; }).filter(function (x) { return x[0] && x[0].hidden; });
    var NEW = {
      image: function () { return { type: "image", src: f[0] || "" }; },
      gallery: function () { return { type: "gallery", columns: 2, joined: true, items: [{ src: f[0] || "" }, { src: f[1] || f[0] || "" }] }; },
      text: function () { return { type: "text", heading: "Heading", body: "Write here." }; },
      quote: function () { return { type: "quote", text: "A sentence worth setting apart." }; },
      links: function () { return { type: "links", heading: "Links", items: [{ label: "Label", url: "https://" }] }; },
      video: function () { return { type: "video", youtube: "", caption: "Video" }; },
      embed: function () { return { type: "embed", url: "about:blank", ratio: "16 / 10" }; },
      spacer: function () { return { type: "spacer" }; }
    };
    fly.innerHTML = '<h2 class="e-h">Add a block<small>' + (typeof st.sel === "number" ? "after the selected one" : "at the end") + '</small></h2><div class="e-wrap">' +
      Object.keys(NEW).map(function (t) { return '<button type="button" class="e-chip" data-new="' + t + '"' + ((t === "image" || t === "gallery") && !f.length ? ' disabled data-tip="No images in this project yet"' : "") + ">" + TYPE_NAME[t] + "</button>"; }).join("") + "</div>" +
      (hidden.length ? '<p class="e-sub">Hidden blocks</p><div class="e-list">' + hidden.map(function (x) { return '<button type="button" data-show="' + x[1] + '">' + esc(TYPE_NAME[x[0].type] + " " + (x[1] + 1) + (x[0].heading || x[0].caption || x[0].src ? ": " + (x[0].heading || x[0].caption || x[0].src) : "")) + "<span>Show</span></button>"; }).join("") + "</div>" : "") +
      '<p class="e-sub">Images from your computer</p><div class="e-row"><button type="button" class="e-chip" data-upload data-tip="They become image blocks on this page">Upload images</button><input type="file" accept="image/*" multiple hidden data-upfile></div>';
    var uf = $("[data-upfile]", fly); $("[data-upload]", fly).onclick = function () { uf.click(); }; uf.onchange = function () { upload(uf.files); uf.value = ""; };
    $$("[data-new]", fly).forEach(function (b) { b.onclick = function () {
      var at = typeof st.sel === "number" ? Math.max(st.sel + 1, tops()) : blocks().length;
      change(function () { blocks().splice(at, 0, NEW[b.dataset.new]()); st.sel = at; }); drawSide(); drawFly(); scrollToSel();
    }; });
    $$("[data-show]", fly).forEach(function (b) { b.onclick = function () { var i = +b.dataset.show; change(function () { delete blocks()[i].hidden; st.sel = i; }); drawSide(); scrollToSel(); }; });
  }
  function flyColours(fly) {
    var lk = S.lookOf(P()), mode = !lk ? "site" : lk.theme ? lk.theme : lk.bg === "#ffffff" ? "white" : "own", bg = lk && lk.bg && mode === "own" ? lk.bg : "#3f8f95";
    fly.innerHTML = '<h2 class="e-h">Look<small>this page only</small></h2><p class="e-sub">Page colours</p><div class="e-wrap">' +
      [["site", "As the site", "Follows the visitor's theme"], ["trace", "Trace"], ["night", "Night"], ["clay", "Clay"], ["white", "Pure white"], ["own", "Own colour"]].map(function (o) { return '<button type="button" class="e-chip" data-look="' + o[0] + '" aria-pressed="' + (mode === o[0]) + '"' + (o[2] ? ' data-tip="' + o[2] + '"' : "") + ">" + o[1] + "</button>"; }).join("") + "</div>" +
      (mode === "own" ? row("Colour", '<input class="e-sw" type="color" data-f="bg" value="' + attr(bg) + '"><input class="e-in" data-f="hex" value="' + attr(bg) + '" maxlength="7" spellcheck="false">', "The text turns black or near white by itself") +
        row("", '<button type="button" class="e-chip" data-pickpage aria-pressed="' + st.picking + '" data-tip="Then click a colour in an image of the page">Pick from the page</button>') : "") + partsList();
    wirePartsList(fly);
    $$("[data-look]", fly).forEach(function (b) { b.onclick = function () {
      var m = b.dataset.look;
      change(function (p) { if (m === "site") delete p.look; else if (m === "white") p.look = { bg: "#ffffff" }; else if (m === "own") p.look = { bg: bg }; else p.look = { theme: m }; });
    }; });
    onText(fly, "bg", function (v) { $('[data-f="hex"]', fly).value = v; change(function (p) { p.look = { bg: v }; }, "lookbg", true); });
    onText(fly, "hex", function (v) { v = v.trim(); if (v && v.charAt(0) !== "#") v = "#" + v; if (S.isHex(v)) { $('[data-f="bg"]', fly).value = v.toLowerCase(); change(function (p) { p.look = { bg: v.toLowerCase() }; }, "lookbg", true); } });
    var pk = $("[data-pickpage]", fly); if (pk) pk.onclick = function () {   // the panel steps aside so the whole page can be clicked
      st.picking = true; if (fdoc) fdoc.body.classList.add("ed-pick"); st.fly = ""; drawFly(); toast("Click a colour in an image of the page. Esc cancels.");
    };
  }
  function flyHead(fly) { fly.innerHTML = '<h2 class="e-h">Page</h2>' + headFields(); wireHead(fly, drawFly); }

  /* ---------- the site as a whole: projects and settings (the same on every page) ---------- */
  /* a change to content/site.json made from any page; its undo is on the front page's stack */
  function changeSite(fn, quiet, tag) {
    var h = st.hist.front || (st.hist.front = { undo: [], redo: [] }), now = Date.now(), merge = tag && tag === lastTag && now - lastAt < 1200;
    if (!merge) { h.undo.push(JSON.stringify(st.draft)); h.redo = []; }
    lastTag = tag || ""; lastAt = now;
    fn(st.draft); listSlugs(); keep(); status();
    if (front()) { fixSel(); send(); drawSide(); }
    if (!quiet) { drawPick(); drawFly(); }
  }
  function idOf(e) { return e.project || e.id || S.slugify(e.title || ""); }
  function nameOf(e) { var id = idOf(e); return isLocal(e) ? st.titles[id] || id : e.title || (st.byId[id] || {}).title || id; }
  /* a work taken off the site leaves the timeline, the groups, All projects, the shelf and the cards too */
  function dropWork(d, id) {
    function without(a) { return Array.isArray(a) ? a.filter(function (x) { return x !== id; }) : a; }
    d.works = (d.works || []).filter(function (e) { return idOf(e) !== id; });
    if (d.carousel) d.carousel = without(d.carousel);
    var t = d.timeline;
    if (t) {
      t.items = (t.items || []).filter(function (it) { return it.work !== id; });
      t.items.forEach(function (it) {
        if (it.works) it.works = without(it.works);
        if (it.page) { if (it.page.items) delete it.page.items[id]; if (it.page.sequence) it.page.sequence = without(it.page.sequence); }
      });
      if (t.all) { if (t.all.hide) t.all.hide = without(t.all.hide); if (t.all.items) delete t.all.items[id]; if (t.all.sequence) t.all.sequence = without(t.all.sequence); }
    }
    if (d.contents && d.contents.cards) d.contents.cards.forEach(function (c) { if (c.works) c.works = without(c.works); });
  }
  function flyProjects(fly) {
    var works = st.draft.works || [];
    fly.innerHTML = '<h2 class="e-h">Projects<small>' + works.length + '</small></h2>' +
      '<div class="e-row"><button type="button" class="e-chip" data-newproj aria-pressed="false">New project</button></div><div data-newform hidden>' +
      row("Title", inp("np-title", "", "Project title")) + row("Folder", inp("np-slug", "", "made from the title"), "Its address: project.html?p=folder. Small letters, digits and hyphens.") +
      row("Category", inp("np-cat", "", "Competition")) + row("Year", inp("np-year", String(new Date().getFullYear()))) +
      '<div class="e-row"><label></label><button type="button" class="e-chip" data-create>Create and open</button></div></div>' +
      '<p class="e-sub">In the order of the work list</p><div class="e-works">' + works.map(function (e, i) {
        var id = idOf(e), local = isLocal(e), here = local && st.page === id;
        return '<div class="e-work' + (e.hidden ? " is-off" : "") + (here ? " is-here" : "") + '">' +
          (local ? '<button type="button" class="e-work-name" data-open="' + attr(id) + '" data-tip="Open its page">' + esc(nameOf(e)) + "</button>" : '<span class="e-work-name" data-tip="' + (e.type === "repository" ? "A repository" : /^https?:/i.test(e.project || "") ? "A project kept elsewhere" : "A website") + '">' + esc(nameOf(e)) + "</span>") +
          '<button type="button" class="e-x" data-up="' + i + '" data-tip="Earlier" aria-label="Earlier"' + (i ? "" : " disabled") + ">&#8593;</button>" +
          '<button type="button" class="e-x" data-down="' + i + '" data-tip="Later" aria-label="Later"' + (i < works.length - 1 ? "" : " disabled") + ">&#8595;</button>" +
          '<button type="button" class="e-x" data-eye="' + i + '" data-tip="' + (e.hidden ? "Show on the site" : "Hide from the site") + '" aria-label="Hide or show">' + (e.hidden ? "&#9675;" : "&#9679;") + "</button>" +
          '<button type="button" class="e-x" data-rm="' + i + '" data-tip="Remove" aria-label="Remove">&#215;</button></div>';
      }).join("") + "</div>" +
      '<p class="e-kind" style="margin-top:14px">Websites and repositories are added in the Site manager for now.</p>';
    var form = $("[data-newform]", fly), title = $('[data-f="np-title"]', fly), slug = $('[data-f="np-slug"]', fly), typed = false;
    $("[data-newproj]", fly).onclick = function () { form.hidden = !form.hidden; this.setAttribute("aria-pressed", String(!form.hidden)); if (!form.hidden) title.focus(); };
    title.oninput = function () { if (!typed) slug.value = S.slugify(title.value); };
    slug.oninput = function () { typed = true; };
    $("[data-create]", fly).onclick = function () {
      var t = title.value.trim(), s = S.slugify(slug.value || t);
      if (!t) return toast("Give the project a title.");
      if (!s || works.some(function (e) { return idOf(e) === s; }) || st.removed[s]) return toast("That folder name is taken or empty. Choose another.");
      var p = { title: t, subtitle: "", category: $('[data-f="np-cat"]', fly).value.trim(), year: $('[data-f="np-year"]', fly).value.trim(), intro: "", blocks: [] };
      Object.keys(p).forEach(function (k) { if (p[k] === "" && k !== "intro") delete p[k]; });
      st.proj[s] = { live: null, draft: p }; st.files[s] = []; st.titles[s] = t;
      changeSite(function (d) { d.works = d.works || []; d.works.push({ project: s }); }, true);
      drawPick(); open(s); toast("Created. Add text and images, then Save.");
    };
    $$("[data-open]", fly).forEach(function (b) { b.onclick = function () { if (b.dataset.open !== st.page) open(b.dataset.open); }; });
    function mv(i, to) { changeSite(function (d) { var m = d.works.splice(i, 1)[0]; d.works.splice(to, 0, m); }); }
    $$("[data-up]", fly).forEach(function (b) { b.onclick = function () { mv(+b.dataset.up, +b.dataset.up - 1); }; });
    $$("[data-down]", fly).forEach(function (b) { b.onclick = function () { mv(+b.dataset.down, +b.dataset.down + 1); }; });
    $$("[data-eye]", fly).forEach(function (b) { b.onclick = function () { changeSite(function (d) { var e = d.works[+b.dataset.eye]; if (e.hidden) delete e.hidden; else e.hidden = true; }); }; });
    $$("[data-rm]", fly).forEach(function (b) { b.onclick = function () {
      if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.innerHTML = "?"; b.setAttribute("data-tip", "Click again to remove it from the site"); setTimeout(function () { if (b.isConnected) { b.dataset.sure = ""; b.innerHTML = "&#215;"; } }, 3000); return; }
      var e = works[+b.dataset.rm], id = idOf(e), local = isLocal(e), wasNew = local && st.proj[id] && !st.proj[id].live;
      if (local && st.page === id) open("front");
      changeSite(function (d) { dropWork(d, id); });
      if (local) {
        if (!wasNew) st.removed[id] = true;   // its folder is deleted when you save
        delete st.proj[id]; Object.keys(st.blobs).forEach(function (k) { if (k.split("/")[1] === id) { Blobs.del(k); delete st.blobs[k]; delete st.blobUrls[k]; } });
        keep(); status();
      }
      toast("Removed from the site" + (local && !wasNew ? "; its folder goes when you save" : "") + ".");
    }; });
  }
  function flySite(fly) {
    var d = st.draft, nav = d.nav || [];
    fly.innerHTML = '<h2 class="e-h">Site</h2><p class="e-sub">Texts</p>' +
      row("Name", inp("s-name", d.name)) + row("Tagline", inp("s-tagline", d.tagline), "In the browser tab and for search engines") + row("Footer", inp("s-footer", d.footer)) +
      '<div class="e-row is-top"><label data-tip="The text at the foot of the pages; **bold** and [links](https://..) work">About</label>' + area("s-about", d.about, 5) + "</div>" +
      '<p class="e-sub">Top bar</p>' +
      nav.map(function (n, i) { return '<div class="e-pair"><input class="e-in" data-nav="' + i + ':label" value="' + attr(n.label) + '" placeholder="Label"><input class="e-in" data-nav="' + i + ':href" value="' + attr(n.href) + '" placeholder="https://"><button type="button" class="e-x" data-nav-x="' + i + '" aria-label="Remove">&#215;</button></div>'; }).join("") +
      '<div class="e-row"><button type="button" class="e-chip" data-nav-add>Add a link</button></div>';
    function chrome() { try { if (fwin && fwin.Site) fwin.Site.renderChrome(st.draft); } catch (e) {} }
    ["name", "tagline", "footer", "about"].forEach(function (k) { onText(fly, "s-" + k, function (v) { changeSite(function (x) { if (v.trim() || k === "name") x[k] = v; else delete x[k]; }, true, "site" + k); chrome(); }); });
    $$("[data-nav]", fly).forEach(function (el) { el.oninput = function () { var at = el.dataset.nav.split(":"); changeSite(function (x) { x.nav[+at[0]][at[1]] = el.value; }, true, "nav" + el.dataset.nav); chrome(); }; });
    $$("[data-nav-x]", fly).forEach(function (b) { b.onclick = function () { changeSite(function (x) { x.nav.splice(+b.dataset.navX, 1); }); chrome(); }; });
    $("[data-nav-add]", fly).onclick = function () { changeSite(function (x) { x.nav = x.nav || []; x.nav.push({ label: "Label", href: "https://" }); }); chrome(); };
  }

  /* images from the computer: made into WebP in the browser (as the Site manager does), kept
     until saved, and put on the page as image blocks */
  function toWebp(file) {
    if (/\.(gif|svg|webp)$/i.test(file.name)) return Promise.resolve(file);
    return createImageBitmap(file).then(function (bm) {
      var k = Math.min(1, 4000 / Math.max(bm.width, bm.height)), cv = document.createElement("canvas");
      cv.width = Math.round(bm.width * k); cv.height = Math.round(bm.height * k); cv.getContext("2d").drawImage(bm, 0, 0, cv.width, cv.height);
      return new Promise(function (ok, no) { cv.toBlob(function (b) { if (b) ok(b); else no(new Error("could not convert")); }, "image/webp", 0.9); });
    });
  }
  function upload(list) {
    var slug = st.page, files = st.files[slug] = st.files[slug] || [], names = [], jobs = [];
    [].forEach.call(list, function (file) {
      if (!/^image\//.test(file.type)) return;
      var keepExt = /\.(gif|svg|webp)$/i.test(file.name), base = S.slugify(file.name.replace(/\.[^.]+$/, "")) || "image", ext = keepExt ? file.name.match(/\.[^.]+$/)[0].toLowerCase() : ".webp", name = base + ext, n = 2;
      while (files.indexOf(name) > -1 || names.indexOf(name) > -1) name = base + "-" + n++ + ext;
      names.push(name);
      jobs.push(toWebp(file).then(function (blob) { var path = "projects/" + slug + "/" + name; st.blobs[path] = blob; st.blobUrls[path] = URL.createObjectURL(blob); return Blobs.put(path, blob).then(function () { return name; }); }).catch(function () { return null; }));
    });
    if (!jobs.length) return;
    toast("Preparing " + jobs.length + (jobs.length > 1 ? " images" : " image") + "...");
    Promise.all(jobs).then(function (done) {
      done = done.filter(Boolean); if (slug !== st.page || !done.length) return;
      done.forEach(function (n) { files.push(n); }); files.sort();
      var at = typeof st.sel === "number" ? Math.max(st.sel + 1, tops()) : blocks().length;
      change(function () { done.forEach(function (n, i) { blocks().splice(at + i, 0, { type: "image", src: n }); }); st.sel = at; });
      scrollToSel(); toast(done.length + (done.length > 1 ? " images" : " image") + " added. Images are saved with the zip.");
    });
  }

  /* ---------- styling any single part of the page ----------
     A click on a part (a title, the year labels, a caption...) also selects that part; parts
     that are hard to click (the hanging lines, the bar) are listed under Look. Its settings sit
     on top of the right panel. Where they are kept depends on "Applies to" (core.js, PARTS):
       front page   everywhere: site.json styles            this item: the item's style
       project      all pages: site.json styles   this page: project.json styles   this block: the block's style */
  var PARTS = S.PARTS, ITEM_PARTS = ["tl-stem", "tl-dot", "tl-num", "tl-title", "tl-lines"], BLOCK_PARTS = ["p-caption", "p-h2", "p-body", "p-quote", "p-cite"];
  function pageParts() { return Object.keys(PARTS).filter(function (k) { return front() ? /^(tl|top)-/.test(k) : /^(p|top)-/.test(k); }); }
  function partAt(target) {
    var keys = pageParts();
    for (var i = 0; i < keys.length; i++) if (target.closest(PARTS[keys[i]][0])) return keys[i];
    return "";
  }
  function setPart(key, scope) {
    if (!key) { st.part = null; return; }
    var def = front() ? "all" : /^top-/.test(key) ? "all" : "page";
    st.part = { key: key, scope: scope || (st.part && st.part.key === key ? st.part.scope : def) };
    fixPart();
  }
  function fixPart() {
    var p = st.part; if (!p) return;
    if (p.scope === "one" && !(front() && item() && ITEM_PARTS.indexOf(p.key) > -1)) p.scope = front() ? "all" : "page";
    if (p.scope === "block" && !(typeof st.sel === "number" && BLOCK_PARTS.indexOf(p.key) > -1)) p.scope = "page";
    if (front() && p.scope !== "one") p.scope = "all";
    if (/^top-/.test(p.key)) p.scope = "all";
  }
  /* the map that holds this part's settings; make: create it on the way */
  function partHome(d, make) {
    var p = st.part, o, name = "styles";
    if (p.scope === "all") o = st.draft;
    else if (p.scope === "one") { o = items()[st.sel]; name = "style"; }
    else if (p.scope === "block") { o = blocks()[st.sel]; name = "style"; }
    else o = P();
    if (!o[name] && make) o[name] = {};
    return { o: o, name: name, map: o[name] || {} };
  }
  function partVal() { return partHome().map[st.part.key] || {}; }
  function writePart(prop, v, tag) {
    var site = st.part.scope === "all";
    function fn() {
      var h = partHome(null, true), key = st.part.key, cur = h.map[key] = h.map[key] || {};
      if (v == null || v === "") delete cur[prop]; else cur[prop] = v;
      if (!Object.keys(cur).length) delete h.map[key];
      if (!Object.keys(h.map).length) delete h.o[h.name];
    }
    if (site && !front()) { changeSite(fn, true, "part" + tag); siteStylesToFrame(); send(); }
    else change(fn, "part" + tag, true);
  }
  function siteStylesToFrame() { try { if (fwin) fwin.__siteStyles = st.draft.styles || {}; } catch (e) {} }
  function partScopeSel() {
    var p = st.part; if (!p) return "";
    var pre = p.scope === "one" ? '.tl-item[data-k="' + st.sel + '"] ' : p.scope === "block" ? '[data-block="' + st.sel + '"] ' : "";
    return PARTS[p.key][0].split(",").map(function (s) { return pre + s.trim(); }).join(",");
  }
  function partHTML() {
    var p = st.part; if (!p) return "";
    fixPart();
    var P0 = PARTS[p.key], kind = P0[1], v = partVal(), scopes = [];
    if (front()) { if (item() && ITEM_PARTS.indexOf(p.key) > -1) scopes = [["all", "All items"], ["one", "This item"]]; }
    else if (!/^top-/.test(p.key)) {
      if (typeof st.sel === "number" && BLOCK_PARTS.indexOf(p.key) > -1) scopes.push(["block", "This block"]);
      scopes.push(["page", "This page"], ["all", "All pages"]);
    }
    function colour(prop, label, tip) { var own = S.isHex(v[prop]); return row(label, '<button type="button" class="e-chip" data-pc-auto="' + prop + '" aria-pressed="' + !own + '">Auto</button><input class="e-sw" type="color" data-pc="' + prop + '" value="' + attr(own ? v[prop] : "#000000") + '">', tip || "Auto: the design's colour, right in every theme. An own colour is the same in every theme."); }
    var h = '<div class="e-part"><h2 class="e-h">' + esc(P0[2]) + '<small>Style</small></h2>' +
      (scopes.length > 1 ? row("Applies to", seg("part-scope", scopes, p.scope)) : "");
    if (kind === "text" || kind === "year") h += row("Size", range("part-size", 40, 250, 5, v.size || 100), "Percent of the designed size; it still follows the screen") + colour("color", "Colour") +
      row("Weight", seg("part-weight", [["", "Auto"], [300, "Light"], [400, "Reg."], [600, "Semi"], [800, "Bold"]], v.weight || ""));
    if (kind === "year") h += colour("line", "Underline");
    if (kind === "stem") h += colour("color", "Colour") + row("Thickness", range("part-width", 0.5, 6, 0.5, v.width || 1.5)) +
      row("Line", seg("part-style", [["", "Auto"], ["dashed", "Dashed"], ["solid", "Solid"], ["dotted", "Dotted"]], v.style || "")) +
      row("Opacity", range("part-opacity", 0, 100, 5, v.opacity != null ? Math.round(v.opacity * 100) : 100));
    if (kind === "bar") h += colour("color", "Colour") + row("Height", range("part-size", 1, 30, 1, v.size || 7), "In px");
    if (kind === "dot") h += colour("color", "Circle") + colour("ink", "Drawing");
    return h + '<div class="e-row"><button type="button" class="e-chip" data-part-reset' + (Object.keys(v).length ? "" : " disabled") + ' data-tip="Take these settings away">Back to the design</button><button type="button" class="e-chip" data-part-close>Done</button></div></div>';
  }
  function wirePart(side) {
    if (!st.part || !$(".e-part", side)) return;
    var key = st.part.key;
    onSeg(side, "part-scope", function (s) { st.part.scope = s; drawSide(); sync(); });
    onRange(side, "part-size", function (n) { writePart("size", PARTS[key][1] !== "bar" && n === 100 ? null : n, "size"); });
    onRange(side, "part-width", function (n) { writePart("width", n, "width"); });
    onRange(side, "part-opacity", function (n) { writePart("opacity", n >= 100 ? null : n / 100, "op"); });
    onSeg(side, "part-weight", function (w) { writePart("weight", w ? +w : null, "weight"); });
    onSeg(side, "part-style", function (s) { writePart("style", s || null, "style"); });
    $$("[data-pc]", side).forEach(function (el) { el.oninput = function () { $('[data-pc-auto="' + el.dataset.pc + '"]', side).setAttribute("aria-pressed", "false"); writePart(el.dataset.pc, el.value, el.dataset.pc); }; });
    $$("[data-pc-auto]", side).forEach(function (b) { b.onclick = function () { writePart(b.dataset.pcAuto, null, ""); drawSide(); }; });
    $("[data-part-reset]", side).onclick = function () { ["size", "color", "weight", "line", "width", "style", "opacity", "ink"].forEach(function (pr, i) { writePart(pr, null, "reset"); }); drawSide(); };
    $("[data-part-close]", side).onclick = function () { st.part = null; drawSide(); sync(); };
  }
  /* Look: every part of this page, for the ones that are hard to click */
  function partsList() {
    var keys = pageParts(), has = function (k) { var m = (st.draft.styles || {})[k] || (!front() && (P().styles || {})[k]); return m ? " is-set" : ""; };
    return '<p class="e-sub">Style a part</p><div class="e-wrap">' + keys.map(function (k) { return '<button type="button" class="e-chip' + has(k) + '" data-part="' + k + '" aria-pressed="' + !!(st.part && st.part.key === k) + '">' + esc(PARTS[k][2]) + "</button>"; }).join("") + "</div>";
  }
  function wirePartsList(fly) { $$("[data-part]", fly).forEach(function (b) { b.onclick = function () { setPart(b.dataset.part); drawSide(); drawFly(); sync(); }; }); }

  /* ---------- small builders for the panels ---------- */
  function attr(t) { return esc(t).replace(/'/g, "&#39;"); }
  function row(label, html, tip) { return '<div class="e-row"><label' + (tip ? ' data-tip="' + attr(tip) + '"' : "") + ">" + label + "</label>" + html + "</div>"; }
  function seg(name, opts, val) { return '<div class="e-seg" data-seg="' + name + '">' + opts.map(function (o) { return '<button type="button" data-v="' + attr(o[0]) + '" aria-pressed="' + (String(o[0]) === String(val)) + '"' + (o[2] ? ' data-tip="' + attr(o[2]) + '"' : "") + ">" + o[1] + "</button>"; }).join("") + "</div>"; }
  function range(name, min, max, step, val) { return '<input class="e-range" type="range" data-r="' + name + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"><input class="e-num" type="number" data-n="' + name + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '">'; }
  /* wire(root, name, fn): a text field, a segment group or a slider with its number box */
  function onText(root, name, fn) { var el = $('[data-f="' + name + '"]', root); if (el) el.oninput = function () { fn(el.value); }; }
  function onSeg(root, name, fn) { $$('[data-seg="' + name + '"] button', root).forEach(function (b) { b.onclick = function () { $$('[data-seg="' + name + '"] button', root).forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); fn(b.dataset.v); }; }); }
  function onRange(root, name, fn) {
    var r = $('[data-r="' + name + '"]', root), n = $('[data-n="' + name + '"]', root); if (!r) return;
    r.oninput = function () { n.value = r.value; fn(parseFloat(r.value)); };
    n.onchange = function () { var v = Math.max(+r.min, Math.min(+r.max, parseFloat(n.value))); if (isNaN(v)) return; r.value = v; n.value = v; fn(v); };
  }

  /* ---------- right panel: the selected item ---------- */
  function drawSide() {
    var side = $("[data-side]"); if (!st.site) return;
    drawMain(side);
    if (st.part) {
      if (side.classList.contains("is-empty")) { side.classList.remove("is-empty"); side.innerHTML = ""; }
      side.insertAdjacentHTML("afterbegin", partHTML()); wirePart(side);
    }
  }
  function drawMain(side) {
    if (!front()) return sideProject(side);
    var it = item();
    side.classList.toggle("is-empty", !it);
    if (!it) { side.innerHTML = '<p class="e-empty">Click an item on the page.<br>Double click a text to type.<br>Drag to move it.</p>'; return; }
    var w = it.work ? st.byId[it.work] : null, group = Array.isArray(it.works) && it.works.length > 1;
    var kind = w ? "Project" : group ? "Group of " + it.works.length : it.url ? "Link" : "Milestone";
    var lines = Array.isArray(it.lines) ? it.lines : it.lines ? [it.lines] : [], auto = it.drop === undefined || it.drop === "" || it.drop === "auto" || isNaN(parseFloat(it.drop));
    var arts = window.Covers.list().map(function (a) { return [a, (window.Covers.LABELS && window.Covers.LABELS[a]) || a]; }).sort(function (a, b) { return a[1].localeCompare(b[1]); });
    side.innerHTML = '<h2 class="e-h">' + esc(it.title || ownTitle(it) || "Item") + "<small>" + kind + "</small></h2>" +
      '<p class="e-sub">Text</p>' +
      row("Title", '<input class="e-in" data-f="title" value="' + attr(it.title || "") + '" placeholder="' + attr(ownTitle(it)) + '">', w ? "Empty: the project's own title" : "") +
      row("Year", '<input class="e-in" data-f="year" value="' + attr(it.year || "") + '" placeholder="' + attr(w ? w.year || "" : "2026 or 2024-25") + '">', "One year, or a range such as 2024-25") +
      [0, 1, 2].map(function (i) { return row(i ? "" : "Lines", '<input class="e-in" data-f="line' + i + '" value="' + attr(lines[i] || "") + '">', i ? "" : "Up to three; all empty: the project's category and description"); }).join("") +
      (!w && !group ? row("Link", '<input class="e-in" data-f="url" value="' + attr(it.url || "") + '" placeholder="https://">') : "") +
      '<p class="e-sub">Circle</p>' +
      row("Size", seg("size", SIZES.map(function (s) { return [s, s.toUpperCase()]; }), SIZE_PX[it.size] ? it.size : "m")) +
      row("Line", range("drop", 0, 600, 2, auto ? 0 : Math.round(parseFloat(it.drop))), "How far it hangs below the bar, px on a wide screen. Or drag the item up and down.") +
      row("", '<button type="button" class="e-chip" data-auto aria-pressed="' + auto + '" data-tip="Staggered by its place">Auto length</button>') +
      row("Drawing", '<select class="e-in" data-f="art"><option value="">' + (w ? "The project's own" : "None chosen") + "</option>" + arts.map(function (a) { return '<option value="' + attr(a[0]) + '"' + (it.art === a[0] ? " selected" : "") + ">" + esc(a[1]) + "</option>"; }).join("") + "</select>") +
      '<p class="e-sub">Style of its parts</p><div class="e-wrap">' + [["tl-stem", "Line"], ["tl-dot", "Circle"], ["tl-num", "Number"], ["tl-title", "Title"], ["tl-lines", "Grey lines"]].map(function (x) { return '<button type="button" class="e-chip" data-ipart="' + x[0] + '" data-tip="Colour, size and more; for this item or for all">' + x[1] + "</button>"; }).join("") + "</div>" +
      '<p class="e-sub">Item</p>' +
      '<div class="e-row"><button type="button" class="e-chip" data-do="duplicate">Duplicate</button><button type="button" class="e-chip" data-do="hide">Hide</button><button type="button" class="e-chip is-danger" data-do="delete">Delete</button></div>';
    var k = st.sel, tag = "item" + k;
    function set(fn, t) { change(function (d) { fn(d.timeline.items[k]); }, tag + t, true); }
    onText(side, "title", function (v) { set(function (o) { setTitle(o, v.trim()); }, "title"); });
    onText(side, "year", function (v) { set(function (o) { if (v.trim()) o.year = v.trim(); else delete o.year; }, "year"); });
    [0, 1, 2].forEach(function (i) { onText(side, "line" + i, function () { set(function (o) { var l = [0, 1, 2].map(function (j) { return $('[data-f="line' + j + '"]', side).value.trim(); }).filter(Boolean); if (l.length) o.lines = l; else delete o.lines; }, "lines"); }); });
    onText(side, "url", function (v) { set(function (o) { if (v.trim()) o.url = v.trim(); else delete o.url; }, "url"); });
    onSeg(side, "size", function (v) { set(function (o) { o.size = v; }, "size"); });
    onRange(side, "drop", function (v) { $("[data-auto]", side).setAttribute("aria-pressed", "false"); set(function (o) { o.drop = v; }, "drop"); });
    $("[data-auto]", side).onclick = function () { set(function (o) { o.drop = "auto"; }, "auto"); drawSide(); };
    $('[data-f="art"]', side).onchange = function () { var v = this.value; set(function (o) { if (v) o.art = v; else delete o.art; }, "art"); };
    $$("[data-do]", side).forEach(function (b) { b.onclick = function () { act(b.dataset.do); }; });
    $$("[data-ipart]", side).forEach(function (b) { b.onclick = function () { setPart(b.dataset.ipart); drawSide(); sync(); side.scrollTop = 0; }; });
  }

  /* ---------- left flyouts: Add, Look, Page ---------- */
  function drawFly() {
    var fly = $("[data-fly]"); fly.hidden = !st.fly;
    $$("[data-fly-open]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.flyOpen === st.fly)); });
    if (!st.fly) return;
    (st.fly === "projects" ? flyProjects : st.fly === "site" ? flySite : (front() ? { add: flyAdd, look: flyLook, page: flyPage } : { add: flyBlocks, look: flyColours, page: flyHead })[st.fly])(fly);
  }
  function insertAt() { return st.sel != null ? st.sel + 1 : items().length; }
  function flyAdd(fly) {
    var on = {}; items().forEach(function (it) { if (it.work && !it.hidden) on[it.work] = 1; });
    var free = st.works.filter(function (w) { return !on[w.id]; }), hidden = items().map(function (it, i) { return [it, i]; }).filter(function (p) { return p[0].hidden; });
    fly.innerHTML = '<h2 class="e-h">Add</h2>' +
      '<div class="e-row"><button type="button" class="e-chip" data-new="link" data-tip="A web address in a circle">Link</button><button type="button" class="e-chip" data-new="milestone" data-tip="A point in time that opens nothing">Milestone</button></div>' +
      (hidden.length ? '<p class="e-sub">Hidden items</p><div class="e-list">' + hidden.map(function (p) { return '<button type="button" data-show="' + p[1] + '">' + esc(p[0].title || ownTitle(p[0]) || p[0].id || "Item") + "<span>Show</span></button>"; }).join("") + "</div>" : "") +
      '<p class="e-sub">Projects not on the front page</p><div class="e-list">' + (free.length ? free.map(function (w) { return '<button type="button" data-work="' + attr(w.id) + '">' + esc(w.title) + "<span>" + esc(w.year || "") + "</span></button>"; }).join("") : '<span class="e-kind">Every project is on it.</span>') + "</div>";
    function add(o) { var at = insertAt(); change(function () { items().splice(at, 0, o); }); st.sel = at; send(); drawSide(); drawFly(); }
    $$("[data-work]", fly).forEach(function (b) { b.onclick = function () { add({ id: uniqueId(b.dataset.work), work: b.dataset.work, size: "m", drop: "auto" }); }; });
    $$("[data-show]", fly).forEach(function (b) { b.onclick = function () { var i = +b.dataset.show; change(function () { delete items()[i].hidden; }); st.sel = i; send(); drawSide(); }; });
    $$("[data-new]", fly).forEach(function (b) { b.onclick = function () { add(b.dataset.new === "link" ? { id: uniqueId("link"), title: "New link", url: "https://", art: "web", size: "m", drop: "auto" } : { id: uniqueId("milestone"), title: "Milestone", year: String(new Date().getFullYear()), art: "award", size: "s", drop: "auto" }); }; });
  }
  function coverDefault(d) { var c = d.covers = d.covers || {}, t = c.timeline = c.timeline || {}, f = t["default"] = t["default"] || {}; f.ink = f.ink || {}; return f; }
  function flyLook(fly) {
    var t = T(), c = t.circle || {}, ownInk = S.isHex(c.ink), ownCol = S.isHex(c.color);
    var w = parseFloat((((st.draft.covers || {}).timeline || {})["default"] || {}).ink && st.draft.covers.timeline["default"].ink.weight); if (isNaN(w)) w = 1;
    var op = t.line && t.line.opacity != null ? (t.line.opacity > 1 ? t.line.opacity / 100 : t.line.opacity) : 1;
    fly.innerHTML = '<h2 class="e-h">Look</h2><p class="e-sub">Circles</p>' +
      row("Style", seg("style", [["fill", "Filled"], ["outline", "Ring"]], c.style === "outline" ? "outline" : "fill")) +
      row("Colour", '<button type="button" class="e-chip" data-col-auto aria-pressed="' + !ownCol + '" data-tip="The theme\'s accent">Accent</button><input class="e-sw" type="color" data-f="color" value="' + attr(ownCol ? c.color : "#5c5c5c") + '">') +
      row("Inside", seg("content", [["drawings", "Drawings"], ["logos", "Logos"]], c.content === "drawings" ? "drawings" : "logos")) +
      '<p class="e-sub">Drawings</p>' +
      row("Colour", '<button type="button" class="e-chip" data-ink-auto aria-pressed="' + !ownInk + '" data-tip="Right in every theme">Auto</button><input class="e-sw" type="color" data-f="ink" value="' + attr(ownInk ? c.ink : "#000000") + '">') +
      row("Weight", range("weight", 0.3, 3, 0.1, w), "1 is the weight as drawn") +
      '<p class="e-sub">Dashed lines</p>' +
      row("Opacity", range("opacity", 0, 100, 5, Math.round(op * 100)), "0 hides the lines") + partsList();
    wirePartsList(fly);
    function circ(fn, tag) { change(function (d) { d.timeline.circle = d.timeline.circle || {}; fn(d.timeline.circle); }, "look" + tag, true); }
    onSeg(fly, "style", function (v) { circ(function (o) { o.style = v; }, "style"); });
    onSeg(fly, "content", function (v) { circ(function (o) { o.content = v; }, "content"); });
    onText(fly, "color", function (v) { $("[data-col-auto]", fly).setAttribute("aria-pressed", "false"); circ(function (o) { o.color = v; }, "color"); });
    $("[data-col-auto]", fly).onclick = function () { circ(function (o) { o.color = ""; }, "c0"); drawFly(); };
    onText(fly, "ink", function (v) { $("[data-ink-auto]", fly).setAttribute("aria-pressed", "false"); circ(function (o) { o.ink = v; }, "ink"); });
    $("[data-ink-auto]", fly).onclick = function () { circ(function (o) { delete o.ink; }, "i0"); drawFly(); };
    onRange(fly, "weight", function (v) { change(function (d) { coverDefault(d).ink.weight = v; }, "lookweight", true); });
    onRange(fly, "opacity", function (v) { change(function (d) { d.timeline.line = d.timeline.line || {}; d.timeline.line.opacity = v / 100; }, "lookop", true); });
  }
  function flyPage(fly) {
    var t = T(), fill = !t.spacing || t.spacing === "auto", wrap = fdoc && fdoc.querySelector(".tl-wrap"), shown = wrap && parseFloat(wrap.getAttribute("data-step")) || 190;
    fly.innerHTML = '<h2 class="e-h">Page</h2><p class="e-sub">Heading</p>' +
      row("Title", '<input class="e-in" data-f="title" value="' + attr(t.title || "") + '">') +
      row("Under it", '<input class="e-in" data-f="subtitle" value="' + attr(t.subtitle || "") + '">') +
      row("Button", '<input class="e-in" data-f="allButton" value="' + attr(t.allButton != null ? t.allButton : "All projects") + '">', "The button to every project; empty hides it") +
      '<p class="e-sub">Arrangement</p>' +
      row("Order", seg("order", [["listed", "As listed", "Arrange by hand: drag the items"], ["newest", "Newest"], ["oldest", "Oldest"]], listed() ? "listed" : t.order)) +
      row("In a row", seg("perRow", [["auto", "Auto"], [4, "4"], [5, "5"], [6, "6"], [7, "7"], [8, "8"]], t.perRow || "auto"), "The most items in one row") +
      row("Spacing", range("spacing", 120, 400, 5, fill ? Math.max(120, Math.min(400, Math.round(shown))) : t.spacing), "From one project to the next, px on a wide screen") +
      row("", '<button type="button" class="e-chip" data-fill aria-pressed="' + fill + '" data-tip="Share the width of the page">Fill the width</button>');
    function tl(fn, tag) { change(function (d) { fn(d.timeline); }, "page" + tag, true); }
    ["title", "subtitle", "allButton"].forEach(function (f) { onText(fly, f, function (v) { tl(function (o) { o[f] = v; }, f); }); });
    onSeg(fly, "order", function (v) { tl(function (o) { o.order = v; }, "order"); });
    onSeg(fly, "perRow", function (v) { tl(function (o) { o.perRow = v === "auto" ? "auto" : +v; }, "perRow"); });
    onRange(fly, "spacing", function (v) { $("[data-fill]", fly).setAttribute("aria-pressed", "false"); tl(function (o) { o.spacing = v; }, "spacing"); });
    $("[data-fill]", fly).onclick = function () { tl(function (o) { delete o.spacing; }, "fill"); drawFly(); };
  }

  /* ---------- save ---------- */
  function save() {
    if (!changed() && !Object.keys(st.removed).length) return;
    var json = [], names = [], slugs = changedSlugs();
    if (siteChanged()) {
      var part = { timeline: "timeline", covers: "timeline", works: "projects", carousel: "projects", contents: "projects", name: "site texts", tagline: "site texts", about: "site texts", footer: "site texts", nav: "top bar", styles: "styles of parts" }, parts = [];
      KEYS.forEach(function (k) { if (JSON.stringify(st.site[k]) !== JSON.stringify(st.draft[k]) && parts.indexOf(part[k]) < 0) parts.push(part[k]); });
      json.push({ path: "content/site.json", base: st.site, mine: st.draft, why: "Site: " + parts.join(", ") }); names = names.concat(parts);
    }
    slugs.filter(function (s) { return st.slugs.indexOf(s) > -1; }).forEach(function (s) { json.push({ path: "projects/" + s + "/project.json", base: st.proj[s].live, mine: st.proj[s].draft, why: (st.proj[s].live ? "The page of " : "New project: ") + st.titles[s] }); names.push(st.titles[s] + " page"); });
    var files = blobPaths().map(function (p) { return { path: p, blob: st.blobs[p], why: "New image" }; });
    var gone = Object.keys(st.removed).filter(function (s) { return st.removed[s] && st.slugs.indexOf(s) < 0; });
    if (files.length) names.push(files.length + (files.length > 1 ? " images" : " image"));
    var dashes = json.some(function (f) { return /[\u2013\u2014]/.test(Repo.pretty(f.path === "content/site.json" ? f.mine.timeline || {} : f.mine)); });
    Repo.save({
      tool: "editor", title: "Save changes", message: "Editor: " + names.join(", "), json: json, files: files, remove: gone.map(function (s) { return "projects/" + s; }),
      notes: dashes ? ["Some text has long dashes (en or em). The writing rule is commas, semicolons, parentheses or periods."] : [],
      done: function (res) {
        var site = res.json["content/site.json"]; if (site) { st.site = clone(site); st.draft = clone(site); }
        slugs.forEach(function (s) { var p = res.json["projects/" + s + "/project.json"]; if (p) st.proj[s] = { live: clone(p), draft: clone(p) }; });
        files.forEach(function (f) { delete st.blobs[f.path]; delete st.blobUrls[f.path]; }); Blobs.clear(); st.removed = {};
        st.hist = {}; st.saved = {}; keep(); status(); send(); drawSide(); drawFly();
      }
    });
  }

  window.WorksEditor = { state: st, select: select, act: act, open: open };
})();
