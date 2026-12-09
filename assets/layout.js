/* Layout editor. It opens on a choice of what to arrange:
     the front page, in one of its three styles: Bookshelf, Contents cards, Timeline
     or a project page: its header and blocks on the 12 column grid.
   Each style keeps its own arrangement, so the site can switch between them at
   any time ("Make this the front page"). Every change shows at once in the real
   page, sized to a device. Work stays in this browser as a draft until you
   save it: commit on GitHub, or download a zip to upload (assets/repo.js).

   What it writes: in content/site.json the keys front, carousel, autoplaySeconds,
   showIndex, contents, timeline and accent (only those you changed); and the
   project.json of each project you changed. */
(function () {
  "use strict";

  var S = window.Site, esc = S.esc;
  var DRAFT_KEY = "works-layout-draft-v2";
  var IMG_EXT = /\.(webp|jpe?g|png|gif|avif|svg)$/i;

  var DEVICES = [
    { id: "wide", label: "Wide screen", w: 1920, h: 1080 },
    { id: "desktop", label: "Desktop", w: 1440, h: 900 },
    { id: "laptop", label: "Laptop", w: 1280, h: 800 },
    { id: "half", label: "Half screen", w: 960, h: 1000 },
    { id: "tabletL", label: "Tablet landscape", w: 1180, h: 820 },
    { id: "tabletP", label: "Tablet portrait", w: 820, h: 1180 },
    { id: "phoneL", label: "Phone landscape", w: 844, h: 390 },
    { id: "phone", label: "Phone", w: 390, h: 844 }
  ];
  var WIDTHS = [["full", "Full"], ["wide", "Wide"], ["twothirds", "Two thirds"], ["half", "Half"], ["third", "Third"]];
  var SPAN = { full: 12, wide: 10, twothirds: 8, half: 6, third: 4 };
  var BLOCK_NAMES = { image: "Image", gallery: "Gallery", text: "Text", quote: "Quote", video: "Video", embed: "Embedded page", links: "Links", spacer: "Spacer" };
  var MODES = [["shelf", "Bookshelf"], ["contents", "Cards"], ["timeline", "Timeline"], ["project", "Project pages"]];
  var STYLE_TEXT = {
    shelf: "Books turning on a shelf, one open at a time, with its drawn cover.",
    contents: "Numbered cards with a grey block and a line drawing, like a contents page.",
    timeline: "Selected works by year, hanging from a time bar on dashed lines, in accent circles, with a button to All projects."
  };
  var STYLE_KEYS = { shelf: ["carousel", "autoplaySeconds", "showIndex"], contents: ["contents"], timeline: ["timeline"] };
  /* colours to try: the theme accents, then oranges and reds near them; the circles add a few others */
  var THEME_ACCENT = { trace: "#c4512f", night: "#ffffff", clay: "#a8482a" };
  var THEME_NAMES = [["trace", "Trace"], ["night", "Night"], ["clay", "Clay"]];
  var ACCENTS = ["#c4512f", "#d9622b", "#e0703f", "#cf6b3c", "#e2572c", "#b8462a", "#a8482a", "#9c3d22", "#c0392b", "#d98a2b"];
  var CIRCLES = ["#c4512f", "#d9622b", "#cf6b3c", "#a8482a", "#c0392b", "#2f5d8c", "#2f7d5a", "#7a5c99", "#3d3d3d", "#8a8a85"];
  var SIZE_NAMES = [["xs", "Extra small"], ["s", "Small"], ["m", "Medium"], ["l", "Large"], ["xl", "Extra large"]];

  var st = {
    site: null, draftSite: null,                  // content/site.json as published, and the working copy
    slugs: [], titles: {}, live: {}, draft: {}, images: {},
    hist: {}, future: {},                         // undo stacks by document: "site" or a project slug
    mode: "home", front: "shelf", slug: null,
    sel: { shelf: 0, contents: 0, timeline: null, all: null, grp: {}, project: "header" },   // all: a work id in All projects; grp: one per group page
    device: "desktop", ready: false, frame: "", tlView: "front", grp: null,   // tlView: "front", "all" or "group:<item id>"; grp: the group page in the panel logos: {}, accentTheme: null
  };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function pretty(x) { return JSON.stringify(x, null, 2) + "\n"; }
  function attr(v) { return esc(v == null ? "" : v); }
  function isFront(m) { return m === "shelf" || m === "contents" || m === "timeline"; }
  function docId() { return st.mode === "project" ? st.slug : "site"; }
  function docGet(d) { return d === "site" ? st.draftSite : st.draft[d]; }
  function docPut(d, v) { if (d === "site") st.draftSite = v; else st.draft[d] = v; }
  function P() { return st.draft[st.slug]; }
  function D() { return st.draftSite; }
  function stack(d) { if (!st.hist[d]) { st.hist[d] = []; st.future[d] = []; } return d; }

  /* ---------- load ---------- */
  window.Repo.read("content/site.json").then(function (t) { if (t == null) throw new Error("content/site.json not found"); return JSON.parse(t); }).then(function (site) {
    window.Repo.setName(site.repo);
    st.site = site;
    if (!Array.isArray(site.carousel)) site.carousel = (site.works || []).filter(function (e) { return !e.hidden; }).map(S.entryId);
    var works = site.works || site.shelf || [];
    st.slugs = works.filter(function (e) { return e.project && !S.isURL(e.project); }).map(function (e) { return e.project; });
    return Promise.all(st.slugs.map(function (slug) {
      return window.Repo.read("projects/" + slug + "/project.json").then(function (t) { if (t == null) throw new Error("not found"); return JSON.parse(t); })
        .then(function (p) { st.live[slug] = p; st.titles[slug] = p.title || slug; })
        .catch(function () { st.titles[slug] = slug + " (not found)"; });
    }));
  }).then(function () {
    return window.Repo.read("content/logos.json").then(function (t) { try { st.logos = (JSON.parse(t || "{}").files) || {}; } catch (e) { st.logos = {}; } });
  }).then(function () {
    st.slugs = st.slugs.filter(function (s) { return st.live[s]; });
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch (e) {}
    return restoreDrafts(saved).then(function (note) { started(saved, note); });
  }).catch(function (err) {
    $("[data-home-view]").hidden = false;
    $("[data-home-view]").innerHTML = '<p class="m-error">Could not load the site (' + esc(err.message) + "). Open this page from the published site or a local server.</p>";
  });

  /* A draft from an earlier visit keeps only what you changed, applied over what is on GitHub
     now: the site may have changed meanwhile (another tool, a commit), and an old draft must not
     bring back what was there before. Drafts remember the version they started from; older ones
     find it among the recent versions on GitHub. */
  function restoreDrafts(saved) {
    st.draftSite = clone(st.site);
    st.slugs.forEach(function (s) { st.draft[s] = clone(st.live[s]); });
    if (!saved) return Promise.resolve("");
    var moved = false, kept = [];
    function one(path, mine, base, now, put) {
      if (!mine) return null;
      if (base && pretty(base) === pretty(now)) { put(mine); return null; }
      return (base ? Promise.resolve(base) : window.Repo.findBase(path, mine)).then(function (b) {
        if (!b) { put(mine); return; }
        var r = window.Repo.rebase(b, mine, now);
        put(r.value); moved = true; kept = kept.concat(r.conflicts);
      });
    }
    var jobs = [one("content/site.json", saved.site, saved.base, st.site, function (v) { st.draftSite = v; })];
    st.slugs.forEach(function (s) { jobs.push(one("projects/" + s + "/project.json", saved.drafts && saved.drafts[s], saved.bases && saved.bases[s], st.live[s], function (v) { st.draft[s] = v; })); });
    return Promise.all(jobs).then(function () {
      return moved ? "Restored your unsaved changes over the newest version from GitHub" + (kept.length ? "; yours kept where both changed (" + kept.slice(0, 3).join(", ") + (kept.length > 3 ? " and more" : "") + ")" : "") : "";
    });
  }
  function started(saved, note) {
    st.device = saved && saved.device || "desktop";
    st.tlView = saved && (saved.tlView === "all" || /^group:/.test(saved.tlView || "")) ? saved.tlView : "front";
    if (saved && saved.front) st.front = saved.front;
    buildTop();
    var q = new URLSearchParams(location.search), f = q.get("front"), p = q.get("p");
    if (isFront(f)) openFront(f);
    else if (p && st.slugs.indexOf(p) > -1) openProject(p);
    else showHome();
    if (siteChanged() || changedSlugs().length) { saveDraft(); toast(note || "Restored your unsaved layout changes"); }
  }

  /* ---------- draft, status, history ---------- */
  function siteChanged() { return !!st.draftSite && pretty(st.draftSite) !== pretty(st.site); }
  function changedSlugs() { return st.slugs.filter(function (s) { return pretty(st.draft[s]) !== pretty(st.live[s]); }); }
  function saveDraft() {
    var drafts = {}, bases = {}, site = siteChanged();
    changedSlugs().forEach(function (s) { drafts[s] = st.draft[s]; bases[s] = st.live[s]; });
    // each draft keeps the published version it started from, for restoring it later (restoreDrafts)
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ site: site ? st.draftSite : null, base: site ? st.site : null, drafts: drafts, bases: bases, device: st.device, front: st.front, tlView: st.tlView })); } catch (e) {}
    status();
  }
  function status() {
    var parts = [], n = changedSlugs().length, el = $("[data-status]");
    if (siteChanged()) parts.push("front page");
    if (n) parts.push(n + (n === 1 ? " project" : " projects"));
    el.textContent = parts.length ? parts.join(" and ") + " changed" : "No changes";
    el.classList.toggle("has-changes", !!parts.length);
    var d = st.mode === "home" ? null : stack(docId());
    $("[data-undo]").disabled = !d || !st.hist[d].length;
    $("[data-redo]").disabled = !d || !st.future[d].length;
    $("[data-revert]").disabled = st.mode === "home";
  }
  window.addEventListener("beforeunload", function () { if (st.draftSite) saveDraft(); });

  /* every edit goes through here: history, draft, preview */
  var typing = null;
  function change(fn, opts) {
    opts = opts || {};
    var d = stack(docId()), before = pretty(docGet(d));
    // a run of keystrokes in one field is one undo step
    if (!(opts.typing && typing === opts.typing)) { st.hist[d].push(before); if (st.hist[d].length > 200) st.hist[d].shift(); }
    typing = opts.typing || null;
    st.future[d] = [];
    fn(docGet(d));
    saveDraft(); sendPreview();
    if (!opts.typing) drawSide();
  }
  function undo() {
    if (st.mode === "home") return;
    var d = stack(docId()), h = st.hist[d]; if (!h.length) return;
    st.future[d].push(pretty(docGet(d))); docPut(d, JSON.parse(h.pop())); typing = null;
    saveDraft(); sendPreview(); drawSide();
  }
  function redo() {
    if (st.mode === "home") return;
    var d = stack(docId()), f = st.future[d]; if (!f.length) return;
    st.hist[d].push(pretty(docGet(d))); docPut(d, JSON.parse(f.pop())); typing = null;
    saveDraft(); sendPreview(); drawSide();
  }

  /* ---------- top bar ---------- */
  function buildTop() {
    $("[data-modes]").innerHTML = MODES.map(function (m) {
      return '<button type="button" data-mode="' + m[0] + '" title="' + (m[0] === "project" ? "Project pages" : S.FRONT_NAMES[m[0]] + " front page") + '">' + pic(m[0]) + "<span>" + m[1] + '</span><i class="l-live-dot" aria-hidden="true"></i></button>';
    }).join("");
    $$("[data-mode]").forEach(function (b) {
      b.onclick = function () { var m = b.dataset.mode; if (m === "project") openProject(st.slug || st.slugs[0]); else openFront(m); };
    });
    $("[data-home]").onclick = function (e) { e.preventDefault(); showHome(); };
    var pick = $("[data-project-pick]");
    pick.innerHTML = st.slugs.map(function (s) { return '<option value="' + attr(s) + '">' + esc(st.titles[s]) + "</option>"; }).join("");
    pick.onchange = function () { openProject(pick.value); };
    $("[data-devices]").innerHTML = DEVICES.map(function (d) {
      return '<button type="button" data-device="' + d.id + '" title="' + d.label + ", " + d.w + " by " + d.h + '">' + deviceIcon(d) + "<span>" + d.label + "</span></button>";
    }).join("");
    $$("[data-device]").forEach(function (b) { b.onclick = function () { st.device = b.dataset.device; saveDraft(); fitFrame(); }; });
    $("[data-undo]").onclick = undo; $("[data-redo]").onclick = redo;
    $("[data-download]").onclick = download;
    $("[data-revert]").onclick = function () {
      var b = this, label = st.mode === "project" ? "Revert project" : "Revert " + S.FRONT_NAMES[st.front].toLowerCase();
      if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Sure? " + label; setTimeout(function () { b.dataset.sure = ""; b.textContent = "Revert"; }, 3000); return; }
      b.dataset.sure = ""; b.textContent = "Revert";
      if (st.mode === "project") change(function () { st.draft[st.slug] = clone(st.live[st.slug]); });
      else change(function (s) { STYLE_KEYS[st.front].forEach(function (k) { if (st.site[k] === undefined) delete s[k]; else s[k] = clone(st.site[k]); }); });
      toast("Back to the published version");
    };
    document.addEventListener("keydown", function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;   // fields undo their own typing
      e.preventDefault(); if (e.shiftKey) redo(); else undo();
    });
    window.addEventListener("resize", fitFrame);
    status();
  }
  function markModes() {
    var live = S.liveFront(st.draftSite);
    $$("[data-mode]").forEach(function (b) {
      var m = b.dataset.mode;
      b.setAttribute("aria-pressed", String(st.mode === m || (st.mode === "front" && st.front === m)));
      b.classList.toggle("is-live", m === live);
      // a style that is not the front page shows in the bar only while it is being arranged
      b.hidden = m !== "project" && m !== live && !(st.mode === "front" && st.front === m);
    });
    $("[data-pick-wrap]").hidden = st.mode !== "project";
    $("[data-devices]").hidden = st.mode === "home";
  }
  function pic(m) {
    return '<span class="l-pic l-pic-' + m + '" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
  }
  function deviceIcon(d) {
    var k = 16 / Math.max(d.w, d.h), w = Math.max(5, Math.round(d.w * k)), h = Math.max(5, Math.round(d.h * k));
    return '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><rect x="' + (9 - w / 2) + '" y="' + (9 - h / 2) + '" width="' + w + '" height="' + h + '" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
  }

  /* ---------- the start: three front page styles, and the project pages ---------- */
  function showHome() {
    st.mode = "home"; typing = null;
    history.replaceState(null, "", location.pathname);
    $("[data-editor]").hidden = true;
    var home = $("[data-home-view]"), live = S.liveFront(st.draftSite), changed = changedSlugs();
    home.hidden = false;
    home.innerHTML = '<div class="l-home-in">' +
      '<h1>What would you like to arrange?</h1>' +
      '<p class="m-muted">The front page' + (live !== S.liveFront(st.site) ? ", once you upload your changes," : "") + " is the " + S.FRONT_NAMES[live].toLowerCase() + ". The project pages are below.</p>" +
      '<div class="l-styles">' + styleBtn(live, live) + "</div>" +
      '<details class="l-others"><summary>Other front styles</summary><p class="m-muted">The front page can take one of three styles. Each keeps its own arrangement, so you can switch at any time: open one and choose <em>Make this the front page</em>.</p>' +
      '<div class="l-styles">' + ["shelf", "contents", "timeline"].filter(function (m) { return m !== live; }).map(function (m) { return styleBtn(m, live); }).join("") + "</div></details>" +
      '<h2 class="m-h2">Project pages</h2><p class="m-muted">The header and the blocks of each project page, on the 12 column grid.</p>' +
      '<div class="l-projects">' + st.slugs.map(function (s) {
        var p = st.draft[s] || {};
        return '<button type="button" class="l-proj" data-open="' + attr(s) + '"><strong>' + esc(p.title || s) + "</strong><span>" + esc([p.category, p.year].filter(Boolean).join(" · ")) + "</span>" +
          (changed.indexOf(s) > -1 ? '<em class="l-badge">changed</em>' : "") + "</button>";
      }).join("") + "</div></div>";
    $$("[data-go]", home).forEach(function (b) { b.onclick = function () { openFront(b.dataset.go); }; });
    $$("[data-open]", home).forEach(function (b) { b.onclick = function () { openProject(b.dataset.open); }; });
    markModes(); status();
  }
  function styleBtn(m, live) {
    return '<button type="button" class="l-style' + (m === live ? " is-live" : "") + '" data-go="' + m + '">' +
      '<span class="l-style-pic l-big-' + m + '" aria-hidden="true">' + bigPic(m) + "</span>" +
      '<strong>' + S.FRONT_NAMES[m] + "</strong><span>" + STYLE_TEXT[m] + "</span>" +
      (m === live ? '<em class="l-badge">Front page now</em>' : '<em class="l-badge is-off">Arrange it</em>') + "</button>";
  }
  function bigPic(m) {
    if (m === "shelf") return "<i></i><i></i><i></i><i></i><i></i><i></i>";
    if (m === "contents") return "<i></i><i></i><i></i><i></i>";
    return "<b></b><i></i><i></i><i></i><i></i>";
  }

  /* ---------- opening an editor ---------- */
  function showEditor() { $("[data-home-view]").hidden = true; $("[data-editor]").hidden = false; }
  function openFront(style) {
    if (!(st.mode === "front" && st.front === style)) $("[data-side]").scrollTop = 0;
    st.mode = "front"; st.front = style; typing = null; stack("site");
    history.replaceState(null, "", "?front=" + style);
    showEditor(); markModes();
    if (st.frame !== "front") { st.frame = "front"; st.ready = false; $("[data-preview]").src = "index.html?front=" + style + "&preview=1"; }
    else sendPreview();
    saveDraft(); drawSide(); fitFrame();
  }
  function openProject(slug) {
    if (!slug) return;
    if (!(st.mode === "project" && st.slug === slug)) $("[data-side]").scrollTop = 0;
    st.mode = "project"; st.slug = slug; st.sel.project = "header"; typing = null; stack(slug);
    $("[data-project-pick]").value = slug;
    history.replaceState(null, "", "?p=" + encodeURIComponent(slug));
    showEditor(); markModes();
    st.frame = "project:" + slug; st.ready = false;
    $("[data-preview]").src = "project.html?p=" + encodeURIComponent(slug) + "&preview=1";
    listImages(slug);
    saveDraft(); drawSide(); fitFrame();
  }

  /* ---------- preview ---------- */
  var sendTimer = null;
  function sendPreview(scroll) {
    clearTimeout(sendTimer);
    sendTimer = setTimeout(function () {
      var w = $("[data-preview]").contentWindow;
      if (!w || !st.ready) return;
      if (st.mode === "front") w.postMessage({ type: "works-front", site: D(), front: st.front, select: selKey(), view: st.front === "timeline" ? st.tlView : "front" }, location.origin);
      if (st.mode === "project") {
        w.postMessage({ type: "works-layout", project: P() }, location.origin);
        w.postMessage({ type: "works-layout-select", index: st.sel.project, scroll: !!scroll }, location.origin);
      }
    }, 90);
  }
  function selIndex() { var v = st.sel[st.front]; return v == null ? -1 : v; }
  /* what the preview marks: a front page item's place, or in All projects and on a group page a work id */
  function selKey() {
    if (st.front !== "timeline" || st.tlView === "front") return selIndex();
    return st.tlView === "all" ? st.sel.all || "" : st.sel.grp[viewGroup()] || "";
  }
  /* the group whose page the preview shows, "" when it shows another view */
  function viewGroup() { return st.tlView.indexOf("group:") === 0 ? st.tlView.slice(6) : ""; }
  /* show a theme in the preview (it is also remembered for the site in this browser) */
  function previewTheme(t) {
    var w = $("[data-preview]").contentWindow;
    try { if (w && w.SITE_THEMES) w.SITE_THEMES.set(t); } catch (e) {}
  }
  function sendSelect() {
    var w = $("[data-preview]").contentWindow;
    if (w && st.ready && st.mode === "front") w.postMessage({ type: "works-front-select", index: selKey() }, location.origin);
  }
  window.addEventListener("message", function (e) {
    if (e.origin !== location.origin || !e.data) return;
    var d = e.data;
    if (d.type === "works-front-ready" && st.mode === "front") { st.ready = true; sendPreview(); }
    if (d.type === "works-layout-ready" && st.mode === "project") { st.ready = true; sendPreview(); }
    if (d.type === "works-front-pick" && st.mode === "front" && d.front === st.front && (!d.view || d.view === "front")) {
      st.sel[st.front] = d.index; typing = null; drawSide(); sendSelect();
      var insp = $(".l-inspector:not(.l-ta):not(.l-tg)"); if (insp) reveal(insp, true); else scrollToSel();
    }
    if (d.type === "works-front-pick" && st.mode === "front" && st.front === "timeline" && d.view === "all" && d.id) pickOn(scopeAll(), d.id, true);
    if (d.type === "works-front-pick" && st.mode === "front" && st.front === "timeline" && d.view === "group" && d.id && viewGroup()) pickOn(scopeGroup(viewGroup()), d.id, true);
    if (d.type === "works-layout-pick" && st.mode === "project") selectBlock(d.index === "header" || d.index === "intro" ? "header" : +d.index, false);
  });
  function fitFrame() {
    if (st.mode === "home") return;
    var d = DEVICES.filter(function (x) { return x.id === st.device; })[0] || DEVICES[1];
    $$("[data-device]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.device === d.id)); });
    var stage = $("[data-stage]"), frame = $("[data-frame]"), iframe = $("[data-preview]");
    var availW = stage.clientWidth - 48, availH = stage.clientHeight - 84;
    // the frame keeps the device's true width and height (so the page sees a real
    // screen of that size) and is scaled down to fit the stage
    var k = Math.min(1, availW / d.w, availH / d.h);
    iframe.style.width = d.w + "px"; iframe.style.height = d.h + "px"; iframe.style.transform = "scale(" + k + ")";
    frame.style.width = d.w * k + "px"; frame.style.height = d.h * k + "px";
    $("[data-device-label]").textContent = d.label + " · " + d.w + " px wide" + (k < 1 ? " · shown at " + Math.round(k * 100) + "%" : "") +
      (st.mode === "front" ? " · click an item to select it" : "");
  }

  /* ---------- side panel ---------- */
  function drawSide() {
    var side = $("[data-side]"), keep = side.scrollTop;
    if (st.mode === "front") side.innerHTML = ({ shelf: shelfPanel, contents: contentsPanel, timeline: timelinePanel })[st.front]();
    else if (st.mode === "project") side.innerHTML = projectPanel();
    else return;
    side.scrollTop = keep;
    if (st.mode === "front") wireFront(side); else wireProject(side);
    markModes(); status();
  }
  function scrollToSel() { reveal($('[data-sel-row="' + selIndex() + '"]')); }
  /* bring el into view by scrolling the side panel only (scrollIntoView would also move the page);
     start: to the top of the panel. On narrow screens the panel does not scroll, the page does. */
  function reveal(el, start) {
    var side = $("[data-side]");
    if (!el || !side) return;
    if (side.scrollHeight <= side.clientHeight + 1) { el.scrollIntoView({ block: start ? "start" : "nearest" }); return; }
    var r = el.getBoundingClientRect(), b = side.getBoundingClientRect();
    if (start || r.top < b.top) side.scrollTop += r.top - b.top - 8;
    else if (r.bottom > b.bottom) side.scrollTop += r.bottom - b.bottom + 8;
  }

  function seg(name, options, value, cls) {
    return '<div class="l-seg ' + (cls || "") + '" role="radiogroup">' + options.map(function (o) {
      return "<label" + (o[2] ? ' title="' + attr(o[2]) + '"' : "") + '><input type="radio" name="' + name + '" value="' + attr(o[0]) + '"' + (String(o[0]) === String(value) ? " checked" : "") + "><span>" + esc(o[1]) + "</span></label>";
    }).join("") + "</div>";
  }
  function fld(label, inner, hint) {
    return '<div class="m-field"><span class="m-label">' + label + "</span>" + inner + (hint ? '<span class="m-hint">' + hint + "</span>" : "") + "</div>";
  }
  function txt(key, value, ph) { return '<input data-k="' + key + '" value="' + attr(value) + '" placeholder="' + attr(ph || "") + '">'; }
  function area(key, value, rows, ph) { return '<textarea data-k="' + key + '" rows="' + (rows || 4) + '" placeholder="' + attr(ph || "") + '">' + esc(value || "") + "</textarea>"; }

  /* ---------- front page panels ---------- */
  function works() { return D().works || []; }
  function workInfo(e) {
    var id = S.entryId(e), p = e.project && !S.isURL(e.project) ? st.draft[e.project] || {} : {};
    var sh = Object.assign({}, p.shelf || {}, e.shelf || {});
    return { id: id, title: e.title || p.title || id, art: sh.art || "", year: e.year || p.year || "", category: e.category || p.category || "",
      subtitle: e.subtitle || p.subtitle || "", kind: e.project ? (S.isURL(e.project) ? "remote" : "project") : (e.type || "website"), hidden: !!e.hidden };
  }
  function infoById(id) { var e = works().filter(function (w) { return S.entryId(w) === id; })[0]; return e ? workInfo(e) : null; }
  function arts() { return Object.keys(window.Covers.LABELS).filter(function (k) { return window.Covers.has(k); }).map(function (k) { return [k, window.Covers.LABELS[k]]; }); }
  function sel(name, options, value, extra) {
    return '<select name="' + name + '" ' + (extra || "") + ">" + options.map(function (o) {
      return '<option value="' + attr(o[0]) + '"' + (String(o[0]) === String(value) ? " selected" : "") + ">" + esc(o[1]) + "</option>";
    }).join("") + "</select>";
  }
  function frontHead(style) {
    var live = S.liveFront(D()) === style;
    return '<div class="l-sec"><div class="l-sec-head"><h2>' + S.FRONT_NAMES[style] + "</h2>" +
      (live ? '<span class="l-live">Front page now</span>' : '<button type="button" class="m-btn m-small" data-make-live>Make this the front page</button>') + "</div>" +
      '<p class="m-hint">' + STYLE_TEXT[style] + (live ? "" : " Visitors see " + S.FRONT_NAMES[S.liveFront(D())].toLowerCase() + " until you make this the front page and upload.") + "</p></div>";
  }
  function listRow(i, kind, title, sub, extra, opts) {
    opts = opts || {};
    return '<li class="l-item' + (st.sel[st.front] === i ? " is-sel" : "") + (opts.dim ? " is-hidden" : "") + '" data-sel-row="' + i + '"' + (opts.drag !== false ? ' draggable="true" data-drag="' + i + '"' : "") + ">" +
      (opts.drag !== false ? '<span class="m-grip" aria-hidden="true">&#8942;&#8942;</span>' : '<span class="l-yr">' + esc(opts.year || "") + "</span>") +
      '<span class="l-kind">' + esc(kind) + "</span>" + '<span class="l-what">' + esc(title) + (sub ? ' <span class="m-muted">' + esc(sub) + "</span>" : "") + "</span>" +
      '<span class="l-row-btns">' + (extra || "") + '<button type="button" class="m-icon" data-up="' + i + '" aria-label="Move up">&#8593;</button><button type="button" class="m-icon" data-down="' + i + '" aria-label="Move down">&#8595;</button></span></li>';
  }

  function shelfPanel() {
    var s = D(), c = s.carousel = s.carousel || [], on = {};
    c.forEach(function (id) { on[id] = 1; });
    var off = works().filter(function (e) { return !on[S.entryId(e)] && !e.hidden; });
    return frontHead("shelf") +
      '<div class="l-sec"><div class="l-sec-head"><h2>Books on the shelf</h2><span class="m-muted">' + c.length + "</span></div>" +
      '<ol class="l-list" data-list>' + c.map(function (id, i) {
        var it = infoById(id);
        return listRow(i, String(i + 1).padStart(2, "0"), it ? it.title : id + " (not in the works)", it ? it.category : "", '<button type="button" class="m-icon" data-off="' + i + '" aria-label="Take off the shelf" title="Take off the shelf">&#215;</button>', { dim: !it || it.hidden });
      }).join("") + "</ol>" +
      (off.length ? '<div class="l-add">' + sel("shelf-add", [["", "Put a work on the shelf..."]].concat(off.map(function (e) { var it = workInfo(e); return [it.id, it.title]; })), "", "data-shelf-add") + "</div>" : "") +
      '<p class="m-hint">Drag or use the arrows. Click a book in the preview to find it here. A work leaves the shelf but stays in the work list.</p></div>' +
      '<div class="l-sec"><h3 class="l-h3">Motion</h3>' +
      fld("Turn to the next book every", '<span class="l-unit"><input type="number" min="0" step="0.5" data-num="autoplaySeconds" value="' + attr(s.autoplaySeconds != null ? s.autoplaySeconds : 3.5) + '"> seconds</span>', "0 stops the shelf from turning by itself. The preview here stays still; the site turns.") +
      '<p class="m-hint">The look of the books (turn, perspective, spine) is in <a href="book.html">Book effect</a>; the drawings on the covers in <a href="covers.html?front=shelf">Cover animation</a>.</p></div>' +
      everyStyle();
  }
  /* swatches to click, and a picker for any colour; "" stands for the accent when offered */
  function swatches(name, list, cur, withAccent) {
    cur = (cur || "").toLowerCase();
    return '<div class="l-swatches" role="group">' +
      (withAccent ? '<button type="button" class="l-sw is-accent' + (!cur ? " is-on" : "") + '" data-' + name + '="" title="The accent colour"><span>Accent</span></button>' : "") +
      list.map(function (c) { return '<button type="button" class="l-sw' + (cur === c ? " is-on" : "") + '" data-' + name + '="' + c + '" style="--sw:' + c + '" title="' + c + '" aria-label="' + c + '"></button>'; }).join("") +
      '<label class="l-sw l-sw-pick" title="Any colour"><input type="color" data-' + name + '-pick value="' + (cur || "#c4512f") + '" aria-label="Any colour"></label></div>';
  }
  function themeNow() { return st.accentTheme || (window.SITE_THEMES && window.SITE_THEMES.current) || "trace"; }
  /* settings for every front style: the accent colour (per theme) and the work list button */
  function everyStyle() {
    var s = D(), map = s.accent || {}, th = themeNow(), own = S.isHex(map[th]) ? map[th] : "", cur = own || THEME_ACCENT[th] || "";
    return '<div class="l-sec"><h3 class="l-h3">For every style</h3>' +
      fld("Accent colour", seg("acc-theme", THEME_NAMES, th) + swatches("acc", ACCENTS, cur) +
        '<div class="l-acc-now"><span class="l-sw-dot" style="--sw:' + cur + '"></span><code>' + esc(cur) + "</code> " +
        (own ? '<button type="button" class="m-btn m-small" data-acc-reset>Back to the theme\'s own</button>' : '<span class="m-muted">the theme\'s own</span>') + "</div>",
        "One accent on every page: the timeline, links, the live part of each drawing. Each theme keeps its own; picking a theme here shows it in the preview.") +
      '<label class="m-check"><input type="checkbox" data-bool="showIndex"' + (s.showIndex !== false ? " checked" : "") + "> Work list button under the front page</label></div>";
  }

  function contentsPanel() {
    var s = D(), conf = s.contents = s.contents || { title: "Contents", cards: [] };
    if (!Array.isArray(conf.cards)) conf.cards = [];
    var cards = conf.cards, i = st.sel.contents, c = cards[i];
    return frontHead("contents") +
      '<div class="l-sec"><h3 class="l-h3">Page</h3>' +
      fld("Heading", '<input data-ct="title" value="' + attr(conf.title) + '" placeholder="Contents">') +
      fld("Cards in a row", seg("ct-columns", [["auto", "Auto"], [4, "4"], [5, "5"], [6, "6"], [7, "7"], [8, "8"]], conf.columns || "auto"), "On wide screens. Auto fits up to eight in one row, or two even rows. Tablets show four, phones two.") +
      fld("Numbers", seg("ct-numbers", [["alternate", "Alternate"], ["top", "All at the top"], ["bottom", "All at the bottom"]], conf.numbers || "alternate")) +
      fld("Drafting grid behind the page", seg("ct-grid", [["1", "On"], ["0", "Off"]], conf.grid === false ? "0" : "1")) + "</div>" +
      '<div class="l-sec"><div class="l-sec-head"><h2>Cards</h2><button type="button" class="m-btn m-small" data-addcard>Add a card</button></div>' +
      '<ol class="l-list" data-list>' + cards.map(function (cd, k) {
        return listRow(k, (k + 1) + ".", cd.title || "(no title)", opensText(cd));
      }).join("") + "</ol></div>" +
      (c ? '<div class="l-sec l-inspector"><div class="l-sec-head"><h2>Card ' + (i + 1) + '</h2><span class="m-row-btns"><button type="button" class="m-btn m-small" data-dupcard>Duplicate</button><button type="button" class="m-btn m-small m-ghost-bad" data-delcard>Delete</button></span></div>' +
        fld("Title", '<input data-card="title" value="' + attr(c.title) + '">') +
        fld("Drawing", sel("card-art", arts(), c.art || "web", "data-card-art")) +
        fld("Lines under the title", '<textarea data-card="lines" rows="3" placeholder="Up to three short lines">' + esc((c.lines || []).join("\n")) + "</textarea>", "One per line. Empty, with nothing to open, shows In preparation.") +
        '<div class="m-field"><span class="m-label">Opens</span><div class="m-chips">' + works().map(function (e) {
          var id = S.entryId(e), onIt = (c.works || []).indexOf(id) >= 0;
          return '<label class="m-chip' + (onIt ? " is-on" : "") + '"><input type="checkbox" data-card-work value="' + attr(id) + '"' + (onIt ? " checked" : "") + "><span>" + esc(workInfo(e).title) + "</span></label>";
        }).join("") + '</div><span class="m-hint">One work opens it directly; several open a page of their own cards (index.html?group=' + esc(c.id) + ").</span></div>" +
        fld("Or a web address", '<input data-card="url" value="' + attr(c.url) + '" placeholder="https://">', "Used instead of the works when filled.") +
        '<p class="m-hint">Drawing size and speed for the cards: <a href="covers.html?front=contents">Cover animation</a>.</p></div>'
        : '<div class="l-sec"><p class="m-muted">Select a card in the list or click it in the preview.</p></div>') +
      everyStyle();
  }
  function opensText(c) {
    if (c.url) return c.url.replace(/^https?:\/\//, "").replace(/\/$/, "");
    var n = (c.works || []).length;
    return n === 1 ? (infoById(c.works[0]) || {}).title || c.works[0] : n ? n + " works" : "in preparation";
  }

  /* ---------- timeline ---------- */
  var YEAR_OK = /^\d{4}(-(\d{2}|\d{4}))?$/;
  function tlConf() {
    var s = D(), conf = s.timeline = s.timeline || { title: "Timeline", items: [] };
    if (!Array.isArray(conf.items)) conf.items = [];
    if (!Array.isArray(conf.phases)) conf.phases = [];
    return conf;
  }
  function tlOrder(conf) { return conf.order === "newest" || conf.order === "oldest" ? conf.order : "listed"; }
  function itemYear(it, w) { return window.Timeline.years(it.year != null && it.year !== "" ? it.year : w ? w.year : ""); }
  function opensOf(it) { return it.work ? "work" : Array.isArray(it.works) ? "group" : it.url ? "url" : "none"; }
  /* the items in the order the page shows them */
  function timelineSorted(conf) {
    var rows = conf.items.map(function (it, k) { var w = it.work ? infoById(it.work) : null; return { it: it, k: k, w: w, y: itemYear(it, w) }; });
    var order = tlOrder(conf);
    if (order === "listed") return rows;
    function dated(r) { return !!(r.y && r.y.from != null); }
    return rows.slice().sort(function (a, b) {
      if (!dated(a) || !dated(b)) return (!dated(a)) - (!dated(b)) || a.k - b.k;
      return order === "newest" ? (b.y.to - a.y.to) || (b.y.from - a.y.from) || a.k - b.k : (a.y.from - b.y.from) || (a.y.to - b.y.to) || a.k - b.k;
    });
  }
  function itemTitle(it, w) { return it.title || (w ? w.title : "") || (opensOf(it) === "none" ? "(milestone)" : "(no title)"); }
  function itemSub(it, w) {
    var o = opensOf(it), n = (it.works || []).length;
    return o === "work" ? (w ? "" : "work missing") : o === "group" ? "group of " + n : o === "url" ? it.url.replace(/^https?:\/\//, "").replace(/\/$/, "") : "milestone";
  }
  function timelinePanel() {
    var conf = tlConf(), order = tlOrder(conf), rows = timelineSorted(conf), k = st.sel.timeline, it = conf.items[k];
    var groups = groupItems();
    // a group page that is gone (deleted, or down to one work) falls back to the front page
    if (viewGroup() && !groups.some(function (g) { return g.id === viewGroup(); })) st.tlView = "front";
    if (viewGroup()) st.grp = viewGroup();
    if (!groups.some(function (g) { return g.id === st.grp; })) st.grp = groups.length ? groups[0].id : null;
    var single = {}; conf.items.forEach(function (x) { if (x.work) single[x.work] = 1; });
    var off = works().filter(function (e) { return !single[S.entryId(e)] && !e.hidden; });
    var all = conf.all || {}, hide = Array.isArray(all.hide) ? all.hide : ["awards"], lastYear = null;
    var drafts = conf.items.filter(function (x) { return x.draft; }).length + conf.phases.filter(function (x) { return x.draft; }).length;
    return frontHead("timeline") +
      '<div class="l-sec"><div class="l-sec-head"><h3 class="l-h3">Preview</h3>' + seg("tl-view", [["front", "Front page"], ["all", "All projects"]].concat(groups.map(function (g) { return ["group:" + g.id, g.title || g.id]; })), st.tlView) + "</div>" +
      (groups.length ? '<p class="m-hint">The pages of the groups are here too. Choose one to see it, then click a project in it to change it (Group pages, below).</p>' : "") + "</div>" +
      (drafts ? '<div class="l-sec"><p class="l-note">' + drafts + (drafts === 1 ? " item is" : " items are") + ' marked <span class="l-flag">to confirm</span> from an earlier version; check them and untick the mark.</p></div>' : "") +
      '<div class="l-sec"><h3 class="l-h3">Page</h3>' +
      '<div class="m-grid2">' + fld("Title", '<input data-tl="title" value="' + attr(conf.title) + '" placeholder="Timeline">') + fld("Line under the title", '<input data-tl="subtitle" value="' + attr(conf.subtitle) + '" placeholder="Selected works">') + "</div>" +
      fld("Order", seg("tl-order", [["listed", "As listed"], ["newest", "Newest first"], ["oldest", "Oldest first"]], order), "As listed keeps the order below (drag to change). The others sort by year: newest by the last year of a range, oldest by the first.") +
      fld("Items in a row, at most", seg("tl-perRow", [["auto", "Auto"], [4, "4"], [5, "5"], [6, "6"], [7, "7"], [8, "8"]], conf.perRow || "auto"), "Auto fits the screen and keeps rows even: seven in one row on a wide screen, two on a phone.") +
      spacingField(conf) +
      fld("Year heading for items without a year", '<input data-tl="otherLabel" value="' + attr(conf.otherLabel) + '" placeholder="None">', "Empty shows no heading over them.") +
      '<label class="m-check"><input type="checkbox" data-tl-btn' + (conf.allButton === "" ? "" : " checked") + "> A button to All projects, top right</label>" +
      (conf.allButton === "" ? "" : fld("Button text", '<input data-tl="allButton" value="' + attr(conf.allButton) + '" placeholder="All projects">')) + "</div>" +
      circlesSection(conf) +
      '<div class="l-sec"><div class="l-sec-head"><h2>Front page items</h2><span class="m-muted">' + conf.items.length + "</span></div>" +
      '<ol class="l-list l-tl-list"' + (order === "listed" ? " data-list" : "") + ">" + rows.map(function (r, i) {
        var y = r.y ? r.y.label : "", head = order !== "listed" && y !== lastYear;
        lastYear = y;
        return (head ? '<li class="l-year-head">' + esc(y || conf.otherLabel || "No year") + "</li>" : "") +
          listRow(r.k, order === "listed" ? S.pad(i) : ({ xs: "XS", s: "S", m: "M", l: "L", xl: "XL" })[r.it.size] || "M", itemTitle(r.it, r.w), [order === "listed" ? y : "", itemSub(r.it, r.w)].filter(Boolean).join(" · "),
            r.it.draft ? '<span class="l-flag" title="Year to confirm">?</span>' : "", { drag: order === "listed", year: "", dim: r.it.hidden || (r.it.work && !r.w) });
      }).join("") + "</ol>" +
      '<div class="l-add">' + (off.length ? sel("tl-add", [["", "Add a work..."]].concat(off.map(function (e) { var w = workInfo(e); return [w.id, w.title + (w.year ? " (" + w.year + ")" : "")]; })), "", "data-tl-add") : "") +
      '<button type="button" class="m-btn m-small" data-tl-new="group">Add a group</button><button type="button" class="m-btn m-small" data-tl-new="url">Add a link</button><button type="button" class="m-btn m-small" data-tl-new="none">Add a milestone</button></div>' +
      '<p class="m-hint">' + (order === "listed" ? "Drag or use the arrows to change the order." : "Items follow their years; the arrows change the order within a year.") + " Click an item in the preview to select it.</p></div>" +
      (it ? timelineInspector(it, k) : '<div class="l-sec"><p class="m-muted">Select an item in the list or click it in the preview.</p></div>') +
      groupSection(groups) +
      '<div class="l-sec"><div class="l-sec-head"><h2>All projects</h2><span class="m-muted">index.html?all=1</span></div>' +
      '<p class="m-hint">Every work by year, opened by the button. Works without a year sit at the end.</p>' +
      '<div class="m-grid2">' + fld("Title", '<input data-tla="title" value="' + attr(all.title) + '" placeholder="All projects">') + fld("Line under the title", '<input data-tla="subtitle" value="' + attr(all.subtitle) + '" placeholder="Every work, newest first">') + "</div>" +
      fld("Order", seg("tla-order", [["newest", "Newest first"], ["oldest", "Oldest first"]], all.order === "oldest" ? "oldest" : "newest")) +
      fld("Year heading for works without a year", '<input data-tla="otherLabel" value="' + attr(all.otherLabel) + '" placeholder="Other works">') + "</div>" +
      pageProject(scopeAll()) +
      '<div class="l-sec"><div class="m-field"><span class="m-label">Left out of All projects</span><div class="m-chips">' + works().filter(function (e) { return !e.hidden; }).map(function (e) {
        var id = S.entryId(e), out = hide.indexOf(id) > -1;
        return '<label class="m-chip' + (out ? " is-on" : "") + '"><input type="checkbox" data-tla-hide value="' + attr(id) + '"' + (out ? " checked" : "") + "><span>" + esc(workInfo(e).title) + "</span></label>";
      }).join("") + '</div><span class="m-hint">Ticked works are left out. The site manager (Works, All projects) switches the same thing.</span></div></div>' +
      '<div class="l-sec"><div class="l-sec-head"><h2>Phases</h2><button type="button" class="m-btn m-small" data-addphase>Add a phase</button></div>' +
      '<p class="m-hint">Optional labels written in the grey bar over the years they span, such as studies or practice. With none, the bar is a thin line.</p>' +
      conf.phases.map(function (ph, i) {
        return '<div class="l-phase"><input data-ph="' + i + '" data-pk="label" value="' + attr(ph.label) + '" placeholder="Label" aria-label="Label">' +
          '<input type="number" data-ph="' + i + '" data-pk="from" value="' + attr(ph.from) + '" placeholder="From" aria-label="From year">' +
          '<input type="number" data-ph="' + i + '" data-pk="to" value="' + attr(ph.to) + '" placeholder="To" aria-label="To year">' +
          '<button type="button" class="m-icon" data-phdel="' + i + '" aria-label="Remove phase">&#215;</button></div>';
      }).join("") + "</div>" +
      everyStyle();
  }
  function circlesSection(conf) {
    var c = conf.circle || {}, n = Object.keys(st.logos).length, logos = c.content !== "drawings";
    var op = Math.round(window.Timeline.lineOpacity(conf.line) * 100);
    return '<div class="l-sec"><h3 class="l-h3">Circles and lines</h3>' +
      fld("Style", seg("tl-cstyle", [["fill", "Filled"], ["outline", "Outline"]], c.style === "outline" ? "outline" : "fill"), "Filled: the logo in the page colour. Outline: a ring, with the logo in the ring's colour.") +
      fld("Colour", swatches("tlc", CIRCLES, S.isHex(c.color) ? c.color : "", true), "For the circles, their lines and the year marks. Accent follows the accent colour (For every style, below).") +
      fld("Line opacity", '<div class="l-drop"><input type="range" min="0" max="100" step="5" data-tl-line value="' + op + '" aria-label="Line opacity">' +
        '<span class="l-unit"><input type="number" min="0" max="100" data-tl-linen value="' + op + '" aria-label="Percent"> %</span></div>',
        "The dashed lines from the bar down to the circles: 100% is solid, lower fades them, 0 hides them.") +
      fld("Inside the circles", seg("tl-ccontent", [["logos", "Logos"], ["drawings", "Animated drawings"]], logos ? "logos" : "drawings"),
        logos ? n + ' logos in the <code>logos</code> folder of the repository, one per item or work: <code>logos/kybele.svg</code>. To use your own, replace a file with your design under the same name (SVG or PNG, transparent background). An item without a logo shows its animated drawing.' : "The animated line drawings, as on the book covers.") +
      (logos ? fld("Logo colours", seg("tl-clogo", [["auto", "Match the circle"], ["original", "As designed"]], c.logoColors === "original" ? "original" : "auto"),
        "Match the circle uses each logo as a stencil, so one design works filled, outlined and in every theme. As designed keeps the file's own colours.") : "") + "</div>";
  }
  /* the spacing the preview shows now, in px on a wide screen (written there by assets/timeline.js),
     so that leaving Fill the width starts where the page already is */
  function shownSpacing() {
    var R = window.Timeline.SPACING;
    try {
      var w = $("[data-preview]").contentDocument.querySelector(".tl-wrap"), v = w ? parseFloat(w.getAttribute("data-step")) : NaN;
      if (v > 0) return Math.max(R[0], Math.min(R[1], Math.floor(v)));
    } catch (e) {}
    return 200;
  }
  function spacingField(conf) {
    var R = window.Timeline.SPACING, v = parseFloat(conf.spacing), fill = isNaN(v), px = fill ? "" : Math.max(R[0], Math.min(R[1], Math.round(v)));
    return fld("Spacing between projects", '<div class="l-drop"><input type="range" min="' + R[0] + '" max="' + R[1] + '" step="1" data-tl-space value="' + (fill ? shownSpacing() : px) + '"' + (fill ? ' class="is-auto"' : "") + ' aria-label="Spacing between projects">' +
      '<span class="l-unit"><input type="number" min="' + R[0] + '" max="' + R[1] + '" data-tl-spacen value="' + attr(px) + '" placeholder="fill" aria-label="Pixels"> px</span>' +
      '<label class="m-check"><input type="checkbox" data-tl-spacefill' + (fill ? " checked" : "") + "> Fill the width</label></div>",
      "From one project to the next, in px on a wide screen. Fill the width spreads them across the page. A set spacing centres the timeline at the width it needs, title and button included; projects that do not fit start a new row. Phones always fill the width, and All projects uses the same spacing. Wide screen (above the preview) shows a 1920 px screen.");
  }
  function itemArt(it, w) { return it.art || (w && w.art) || (Array.isArray(it.works) ? "graph" : "web"); }
  /* pre: "tl" for a front page item, "ta" for a project in All projects */
  function logoField(it, w, pre) {
    pre = pre || "tl";
    var conf = tlConf(), c = conf.circle || {}, auto = window.Timeline.logoOf({ id: it.id, work: it.work || "", logo: "" }, st.logos);
    var files = Object.keys(st.logos).map(function (id) { return st.logos[id]; }).sort();
    return fld("Logo", sel(pre + "-logo", [["", "Automatic: " + (auto || "none, the drawing shows")]].concat(files.map(function (f) { return [f, f]; })), it.logo || "", "data-" + pre + "-logo") +
      '<div class="l-logo-row"><button type="button" class="m-btn m-small" data-' + pre + '-svg>Download the drawing as SVG</button>' + (c.content === "drawings" ? '<span class="m-muted">The circles show drawings now (Circles and lines, above).</span>' : "") + "</div>",
      "Automatic uses <code>logos/" + esc(it.id || "") + ".svg</code>, or the logo of its work. The drawing as SVG is a start for a design of your own.");
  }
  function timelineInspector(it, k) {
    var w = it.work ? infoById(it.work) : null, opens = opensOf(it);
    var y = it.year != null ? String(it.year) : "", yw = w && w.year ? String(w.year) : "";
    var yHint = y && !YEAR_OK.test(y) ? '<span class="l-warn">Use four digits, such as 2021, or a range with a hyphen, such as 2024-25.</span>'
      : opens === "work" && yw ? "Empty uses the work's year, " + esc(yw) + "." : "Such as 2021, or a range: 2024-25 or 2014-2020. Empty: no year.";
    var D2 = window.Timeline.DROPS, auto = it.drop === undefined || it.drop === "auto" || (isNaN(parseFloat(it.drop)) && D2[it.drop] == null);
    var px = auto ? "" : D2[it.drop] != null ? D2[it.drop] : Math.max(0, Math.min(600, parseFloat(it.drop)));
    var groupWorks = it.works || [];
    return '<div class="l-sec l-inspector"><div class="l-sec-head"><h2>' + esc(itemTitle(it, w)) + '</h2><span class="m-row-btns">' +
      '<button type="button" class="m-btn m-small" data-tlhide>' + (it.hidden ? "Show" : "Hide") + '</button><button type="button" class="m-btn m-small" data-tldup>Duplicate</button><button type="button" class="m-btn m-small m-ghost-bad" data-tldel>Delete</button></span></div>' +
      fld("Opens", seg("ti-opens", [["work", "One work"], ["group", "A group"], ["url", "A web address"], ["none", "Nothing"]], opens),
        { work: "Its page or site.", group: "A timeline of the works in the group, newest first (index.html?group=" + esc(it.id || "") + ").", url: "Any address, such as another site of yours.", none: "A milestone, with no link." }[opens]) +
      (opens === "work" ? fld("Work", sel("tl-work", works().map(function (e) { var x = workInfo(e); return [x.id, x.title + (x.hidden ? " (hidden)" : "")]; }), it.work, "data-tl-work")) : "") +
      (opens === "group" ? '<div class="m-field"><span class="m-label">Works in the group</span><div class="m-chips">' + works().map(function (e) {
        var id = S.entryId(e), on = groupWorks.indexOf(id) > -1;
        return '<label class="m-chip' + (on ? " is-on" : "") + '"><input type="checkbox" data-tl-gw value="' + attr(id) + '"' + (on ? " checked" : "") + "><span>" + esc(workInfo(e).title) + "</span></label>";
      }).join("") + "</div>" + (it.id && groupWorks.length > 1 ? '<div class="l-logo-row"><button type="button" class="m-btn m-small" data-tl-page="' + attr(it.id) + '">Arrange its page</button></div>' +
        '<span class="m-hint">Its own page shows these works by year. Arrange its page to give each one its circle, line and texts there.</span>' : '<span class="m-hint">With two or more works it opens a page of its own.</span>') + "</div>" : "") +
      (opens === "url" || opens === "work" ? fld(opens === "url" ? "Web address" : "Web address instead", '<input data-ti="url" value="' + attr(it.url) + '" placeholder="' + (opens === "work" ? "Empty opens the work itself" : "https://") + '">') : "") +
      fld("Title", '<input data-ti="title" value="' + attr(it.title) + '" placeholder="' + attr(w ? w.title : "") + '">', opens === "work" ? "Empty uses the work's title." : "") +
      fld("Year", '<input data-ti="year" value="' + attr(y) + '" placeholder="' + attr(yw || "2024-25") + '">', yHint) +
      fld("Lines under the title", '<textarea data-ti="lines" rows="3" placeholder="' + attr(w ? [w.category, w.subtitle].filter(Boolean).join("\n") : opens === "group" ? groupWorks.length + " works" : "Up to three short lines") + '">' + esc((it.lines || []).join("\n")) + "</textarea>",
        opens === "work" ? "Empty uses the work's category and description." : "One per line, up to three.") +
      fld("Drawing", sel("tl-art", [["", w && w.art ? "The work's drawing (" + w.art + ")" : "Browser window"]].concat(arts()), it.art || "", "data-tl-art")) +
      fld("Circle", seg("ti-size", SIZE_NAMES, it.size || "m")) +
      logoField(it, w) +
      fld("Line down from the bar", '<div class="l-drop"><input type="range" min="0" max="600" step="2" data-ti-drop value="' + (auto ? 60 : px) + '"' + (auto ? ' class="is-auto"' : "") + ' aria-label="Line length">' +
        '<span class="l-unit"><input type="number" min="0" max="600" data-ti-dropn value="' + attr(px) + '" placeholder="auto" aria-label="Pixels"> px</span>' +
        '<label class="m-check"><input type="checkbox" data-ti-dropauto' + (auto ? " checked" : "") + "> Auto</label></div>",
        "On a wide screen; smaller screens shorten it, and phones keep long lines short. Auto staggers the items by their place.") +
      '<p class="m-hint">The drawing\'s size and speed in the circles: <a href="covers.html?front=timeline">Cover animation</a>.</p></div>';
  }

  /* ---------- All projects and the group pages: a project's own settings on one of them
     (timeline.all.items[work id]; for a group, its item's page.items[work id]) ---------- */
  var DASHES = new RegExp("\\s*[" + String.fromCharCode(8211, 8212) + "]\\s*", "g");   // long dashes in a year become hyphens
  function allOf(conf) { return conf.all && typeof conf.all === "object" ? conf.all : {}; }
  function ownOf(a, id) {
    var m = a.items, o = m && typeof m === "object" && !Array.isArray(m) ? m[id] : null;
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  }
  /* the groups with a page of their own: front page items with an id and two or more works */
  function groupItems() { return tlConf().items.filter(function (it) { return it && it.id && Array.isArray(it.works) && it.works.length > 1; }); }
  function groupItem(s, gid) { return ((s.timeline || {}).items || []).filter(function (it) { return it && it.id === gid && Array.isArray(it.works); })[0] || null; }
  /* All projects as the page shows it: every work not hidden or left out, with its own year, in the page's order */
  function allRows() {
    var a = allOf(tlConf()), hide = Array.isArray(a.hide) ? a.hide : ["awards"];
    var rows = works().filter(function (e) { return !e.hidden && hide.indexOf(S.entryId(e)) < 0; }).map(function (e, k) {
      var w = workInfo(e), o = ownOf(a, w.id);
      return { k: k, id: w.id, w: w, o: o, y: window.Timeline.years(o.year != null && o.year !== "" ? o.year : w.year) };
    });
    return window.Timeline.sortBy(rows, a.order || "newest", a.sequence);
  }
  /* a group's page as it shows: its works that are not hidden, in the page's order */
  function groupRows(gid) {
    var g = groupItem(D(), gid), pg = window.Timeline.pageOf(g), a = allOf(tlConf());
    var rows = (g ? g.works : []).map(infoById).filter(function (w) { return w && !w.hidden; }).map(function (w, k) {
      var o = ownOf(pg, w.id);
      return { k: k, id: w.id, w: w, o: o, y: window.Timeline.years(o.year != null && o.year !== "" ? o.year : w.year) };
    });
    return window.Timeline.sortBy(rows, pg.order || a.order || "newest", pg.sequence);
  }
  /* one page of projects for the panel. pre: the prefix of its fields; conf(s): where its settings are
     written (made when missing); tidy(s): drops what is left empty */
  function scopeAll() {
    return { kind: "all", pre: "ta", view: "all", name: "All projects", rows: allRows,
      get: function () { return st.sel.all; }, set: function (id) { st.sel.all = id || null; },
      conf: function (s) { s.timeline.all = s.timeline.all || {}; return s.timeline.all; }, tidy: function () {},
      only: "For All projects only: the work itself, its page and the front page keep their own.",
      pick: "Or click it in the preview, with Preview (at the top) on All projects. Each project can have its own circle, line, logo and texts there." };
  }
  function scopeGroup(gid) {
    var g = groupItem(D(), gid), name = g ? g.title || gid : gid;
    return { kind: "group", pre: "tg", view: "group:" + gid, gid: gid, name: name, rows: function () { return groupRows(gid); },
      get: function () { return st.sel.grp[gid]; }, set: function (id) { if (id) st.sel.grp[gid] = id; else delete st.sel.grp[gid]; },
      conf: function (s) { var it = groupItem(s, gid) || {}; it.page = it.page && typeof it.page === "object" && !Array.isArray(it.page) ? it.page : {}; return it.page; },
      tidy: function (s) { var it = groupItem(s, gid); if (it && it.page && !Object.keys(it.page).length) delete it.page; },
      only: "For this page only: the work itself, All projects and the front page keep their own.",
      pick: "Or click it in the preview, with Preview (at the top) on " + esc(name) + ". Each project can have its own circle, line, logo and texts on this page." };
  }
  function yearOf(r) { return r && r.y ? r.y.label : ""; }
  /* the pages of the groups: one at a time, its line, order and heading, then its projects */
  function groupSection(groups) {
    if (!groups.length || !st.grp) return "";
    var g = groupItem(D(), st.grp), pg = window.Timeline.pageOf(g), a = allOf(tlConf());
    var order = (pg.order || a.order) === "oldest" ? "oldest" : "newest";
    return '<div class="l-sec l-gp"><div class="l-sec-head"><h2>Group pages</h2><span class="m-muted">index.html?group=' + esc(st.grp) + "</span></div>" +
      '<p class="m-hint">The page a group opens: its works by year. Works without a year sit at the end.</p>' +
      fld("Group", seg("tg-group", groups.map(function (x) { return [x.id, x.title || x.id]; }), st.grp), "Choosing one shows its page in the preview.") +
      fld("Line under the title", '<input data-tgp="subtitle" value="' + attr(pg.subtitle) + '" placeholder="' + attr((g.lines || []).join(", ")) + '">', "Empty uses the lines of the group on the front page.") +
      fld("Order", seg("tgp-order", [["newest", "Newest first"], ["oldest", "Oldest first"]], order)) +
      fld("Year heading for works without a year", '<input data-tgp="otherLabel" value="' + attr(pg.otherLabel) + '" placeholder="' + attr(a.otherLabel != null ? a.otherLabel : "Other works") + '">', "Empty uses the heading of All projects.") +
      '<p class="m-hint">Its title, year and the works in it belong to the group on the front page: <button type="button" class="m-btn m-small" data-tg-item>Select the group</button></p></div>' +
      pageProject(scopeGroup(st.grp));
  }
  function pageProject(sc) {
    var rows = sc.rows(), i = -1, T = window.Timeline, pre = sc.pre;
    rows.forEach(function (x, j) { if (x.id === sc.get()) i = j; });
    var r = rows[i], name = function (x) { return x.o.title || x.w.title; };
    var html = '<div class="l-sec l-inspector l-' + pre + '"><div class="l-sec-head"><h2>' + (r ? S.pad(i) + " " + esc(name(r)) : "A project in " + esc(sc.name)) + "</h2>" +
      (r ? '<span class="m-row-btns">' + (Object.keys(r.o).length ? '<button type="button" class="m-btn m-small" data-' + pre + '-reset>Back to automatic</button>' : "") +
        '<button type="button" class="m-btn m-small" data-' + pre + '-out>' + (sc.kind === "group" ? "Take out of the group" : "Leave out") + "</button></span>" : "") + "</div>" +
      fld("Project", sel(pre + "-pick", [["", "Choose a project..."]].concat(rows.map(function (x, j) { return [x.id, S.pad(j) + "  " + name(x) + (x.y ? ", " + x.y.label : "")]; })), r ? r.id : "", "data-" + pre + "-pick"),
        r ? sc.only : sc.pick);
    if (!r) return html + "</div>";
    var o = r.o, w = r.w, y = o.year != null ? String(o.year) : "", yw = w.year ? String(w.year) : "", yl = yearOf(r);
    var yHint = y && !YEAR_OK.test(y) ? '<span class="l-warn">Use four digits, such as 2021, or a range with a hyphen, such as 2024-25.</span>'
      : yw ? "Empty uses the work's year, " + esc(yw) + ". A year here moves it on this page only." : "Such as 2021, or a range: 2024-25. Empty: no year, so it sits at the end.";
    var D2 = T.DROPS, auto = o.drop === undefined || o.drop === "auto" || (isNaN(parseFloat(o.drop)) && D2[o.drop] == null);
    var px = auto ? "" : D2[o.drop] != null ? D2[o.drop] : Math.max(0, Math.min(600, parseFloat(o.drop)));
    var autoDrop = T.AUTO[i % T.AUTO.length], autoSize = T.AUTO_SIZE[i % T.AUTO_SIZE.length], sizeName = "";
    SIZE_NAMES.forEach(function (s) { if (s[0] === autoSize) sizeName = s[1].toLowerCase(); });
    var canL = i > 0 && yearOf(rows[i - 1]) === yl, canR = i < rows.length - 1 && yearOf(rows[i + 1]) === yl;
    return html +
      fld("Title", '<input data-' + pre + '="title" value="' + attr(o.title) + '" placeholder="' + attr(w.title) + '">', "Empty uses the work's title.") +
      fld("Year", '<input data-' + pre + '="year" value="' + attr(y) + '" placeholder="' + attr(yw || "2024-25") + '">', yHint) +
      fld("Lines under the title", '<textarea data-' + pre + '="lines" rows="3" placeholder="' + attr([w.category, w.subtitle].filter(Boolean).join("\n")) + '">' + esc((o.lines || []).join("\n")) + "</textarea>",
        "Empty uses the work's category and description. One per line, up to three.") +
      fld("Web address instead", '<input data-' + pre + '="url" value="' + attr(o.url) + '" placeholder="Empty opens the work itself">') +
      fld("Drawing", sel(pre + "-art", [["", w.art ? "The work's drawing (" + w.art + ")" : "Browser window"]].concat(arts()), o.art || "", "data-" + pre + "-art")) +
      fld("Circle", seg(pre + "-size", [["auto", "Auto"]].concat(SIZE_NAMES), T.SIZES[o.size] ? o.size : "auto"), "Auto follows a pattern by place; here it is " + sizeName + ".") +
      logoField({ id: w.id, work: w.id, logo: o.logo }, w, pre) +
      fld("Line down from the bar", '<div class="l-drop"><input type="range" min="0" max="600" step="2" data-' + pre + '-drop value="' + (auto ? autoDrop : px) + '"' + (auto ? ' class="is-auto"' : "") + ' aria-label="Line length">' +
        '<span class="l-unit"><input type="number" min="0" max="600" data-' + pre + '-dropn value="' + attr(px) + '" placeholder="auto" aria-label="Pixels"> px</span>' +
        '<label class="m-check"><input type="checkbox" data-' + pre + '-dropauto' + (auto ? " checked" : "") + "> Auto</label></div>",
        "On a wide screen. Auto staggers the projects by their place; here " + autoDrop + " px.") +
      (canL || canR ? fld("Place within " + (yl || "the works without a year"), '<div class="l-logo-row"><button type="button" class="m-btn m-small" data-' + pre + '-move="-1"' + (canL ? "" : " disabled") + ">&#8592; Move left</button>" +
        '<button type="button" class="m-btn m-small" data-' + pre + '-move="1"' + (canR ? "" : " disabled") + ">Move right &#8594;</button></div>", "Among the projects of the same year; the years keep their order.") : "") +
      "</div>";
  }
  /* select a project of All projects or of a group page (from the picker, or clicked in the preview), showing that page in the preview */
  function pickOn(sc, id, fromPreview) {
    sc.set(id); typing = null;
    var show = !!id && st.tlView !== sc.view;
    if (show) st.tlView = sc.view;
    drawSide();
    if (show) { saveDraft(); sendPreview(); } else sendSelect();
    if (fromPreview) { var insp = $(".l-" + sc.pre); if (insp) reveal(insp, true); }
  }
  /* show a group's page in the preview and its settings in the panel */
  function openGroup(gid, scroll) {
    st.grp = gid; st.tlView = "group:" + gid; typing = null;
    saveDraft(); drawSide(); sendPreview();
    if (scroll) reveal($(".l-gp"), true);
  }

  /* ---------- front page panel events ---------- */
  function wireFront(side) {
    // for every style: the accent colour of the theme picked
    $$('input[name="acc-theme"]', side).forEach(function (r) { r.onchange = function () { st.accentTheme = r.value; previewTheme(r.value); drawSide(); }; });
    function setAccent(c, typing) { var th = themeNow(); change(function (s) { s.accent = s.accent || {}; s.accent[th] = c.toLowerCase(); }, typing ? { typing: "acc:" + th } : null); }
    $$("[data-acc]", side).forEach(function (b) { b.onclick = function () { setAccent(b.dataset.acc); }; });
    var accPick = $("[data-acc-pick]", side);
    if (accPick) { accPick.oninput = function () { setAccent(accPick.value, true); }; accPick.onchange = function () { drawSide(); }; }
    var accReset = $("[data-acc-reset]", side);
    if (accReset) accReset.onclick = function () { var th = themeNow(); change(function (s) { if (s.accent) { delete s.accent[th]; if (!Object.keys(s.accent).length) delete s.accent; } }); };
    var mk = $("[data-make-live]", side);
    if (mk) mk.onclick = function () { change(function (s) { s.front = st.front; }); toast(S.FRONT_NAMES[st.front] + " is now the front page in your draft. Save changes to make it live."); };
    var list = $("[data-list]", side);
    // rows: select, move, drag
    $$("[data-sel-row]", side).forEach(function (li) {
      li.onclick = function (e) {
        if (e.target.closest("button")) return;
        st.sel[st.front] = +li.dataset.selRow; typing = null;
        // a front page item shows the front page in the preview
        var show = st.front === "timeline" && st.tlView !== "front";
        if (show) st.tlView = "front";
        drawSide();
        if (show) { saveDraft(); sendPreview(); } else sendSelect();
      };
    });
    function arr() { var s = D(); return st.front === "shelf" ? s.carousel : st.front === "contents" ? s.contents.cards : s.timeline.items; }
    function move(i, d) {
      if (st.front === "timeline" && tlOrder(tlConf()) !== "listed") return moveInYear(i, d);
      var a = arr(), j = i + d; if (j < 0 || j >= a.length) return;
      change(function () { var x = a.splice(i, 1)[0]; a.splice(j, 0, x); });
      st.sel[st.front] = j; drawSide(); sendPreview();
    }
    $$("[data-up]", side).forEach(function (b) { b.onclick = function () { move(+b.dataset.up, -1); }; });
    $$("[data-down]", side).forEach(function (b) { b.onclick = function () { move(+b.dataset.down, 1); }; });
    if (list) {
      var from = null;
      $$("[data-drag]", list).forEach(function (li) {
        li.addEventListener("dragstart", function (e) { from = +li.dataset.drag; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", from); li.classList.add("is-drag"); });
        li.addEventListener("dragend", function () { li.classList.remove("is-drag"); });
        li.addEventListener("dragover", function (e) { e.preventDefault(); li.classList.add("is-over"); });
        li.addEventListener("dragleave", function () { li.classList.remove("is-over"); });
        li.addEventListener("drop", function (e) {
          e.preventDefault(); li.classList.remove("is-over");
          var to = +li.dataset.drag; if (from == null || from === to) return;
          var a = arr();
          change(function () { var x = a.splice(from, 1)[0]; a.splice(to, 0, x); });
          st.sel[st.front] = to; from = null; drawSide(); sendPreview();
        });
      });
    }
    // shelf
    $$("[data-off]", side).forEach(function (b) { b.onclick = function () { var i = +b.dataset.off; change(function (s) { s.carousel.splice(i, 1); }); st.sel.shelf = Math.max(0, Math.min(i, D().carousel.length - 1)); drawSide(); }; });
    var sa = $("[data-shelf-add]", side);
    if (sa) sa.onchange = function () { if (!sa.value) return; var id = sa.value; change(function (s) { s.carousel.push(id); }); st.sel.shelf = D().carousel.length - 1; drawSide(); sendPreview(); };
    $$("[data-num]", side).forEach(function (inp) {
      inp.oninput = function () { var v = parseFloat(inp.value); change(function (s) { s[inp.dataset.num] = isNaN(v) || v < 0 ? 0 : v; }, { typing: "num:" + inp.dataset.num }); };
    });
    $$("[data-bool]", side).forEach(function (inp) { inp.onchange = function () { change(function (s) { s[inp.dataset.bool] = inp.checked; }); }; });
    // contents
    $$("[data-ct]", side).forEach(function (inp) { inp.oninput = function () { change(function (s) { s.contents[inp.dataset.ct] = inp.value; }, { typing: "ct:" + inp.dataset.ct }); }; });
    $$('input[name="ct-columns"]', side).forEach(function (r) { r.onchange = function () { change(function (s) { s.contents.columns = r.value === "auto" ? "auto" : +r.value; }); }; });
    $$('input[name="ct-numbers"]', side).forEach(function (r) { r.onchange = function () { change(function (s) { s.contents.numbers = r.value; }); }; });
    $$('input[name="ct-grid"]', side).forEach(function (r) { r.onchange = function () { change(function (s) { s.contents.grid = r.value === "1"; }); }; });
    var ac = $("[data-addcard]", side);
    if (ac) ac.onclick = function () {
      change(function (s) { var n = 1; while (s.contents.cards.some(function (c) { return c.id === "card-" + n; })) n++; s.contents.cards.push({ id: "card-" + n, title: "New card", art: "web", lines: [], works: [] }); });
      st.sel.contents = D().contents.cards.length - 1; drawSide(); sendPreview();
      var t = $('[data-card="title"]'); if (t) { t.focus(); t.select(); }
    };
    var ci = st.sel.contents;
    $$("[data-card]", side).forEach(function (inp) {
      inp.oninput = function () {
        var k = inp.dataset.card, v = inp.value;
        change(function (s) {
          var c = s.contents.cards[ci];
          if (k === "lines") c.lines = v.split("\n").map(function (l) { return l.trim(); }).filter(Boolean).slice(0, 3);
          else if (k === "url") { if (v.trim() && v.trim() !== "https://") c.url = v.trim(); else delete c.url; }
          else c[k] = v;
          if (k === "title" && /^card-\d+$/.test(c.id || "") && v.trim()) c.id = uniqueCardId(S.slugify(v), c, s.contents.cards);
        }, { typing: "card:" + ci + k });
      };
    });
    var ca = $("[data-card-art]", side);
    if (ca) ca.onchange = function () { change(function (s) { s.contents.cards[ci].art = ca.value; }); };
    $$("[data-card-work]", side).forEach(function (cb) {
      cb.onchange = function () {
        change(function (s) {
          var c = s.contents.cards[ci], l = c.works = c.works || [], at = l.indexOf(cb.value);
          if (cb.checked && at < 0) l.push(cb.value); else if (!cb.checked && at >= 0) l.splice(at, 1);
        });
      };
    });
    var dc = $("[data-dupcard]", side);
    if (dc) dc.onclick = function () { change(function (s) { var c = clone(s.contents.cards[ci]); c.id = uniqueCardId(c.id, null, s.contents.cards); s.contents.cards.splice(ci + 1, 0, c); }); st.sel.contents = ci + 1; drawSide(); sendPreview(); };
    var dl = $("[data-delcard]", side);
    if (dl) dl.onclick = function () {
      if (dl.dataset.sure !== "1") { dl.dataset.sure = "1"; dl.textContent = "Sure? Delete"; return; }
      change(function (s) { s.contents.cards.splice(ci, 1); });
      st.sel.contents = Math.max(0, ci - 1); drawSide(); sendPreview();
    };
    // timeline
    $$('input[name="tl-view"]', side).forEach(function (r) { r.onchange = function () { st.tlView = r.value; saveDraft(); drawSide(); sendPreview(); }; });
    $$("[data-tl]", side).forEach(function (inp) { inp.oninput = function () { var k = inp.dataset.tl, v = inp.value; change(function (s) { if (v) s.timeline[k] = v; else delete s.timeline[k]; }, { typing: "tl:" + k }); }; });
    var tb = $("[data-tl-btn]", side);
    if (tb) tb.onchange = function () { change(function (s) { if (tb.checked) delete s.timeline.allButton; else s.timeline.allButton = ""; }); };
    $$('input[name="tl-order"]', side).forEach(function (r) { r.onchange = function () { change(function (s) { s.timeline.order = r.value; }); }; });
    $$('input[name="tl-perRow"]', side).forEach(function (r) { r.onchange = function () { change(function (s) { s.timeline.perRow = r.value === "auto" ? "auto" : +r.value; }); }; });
    function allConf(s) { s.timeline.all = s.timeline.all || {}; return s.timeline.all; }
    $$("[data-tla]", side).forEach(function (inp) { inp.oninput = function () { var k = inp.dataset.tla, v = inp.value; change(function (s) { var a = allConf(s); if (v) a[k] = v; else delete a[k]; }, { typing: "tla:" + k }); }; });
    $$('input[name="tla-order"]', side).forEach(function (r) { r.onchange = function () { change(function (s) { allConf(s).order = r.value; }); }; });
    $$("[data-tla-hide]", side).forEach(function (cb) {
      cb.onchange = function () {
        change(function (s) {
          var a = allConf(s), h = a.hide = Array.isArray(a.hide) ? a.hide : ["awards"], at = h.indexOf(cb.value);
          if (cb.checked && at < 0) h.push(cb.value); else if (!cb.checked && at > -1) h.splice(at, 1);
        });
      };
    });
    var ap = $("[data-addphase]", side);
    if (ap) ap.onclick = function () { change(function (s) { s.timeline.phases = s.timeline.phases || []; s.timeline.phases.push({ label: "New phase", from: new Date().getFullYear(), to: new Date().getFullYear() }); }); };
    $$("[data-ph]", side).forEach(function (inp) {
      inp.oninput = function () {
        var i = +inp.dataset.ph, k = inp.dataset.pk, v = inp.value;
        change(function (s) { var ph = s.timeline.phases[i]; if (k === "label") ph.label = v; else { var n = parseInt(v, 10); if (isNaN(n)) delete ph[k]; else ph[k] = n; } }, { typing: "ph:" + i + k });
      };
    });
    $$("[data-phdel]", side).forEach(function (b) { b.onclick = function () { var i = +b.dataset.phdel; change(function (s) { s.timeline.phases.splice(i, 1); }); }; });
    function added() { st.sel.timeline = D().timeline.items.length - 1; drawSide(); sendPreview(); scrollToSel(); }
    var ta = $("[data-tl-add]", side);
    if (ta) ta.onchange = function () {
      if (!ta.value) return; var id = ta.value;
      change(function (s) { s.timeline.items.push({ id: uniqueItemId(id, s.timeline.items), work: id, size: "m" }); });
      added();
    };
    $$("[data-tl-new]", side).forEach(function (b) {
      b.onclick = function () {
        var kind = b.dataset.tlNew;
        change(function (s) {
          var items = s.timeline.items;
          if (kind === "group") items.push({ id: uniqueItemId("group", items), title: "New group", works: [], art: "graph", size: "l" });
          else if (kind === "url") items.push({ id: uniqueItemId("link", items), title: "New link", url: "https://", art: "web", size: "m" });
          else items.push({ id: uniqueItemId("milestone", items), title: "Milestone", year: String(new Date().getFullYear()), art: "award", size: "s" });
        });
        added();
        var t = $('[data-ti="title"]'); if (t) { t.focus(); t.select(); }
      };
    });
    var ti = st.sel.timeline;
    function cur(s) { return s.timeline.items[ti]; }
    $$("[data-ti]", side).forEach(function (inp) {
      inp.oninput = function () {
        var k = inp.dataset.ti, v = inp.value;
        change(function (s) {
          var it = cur(s);
          if (k === "lines") { var l = v.split("\n").map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 3); if (l.length) it.lines = l; else delete it.lines; }
          else if (k === "year") { var y = v.trim().replace(/\s*[\u2013\u2014]\s*/g, "-"); if (y) it.year = y; else delete it.year; }
          else if (k === "url") { var u = v.trim(); if (u && (u !== "https://" || opensOf(it) === "url")) it.url = u; else delete it.url; }
          else if (v.trim()) it[k] = v; else delete it[k];
          // a new group, link or milestone takes its address name from its title
          if (k === "title" && v.trim() && /^(group|link|milestone)(-\d+)?$/.test(it.id || "")) it.id = uniqueItemId(S.slugify(v) || "item", s.timeline.items, it);
        }, { typing: "ti:" + ti + k });
      };
      if (inp.dataset.ti === "year") inp.onchange = function () { drawSide(); };   // regroup and check once typed
    });
    $$('input[name="ti-opens"]', side).forEach(function (r) {
      r.onchange = function () {
        change(function (s) {
          var it = cur(s), w = it.work ? infoById(it.work) : null, to = r.value;
          if (to !== "work" && w && !it.title) it.title = w.title;            // keep its name
          if (to === "work") {
            delete it.works; delete it.url;
            var pickId = (w && w.id) || ((it.works || [])[0]) || (works()[0] ? S.entryId(works()[0]) : "");
            if (pickId) it.work = pickId;
          } else delete it.work;
          if (to === "group") { delete it.url; it.works = Array.isArray(it.works) ? it.works : w ? [w.id] : []; if (!it.title) it.title = "New group"; }
          else delete it.works;
          if (to === "url") it.url = it.url || "https://";
          if (to === "none") delete it.url;
        });
      };
    });
    var tw = $("[data-tl-work]", side);
    if (tw) tw.onchange = function () {
      change(function (s) { var it = cur(s); it.work = tw.value; if (/^(milestone|link|group|item)(-\d+)?$/.test(it.id || "")) it.id = uniqueItemId(tw.value, s.timeline.items, it); });
    };
    $$("[data-tl-gw]", side).forEach(function (cb) {
      cb.onchange = function () {
        change(function (s) { var it = cur(s), l = it.works = it.works || [], at = l.indexOf(cb.value); if (cb.checked && at < 0) l.push(cb.value); else if (!cb.checked && at > -1) l.splice(at, 1); });
      };
    });
    var tart = $("[data-tl-art]", side);
    if (tart) tart.onchange = function () { change(function (s) { var it = cur(s); if (tart.value) it.art = tart.value; else delete it.art; }); };
    $$('input[name="ti-size"]', side).forEach(function (r) { r.onchange = function () { change(function (s) { cur(s).size = r.value; }); }; });
    var tlogo = $("[data-tl-logo]", side);
    if (tlogo) tlogo.onchange = function () { change(function (s) { var it = cur(s); if (tlogo.value) it.logo = tlogo.value; else delete it.logo; }); };
    var tsvg = $("[data-tl-svg]", side);
    if (tsvg) tsvg.onclick = function () {
      var it = tlConf().items[ti], w = it.work ? infoById(it.work) : null, art = itemArt(it, w);
      var svg = window.Covers.svg(window.Covers.has(art) ? art : "web", { id: it.id });
      window.Repo.saveBlob(new Blob([svg], { type: "image/svg+xml" }), (it.id || "logo") + ".svg");
    };
    // circles
    function circle(s) { s.timeline.circle = s.timeline.circle || {}; return s.timeline.circle; }
    $$('input[name="tl-cstyle"]', side).forEach(function (r) { r.onchange = function () { change(function (s) { circle(s).style = r.value; }); }; });
    $$('input[name="tl-ccontent"]', side).forEach(function (r) { r.onchange = function () { change(function (s) { circle(s).content = r.value; }); }; });
    $$('input[name="tl-clogo"]', side).forEach(function (r) { r.onchange = function () { change(function (s) { circle(s).logoColors = r.value; }); }; });
    $$("[data-tlc]", side).forEach(function (b) { b.onclick = function () { change(function (s) { circle(s).color = b.dataset.tlc; }); }; });
    var tlcPick = $("[data-tlc-pick]", side);
    if (tlcPick) { tlcPick.oninput = function () { change(function (s) { circle(s).color = tlcPick.value.toLowerCase(); }, { typing: "tlc" }); }; tlcPick.onchange = function () { drawSide(); }; }
    // spacing between projects: a slider and a number, or Fill the width (no "spacing" key)
    var SP = window.Timeline.SPACING, spr = $("[data-tl-space]", side), spn = $("[data-tl-spacen]", side), spf = $("[data-tl-spacefill]", side);
    function setSpacing(v, from) {
      v = Math.max(SP[0], Math.min(SP[1], Math.round(v)));
      change(function (s) { s.timeline.spacing = v; }, { typing: "tl:spacing" });
      if (from !== "range") spr.value = v;
      if (from !== "num") spn.value = v;
      spr.classList.remove("is-auto"); spf.checked = false;
    }
    if (spr) { spr.oninput = function () { setSpacing(+spr.value, "range"); }; spr.onchange = function () { typing = null; }; }   // one drag, one undo step
    if (spn) {
      spn.oninput = function () { var v = parseFloat(spn.value); if (v >= SP[0] && v <= SP[1]) setSpacing(v, "num"); };
      spn.onchange = function () {   // typed out of range: kept within it; emptied: fill the width
        var v = parseFloat(spn.value);
        if (isNaN(v)) change(function (s) { delete s.timeline.spacing; });
        else { setSpacing(v); typing = null; drawSide(); }
      };
    }
    if (spf) spf.onchange = function () { var v = shownSpacing(); change(function (s) { if (spf.checked) delete s.timeline.spacing; else s.timeline.spacing = v; }); };
    // line opacity, in % here and 0 to 1 in site.json; 100% leaves no "line" key
    var lnr = $("[data-tl-line]", side), lnn = $("[data-tl-linen]", side);
    function setLine(v, from) {
      v = Math.max(0, Math.min(100, Math.round(v)));
      change(function (s) {
        var t = s.timeline, l = t.line && typeof t.line === "object" ? t.line : {};
        if (v >= 100) delete l.opacity; else l.opacity = v / 100;
        if (Object.keys(l).length) t.line = l; else delete t.line;
      }, { typing: "tl:line" });
      if (from !== "range") lnr.value = v;
      if (from !== "num") lnn.value = v;
    }
    if (lnr) { lnr.oninput = function () { setLine(+lnr.value, "range"); }; lnr.onchange = function () { typing = null; }; }
    if (lnn) {
      lnn.oninput = function () { var v = parseFloat(lnn.value); if (v >= 0 && v <= 100) setLine(v, "num"); };
      lnn.onchange = function () { var v = parseFloat(lnn.value); setLine(isNaN(v) ? 100 : v); typing = null; drawSide(); };
    }
    var dr = $("[data-ti-drop]", side), dn = $("[data-ti-dropn]", side), da = $("[data-ti-dropauto]", side);
    function setDrop(v, from) {
      v = Math.max(0, Math.min(600, Math.round(v)));
      change(function (s) { cur(s).drop = v; }, { typing: "drop:" + ti });
      if (from !== "range") dr.value = v;
      if (from !== "num") dn.value = v;
      dr.classList.remove("is-auto"); da.checked = false;
    }
    if (dr) { dr.oninput = function () { setDrop(+dr.value, "range"); }; dr.onchange = function () { typing = null; }; }
    if (dn) dn.oninput = function () { var v = parseFloat(dn.value); if (!isNaN(v)) setDrop(v, "num"); };
    if (da) da.onchange = function () { change(function (s) { var it = cur(s); if (da.checked) delete it.drop; else it.drop = +dr.value || 60; }); };
    var th = $("[data-tlhide]", side);
    if (th) th.onclick = function () { change(function (s) { var it = cur(s); if (it.hidden) delete it.hidden; else it.hidden = true; }); };
    var tdup = $("[data-tldup]", side);
    if (tdup) tdup.onclick = function () {
      change(function (s) { var items = s.timeline.items, c = clone(items[ti]); c.id = uniqueItemId(c.id || "item", items); items.splice(ti + 1, 0, c); });
      st.sel.timeline = ti + 1; drawSide(); sendPreview();
    };
    var tdel = $("[data-tldel]", side);
    if (tdel) tdel.onclick = function () {
      if (tdel.dataset.sure !== "1") { tdel.dataset.sure = "1"; tdel.textContent = "Sure? Delete"; return; }
      change(function (s) { s.timeline.items.splice(ti, 1); });
      st.sel.timeline = null; drawSide(); sendPreview();
    };
    // group pages
    var tpg = $("[data-tl-page]", side);
    if (tpg) tpg.onclick = function () { openGroup(tpg.dataset.tlPage, true); };
    $$('input[name="tg-group"]', side).forEach(function (r) { r.onchange = function () { openGroup(r.value, false); }; });
    var gid = st.grp;
    function gpage(s, fn) { var sc = scopeGroup(gid); fn(sc.conf(s)); sc.tidy(s); }
    $$("[data-tgp]", side).forEach(function (inp) { inp.oninput = function () { var k = inp.dataset.tgp, v = inp.value; change(function (s) { gpage(s, function (pg) { if (v) pg[k] = v; else delete pg[k]; }); }, { typing: "tgp:" + gid + k }); }; });
    $$('input[name="tgp-order"]', side).forEach(function (r) { r.onchange = function () { change(function (s) { gpage(s, function (pg) { pg.order = r.value; }); }); }; });
    var tgi = $("[data-tg-item]", side);
    if (tgi) tgi.onclick = function () {
      var k = -1; tlConf().items.forEach(function (x, j) { if (x.id === gid && k < 0) k = j; });
      if (k < 0) return;
      st.sel.timeline = k; st.tlView = "front"; typing = null;
      saveDraft(); drawSide(); sendPreview();
      reveal($(".l-inspector:not(.l-ta):not(.l-tg)"), true);
    };
    wirePage(side, scopeAll());
    if (gid) wirePage(side, scopeGroup(gid));
  }
  /* All projects or a group page: the picker and the selected project's own settings (the page's items[id]) */
  function wirePage(side, sc) {
    var pre = sc.pre, id = sc.get(), pick = $("[data-" + pre + "-pick]", side);
    if (pick) pick.onchange = function () { pickOn(sc, pick.value, false); };
    if (!id || !$(".l-" + pre + " [data-" + pre + "]", side)) return;
    // change this project's settings; empty ones are removed, so an untouched project stays automatic
    function setOwn(fn, opts) {
      change(function (s) {
        var a = sc.conf(s), m = a.items && typeof a.items === "object" && !Array.isArray(a.items) ? a.items : (a.items = {});
        var o = m[id] && typeof m[id] === "object" && !Array.isArray(m[id]) ? m[id] : (m[id] = {});
        fn(o);
        if (!Object.keys(o).length) delete m[id];
        if (!Object.keys(m).length) delete a.items;
        sc.tidy(s);
      }, opts);
    }
    $$("[data-" + pre + "]", side).forEach(function (inp) {
      var k = inp.getAttribute("data-" + pre);
      inp.oninput = function () {
        var v = inp.value;
        setOwn(function (o) {
          if (k === "lines") { var l = v.split("\n").map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 3); if (l.length) o.lines = l; else delete o.lines; }
          else if (k === "year") { var y = v.trim().replace(DASHES, "-"); if (y) o.year = y; else delete o.year; }
          else if (k === "url") { var u = v.trim(); if (u && u !== "https://") o.url = u; else delete o.url; }
          else if (v.trim()) o[k] = v; else delete o[k];
        }, { typing: pre + ":" + id + k });
      };
      if (k === "year" || k === "title") inp.onchange = function () { drawSide(); };   // its place and name in the picker
    });
    var art = $("[data-" + pre + "-art]", side);
    if (art) art.onchange = function () { setOwn(function (o) { if (art.value) o.art = art.value; else delete o.art; }); };
    $$('input[name="' + pre + '-size"]', side).forEach(function (r) { r.onchange = function () { setOwn(function (o) { if (r.value === "auto") delete o.size; else o.size = r.value; }); }; });
    var logo = $("[data-" + pre + "-logo]", side);
    if (logo) logo.onchange = function () { setOwn(function (o) { if (logo.value) o.logo = logo.value; else delete o.logo; }); };
    var svg = $("[data-" + pre + "-svg]", side);
    if (svg) svg.onclick = function () {
      var r = sc.rows().filter(function (x) { return x.id === id; })[0]; if (!r) return;
      var a = r.o.art || r.w.art || "web";
      window.Repo.saveBlob(new Blob([window.Covers.svg(window.Covers.has(a) ? a : "web", { id: id })], { type: "image/svg+xml" }), id + ".svg");
    };
    var dr = $("[data-" + pre + "-drop]", side), dn = $("[data-" + pre + "-dropn]", side), da = $("[data-" + pre + "-dropauto]", side);
    function setDrop(v, from) {
      v = Math.max(0, Math.min(600, Math.round(v)));
      setOwn(function (o) { o.drop = v; }, { typing: pre + "-drop:" + id });
      if (from !== "range") dr.value = v;
      if (from !== "num") dn.value = v;
      dr.classList.remove("is-auto"); da.checked = false;
    }
    if (dr) { dr.oninput = function () { setDrop(+dr.value, "range"); }; dr.onchange = function () { typing = null; }; }
    if (dn) dn.oninput = function () { var v = parseFloat(dn.value); if (!isNaN(v)) setDrop(v, "num"); };
    // leaving Auto starts from the automatic length, so the line does not jump
    if (da) da.onchange = function () { var v = +dr.value; setOwn(function (o) { if (da.checked) delete o.drop; else o.drop = isNaN(v) ? 60 : v; }); };
    $$("[data-" + pre + "-move]", side).forEach(function (b) {
      b.onclick = function () {
        var rows = sc.rows(), i = -1;
        rows.forEach(function (x, j) { if (x.id === id) i = j; });
        var j = i + (+b.getAttribute("data-" + pre + "-move"));
        if (i < 0 || j < 0 || j >= rows.length || yearOf(rows[i]) !== yearOf(rows[j])) return;
        var ids = rows.map(function (x) { return x.id; }), t = ids[i]; ids[i] = ids[j]; ids[j] = t;
        change(function (s) { sc.conf(s).sequence = ids; });
      };
    });
    var reset = $("[data-" + pre + "-reset]", side);
    if (reset) reset.onclick = function () {
      change(function (s) { var a = sc.conf(s); if (a.items) { delete a.items[id]; if (!Object.keys(a.items).length) delete a.items; } sc.tidy(s); });
    };
    var out = $("[data-" + pre + "-out]", side);
    if (out) out.onclick = function () {
      sc.set(null);
      if (sc.kind === "group") {
        change(function (s) { var it = groupItem(s, sc.gid), at = it ? it.works.indexOf(id) : -1; if (at > -1) it.works.splice(at, 1); sc.tidy(s); });
        toast("Taken out of the group. To bring it back, select the group on the front page and tick it under Works in the group.");
        return;
      }
      change(function (s) { var a = sc.conf(s), h = a.hide = Array.isArray(a.hide) ? a.hide : ["awards"]; if (h.indexOf(id) < 0) h.push(id); });
      toast("Left out of All projects. To bring it back, untick it under Left out of All projects.");
    };
  }
  /* timeline arrows when sorted by year: swap with the neighbour shown above or below, within the same year */
  function moveInYear(k, d) {
    var conf = tlConf(), rows = timelineSorted(conf), at = rows.findIndex(function (r) { return r.k === k; }), other = rows[at + d];
    var ya = rows[at].y ? rows[at].y.label : "", yb = other && other.y ? other.y.label : "";
    if (!other || ya !== yb) { toast("Sorted by year: change the year, or choose As listed, to move it further"); return; }
    change(function (s) { var a = s.timeline.items, x = a[k]; a[k] = a[other.k]; a[other.k] = x; });
    st.sel.timeline = other.k; drawSide(); sendPreview();
  }
  function uniqueCardId(base, self, cards) {
    var id = base || "card", n = 1;
    while (cards.some(function (c) { return c !== self && c.id === id; })) id = (base || "card") + "-" + (++n);
    return id;
  }
  function uniqueItemId(base, items, self) {
    var id = base, n = 1;
    while (items.some(function (c) { return c !== self && c.id === id; })) id = base + "-" + (++n);
    return id;
  }

  /* ---------- project pages ---------- */
  function selectBlock(i, scroll) {
    st.sel.project = i; typing = null; drawSide();
    sendPreview(scroll !== false);
    reveal($('[data-pick="' + i + '"]'));
  }
  function blockLabel(b) {
    var t = b.type === "text" ? (b.heading || (b.body || "").slice(0, 40)) : b.type === "image" ? b.src : b.type === "gallery" ? (b.items || []).length + " images" + (b.joined ? ", joined" : "") :
      b.type === "quote" ? b.text : b.type === "video" ? (b.src || b.youtube || b.vimeo) : b.type === "embed" ? b.url : b.type === "links" ? b.heading : "";
    return (t || "").toString().slice(0, 48);
  }
  function widthOf(b) {
    var l = b.layout || {};
    if (l.width) return l.width;
    if (/^(image|gallery|video|embed)$/.test(b.type)) return b.width === "wide" ? "wide" : b.width === "text" ? "twothirds" : "full";
    return "full";
  }
  /* rows exactly as the page builds them, to explain what sits beside what */
  function rowsOf(p) {
    var rows = [], cur = null;
    (p.blocks || []).forEach(function (b, i) {
      if (!b || b.hidden) return;
      var span = SPAN[widthOf(b)], beside = b.layout && b.layout.beside;
      if (beside && cur && cur.total + span <= 12) { cur.items.push(i); cur.total += span; }
      else { cur = { items: [i], total: span, wanted: beside && !!cur }; rows.push(cur); }
    });
    return rows;
  }
  function projectPanel() {
    var p = P(), blocks = p.blocks || [], rows = rowsOf(p), rowOf = {}, sel = st.sel.project;
    rows.forEach(function (r, k) { r.items.forEach(function (i) { rowOf[i] = { row: k, first: r.items[0] === i, wrapped: r.wanted && r.items[0] === i, n: r.items.length }; }); });
    return '<div class="l-sec"><div class="l-sec-head"><h2>Page</h2><span class="m-muted">' + esc(p.title || st.slug) + "</span></div>" +
      '<ol class="l-list">' +
      '<li class="l-item' + (sel === "header" ? " is-sel" : "") + '" data-pick="header"><span class="l-kind">Header</span><span class="l-what">Title, introduction and facts</span></li>' +
      blocks.map(function (b, i) {
        var r = rowOf[i];
        return '<li class="l-item' + (sel === i ? " is-sel" : "") + (b.hidden ? " is-hidden" : "") + (r && !r.first ? " is-beside" : "") + '" data-pick="' + i + '" draggable="true" data-bdrag="' + i + '">' +
          '<span class="m-grip" aria-hidden="true">&#8942;&#8942;</span>' +
          '<span class="l-kind">' + esc(BLOCK_NAMES[b.type] || b.type) + "</span>" +
          '<span class="l-what">' + esc(blockLabel(b)) + "</span>" +
          '<span class="l-w">' + (b.hidden ? "hidden" : (WIDTHS.filter(function (w) { return w[0] === widthOf(b); })[0] || ["", ""])[1]) + (r && !r.first ? " · beside" : "") + "</span></li>";
      }).join("") + "</ol>" +
      '<div class="l-add"><span class="m-label">Add after the selected block</span>' + Object.keys(BLOCK_NAMES).map(function (k) { return '<button type="button" class="m-btn m-small" data-add="' + k + '">+ ' + BLOCK_NAMES[k] + "</button>"; }).join("") + "</div></div>" +
      '<div class="l-sec l-inspector">' + (sel === "header" ? headerPanel(p) : blockPanel(blocks[sel], sel, rowOf[sel])) + "</div>";
  }

  function headerPanel(p) {
    var l = p.layout || {};
    return '<div class="l-sec-head"><h2>Header</h2></div>' +
      '<h3 class="l-h3">Layout</h3>' +
      fld("Title position", seg("lh-header", [["left", "Left"], ["center", "Centred"]], l.header || "left")) +
      fld("Facts", seg("lh-facts", [["side", "Beside the introduction"], ["below", "Below it, in columns"]], l.facts || "side")) +
      fld("Introduction alignment", seg("lh-introAlign", [["left", "Left"], ["center", "Centre"], ["right", "Right"], ["justify", "Justified"]], l.introAlign || "left")) +
      fld("Introduction size", seg("lh-intro", [["xsmall", "Very small"], ["small", "Small"], ["normal", "Medium"], ["large", "Large"], ["xlarge", "Very large"]], l.intro || "normal")) +
      '<h3 class="l-h3">Text</h3>' +
      fld("Title", txt("title", p.title)) + fld("Description", txt("subtitle", p.subtitle)) +
      '<div class="m-grid2">' + fld("Category", txt("category", p.category)) + fld("Year", txt("year", p.year)) + "</div>" +
      fld("Introduction", area("intro", Array.isArray(p.intro) ? p.intro.join("\n\n") : p.intro, 7, "A blank line starts a new paragraph."), "**bold**, *italic* and [label](https://...) work.") +
      '<span class="m-label">Facts</span><div data-facts>' + (p.meta || []).map(function (m, i) {
        return '<div class="m-pair"><input data-fact="' + i + '" data-fk="0" value="' + attr(m[0]) + '" placeholder="Label"><input data-fact="' + i + '" data-fk="1" value="' + attr(m[1]) + '" placeholder="Value">' +
          '<button type="button" class="m-icon" data-factup="' + i + '" aria-label="Move up">&#8593;</button><button type="button" class="m-icon" data-factdel="' + i + '" aria-label="Remove">&#215;</button></div>';
      }).join("") + '</div><button type="button" class="m-btn m-small" data-factadd>Add a fact</button>';
  }

  function blockPanel(b, i, r) {
    if (!b) return '<p class="m-muted">Select a block in the list or click it in the preview.</p>';
    var l = b.layout || {}, w = widthOf(b), media = /^(image|gallery)$/.test(b.type);
    var fitNote = "";
    if (l.beside && r && r.wrapped) fitNote = '<p class="l-note">This block does not fit beside the one before (widths add up to more than full), so it starts a new row. Make one of them narrower.</p>';
    else if (l.beside && i === firstVisible()) fitNote = '<p class="l-note">This is the first block, so there is nothing to sit beside.</p>';
    return '<div class="l-sec-head"><h2>' + esc(BLOCK_NAMES[b.type] || b.type) + ' <span class="m-muted">block ' + S.pad(i) + '</span></h2><span class="m-row-btns">' +
      '<button type="button" class="m-icon" data-move="-1" aria-label="Move up">&#8593;</button><button type="button" class="m-icon" data-move="1" aria-label="Move down">&#8595;</button>' +
      '<button type="button" class="m-btn m-small" data-dup>Duplicate</button><button type="button" class="m-btn m-small" data-hide>' + (b.hidden ? "Show" : "Hide") + "</button>" +
      '<button type="button" class="m-btn m-small m-ghost-bad" data-del>Delete</button></span></div>' +
      '<h3 class="l-h3">Layout</h3>' +
      fld("Width", seg("ll-width", WIDTHS, w), "On half screens and tablets, Third becomes Half and wider blocks become Full. On phones every block is Full.") +
      fld("Row", seg("ll-beside", [["0", "Start a new row"], ["1", "Beside the block before"]], l.beside ? "1" : "0")) + fitNote +
      fld("Position in the row", seg("ll-align", [["start", "Left"], ["center", "Centre"], ["end", "Right"]], l.align || "start"), "Used when the row is narrower than full. The first block of a row sets it.") +
      fld("Vertical alignment", seg("ll-valign", [["start", "Top"], ["center", "Middle"], ["end", "Bottom"]], l.valign || "start"), "For blocks of different heights side by side.") +
      fld("Space above", seg("ll-space", [["none", "None"], ["small", "Small"], ["normal", "Normal"], ["large", "Large"]], l.space || "normal")) +
      (b.type === "gallery" ? fld("Images", seg("gal-joined", [["0", "Separate"], ["1", "Joined, as a spread"]], b.joined ? "1" : "0"), "Joined puts the pages side by side with no gap, like the spread of a book. On phones they stack.") : "") +
      (media ? fld("Image shape", seg("ll-ratio", [["original", "Original"], ["16/9", "16:9"], ["3/2", "3:2"], ["4/3", "4:3"], ["1/1", "Square"], ["3/4", "Portrait"]], l.ratio || "original"), "Other shapes crop the image; a click still opens the whole image.") +
        (l.ratio && l.ratio !== "original" ? fld("Keep in view", seg("ll-focus", [["center", "Centre"], ["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"]], l.focus || "center")) : "") : "") +
      (b.type === "text" ? fld("Heading", seg("ll-text", [["side", "Beside the text"], ["stacked", "Above the text"]], l.text || "side"), "Beside only when the block is wide enough; otherwise above.") +
        fld("Text size", seg("ll-size", [["xsmall", "Very small"], ["small", "Small"], ["normal", "Medium"], ["large", "Large"], ["xlarge", "Very large"]], l.size || "normal"), "Sizes scale down gently on phones.") +
        fld("Paragraph alignment", seg("ll-textAlign", [["left", "Left"], ["center", "Centre"], ["right", "Right"], ["justify", "Justified"]], l.textAlign || "left"), "Justified lines up both sides. In narrow columns and on phones it falls back to left, to avoid gaps between words.") : "") +
      '<h3 class="l-h3">Content</h3>' + contentFields(b);
  }
  function firstVisible() { var bl = P().blocks || []; for (var i = 0; i < bl.length; i++) if (!bl[i].hidden) return i; return -1; }

  function contentFields(b) {
    var img = 'list="l-imgs" spellcheck="false" placeholder="01.webp"';
    var dl = '<datalist id="l-imgs">' + (st.images[st.slug] || []).map(function (n) { return '<option value="' + attr(n) + '">'; }).join("") + "</datalist>";
    switch (b.type) {
      case "image":
        return dl + fld("Image file", '<input data-k="src" value="' + attr(b.src) + '" ' + img + ">") + fld("Caption", txt("caption", b.caption)) + fld("Alt text", txt("alt", b.alt, "What the image shows"));
      case "gallery":
        return dl + fld("Columns", seg("gal-columns", [[1, "1"], [2, "2"], [3, "3"], [4, "4"]], b.columns || 2)) +
          (b.items || []).map(function (x, j) {
            x = typeof x === "string" ? { src: x } : x;
            return '<div class="m-pair"><input data-item="' + j + '" data-ik="src" value="' + attr(x.src) + '" ' + img + '><input data-item="' + j + '" data-ik="caption" value="' + attr(x.caption) + '" placeholder="Caption">' +
              '<button type="button" class="m-icon" data-itemdel="' + j + '" aria-label="Remove">&#215;</button></div>';
          }).join("") + '<button type="button" class="m-btn m-small" data-itemadd>Add image</button>' + fld("Gallery caption", txt("caption", b.caption));
      case "text":
        return fld("Heading", txt("heading", b.heading)) + fld("Text", area("body", b.body, 8, "A blank line starts a new paragraph."), "**bold**, *italic* and [label](https://...) work.");
      case "quote":
        return fld("Quote", area("text", b.text, 3)) + fld("By", txt("by", b.by));
      case "video":
        return fld("Video file (in the folder)", txt("src", b.src, "walkthrough.mp4")) + fld("or YouTube id", txt("youtube", b.youtube)) + fld("or Vimeo id", txt("vimeo", b.vimeo)) + fld("Caption", txt("caption", b.caption));
      case "embed":
        return fld("Page address", txt("url", b.url, "https://")) + fld("Shape (width / height)", txt("ratio", b.ratio, "16 / 10")) + fld("Caption", txt("caption", b.caption));
      case "links":
        return fld("Heading", txt("heading", b.heading)) + (b.items || []).map(function (x, j) {
          return '<div class="m-pair"><input data-item="' + j + '" data-ik="label" value="' + attr(x.label) + '" placeholder="Label"><input data-item="' + j + '" data-ik="url" value="' + attr(x.url) + '" placeholder="https://">' +
            '<button type="button" class="m-icon" data-itemdel="' + j + '" aria-label="Remove">&#215;</button></div>';
        }).join("") + '<button type="button" class="m-btn m-small" data-itemadd>Add link</button>';
      default:
        return '<p class="m-hint">A spacer adds room between blocks. Use Space above for finer control.</p>';
    }
  }

  function setLayout(b, k, v) {
    b.layout = b.layout || {};
    var defaults = { beside: false, align: "start", valign: "start", space: "normal", ratio: "original", focus: "center", text: "side", size: "normal", textAlign: "left" };
    if (k === "beside") v = v === "1";
    if (v === defaults[k]) delete b.layout[k]; else b.layout[k] = v;
    if (k === "width") { delete b.width; if (v === "full") delete b.layout.width; }
    if (k === "ratio" && v === "original") delete b.layout.focus;
    if (!Object.keys(b.layout).length) delete b.layout;
  }

  function wireProject(side) {
    $$("[data-pick]", side).forEach(function (li) {
      li.onclick = function (e) { if (e.target.closest("button")) return; selectBlock(li.dataset.pick === "header" ? "header" : +li.dataset.pick); };
    });
    // drag to reorder blocks
    var from = null;
    $$("[data-bdrag]", side).forEach(function (li) {
      li.addEventListener("dragstart", function (e) { from = +li.dataset.bdrag; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", from); li.classList.add("is-drag"); });
      li.addEventListener("dragend", function () { li.classList.remove("is-drag"); });
      li.addEventListener("dragover", function (e) { e.preventDefault(); li.classList.add("is-over"); });
      li.addEventListener("dragleave", function () { li.classList.remove("is-over"); });
      li.addEventListener("drop", function (e) {
        e.preventDefault(); li.classList.remove("is-over");
        var to = +li.dataset.bdrag; if (from == null || from === to) return;
        change(function (p) { var x = p.blocks.splice(from, 1)[0]; p.blocks.splice(to, 0, x); });
        selectBlock(to); from = null;
      });
    });
    $$("[data-add]", side).forEach(function (bt) {
      bt.onclick = function () {
        var at = typeof st.sel.project === "number" ? st.sel.project + 1 : 0;
        change(function (p) { p.blocks = p.blocks || []; p.blocks.splice(at, 0, newBlock(bt.dataset.add)); });
        selectBlock(at);
      };
    });
    var insp = $(".l-inspector", side);
    $$('input[name^="lh-"]', insp).forEach(function (r) {
      r.onchange = function () {
        var k = r.name.slice(3), def = { header: "left", facts: "side", intro: "normal", introAlign: "left" }[k];
        change(function (p) { p.layout = p.layout || {}; if (r.value === def) delete p.layout[k]; else p.layout[k] = r.value; if (!Object.keys(p.layout).length) delete p.layout; });
      };
    });
    $$("[data-fact]", insp).forEach(function (inp) {
      inp.oninput = function () { change(function (p) { p.meta[+inp.dataset.fact][+inp.dataset.fk] = inp.value; }, { typing: "fact" + inp.dataset.fact + inp.dataset.fk }); };
    });
    $$("[data-factup]", insp).forEach(function (bt) { bt.onclick = function () { var i = +bt.dataset.factup; if (i) change(function (p) { var x = p.meta.splice(i, 1)[0]; p.meta.splice(i - 1, 0, x); }); }; });
    $$("[data-factdel]", insp).forEach(function (bt) { bt.onclick = function () { change(function (p) { p.meta.splice(+bt.dataset.factdel, 1); }); }; });
    var fa = $("[data-factadd]", insp); if (fa) fa.onclick = function () { change(function (p) { p.meta = p.meta || []; p.meta.push(["", ""]); }); };
    $$("[data-k]", insp).forEach(function (inp) {
      inp.oninput = function () {
        var k = inp.dataset.k, v = inp.value, sel = st.sel.project;
        change(function (p) {
          var target = sel === "header" ? p : p.blocks[sel];
          if (v === "" && k !== "title") delete target[k]; else target[k] = v;
        }, { typing: sel + ":" + k });
        if (sel !== "header") { var li = $('[data-pick="' + sel + '"] .l-what'); if (li) li.textContent = blockLabel(P().blocks[sel]); }
      };
    });
    if (st.sel.project === "header") return;
    var i = st.sel.project;
    $$('input[name^="ll-"]', insp).forEach(function (r) { r.onchange = function () { change(function (p) { setLayout(p.blocks[i], r.name.slice(3), r.value); }); }; });
    $$('input[name="gal-columns"]', insp).forEach(function (r) { r.onchange = function () { change(function (p) { p.blocks[i].columns = +r.value; }); }; });
    $$('input[name="gal-joined"]', insp).forEach(function (r) { r.onchange = function () { change(function (p) { if (r.value === "1") p.blocks[i].joined = true; else delete p.blocks[i].joined; }); }; });
    $$("[data-item]", insp).forEach(function (inp) {
      inp.oninput = function () {
        change(function (p) {
          var b = p.blocks[i], j = +inp.dataset.item;
          if (typeof b.items[j] === "string") b.items[j] = { src: b.items[j] };
          b.items[j][inp.dataset.ik] = inp.value;
        }, { typing: "item" + inp.dataset.item + inp.dataset.ik });
      };
    });
    $$("[data-itemdel]", insp).forEach(function (bt) { bt.onclick = function () { change(function (p) { p.blocks[i].items.splice(+bt.dataset.itemdel, 1); }); }; });
    var ia = $("[data-itemadd]", insp); if (ia) ia.onclick = function () { change(function (p) { var b = p.blocks[i]; b.items = b.items || []; b.items.push(b.type === "links" ? { label: "", url: "" } : { src: "", caption: "" }); }); };
    $$("[data-move]", insp).forEach(function (bt) {
      bt.onclick = function () {
        var j = i + +bt.dataset.move; if (j < 0 || j >= P().blocks.length) return;
        change(function (p) { var x = p.blocks.splice(i, 1)[0]; p.blocks.splice(j, 0, x); }); selectBlock(j);
      };
    });
    $("[data-dup]", insp).onclick = function () { change(function (p) { p.blocks.splice(i + 1, 0, clone(p.blocks[i])); }); selectBlock(i + 1); };
    $("[data-hide]", insp).onclick = function () { change(function (p) { var b = p.blocks[i]; if (b.hidden) delete b.hidden; else b.hidden = true; }); };
    $("[data-del]", insp).onclick = function () {
      var bt = this;
      if (bt.dataset.sure !== "1") { bt.dataset.sure = "1"; bt.textContent = "Sure? Delete"; return; }
      change(function (p) { p.blocks.splice(i, 1); });
      selectBlock(Math.min(i, P().blocks.length - 1) < 0 ? "header" : Math.min(i, P().blocks.length - 1));
    };
  }

  function newBlock(type) {
    return ({ image: { type: "image", src: "" }, gallery: { type: "gallery", columns: 2, items: [{ src: "" }, { src: "" }] }, text: { type: "text", heading: "New heading", body: "Text." },
      quote: { type: "quote", text: "A short statement." }, video: { type: "video", src: "" }, embed: { type: "embed", url: "https://" }, links: { type: "links", items: [{ label: "", url: "" }] }, spacer: { type: "spacer" } })[type];
  }

  /* image names for the file fields: those the page uses, plus those in the folder on GitHub */
  function listImages(slug) {
    var set = new Set();
    (st.draft[slug].blocks || []).forEach(function (b) {
      if (b.src) set.add(b.src);
      (b.items || []).forEach(function (x) { if (typeof x === "string") set.add(x); else if (x.src) set.add(x.src); });
    });
    st.images[slug] = Array.from(set);
    window.Repo.list("projects/" + slug + "/").then(function (paths) {
      (paths || []).forEach(function (p) { var n = p.slice(("projects/" + slug + "/").length); if (n.indexOf("/") < 0 && IMG_EXT.test(n) && n !== "cover.webp") set.add(n); });
      st.images[slug] = Array.from(set).sort();
    });
  }

  /* ---------- save ---------- */
  function download() {
    var slugs = changedSlugs(), json = [];
    if (siteChanged()) json.push({ path: "content/site.json", base: st.site, mine: st.draftSite, why: "Front page: " + siteParts().join(", ") });
    slugs.forEach(function (s) { json.push({ path: "projects/" + s + "/project.json", base: st.live[s], mine: st.draft[s], why: "Layout and text of " + (st.titles[s] || s) }); });
    if (!json.length) { toast("Nothing has changed yet"); return; }
    var dashes = json.some(function (f) { return /[\u2013\u2014]/.test(pretty(f.mine)); });
    window.Repo.save({
      tool: "layout", title: "Save layout changes", message: "Layout: " + (siteChanged() ? siteParts() : []).concat(slugs.map(function (s) { return (st.titles[s] || s) + " page"; })).join(", "), json: json,
      notes: dashes ? ["Some text has long dashes (en or em). The writing rule is commas, semicolons, parentheses or periods."] : [],
      done: function (res) {
        var site = res.json["content/site.json"];
        if (site) { st.site = clone(site); st.draftSite = clone(site); }
        slugs.forEach(function (s) { var p = res.json["projects/" + s + "/project.json"]; if (p) { st.live[s] = clone(p); st.draft[s] = clone(p); } });
        saveDraft(); if (st.mode === "home") showHome(); else { drawSide(); sendPreview(); }
      }
    });
  }
  function siteParts() {
    var out = [];
    ["front", "carousel", "autoplaySeconds", "showIndex", "contents", "timeline", "accent"].forEach(function (k) {
      if (JSON.stringify(st.site[k]) !== JSON.stringify(st.draftSite[k])) out.push({ front: "which style is live", carousel: "books on the shelf", autoplaySeconds: "shelf speed", showIndex: "work list button", contents: "contents cards", timeline: "timeline", accent: "accent colour" }[k]);
    });
    return out.length ? out : ["settings"];
  }

  function toast(msg) {
    var t = document.createElement("div"); t.className = "m-toast"; t.textContent = msg; document.body.appendChild(t);
    setTimeout(function () { t.classList.add("out"); }, 3600); setTimeout(function () { t.remove(); }, 4200);
  }

  window.LayoutEditor = { state: st, openFront: openFront, openProject: openProject, showHome: showHome, select: selectBlock };
})();
