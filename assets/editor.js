/* The editor (editor.html): the page itself is the workspace.

   Slice 1, the front page timeline:
     click an item to select it; a small toolbar appears above it (move, duplicate, hide, delete)
     double click a title, a line or the page heading to type in place (Enter keeps, Esc cancels)
     drag an item sideways to reorder, up or down to change the length of its line
     the right panel holds the selected item's settings; the left rail opens Add, Look and Page

   It shows index.html?front=timeline&preview=1 in a frame and talks to it with the same
   messages as the layout editor (front.js: works-front, works-front-pick). The frame is the
   same origin, so selection marks, the toolbar and in place typing are done in its document.
   Saving goes through Repo.save (Commit on GitHub, or the zip), only content/site.json. */
(function () {
  "use strict";
  var S = window.Site, Repo = window.Repo, TL = window.Timeline;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = S.esc || function (t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var DRAFT_KEY = "works-editor-draft-v1", KEYS = ["timeline", "covers"];
  var DEVICES = [["full", "Full", 0], ["laptop", "1440", 1440], ["tablet", "820", 820], ["phone", "390", 390]];
  var SIZES = ["xs", "s", "m", "l", "xl"], SIZE_PX = { xs: 44, s: 58, m: 82, l: 108, xl: 136 };
  var ICON = {
    add: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
    look: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.6-1-2 0-3 .8-.8 2-.5 3.500-.5A3.500 3.500 0 0 0 21 12a9 9 0 0 0-9-9z"/><circle cx="8" cy="11" r="1"/><circle cx="12" cy="7.500" r="1"/><circle cx="16" cy="10" r="1"/></svg>',
    page: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
    tools: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.500"/><rect x="14" y="3" width="7" height="7" rx="1.500"/><rect x="3" y="14" width="7" height="7" rx="1.500"/><rect x="14" y="14" width="7" height="7" rx="1.500"/></svg>'
  };
  Object.keys(ICON).forEach(function (k) { ICON[k] = ICON[k].replace(/\.500/g, ".5"); });

  var st = { site: null, draft: null, works: [], byId: {}, sel: null, undo: [], redo: [], device: "full", fly: "", ready: false, editing: false };
  var frame = $("[data-page]"), fdoc = null, fwin = null, bar = null, sendT = null;

  /* ---------- load ---------- */
  Repo.read("content/site.json").then(function (t) { if (t == null) throw new Error("content/site.json not found"); return JSON.parse(t); }).then(function (site) {
    Repo.setName(site.repo); st.site = site; st.draft = clone(site);
    return S.loadSite(site);
  }).then(function (r) {
    st.works = r.works; r.works.forEach(function (w) { st.byId[w.id] = w; });
    var saved = null; try { saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch (e) {}
    if (!saved || !saved.site) return "";
    st.device = saved.device || "full";
    if (saved.base && Repo.pretty(saved.base) === Repo.pretty(st.site)) { st.draft = saved.site; return ""; }
    // the site moved on since this draft: keep only what the draft itself changed
    return (saved.base ? Promise.resolve(saved.base) : Repo.findBase("content/site.json", saved.site)).then(function (b) {
      if (!b) { st.draft = saved.site; return ""; }
      st.draft = Repo.rebase(b, saved.site, st.site).value; return "Your unsaved changes are back, over the newest version";
    });
  }).then(function (note) {
    start(); if (note) toast(note);
  }).catch(function (err) {
    $("[data-side]").innerHTML = '<p class="m-error">Could not load the site (' + esc(err.message) + ").</p>";
  });

  function T() { st.draft.timeline = st.draft.timeline || {}; st.draft.timeline.items = st.draft.timeline.items || []; return st.draft.timeline; }
  function items() { return T().items; }
  function item() { return st.sel == null ? null : items()[st.sel] || null; }
  function changed() { return KEYS.some(function (k) { return JSON.stringify(st.site[k]) !== JSON.stringify(st.draft[k]); }); }
  function keep() { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(changed() ? { site: st.draft, base: st.site, device: st.device } : { device: st.device })); } catch (e) {} }

  /* every change goes through here: one undo step, the page redrawn, the panels in step.
     quiet: the panel that made the change keeps its fields (no redraw under the cursor). */
  var lastTag = "", lastAt = 0;
  function change(fn, tag, quiet) {
    var now = Date.now(), merge = tag && tag === lastTag && now - lastAt < 1200;   // one drag of a slider, one step
    if (!merge) { st.undo.push(JSON.stringify(st.draft)); if (st.undo.length > 200) st.undo.shift(); st.redo = []; }
    lastTag = tag || ""; lastAt = now;
    fn(st.draft);
    after(quiet);
  }
  function after(quiet) { keep(); status(); send(); if (!quiet) { drawSide(); drawFly(); } }
  function undo() { if (!st.undo.length) return; st.redo.push(JSON.stringify(st.draft)); st.draft = JSON.parse(st.undo.pop()); lastTag = ""; fixSel(); after(); }
  function redo() { if (!st.redo.length) return; st.undo.push(JSON.stringify(st.draft)); st.draft = JSON.parse(st.redo.pop()); lastTag = ""; fixSel(); after(); }
  function fixSel() { if (st.sel != null && !items()[st.sel]) st.sel = null; }
  function status() {
    $("[data-status]").textContent = changed() ? "Unsaved changes" : "Saved";
    $("[data-undo]").disabled = !st.undo.length; $("[data-redo]").disabled = !st.redo.length;
    $("[data-revert]").disabled = !changed(); $("[data-save]").disabled = !changed();
  }
  function toast(msg, bad) { if (Repo.toast) return Repo.toast(msg, bad); }

  /* ---------- the frame ---------- */
  function start() {
    $("[data-rail]").innerHTML =
      '<button type="button" data-fly-open="add" data-tip="Add to the timeline" aria-label="Add">' + ICON.add + "</button>" +
      '<button type="button" data-fly-open="look" data-tip="Look: circles and lines" aria-label="Look">' + ICON.look + "</button>" +
      '<button type="button" data-fly-open="page" data-tip="Page: heading, order, spacing" aria-label="Page">' + ICON.page + "</button>" +
      '<a class="e-rail-end" href="studio.html" data-tip="All tools (Studio)" aria-label="All tools">' + ICON.tools + "</a>";
    $$("[data-fly-open]").forEach(function (b) { b.onclick = function () { st.fly = st.fly === b.dataset.flyOpen ? "" : b.dataset.flyOpen; drawFly(); }; });
    $("[data-devices]").innerHTML = DEVICES.map(function (d) { return '<button type="button" data-device="' + d[0] + '" data-tip="' + (d[2] ? d[2] + " px wide" : "The whole window") + '">' + d[1] + "</button>"; }).join("");
    $$("[data-device]").forEach(function (b) { b.onclick = function () { st.device = b.dataset.device; keep(); fit(); }; });
    $("[data-undo]").onclick = undo; $("[data-redo]").onclick = redo; $("[data-save]").onclick = save;
    $("[data-revert]").onclick = function () {
      if (this.dataset.sure !== "1") { var b = this; b.dataset.sure = "1"; b.textContent = "Sure?"; setTimeout(function () { b.dataset.sure = ""; b.textContent = "Revert"; }, 3000); return; }
      this.dataset.sure = ""; this.textContent = "Revert";
      change(function (d) { KEYS.forEach(function (k) { if (st.site[k] === undefined) delete d[k]; else d[k] = clone(st.site[k]); }); }); st.sel = null; drawSide(); send();
    };
    document.addEventListener("keydown", keys);
    window.addEventListener("message", function (e) {
      if (e.origin !== location.origin || !e.data) return;
      if (e.data.type === "works-front-ready") { st.ready = true; hook(); send(); }
      if (e.data.type === "works-front-pick" && e.data.view === "front") select(e.data.index);
    });
    frame.src = "index.html?front=timeline&preview=1";
    fit(); status(); drawSide();
  }
  function fit() {
    var d = DEVICES.filter(function (x) { return x[0] === st.device; })[0] || DEVICES[0], f = $("[data-frame]");
    f.style.width = d[2] ? d[2] + "px" : "100%"; f.classList.toggle("is-device", !!d[2]);
    $$("[data-device]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.device === d[0])); });
  }
  function send() {
    if (!st.ready) return;
    clearTimeout(sendT);
    sendT = setTimeout(function () { frame.contentWindow.postMessage({ type: "works-front", site: st.draft, front: "timeline", select: st.sel, view: "front" }, location.origin); }, 20);
  }
  function select(k, quiet) {
    st.sel = k == null || !items()[k] ? null : k;
    if (st.ready) frame.contentWindow.postMessage({ type: "works-front-select", index: st.sel == null ? -1 : st.sel }, location.origin);
    placeBar(); if (!quiet) drawSide();
  }
  function keys(e) {
    var inField = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || "") || st.editing;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { if (inField) return; e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (inField) return;
    if (e.key === "Escape") { if (st.fly) { st.fly = ""; drawFly(); } else select(null); }
    if ((e.key === "Delete" || e.key === "Backspace") && item()) { e.preventDefault(); act("delete"); }
    if (e.key === "ArrowLeft" && item()) { e.preventDefault(); act("left"); }
    if (e.key === "ArrowRight" && item()) { e.preventDefault(); act("right"); }
  }

  /* things done to the selected item, from the toolbar, the panel or the keyboard */
  function listed() { var o = T().order; return o !== "newest" && o !== "oldest"; }
  function visibleNeighbour(k, dir) { var a = items(); for (var i = k + dir; i >= 0 && i < a.length; i += dir) if (!a[i].hidden) return i; return -1; }
  function act(what) {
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
    ".ed-drop{position:absolute;z-index:998;width:2px;background:var(--accent);border-radius:2px;pointer-events:none}.ed-dragging{opacity:.55}.ed-dragging *{pointer-events:none}" +
    "body.ed-busy,body.ed-busy *{cursor:grabbing!important;user-select:none}";
  function hook() {
    fwin = frame.contentWindow; fdoc = frame.contentDocument;
    if (fdoc.getElementById("ed-style")) return;
    var s = fdoc.createElement("style"); s.id = "ed-style"; s.textContent = CSS; fdoc.head.appendChild(s);
    bar = fdoc.createElement("div"); bar.className = "ed-bar"; bar.hidden = true;
    bar.innerHTML = [["left", "&#8592;", "Move left"], ["right", "&#8594;", "Move right"], 0, ["duplicate", "&#10697;", "Duplicate"], ["hide", "&#9676;", "Hide"], ["delete", "&#215;", "Delete"]].map(function (b) {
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
    fdoc.addEventListener("click", function (e) { if (!e.target.closest(".tl-item, .ed-bar, [contenteditable]")) select(null); });
    fdoc.addEventListener("keydown", function (e) { if (!st.editing) keys(e); });
    sync();
  }
  /* marks what can be typed into, and puts the toolbar on the selected item */
  function sync() {
    if (!fdoc || st.editing) return;
    $$(".tl-head h1, .tl-head-text > p, .tl-item .tl-title, .tl-item .tl-lines > span", fdoc).forEach(function (el) { el.setAttribute("data-ed", ""); });
    placeBar();
  }
  function selEl() { return st.sel == null || !fdoc ? null : fdoc.querySelector('.tl-item[data-k="' + st.sel + '"]'); }
  function placeBar() {
    if (!bar) return;
    var el = selEl(); bar.hidden = !el || st.editing; if (bar.hidden) return;
    var dot = el.querySelector(".tl-dot") || el, r = dot.getBoundingClientRect();
    var x = r.left + r.width / 2 + fwin.scrollX, y = r.top + fwin.scrollY - 10, half = 82, w = fdoc.documentElement.clientWidth;
    bar.style.left = Math.max(half + 6, Math.min(w - half - 6, x)) + "px"; bar.style.top = Math.max(34, y) + "px";
  }

  /* typing in place: the heading, the line under it, an item's title and lines */
  function typeIn(e) {
    var el = e.target.closest("[data-ed]"); if (!el || st.editing) return;
    e.preventDefault();
    var it = el.closest(".tl-item"), k = it ? +it.dataset.k : null, was = el.textContent;
    if (it) select(k, true);
    st.editing = true; placeBar();
    el.setAttribute("contenteditable", "plaintext-only"); if (el.contentEditable !== "plaintext-only") el.setAttribute("contenteditable", "true");
    el.focus(); var rg = fdoc.createRange(); rg.selectNodeContents(el); var sl = fwin.getSelection(); sl.removeAllRanges(); sl.addRange(rg);
    function done(keepIt) {
      el.removeEventListener("blur", onBlur); el.removeEventListener("keydown", onKey);
      el.removeAttribute("contenteditable"); st.editing = false;
      var now = el.textContent.replace(/\s+/g, " ").trim();
      if (!keepIt || now === was.trim()) { el.textContent = was; sync(); return; }
      change(function (d) {
        var t = d.timeline;
        if (el.matches(".tl-head h1")) t.title = now;
        else if (el.matches(".tl-head-text > p")) t.subtitle = now;
        else if (el.matches(".tl-title")) setTitle(t.items[k], now);
        else { var all = $$(".tl-lines > span", it).map(function (s) { return s === el ? now : s.textContent.trim(); }); t.items[k].lines = all.filter(Boolean); }
      });
    }
    function onBlur() { done(true); }
    function onKey(ev) { ev.stopPropagation(); if (ev.key === "Enter") { ev.preventDefault(); el.blur(); } if (ev.key === "Escape") { ev.preventDefault(); done(false); } }
    el.addEventListener("blur", onBlur); el.addEventListener("keydown", onKey);
  }
  function ownTitle(it) { var w = it.work ? st.byId[it.work] : null; return w ? w.title : ""; }
  function setTitle(it, v) { if (!v || v === ownTitle(it)) delete it.title; else it.title = v; }

  /* dragging an item: sideways reorders it, up and down changes the length of its line */
  function grab(e) {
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
      if (best) { marker.style.left = (best.side === "before" ? best.r.left - 6 : best.r.right + 4) + fwin.scrollX + "px"; marker.style.top = best.r.top + fwin.scrollY + "px"; marker.style.height = Math.min(best.r.height, 260) + "px"; }
    }
    function stop() {
      fdoc.removeEventListener("pointermove", move); fdoc.removeEventListener("pointerup", up); fdoc.removeEventListener("pointercancel", up);
      fdoc.body.classList.remove("ed-busy"); el.classList.remove("ed-dragging"); if (marker) marker.remove();
    }
    function up() {
      stop();
      if (mode) {   // a drag is not a click: swallow the click that may follow it, and nothing later
        var once = function (c) { c.stopPropagation(); c.preventDefault(); };
        fdoc.addEventListener("click", once, true); setTimeout(function () { fdoc.removeEventListener("click", once, true); }, 60);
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
    var side = $("[data-side]"), it = item();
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
  }

  /* ---------- left flyouts: Add, Look, Page ---------- */
  function drawFly() {
    var fly = $("[data-fly]"); fly.hidden = !st.fly;
    $$("[data-fly-open]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.flyOpen === st.fly)); });
    if (!st.fly) return;
    ({ add: flyAdd, look: flyLook, page: flyPage })[st.fly](fly);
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
      row("Opacity", range("opacity", 0, 100, 5, Math.round(op * 100)), "0 hides the lines");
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
    if (!changed()) return;
    var parts = KEYS.filter(function (k) { return JSON.stringify(st.site[k]) !== JSON.stringify(st.draft[k]); }).map(function (k) { return k === "covers" ? "drawing weight" : "timeline"; });
    var dashes = /[\u2013\u2014]/.test(Repo.pretty(st.draft.timeline || {}));
    Repo.save({
      tool: "editor", title: "Save the front page", message: "Editor: " + parts.join(", "),
      json: [{ path: "content/site.json", base: st.site, mine: st.draft, why: "Front page: " + parts.join(", ") }],
      notes: dashes ? ["Some text has long dashes (en or em). The writing rule is commas, semicolons, parentheses or periods."] : [],
      done: function (res) {
        var site = res.json["content/site.json"]; if (site) { st.site = clone(site); st.draft = clone(site); }
        st.undo = []; st.redo = []; keep(); status(); send(); drawSide(); drawFly();
      }
    });
  }

  window.WorksEditor = { state: st, select: select, act: act };
})();
