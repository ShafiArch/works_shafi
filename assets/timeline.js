/* Front page, "timeline" layout, after a project steps infographic: a row of
   years each underlined in the accent colour, a thin grey bar (optionally broken
   into labelled phases), and the works hanging from it on dashed accent lines: an
   accent circle holding a small live line drawing, a big number, a bold title and
   a few lines of grey text, at staggered heights. Rows wrap to the screen and stay
   even (four and three, not six and one). assets/front.js calls Timeline.build().

   Three views, all drawn here:
     the front page      a short list you arrange (site.json "timeline" "items")
     All projects        index.html?all=1, every work by year (the button top right)
     a group             index.html?group=<item id>, the works behind one group item

   site.json "timeline": {
     "title": "Timeline", "subtitle": "Selected works",
     "order": "listed",                   // as arranged; or "newest", "oldest" (by year)
     "perRow": "auto",                    // or 2 to 10: most items in one row
     "spacing": "auto",                   // the projects share the width; or 120 to 400: px from one
                                          // project to the next on a wide screen (every view; phones share the width)
     "otherLabel": "",                    // the year heading for items without a year ("" shows none)
     "allButton": "All projects",         // the button to the All projects view ("" hides it)
     "circle": { "style": "fill",         // or "outline": a ring, the logo in the ring's colour
                 "color": "",             // "#2f5fc4"; empty uses the accent
                 "content": "logos",      // logos from the logos folder, or "drawings" (animated)
                 "logoColors": "auto" },  // "auto" recolours a logo to suit the circle; "original" keeps its own
     "line": { "opacity": 1 },            // the dashed lines from the bar to the circles: 1 solid, 0 hidden
     "all": { "title": "All projects", "subtitle": "...", "order": "newest",
              "otherLabel": "Other works", "hide": ["awards"],     // works left out of All projects
              "items": { "<work id>": { "size", "drop", "title", "year", "lines", "art", "logo", "url" } },
                                          // optional, per work, All projects only (as an item's, below);
                                          // anything left out stays automatic (sizes and drops by place)
              "sequence": ["<work id>", ...] },   // optional: the order of works within the same year
     "phases": [{ "label": "MS Design Technology, UW", "from": 2024, "to": 2026 }],
     "items": [{ "id", "year": "2024-25", "title", "lines": [], "art", "logo", "size": "xs|s|m|l|xl",
                 "drop": "auto" | 0 to 600 (px on a wide screen) | "short|medium|long",
                 and what it opens: "work": "<work id>" | "works": ["<work id>", ...] | "url": "https://...",
                 "page": { "subtitle", "order": "newest|oldest", "otherLabel",     // a group only, all optional:
                           "items": { "<work id>": { ... } }, "sequence": [...] } }]   // its own page, as "all" above
   }
   An item with a work takes its title, year, drawing, lines and link from it unless
   the item says otherwise. An item with several works is a group: it opens its own
   timeline of those works, arranged in its "page" like All projects (without one,
   by year, with automatic circles and lines). An item with only a url links there; with nothing it is
   a milestone. Years are "2026", or a range with a hyphen, "2024-25" or "2014-2020".

   Logos: a circle shows logos/<item id>.svg (or the logo of its work, or the file
   named in "logo"), as listed in content/logos.json; without one it shows the
   item's animated line drawing. In "auto" colours a logo is a stencil: its shapes
   take the page colour in a filled circle and the circle's colour in a ring. */
(function () {
  "use strict";
  var S = window.Site, esc = S.esc;
  var SIZES = { xs: 44, s: 58, m: 82, l: 108, xl: 136 };
  var DROPS = { short: 16, medium: 64, long: 128 };
  var AUTO = [18, 96, 46, 128, 30, 74, 110, 56];      // the stagger, in px on a wide screen
  var AUTO_SIZE = ["m", "s", "l", "s", "m", "l", "s", "m"];   // circles in the All projects view
  var MIN_COL = 150;                                   // narrowest column, px
  var SPACING = [120, 400];                            // a set spacing, px from one project to the next
  var WRAP = 1560;                                     // widest timeline when the projects share the width (.tl-wrap, site.css)

  /* "auto" (or nothing) -> 0, the projects share the width; a number -> px, kept within SPACING */
  function spacingOf(v) {
    var n = parseFloat(v);
    return isNaN(n) ? 0 : Math.max(SPACING[0], Math.min(SPACING[1], n));
  }
  /* the lines from the bar: { "opacity": 0.6 } -> 0.6; 60 also reads as 60% */
  function opacityOf(l) {
    var n = parseFloat(l && typeof l === "object" ? l.opacity : l);
    if (isNaN(n)) return 1;
    if (n > 1) n /= 100;
    return Math.max(0, Math.min(1, n));
  }

  function external(w) { return w && w.kind === "link" && w.open === "tab" ? S.linkAttrs(w.href) : ""; }
  function textLines(v) { return (Array.isArray(v) ? v : []).filter(function (l) { return l != null && String(l).trim(); }).map(String); }

  /* "2026", 2026, "2024-25", "2014-2020" -> { from, to, label }. Other text keeps
     its words as the label and sorts by the first year in it, if any. */
  function years(v) {
    var s = String(v == null ? "" : v).trim();
    if (!s) return null;
    var m = s.replace(/\s*[-\u2013\u2014]\s*/, "-").match(/^(\d{4})(?:-(\d{2}|\d{4}))?$/);
    if (!m) { var d = s.match(/\d{4}/); return { from: d ? +d[0] : null, to: d ? +d[0] : null, label: s }; }
    var a = +m[1], b = a;
    if (m[2]) {
      b = m[2].length === 2 ? Math.floor(a / 100) * 100 + +m[2] : +m[2];
      if (b < a && m[2].length === 2) b += 100;
      if (b < a) b = a;
    }
    return { from: a, to: b, label: m[2] ? m[1] + "-" + m[2] : m[1] };
  }
  function dated(x) { return !!(x.y && x.y.from != null); }

  function dropOf(d) {
    if (d === undefined || d === null || d === "" || d === "auto") return "auto";
    var n = parseFloat(d);
    if (!isNaN(n)) return Math.max(0, Math.min(600, n));
    return DROPS[d] != null ? DROPS[d] : "auto";
  }

  /* the group item with this id (several works behind one circle) */
  function groupOf(site, id) {
    return ((site.timeline || {}).items || []).filter(function (it) { return it && it.id === id && Array.isArray(it.works) && it.works.length; })[0] || null;
  }

  /* a group's own page settings: the line under its title, order, and each work's circle, line and texts */
  function pageOf(g) { return g && g.page && typeof g.page === "object" && !Array.isArray(g.page) ? g.page : {}; }

  /* a work as its own item (All projects, a group); ov: its settings on that page, if any */
  function fromWork(w, k, ov) {
    ov = ov && typeof ov === "object" && !Array.isArray(ov) ? ov : {};
    var lines = textLines(ov.lines);
    return { k: k, id: w.id, y: years(ov.year != null && ov.year !== "" ? ov.year : w.year), title: ov.title || w.title || w.id,
      art: ov.art || (w.shelf && w.shelf.art) || "web", lines: (lines.length ? lines : [w.category, w.subtitle].filter(Boolean)).slice(0, 3),
      href: ov.url || w.href, ext: ov.url ? S.linkAttrs(ov.url) : external(w), nav: "",
      size: SIZES[ov.size] ? ov.size : "auto", drop: dropOf(ov.drop), work: w.id, logo: ov.logo || "", style: ov.style };
  }

  function fromItem(it, k, byId) {
    if (!it || it.hidden) return null;
    var w = it.work ? byId[it.work] : null;
    if (it.work && !w) return null;                                   // that work is hidden or gone
    var group = !w && Array.isArray(it.works) ? it.works.map(function (id) { return byId[id]; }).filter(Boolean) : [];
    if (!w && Array.isArray(it.works) && it.works.length && !group.length && !it.url) return null;   // every work in it is hidden
    var one = group.length === 1 ? group[0] : null;
    var y = years(it.year != null && it.year !== "" ? it.year : w ? w.year : one ? one.year : "");
    var lines = textLines(it.lines);
    if (!lines.length && (w || one)) lines = [(w || one).category, (w || one).subtitle].filter(Boolean);
    if (!lines.length && group.length > 1) lines = [group.length + " works"];
    var href = "", ext = "", nav = "";
    if (it.url) { href = it.url; ext = S.linkAttrs(it.url); }
    else if (w || one) { href = (w || one).href; ext = external(w || one); }
    else if (group.length > 1) { href = "index.html?group=" + encodeURIComponent(it.id); nav = "group"; }
    var title = it.title || ((w || one) && (w || one).title) || "";
    var art = it.art || ((w || one) && (w || one).shelf && (w || one).shelf.art) || "web";
    return { k: k, id: it.id || it.work || S.slugify(title) || "item-" + k, y: y, title: title, art: art,
      lines: lines.slice(0, 3), href: href, ext: ext, nav: nav, size: SIZES[it.size] ? it.size : "m", drop: dropOf(it.drop),
      work: (w || one) ? (w || one).id : "", logo: it.logo || "", style: it.style };
  }

  /* newest first goes by the last year of a range (2018-24 counts as 2024), oldest first by the first.
     Within the same years: seq (ids, All projects' "sequence") if given, then the list's own order. */
  function sortBy(list, order, seq) {
    if (order !== "newest" && order !== "oldest") return list;          // "listed": as arranged
    var newest = order === "newest", pos = {};
    (Array.isArray(seq) ? seq : []).forEach(function (id, i) { if (pos[id] == null) pos[id] = i; });
    function tie(a, b) {
      var pa = pos[a.id] != null ? pos[a.id] : Infinity, pb = pos[b.id] != null ? pos[b.id] : Infinity;
      return pa < pb ? -1 : pa > pb ? 1 : a.k - b.k;
    }
    return list.slice().sort(function (a, b) {
      if (!dated(a) || !dated(b)) return (!dated(a)) - (!dated(b)) || tie(a, b);
      return newest ? (b.y.to - a.y.to) || (b.y.from - a.y.from) || tie(a, b)
        : (a.y.from - b.y.from) || (a.y.to - b.y.to) || tie(a, b);
    });
  }

  /* what one view shows */
  function resolve(site, works, view) {
    view = view || {};
    var conf = site.timeline || {}, all = conf.all || {}, byId = {};
    works.forEach(function (w) { byId[w.id] = w; });
    if (view.all || view.group) {
      var g = view.group ? groupOf(site, view.group) : null, ids = [];
      if (g) ids = g.works;
      else if (view.all) {
        var hide = Array.isArray(all.hide) ? all.hide : ["awards"];
        ids = works.map(function (w) { return w.id; }).filter(function (id) { return hide.indexOf(id) < 0; });
      }
      var pg = pageOf(g), from = g ? pg : view.all ? all : {};
      var own = from.items && typeof from.items === "object" && !Array.isArray(from.items) ? from.items : {};
      var list = ids.map(function (id) { return byId[id]; }).filter(Boolean).map(function (w, k) { return fromWork(w, k, own[w.id]); });
      return {
        mode: view.group ? "group" : "all", found: !view.group || !!g,
        title: view.group ? (g ? g.title || "" : "Not found") : all.title || "All projects",
        subtitle: view.group ? (g ? pg.subtitle || textLines(g.lines).join(", ") : "") : all.subtitle != null ? all.subtitle : "Every work, newest first",
        otherLabel: pg.otherLabel != null ? pg.otherLabel : all.otherLabel != null ? all.otherLabel : "Other works",
        phases: conf.phases || [], perRow: all.perRow, circle: conf.circle || {},
        spacing: spacingOf(conf.spacing), line: opacityOf(conf.line),
        list: sortBy(list, pg.order || all.order || "newest", g ? pg.sequence : view.all ? all.sequence : null)
      };
    }
    var items = (conf.items || []).map(function (it, k) { return fromItem(it, k, byId); }).filter(Boolean);
    return { mode: "front", found: true, title: conf.title || "Timeline", subtitle: conf.subtitle || "", otherLabel: conf.otherLabel || "",
      phases: conf.phases || [], perRow: conf.perRow, circle: conf.circle || {}, spacing: spacingOf(conf.spacing), line: opacityOf(conf.line),
      list: sortBy(items, conf.order || "listed") };
  }

  function phaseOf(phases, y) {
    if (!y || y.from == null) return null;
    for (var i = 0; i < phases.length; i++) {
      var p = phases[i], a = parseInt(p.from, 10), b = parseInt(p.to, 10);
      if (isNaN(a)) continue;
      if (isNaN(b)) b = a;
      if (y.from >= Math.min(a, b) && y.from <= Math.max(a, b)) return p;
    }
    return null;
  }

  /* the logo file of an item: its own choice, its id, or its work's */
  function logoOf(it, logos) { return it.logo || (logos && (logos[it.id] || (it.work && logos[it.work]))) || ""; }
  function markHTML(it, R) {
    // animated drawings: only a logo file chosen for this very item still shows instead
    var src = R.circle.content === "drawings" ? it.logo || "" : logoOf(it, R.logos);
    if (!src) return '<canvas class="tl-canvas" data-art="' + esc(it.art) + '" aria-hidden="true"></canvas>';
    if (R.circle.logoColors === "original") return '<img class="tl-logo is-original" src="' + esc(src) + '" alt="" aria-hidden="true">';
    var url = S.abs(src, location.href).replace(/"/g, "%22");
    return '<span class="tl-logo" style="' + esc('-webkit-mask-image:url("' + url + '");mask-image:url("' + url + '")') + '" aria-hidden="true"></span>';
  }

  function rowHTML(row, n, R, fit, start) {
    var segs = [], bars = [];
    row.forEach(function (it) {
      var key = it.y ? "y:" + it.y.label : "other", last = segs[segs.length - 1];
      if (last && last.key === key) last.span++;
      else segs.push({ key: key, y: it.y, label: it.y ? it.y.label : R.otherLabel, span: 1 });
    });
    segs.forEach(function (sg) {
      var ph = phaseOf(R.phases, sg.y), last = bars[bars.length - 1];
      if (ph && last && last.ph === ph) last.span += sg.span;
      else bars.push({ ph: ph, label: ph ? ph.label || "" : "", span: sg.span });
    });
    var labelled = bars.some(function (b) { return b.label; });
    return '<div class="tl-row" style="--n:' + n + (fit.step ? ";--step:" + fit.step + "px" : "") + '">' +
      '<div class="tl-years">' + segs.map(function (sg) { return '<span class="tl-year' + (sg.label ? "" : " is-blank") + '" style="grid-column:span ' + sg.span + '">' + esc(sg.label) + "</span>"; }).join("") + "</div>" +
      '<div class="tl-bars' + (labelled ? " has-label" : "") + '" aria-hidden="true">' + bars.map(function (b) { return '<span class="tl-bar" style="grid-column:span ' + b.span + '"><span>' + esc(b.label) + "</span></span>"; }).join("") + "</div>" +
      '<div class="tl-items">' + row.map(function (it, j) {
        var sz = it.size === "auto" ? AUTO_SIZE[(start + j) % AUTO_SIZE.length] : it.size;
        var d = it.drop === "auto" ? AUTO[(start + j) % AUTO.length] : it.drop;
        if (fit.narrow) d = Math.min(d, 150);                          // long lines stay short on phones
        var size = Math.round(SIZES[sz] * fit.k), drop = Math.round(d * fit.k), tag = it.href ? "a" : "div";
        return "<" + tag + ' class="tl-item' + (it.href ? "" : " is-milestone") + (it.nav ? " is-group" : "") + '" data-k="' + it.k + '" data-i="' + (start + j) + '" data-id="' + esc(it.id) + '"' +
          (it.href ? ' href="' + esc(it.href) + '"' + it.ext : "") + (it.nav ? ' data-view="group"' : "") +
          ' style="--size:' + size + "px;--drop:" + drop + 'px">' +
          '<span class="tl-stem" aria-hidden="true"></span>' +
          '<span class="tl-dot">' + markHTML(it, R) + "</span>" +
          '<span class="tl-num">' + S.pad(start + j) + "</span>" +
          '<span class="tl-title">' + esc(it.title) + "</span>" +
          (it.lines.length ? '<span class="tl-lines">' + it.lines.map(function (l) { return "<span>" + esc(l) + "</span>"; }).join("") + "</span>" : "") +
          "</" + tag + ">";
      }).join("") + "</div></div>";
  }

  /* opts: view ({ all: true } or { group: id }), onPick(k, mode) for the site tools,
     navigate(href) to change view in place (front.js), scroll */
  function build(root, site, works, opts) {
    opts = opts || {};
    document.body.classList.add("front-timeline");
    var conf = site.timeline || {}, R = resolve(site, works, opts.view), list = R.list, canvases = [], drawn = "", io = null, sel = null;
    R.logos = opts.logos || {};
    var look = R.circle.style === "outline" ? " is-outline" : "", vars = [];
    if (S.isHex(R.circle.color)) vars.push("--tl-color:" + R.circle.color);
    // one colour for every drawing and logo in the circles (timeline.circle.ink); none: automatic
    if (S.isHex((conf.circle || {}).ink)) vars.push("--tl-ink:" + conf.circle.ink);
    if (R.line < 1) vars.push("--tl-line:" + R.line);
    var color = vars.length ? ' style="' + vars.join(";") + '"' : "";
    var button = conf.allButton != null ? conf.allButton : "All projects", count = resolve(site, works, { all: true }).list.length;
    var allLink = button && count ? '<a class="tl-all" href="index.html?all=1" data-view="all">' + esc(button) + ' <span class="tl-all-n">' + count + '</span><span class="tl-all-arrow" aria-hidden="true">&#8594;</span></a>' : "";
    root.innerHTML = '<div class="tl-wrap tl-look tl-is-' + R.mode + look + '"' + color + '><header class="tl-head"><div class="tl-head-text">' +
      (R.mode !== "front" ? '<a class="tl-back" href="index.html" data-view="front"><span aria-hidden="true">&#8592;</span> ' + esc(conf.title || "Timeline") + "</a>" : "") +
      "<h1>" + esc(R.title) + "</h1>" + (R.subtitle ? "<p>" + esc(R.subtitle) + "</p>" : "") + "</div>" +
      (R.mode !== "all" ? allLink : "") + '</header><div class="tl-rows"></div></div>';
    if (R.mode !== "front") document.title = R.title + " · " + site.name;
    // styles of single parts: the site's, then each item's own (core.js, applyStyles)
    S.applyStyles([[site.styles, ""]].concat(list.filter(function (it) { return it.style; }).map(function (it) { return [it.style, '.tl-item[data-id="' + String(it.id).replace(/["\\]/g, "") + '"] ']; })));
    var wrap = root.querySelector(".tl-wrap"), rows = root.querySelector(".tl-rows");
    if (!list.length) {
      rows.innerHTML = '<p class="load-error">' + (!R.found ? 'This group is not on the timeline any more. <a href="index.html" data-view="front">Back to the timeline</a>.'
        : R.mode === "front" ? "Nothing on the timeline yet. Add items in the layout editor, Timeline." : "No works here yet.") + "</p>";
    }

    function unmount() {
      if (io) io.disconnect();
      if (window.Covers) canvases.forEach(function (c) { window.Covers.unmount(c); });
      canvases = [];
    }
    /* the width inside the page margins */
    function room() {
      var cs = getComputedStyle(root), w = root.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
      return w > 0 ? w : 1200;
    }
    function draw(force) {
      if (!list.length) return;
      var full = room(), narrow = full < 560, k = narrow ? 0.72 : full < 900 ? 0.86 : 1;
      // a set spacing: px from one project to the next, smaller on tablets; phones share the width.
      // It may use the whole width between the margins; shared, the timeline stops at WRAP.
      var step = R.spacing && !narrow ? Math.round(R.spacing * k) : 0, W = step ? full : Math.min(full, WRAP);
      var n = Math.max(2, Math.floor(W / (step || MIN_COL))), max = parseInt(R.perRow, 10);
      if (max >= 2 && max <= 10) n = Math.min(n, max);
      n = Math.min(n, list.length);
      n = Math.ceil(list.length / Math.ceil(list.length / n));         // even rows
      // the spacing shown, in px on a wide screen (the layout editor starts its slider here)
      wrap.setAttribute("data-step", narrow ? "" : String(step ? R.spacing : Math.floor(W / n / k)));
      var key = n + "/" + step + "/" + k;
      if (key === drawn && !force) return;
      drawn = key; unmount();
      // with a set spacing the timeline, title and button included, is as wide as its rows, centred
      wrap.style.maxWidth = step ? Math.max(n * step, 480) + "px" : "";
      var fit = { k: k, narrow: narrow, step: step }, html = "";
      for (var i = 0; i < list.length; i += n) html += rowHTML(list.slice(i, i + n), n, R, fit, i);
      rows.innerHTML = html;
      if (sel != null) mark(sel);
      // size and place of each drawing or logo (Cover animation tool); drawings also start
      [].forEach.call(rows.querySelectorAll(".tl-item"), function (el) {
        var it = list[+el.dataset.i], m = el.querySelector(".tl-canvas, .tl-logo"), cs = S.coverStyle(site, it.id, "timeline");
        if (!m) return;
        S.applyCoverBox(m, cs);
        if (m.tagName === "CANVAS" && window.Covers) { window.Covers.mount(m, window.Covers.has(m.dataset.art) ? m.dataset.art : "web", +el.dataset.i, cs); canvases.push(m); }
      });
      if (!window.Covers || !canvases.length) return;
      // the drawings always move, whatever the computer's reduced motion setting (as on the
      // Grasshopper collection: with it honoured, the owner's desktop showed still or empty circles)
      // only the drawings on screen move
      if ("IntersectionObserver" in window) {
        io = new IntersectionObserver(function (es) {
          es.forEach(function (e) { if (e.isIntersecting) window.Covers.activate(e.target); else window.Covers.deactivate(e.target); });
        }, { rootMargin: "80px" });
        canvases.forEach(function (c) { io.observe(c); });
      } else canvases.forEach(function (c) { window.Covers.activate(c); });
    }
    /* the item picked in a tool: a number is a front page item (its place in "items"), text a work id (All projects, a group) */
    function isSel(el, k) { return typeof k === "string" ? el.getAttribute("data-id") === k : +el.dataset.k === k; }
    function mark(k) {
      [].forEach.call(rows.querySelectorAll(".tl-item"), function (el) { el.classList.toggle("is-selected", isSel(el, k)); });
    }
    draw(true);
    if (opts.onPick) rows.addEventListener("click", function (e) {
      var el = e.target.closest(".tl-item"); if (!el) return;
      e.preventDefault(); opts.onPick(+el.dataset.k, R.mode, el.getAttribute("data-id"));
    });
    // All projects, a group and back: the page changes view in place
    function onNav(e) {
      var a = e.target.closest("a[data-view]");
      if (!a || !opts.navigate || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); opts.navigate(a.getAttribute("href"));
    }
    root.addEventListener("click", onNav);
    var rz;
    function onResize() { clearTimeout(rz); rz = setTimeout(function () { draw(false); if (window.Covers) window.Covers.refresh(); }, 90); }
    function onTheme() { if (window.Covers) window.Covers.refresh(); }
    window.addEventListener("resize", onResize);
    window.addEventListener("site-theme", onTheme);
    return {
      mode: R.mode,
      select: function (k) {
        sel = k; mark(k);
        var el = [].filter.call(rows.querySelectorAll(".tl-item"), function (x) { return isSel(x, k); })[0];
        if (!el || opts.scroll === false) return;
        // this window only: scrollIntoView would also scroll a tool around its preview
        var r = el.getBoundingClientRect();
        if (r.top < 0 || r.bottom > innerHeight) window.scrollTo({ top: Math.max(0, window.scrollY + r.top - Math.max(16, (innerHeight - r.height) / 2)), behavior: "smooth" });
      },
      destroy: function () {
        window.removeEventListener("resize", onResize);
        window.removeEventListener("site-theme", onTheme);
        root.removeEventListener("click", onNav);
        unmount(); document.body.classList.remove("front-timeline"); root.innerHTML = "";
      }
    };
  }

  window.Timeline = { build: build, resolve: resolve, years: years, groupOf: groupOf, pageOf: pageOf, logoOf: logoOf, lineOpacity: opacityOf, sortBy: sortBy,
    SIZES: SIZES, DROPS: DROPS, SPACING: SPACING, AUTO: AUTO, AUTO_SIZE: AUTO_SIZE };
})();
