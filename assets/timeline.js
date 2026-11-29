/* Front page, "timeline" layout, after a project steps infographic: a row of
   years each underlined in the accent colour, a grey bar broken into segments
   (labelled with phases such as studies or practice), and the works hanging from
   it on dashed accent lines: an accent circle holding the work's live line drawing,
   a big number, a bold title and a few lines of grey text. Items sit at
   staggered heights. Rows wrap to the screen: six or so items per row on a wide
   screen, two on a phone. assets/front.js calls Timeline.build().

   site.json "timeline": {
     "title": "Timeline", "subtitle": "Works, 2017 to 2026",
     "order": "oldest",                    // or "newest"
     "perRow": "auto",                     // or 3 to 8: most items in one row
     "otherLabel": "Other works",          // the heading for items without a year
     "phases": [{ "label": "MS Design Technology, UW", "from": 2024, "to": 2026 }],
     "items": [{ "id", "work": "<work id>", "year": 2021, "title": "", "lines": [], "art": "",
                 "url": "", "size": "s|m|l", "drop": "auto|short|medium|long", "draft": true }]
   }
   An item with a work takes its title, year, drawing and link from it unless the
   item says otherwise; an item without a work is a milestone (a url is optional).
   "draft": true only marks a year still to be confirmed in the layout editor. */
(function () {
  "use strict";
  var S = window.Site, esc = S.esc;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var SIZES = { s: 66, m: 86, l: 110 };
  var DROPS = { short: 14, medium: 58, long: 106 };
  var AUTO = [18, 82, 46, 106, 30, 66, 94, 54];      // the stagger, in px on a wide screen

  function external(w) { return w && w.kind === "link" && w.open === "tab" ? S.linkAttrs(w.href) : ""; }

  /* timeline items -> what to draw, in time order */
  function resolve(site, works) {
    var conf = site.timeline || {}, byId = {}, list = [];
    works.forEach(function (w) { byId[w.id] = w; });
    (conf.items || []).forEach(function (it, k) {
      if (!it || it.hidden) return;
      var w = it.work ? byId[it.work] : null;
      if (it.work && !w) return;                         // that work is hidden or gone
      var year = parseInt(it.year || (w && w.year), 10);
      var lines = (it.lines || []).filter(function (l) { return l && String(l).trim(); });
      if (!lines.length && w) lines = [w.category, w.subtitle].filter(Boolean);
      list.push({
        k: k, id: it.id || it.work || S.slugify(it.title) || "item-" + k,
        year: isNaN(year) ? null : year,
        title: it.title || (w && w.title) || "",
        art: it.art || (w && w.shelf && w.shelf.art) || "web",
        lines: lines.slice(0, 3),
        href: it.url || (w ? w.href : ""), ext: it.url ? S.linkAttrs(it.url) : external(w),
        size: SIZES[it.size] ? it.size : "m", drop: it.drop || "auto"
      });
    });
    var newest = conf.order === "newest";
    list.sort(function (a, b) {
      if (a.year == null || b.year == null) return (a.year == null) - (b.year == null) || a.k - b.k;
      return (newest ? b.year - a.year : a.year - b.year) || a.k - b.k;
    });
    return list;
  }

  function phaseOf(phases, year) {
    if (year == null) return null;
    for (var i = 0; i < phases.length; i++) {
      var p = phases[i], a = parseInt(p.from, 10), b = parseInt(p.to, 10);
      if (isNaN(a)) continue;
      if (isNaN(b)) b = a;
      if (year >= Math.min(a, b) && year <= Math.max(a, b)) return p;
    }
    return null;
  }

  function rowHTML(row, n, conf, k, start) {
    var segs = [], bars = [], phases = conf.phases || [];
    row.forEach(function (it) {
      var key = it.year == null ? "other" : it.year, last = segs[segs.length - 1];
      if (last && last.key === key) last.span++;
      else segs.push({ key: key, year: it.year, label: it.year == null ? conf.otherLabel || "Other works" : String(it.year), span: 1 });
    });
    segs.forEach(function (sg) {
      var ph = phaseOf(phases, sg.year), last = bars[bars.length - 1];
      if (ph && last && last.ph === ph) last.span += sg.span;
      else bars.push({ ph: ph, label: ph ? ph.label || "" : "", span: sg.span });
    });
    return '<div class="tl-row" style="--n:' + n + '">' +
      '<div class="tl-years">' + segs.map(function (sg) { return '<span class="tl-year" style="grid-column:span ' + sg.span + '">' + esc(sg.label) + "</span>"; }).join("") + "</div>" +
      '<div class="tl-bars" aria-hidden="true">' + bars.map(function (b) { return '<span class="tl-bar' + (b.label ? " has-label" : "") + '" style="grid-column:span ' + b.span + '"><span>' + esc(b.label) + "</span></span>"; }).join("") + "</div>" +
      '<div class="tl-items">' + row.map(function (it, j) {
        var size = Math.round(SIZES[it.size] * k), drop = Math.round((it.drop === "auto" ? AUTO[(start + j) % AUTO.length] : DROPS[it.drop] || AUTO[0]) * k);
        var tag = it.href ? "a" : "div";
        return "<" + tag + ' class="tl-item' + (it.href ? "" : " is-milestone") + '" data-k="' + it.k + '"' + (it.href ? ' href="' + esc(it.href) + '"' + it.ext : "") +
          ' style="--size:' + size + "px;--drop:" + drop + 'px">' +
          '<span class="tl-stem" aria-hidden="true"></span>' +
          '<span class="tl-dot"><canvas class="tl-canvas" data-art="' + esc(it.art) + '" aria-hidden="true"></canvas></span>' +
          '<span class="tl-num">' + S.pad(start + j) + "</span>" +
          '<span class="tl-title">' + esc(it.title) + "</span>" +
          (it.lines.length ? '<span class="tl-lines">' + it.lines.map(function (l) { return "<span>" + esc(l) + "</span>"; }).join("") + "</span>" : "") +
          "</" + tag + ">";
      }).join("") + "</div></div>";
  }

  function build(root, site, works, opts) {
    opts = opts || {};
    document.body.classList.add("front-timeline");
    var conf = site.timeline || {}, list = resolve(site, works), canvases = [], cols = 0, io = null, sel = null;
    root.innerHTML = '<div class="tl-wrap"><header class="tl-head"><h1>' + esc(conf.title || "Timeline") + "</h1>" +
      (conf.subtitle ? "<p>" + esc(conf.subtitle) + "</p>" : "") + '</header><div class="tl-rows"></div></div>';
    var rows = root.querySelector(".tl-rows");
    if (!list.length) { rows.innerHTML = '<p class="load-error">Nothing on the timeline yet. Add works in the layout editor, Timeline.</p>'; }

    function unmount() {
      if (io) io.disconnect();
      if (window.Covers) canvases.forEach(function (c) { window.Covers.unmount(c); });
      canvases = [];
    }
    function draw(force) {
      if (!list.length) return;
      var W = rows.clientWidth || root.clientWidth || 1200, narrow = W < 560;
      var n = Math.max(2, Math.floor(W / (narrow ? 150 : 196))), max = parseInt(conf.perRow, 10);
      if (max >= 3 && max <= 8) n = Math.min(n, max);
      n = Math.min(n, list.length);
      if (n === cols && !force) return;
      cols = n; unmount();
      var k = narrow ? 0.72 : W < 900 ? 0.86 : 1, html = "";
      for (var i = 0; i < list.length; i += n) html += rowHTML(list.slice(i, i + n), n, conf, k, i);
      rows.innerHTML = html;
      if (sel != null) mark(sel);
      if (!window.Covers) return;
      canvases = [].slice.call(rows.querySelectorAll(".tl-canvas"));
      canvases.forEach(function (c, i) {
        var it = list[i], cs = S.coverStyle(site, it.id, "timeline");
        S.applyCoverBox(c, cs);
        window.Covers.mount(c, window.Covers.has(c.dataset.art) ? c.dataset.art : "web", i, cs);
      });
      if (reduced) return;
      // only the drawings on screen move
      if ("IntersectionObserver" in window) {
        io = new IntersectionObserver(function (es) {
          es.forEach(function (e) { if (e.isIntersecting) window.Covers.activate(e.target); else window.Covers.deactivate(e.target); });
        }, { rootMargin: "80px" });
        canvases.forEach(function (c) { io.observe(c); });
      } else canvases.forEach(function (c) { window.Covers.activate(c); });
    }
    function mark(k) {
      [].forEach.call(rows.querySelectorAll(".tl-item"), function (el) { el.classList.toggle("is-selected", +el.dataset.k === k); });
    }
    draw(true);
    if (opts.onPick) rows.addEventListener("click", function (e) {
      var el = e.target.closest(".tl-item"); if (!el) return;
      e.preventDefault(); opts.onPick(+el.dataset.k);
    });
    var rz;
    function onResize() { clearTimeout(rz); rz = setTimeout(function () { draw(false); if (window.Covers) window.Covers.refresh(); }, 90); }
    function onTheme() { if (window.Covers) window.Covers.refresh(); }
    window.addEventListener("resize", onResize);
    window.addEventListener("site-theme", onTheme);
    return {
      select: function (k) { sel = k; mark(k); var el = rows.querySelector('.tl-item[data-k="' + k + '"]'); if (el && opts.scroll !== false) el.scrollIntoView({ block: "nearest", behavior: "smooth" }); },
      destroy: function () {
        window.removeEventListener("resize", onResize);
        window.removeEventListener("site-theme", onTheme);
        unmount(); document.body.classList.remove("front-timeline"); root.innerHTML = "";
      }
    };
  }

  window.Timeline = { build: build, resolve: resolve, SIZES: SIZES };
})();
