/* Cover animation editor: size, position and speed of each line drawing, and the
   thickness and opacity of its two inks (lines and accent). The same drawings
   appear in all three front page styles, each with its own settings, picked
   with the switch at the top:
     Bookshelf       the book covers        site.json covers.default, covers.books[id]
     Contents cards  the card drawings      covers.contents.default, covers.contents.items[card id]
     Timeline        the circle drawings    covers.timeline.default, covers.timeline.items[item id]
   Each has a default for all, plus optional values for single items. Changes stay
   in this browser until saved (assets/repo.js: commit on GitHub or download a zip);
   saving changes only "covers" in content/site.json. */
(function () {
  "use strict";

  var S = window.Site, esc = S.esc;
  var DRAFT_KEY = "works-covers-draft-v2";
  var STYLES = [["shelf", "Bookshelf"], ["contents", "Cards"], ["timeline", "Timeline"]];

  /* Every control: path in the settings, label, range in display units, and how
     display units map to stored values. */
  var FIELDS = [
    { group: "Drawing", path: "size", label: "Size", min: 40, max: 200, step: 5, unit: "%", def: 1, k: 100 },
    { group: "Drawing", path: "x", label: "Move left or right", min: -45, max: 45, step: 1, unit: "", def: 0, k: 1, hint: "Negative moves left." },
    { group: "Drawing", path: "y", label: "Move up or down", min: -60, max: 20, step: 1, unit: "", def: 0, k: 1, hint: "Negative moves up." },
    { group: "Drawing", path: "speed", label: "Speed", min: 0, max: 300, step: 5, unit: "%", def: 1, k: 100, hint: "0 holds a still frame." },
    { group: "Lines (ink)", path: "ink.weight", label: "Thickness", min: 20, max: 400, step: 5, unit: "%", def: 1, k: 100 },
    { group: "Lines (ink)", path: "ink.opacity", label: "Opacity", min: 0, max: 100, step: 1, unit: "%", def: 1, k: 100, hint: "100 is solid; lower is more transparent." },
    { group: "Accent", path: "accent.weight", label: "Thickness", min: 20, max: 400, step: 5, unit: "%", def: 1, k: 100 },
    { group: "Accent", path: "accent.opacity", label: "Opacity", min: 0, max: 100, step: 1, unit: "%", def: 1, k: 100 }
  ];

  var st = { site: null, works: [], logos: {}, liveCovers: null, covers: null, style: "shelf", items: { shelf: [], contents: [], timeline: [] }, sel: { shelf: "default", contents: "default", timeline: "default" }, hist: [], future: [] };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function pretty(x) { return JSON.stringify(x, null, 2) + "\n"; }
  function attr(v) { return esc(v == null ? "" : v); }

  function get(o, path) { return path.split(".").reduce(function (a, k) { return a == null ? undefined : a[k]; }, o); }
  function set(o, path, v) { var ks = path.split("."), last = ks.pop(); ks.forEach(function (k) { o = o[k] = o[k] || {}; }); o[last] = v; }
  function del(o, path) {
    var ks = path.split("."), last = ks.pop(), parents = [o];
    ks.forEach(function (k) { o = o && o[k]; parents.push(o); });
    if (o) delete o[last];
    for (var i = ks.length - 1; i >= 0; i--) { var p = parents[i], c = p && p[ks[i]]; if (c && !Object.keys(c).length) delete p[ks[i]]; }
  }
  function empty(o) { return !o || !Object.keys(o).length; }
  /* the full covers object, normalised so every place has its parts */
  function norm(c) {
    c = clone(c || {});
    c["default"] = c["default"] || {}; c.books = c.books || {};
    ["contents", "timeline"].forEach(function (k) { c[k] = c[k] || {}; c[k]["default"] = c[k]["default"] || {}; c[k].items = c[k].items || {}; });
    return c;
  }
  /* drop empty objects, so the saved file stays small */
  function tidy(c) {
    c = clone(c);
    function tidyOne(o) { if (!o) return; ["ink", "accent"].forEach(function (k) { if (o[k] && empty(o[k])) delete o[k]; }); }
    function tidyMap(m) { Object.keys(m || {}).forEach(function (k) { tidyOne(m[k]); if (empty(m[k])) delete m[k]; }); }
    tidyOne(c["default"]); tidyMap(c.books);
    if (empty(c["default"])) delete c["default"];
    if (empty(c.books)) delete c.books;
    ["contents", "timeline"].forEach(function (k) {
      var p = c[k]; if (!p) return;
      tidyOne(p["default"]); tidyMap(p.items);
      if (empty(p["default"])) delete p["default"];
      if (empty(p.items)) delete p.items;
      if (empty(p)) delete c[k];
    });
    return c;
  }
  /* where the settings of a style live inside covers */
  function place(style, c) {
    c = c || st.covers;
    return style === "shelf" ? { def: c["default"], items: c.books } : { def: c[style]["default"], items: c[style].items };
  }
  function target(sel) { var p = place(st.style); return sel === "default" ? p.def : (p.items[sel] = p.items[sel] || {}); }
  function siteWith(covers) { var s = clone(st.site), c = tidy(covers); if (Object.keys(c).length) s.covers = c; else delete s.covers; return s; }
  function changed() { return pretty(tidy(st.covers)) !== pretty(tidy(st.liveCovers)); }
  /* which styles' settings changed, for the commit message */
  function coverParts() {
    var a = tidy(st.covers), b = tidy(st.liveCovers), out = [];
    if (JSON.stringify([a["default"], a.books]) !== JSON.stringify([b["default"], b.books])) out.push("bookshelf");
    if (JSON.stringify(a.contents) !== JSON.stringify(b.contents)) out.push("cards");
    if (JSON.stringify(a.timeline) !== JSON.stringify(b.timeline)) out.push("timeline");
    return out.length ? out : ["settings"];
  }
  /* the timeline circles: the front page items, then the works only in All projects */
  function timelineItems(site, works) {
    if (!window.Timeline) return [];
    var seen = {}, out = [];
    function add(it, tag) {
      if (seen[it.id]) return; seen[it.id] = 1;
      out.push({ id: it.id, title: it.title + (tag || ""), art: window.Covers.has(it.art) ? it.art : "web", n: out.length + 1, year: it.y ? it.y.label : "", work: it.work || "", logo: it.logo || "" });
    }
    window.Timeline.resolve(site, works).list.forEach(function (it) { add(it); });
    window.Timeline.resolve(site, works, { all: true }).list.forEach(function (it) { add(it, " (All projects)"); });
    return out;
  }
  function styleOf(id) { return S.coverStyle({ covers: tidy(st.covers) }, id, st.style); }

  /* ---------- load ---------- */
  window.Repo.read("content/site.json").then(function (t) { if (t == null) throw new Error("content/site.json not found"); return JSON.parse(t); }).then(function (site) {
    window.Repo.setName(site.repo);
    st.site = site;
    st.liveCovers = norm(site.covers);
    st.covers = clone(st.liveCovers);
    try {
      var d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
      if (d && d.covers) { st.covers = norm(d.covers); if (changed()) toast("Restored your unsaved cover changes"); }
    } catch (e) {}
    var q = new URLSearchParams(location.search).get("front");
    st.style = S.FRONTS.indexOf(q) > -1 ? q : S.liveFront(site);
    return Promise.all([S.loadSite(site), S.logos()]);
  }).then(function (res) {
    var r = res[0];
    st.logos = res[1] || {};
    var site = st.site, byId = {};
    r.works.forEach(function (w) { byId[w.id] = w; });
    st.items.shelf = r.books.filter(function (it) { return it.shelf && it.shelf.art && window.Covers.has(it.shelf.art); })
      .map(function (it) { return { id: it.id, title: it.title, art: it.shelf.art, coverText: it.shelf.coverText || it.title, note: it.shelf.coverNote || it.subtitle || "", meta: [it.category, it.year].filter(Boolean).join(" · ") }; });
    st.items.contents = ((site.contents || {}).cards || []).map(function (c, i) { return { id: c.id, title: c.title || c.id, art: window.Covers.has(c.art) ? c.art : "web", n: i + 1 }; });
    st.items.timeline = timelineItems(site, r.works);
    buildTop(); drawStage(); drawSide(); status();
  }).catch(function (err) {
    $("[data-side]").innerHTML = '<p class="m-error">Could not load the site (' + esc(err.message) + "). Open this page from the published site or a local server.</p>";
  });

  function saveDraft() {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ covers: tidy(st.covers) })); } catch (e) {}
    status();
  }
  function status() {
    var c = changed(), el = $("[data-status]");
    el.textContent = c ? "Unsaved changes" : "No changes";
    el.classList.toggle("has-changes", c);
    $("[data-undo]").disabled = !st.hist.length; $("[data-redo]").disabled = !st.future.length;
  }
  function snapshot() { st.hist.push(JSON.stringify(st.covers)); if (st.hist.length > 200) st.hist.shift(); st.future = []; }
  function restore(json) { st.covers = norm(JSON.parse(json)); applyAll(); drawSide(); saveDraft(); }

  /* ---------- top bar ---------- */
  function buildTop() {
    var T = window.SITE_THEMES;
    $("[data-styles]").innerHTML = STYLES.map(function (m) {
      return '<button type="button" data-style="' + m[0] + '" title="' + S.FRONT_NAMES[m[0]] + '">' + m[1] + '<i class="l-live-dot" aria-hidden="true"></i></button>';
    }).join("");
    $$("[data-style]").forEach(function (b) { b.onclick = function () { st.style = b.dataset.style; history.replaceState(null, "", "?front=" + st.style); drawStage(); drawSide(); }; });
    $("[data-themes]").innerHTML = Object.keys(T.THEMES).map(function (k) {
      return '<button type="button" data-theme="' + k + '" aria-pressed="' + (k === T.current) + '">' + esc(T.THEMES[k]) + "</button>";
    }).join("");
    $$("[data-theme]").forEach(function (b) { b.onclick = function () { T.set(b.dataset.theme); }; });
    window.addEventListener("site-theme", function (e) {
      $$("[data-theme]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.theme === e.detail)); });
      window.Covers.refresh(); drawSide();
    });
    $("[data-undo]").onclick = function () { if (st.hist.length) { st.future.push(JSON.stringify(st.covers)); restore(st.hist.pop()); } };
    $("[data-redo]").onclick = function () { if (st.future.length) { st.hist.push(JSON.stringify(st.covers)); restore(st.future.pop()); } };
    $("[data-revert]").onclick = function () {
      var b = this;
      if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Sure? Revert all"; setTimeout(function () { b.dataset.sure = ""; b.textContent = "Revert all"; }, 3000); return; }
      b.dataset.sure = ""; b.textContent = "Revert all";
      snapshot(); restore(JSON.stringify(st.liveCovers)); toast("Back to the published settings");
    };
    $("[data-download]").onclick = download;
    document.addEventListener("keydown", function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.type !== "range") return;
      e.preventDefault(); $(e.shiftKey ? "[data-redo]" : "[data-undo]").click();
    });
  }
  function markStyles() {
    var live = S.liveFront(st.site);
    $$("[data-style]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.style === st.style)); b.classList.toggle("is-live", b.dataset.style === live); b.hidden = b.dataset.style !== live && b.dataset.style !== st.style; });
  }

  /* ---------- stage: every drawing of the chosen style, live ---------- */
  function figHTML(it, big) {
    if (st.style === "contents") return '<span class="c-ct' + (big ? " is-big" : "") + '"><span class="ct-fig"><span class="ct-block"></span><span class="ct-num">' + it.n + '.</span><canvas class="ct-canvas" data-art="' + attr(it.art) + '"></canvas></span></span>';
    if (st.style === "timeline") return '<span class="c-tl' + (big ? " is-big" : "") + '"><span class="tl-dot">' + circleMark(it) + "</span></span>";
    return '<span class="c-book"><span class="art-cover"><span class="ac-title">' + esc(it.coverText) + "</span>" +
      '<canvas class="ac-canvas" data-art="' + attr(it.art) + '"></canvas>' +
      '<span class="ac-foot"><span class="ac-desc">' + esc(it.note) + '</span><span class="ac-tag">' + esc(it.meta) + "</span></span></span></span>";
  }
  /* the timeline circles: a logo from the logos folder, or the drawing (site.json timeline.circle) */
  function circleConf() { return (st.site.timeline || {}).circle || {}; }
  function logoSrc(it) { return !window.Timeline ? "" : circleConf().content === "drawings" ? it.logo || "" : window.Timeline.logoOf(it, st.logos); }
  function circleMark(it) {
    var src = logoSrc(it);
    if (!src) return '<canvas class="tl-canvas" data-art="' + attr(it.art) + '"></canvas>';
    if (circleConf().logoColors === "original") return '<img class="tl-logo is-original" src="' + attr(src) + '" alt="">';
    var url = S.abs(src, location.href).replace(/"/g, "%22");
    return '<span class="tl-logo" style="' + attr('-webkit-mask-image:url("' + url + '");mask-image:url("' + url + '")') + '"></span>';
  }
  function hasOwn(id) { var o = place(st.style).items[id]; return !!o && Object.keys(tidy({ books: { x: o } }).books || {}).length > 0; }
  function drawStage() {
    var stage = $("[data-stage]"), items = st.items[st.style], selId = st.sel[st.style];
    $$("canvas", stage).forEach(function (c) { window.Covers.unmount(c); });
    var sel = items.filter(function (b) { return b.id === selId; })[0];
    var where = { shelf: "book covers", contents: "contents cards", timeline: "timeline circles" }[st.style];
    stage.innerHTML =
      '<p class="c-hint">Every drawing on the ' + where + ', animating as on the site. Click one to give it its own settings, or choose <strong>All</strong> on the left to change the default of this style. Use the theme buttons above to check each theme.</p>' +
      (st.style === "timeline" && Object.keys(st.logos).length && circleConf().content !== "drawings" ? '<p class="c-hint">The circles show logos from the <code>logos</code> folder; for them only size and position apply. Speed and lines are for the animated drawings.</p>' : "") +
      '<div class="c-grid c-grid-' + st.style + (st.style === "timeline" ? " tl-look" + (circleConf().style === "outline" ? " is-outline" : "") : "") + '"' + (st.style === "timeline" && (S.isHex(circleConf().color) || S.isHex(circleConf().ink)) ? ' style="' + (S.isHex(circleConf().color) ? "--tl-color:" + circleConf().color + ";" : "") + (S.isHex(circleConf().ink) ? "--tl-ink:" + circleConf().ink : "") + '"' : "") + ">" +
      (sel ? '<div class="c-card is-big" data-id="' + attr(sel.id) + '">' + figHTML(sel, true) + '<div class="c-big-info"><strong>' + esc(sel.title) + "</strong>Drawing: " + esc(sel.art) + ". The selected drawing at a large size; the grid below shows the size on the site.</div></div>" : "") +
      (items.length ? items.map(function (it) {
        return '<button type="button" class="c-card' + (it.id === selId ? " is-sel" : "") + '" data-id="' + attr(it.id) + '">' + figHTML(it) +
          '<span class="c-name">' + esc(it.title) + (hasOwn(it.id) ? '<span class="c-own">own settings</span>' : "") + "</span>" +
          '<span class="c-sub">' + esc(it.art) + (it.year ? " · " + it.year : "") + "</span></button>";
      }).join("") : '<p class="m-muted">Nothing with a drawing here yet.</p>') + "</div>";
    $$(".c-card", stage).forEach(function (card, i) {
      var c = $("canvas, .tl-logo", card), id = card.dataset.id, cs = styleOf(id);
      S.applyCoverBox(c, cs);
      if (c.tagName === "CANVAS") { window.Covers.mount(c, c.dataset.art, i, cs); window.Covers.activate(c); }
      if (!card.classList.contains("is-big")) card.onclick = function () { select(id); };
    });
    markStyles();
  }
  function applyAll() {
    $$(".c-card").forEach(function (card) {
      var c = $("canvas, .tl-logo", card), cs = styleOf(card.dataset.id);
      S.applyCoverBox(c, cs);
      if (c.tagName === "CANVAS") window.Covers.setStyle(c, cs);
    });
    $$(".c-card:not(.is-big)").forEach(function (card) {
      var has = hasOwn(card.dataset.id), name = $(".c-name", card), tag = $(".c-own", name);
      if (has && !tag) name.insertAdjacentHTML("beforeend", '<span class="c-own">own settings</span>');
      if (!has && tag) tag.remove();
    });
  }
  function select(id) { st.sel[st.style] = id; drawSide(); drawStage(); }

  /* ---------- side panel ---------- */
  function drawSide() {
    var side = $("[data-side]"), selId = st.sel[st.style], isDef = selId === "default", items = st.items[st.style];
    var item = items.filter(function (b) { return b.id === selId; })[0];
    var p = place(st.style), own = isDef ? p.def : p.items[selId] || {};
    var base = {}; ["size", "x", "y", "speed"].forEach(function (k) { if (p.def[k] !== undefined) base[k] = p.def[k]; });
    base.ink = Object.assign({}, p.def.ink || {}); base.accent = Object.assign({}, p.def.accent || {});
    var groups = [];
    FIELDS.forEach(function (f) { if (groups.indexOf(f.group) < 0) groups.push(f.group); });
    var probe = document.querySelector(".c-card:not(.is-big) canvas") || document.documentElement, cs = getComputedStyle(probe);
    var accent = cs.getPropertyValue("--cover-accent").trim(), ink = cs.getPropertyValue("--cover-ink").trim();
    var name = S.FRONT_NAMES[st.style];
    side.innerHTML =
      '<div class="l-sec"><div class="l-sec-head"><h2>' + name + '</h2><span class="m-muted">' + items.length + (st.style === "shelf" ? " books" : st.style === "contents" ? " cards" : " items") + "</span></div>" +
      '<ol class="l-list"><li class="l-item' + (isDef ? " is-sel" : "") + '" data-pick="default"><span class="l-kind">All</span><span class="l-what">Default for every drawing of this style</span></li>' +
      items.map(function (it) {
        return '<li class="l-item' + (selId === it.id ? " is-sel" : "") + '" data-pick="' + attr(it.id) + '"><span class="l-kind">' + esc(it.art) + '</span><span class="l-what">' + esc(it.title) + "</span>" +
          '<span class="l-w">' + (hasOwn(it.id) ? "own" : "default") + "</span></li>";
      }).join("") + "</ol>" +
      '<p class="m-hint">Each front page style has its own settings, so a drawing can be small on a book and large in a circle. What is on each style is arranged in the <a href="layout.html?front=' + st.style + '">layout editor</a>.</p></div>' +
      '<div class="l-sec l-inspector"><div class="l-sec-head"><h2>' + (isDef ? "All" : esc(item ? item.title : selId)) + "</h2>" +
      (isDef ? "" : '<button type="button" class="m-btn m-small" data-clear>Use the defaults</button>') + "</div>" +
      '<p class="m-hint">' + (isDef ? "These apply to every drawing of the " + name.toLowerCase() + " unless one has its own value." : "Change a value to give this one its own setting. The arrow beside a value returns it to the default.") + "</p>" +
      groups.map(function (g) {
        var sw = g.indexOf("Accent") === 0 ? accent : g.indexOf("Lines") === 0 ? ink : "";
        return '<h3 class="l-h3">' + (sw ? '<span class="c-swatch" style="background:' + attr(sw) + '"></span>' : "") + esc(g) + "</h3>" +
          FIELDS.filter(function (f) { return f.group === g; }).map(function (f) {
            var mine = get(own, f.path), inherited = isDef ? f.def : (get(base, f.path) !== undefined ? get(base, f.path) : f.def);
            var v = mine !== undefined ? mine : inherited, shown = Math.round(v * f.k * 100) / 100;
            return '<div class="c-field' + (!isDef && mine !== undefined ? " is-own" : "") + '"><span class="m-label"><span>' + esc(f.label) + "</span></span>" +
              '<div class="c-slider"><input type="range" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '" value="' + shown + '" data-f="' + f.path + '" aria-label="' + attr(g + " " + f.label) + '">' +
              '<input type="number" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '" value="' + shown + '" data-n="' + f.path + '" aria-label="' + attr(g + " " + f.label + " value") + '">' +
              '<button type="button" class="c-reset" data-reset="' + f.path + '" title="' + (isDef ? "Back to the original" : "Back to the default") + '"' + (mine === undefined ? " disabled" : "") + ">&#8634;</button></div>" +
              (f.hint ? '<span class="m-hint">' + esc(f.hint) + "</span>" : "") + "</div>";
          }).join("");
      }).join("") + "</div>";

    $$("[data-pick]", side).forEach(function (li) { li.onclick = function () { select(li.dataset.pick); }; });
    var clear = $("[data-clear]", side);
    if (clear) clear.onclick = function () { snapshot(); delete place(st.style).items[st.sel[st.style]]; applyAll(); drawSide(); saveDraft(); };
    var dragging = {};
    function put(path, display) {
      var f = FIELDS.filter(function (x) { return x.path === path; })[0];
      var n = Math.min(f.max, Math.max(f.min, parseFloat(display)));
      if (isNaN(n)) return;
      set(target(st.sel[st.style]), path, Math.round(n / f.k * 10000) / 10000);
      $('[data-f="' + path + '"]', side).value = n; $('[data-n="' + path + '"]', side).value = n;
      var field = $('[data-f="' + path + '"]', side).closest(".c-field");
      if (st.sel[st.style] !== "default") field.classList.add("is-own");
      $('[data-reset="' + path + '"]', side).disabled = false;
      applyAll(); saveDraft();
    }
    $$("[data-f]", side).forEach(function (r) {
      r.addEventListener("input", function () { if (!dragging[r.dataset.f]) { snapshot(); dragging[r.dataset.f] = true; } put(r.dataset.f, r.value); });
      r.addEventListener("change", function () { dragging[r.dataset.f] = false; markList(); });
    });
    $$("[data-n]", side).forEach(function (n) { n.addEventListener("change", function () { snapshot(); put(n.dataset.n, n.value); markList(); }); });
    $$("[data-reset]", side).forEach(function (b) {
      b.onclick = function () { snapshot(); del(target(st.sel[st.style]), b.dataset.reset); applyAll(); drawSide(); saveDraft(); };
    });
    markStyles();
  }
  function markList() {
    $$('.l-item[data-pick]:not([data-pick="default"])').forEach(function (li) { $(".l-w", li).textContent = hasOwn(li.dataset.pick) ? "own" : "default"; });
  }

  /* ---------- save: only "covers" in site.json changes ---------- */
  function download() {
    if (!changed()) { toast("Nothing has changed yet"); return; }
    window.Repo.save({
      tool: "covers", title: "Save cover animation settings", message: "Cover animation: " + coverParts().join(", "),
      json: [{ path: "content/site.json", base: st.site, mine: siteWith(st.covers), why: "Cover animation settings only" }],
      done: function (res) {
        var site = res.json["content/site.json"];
        if (site) { st.site = clone(site); st.liveCovers = norm(site.covers); st.covers = clone(st.liveCovers); }
        saveDraft(); drawSide();
      }
    });
  }

  function toast(msg) {
    var t = document.createElement("div"); t.className = "m-toast"; t.textContent = msg; document.body.appendChild(t);
    setTimeout(function () { t.classList.add("out"); }, 3400); setTimeout(function () { t.remove(); }, 4000);
  }

  window.CoverEditor = { state: st, select: select };
})();
