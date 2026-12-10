/* Shared helpers: loading content, resolving shelf entries, small text formatting,
   header, footer and the theme picker. No build step, no framework. */
(function () {
  "use strict";

  var cache = {};
  function getJSON(url) {
    if (!cache[url]) {
      // the site tools read the repository itself (assets/repo.js), so they never
      // start from a published copy that has not caught up yet
      var tool = window.Repo && document.body && document.body.classList.contains("page-manage") && !/^https?:/i.test(url);
      cache[url] = tool
        ? window.Repo.read(url).then(function (t) { if (t == null) throw new Error("404 " + url); return JSON.parse(t); })
        : fetch(url, { cache: "no-cache" }).then(function (r) {
          if (!r.ok) throw new Error(r.status + " " + url);
          return r.json();
        });
    }
    return cache[url];
  }

  function isURL(s) { return /^https?:\/\//i.test(s || ""); }

  /* A project id is either a folder name inside projects/ or a full address of a
     folder that holds a project.json (another repository on GitHub Pages, say). */
  function projectBase(id) {
    if (isURL(id)) return id.replace(/project\.json$/i, "").replace(/\/?$/, "/");
    return "projects/" + id + "/";
  }

  function abs(src, base) {
    if (!src) return "";
    try { return new URL(src, new URL(base, location.href)).href; } catch (e) { return src; }
  }

  function slugify(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  /* Turns one entry of site.json "shelf" into everything the pages need. */
  function resolveEntry(entry, index) {
    if (entry.project) {
      var base = projectBase(entry.project);
      return getJSON(base + "project.json").then(function (p) {
        var merged = Object.assign({}, p, entry);
        merged.shelf = Object.assign({}, p.shelf || {}, entry.shelf || {});
        merged.kind = "project";
        merged.id = entry.project;
        merged.base = base;
        merged.href = "project.html?p=" + encodeURIComponent(entry.project);
        merged.cover = abs(merged.shelf.cover, base);
        merged.index = index;
        return merged;
      }).catch(function (err) {
        console.warn("Skipping shelf entry, project not found:", entry.project, err);
        return null;
      });
    }
    var e = Object.assign({}, entry);
    e.shelf = Object.assign({}, entry.shelf || {});
    e.kind = "link";
    e.id = entryId(entry);
    e.open = entry.open || "tab";
    e.href = e.open === "embed" ? "project.html?e=" + encodeURIComponent(e.id) : entry.url;
    e.cover = e.shelf.cover ? abs(e.shelf.cover, "content/") : "";
    e.index = index;
    return Promise.resolve(e);
  }

  /* site.json lists every entry in "works" (the work list order). "carousel" is
     the order of the books on the shelf, by id; an entry left out of it shows in
     the work list only. Without "carousel", every entry is a book, in works order.
     (Older files used "shelf" for "works"; it still works.) */
  function entryId(e) { return e.project || e.id || slugify(e.title); }

  function loadSite(site) {
    var list = (site.works || site.shelf || []).filter(function (e) { return e && !e.hidden; });
    return Promise.all(list.map(resolveEntry)).then(function (items) {
      var works = items.filter(Boolean).map(function (it, i) { it.n = i; return it; });
      var byId = {};
      works.forEach(function (it) { byId[it.id] = it; });
      var books = Array.isArray(site.carousel)
        ? site.carousel.map(function (id) { return byId[id]; }).filter(Boolean)
        : works.filter(function (it) { return it.book !== false; });
      return { works: works, books: books };
    });
  }
  function loadShelf(site) { return loadSite(site).then(function (r) { return r.works; }); }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* Text formatting for body copy: blank line = new paragraph,
     **bold**, *italic*, [label](https://link). */
  function inline(s) {
    return esc(s)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, t, u) {
        var ext = /^https?:/i.test(u);
        return '<a href="' + u + '"' + (ext ? ' target="_blank" rel="noopener"' : "") + ">" + t + "</a>";
      });
  }
  function md(s) {
    if (Array.isArray(s)) s = s.join("\n\n");
    return String(s || "").split(/\n\s*\n/).map(function (p) {
      p = p.trim();
      return p ? "<p>" + inline(p).replace(/\n/g, "<br>") + "</p>" : "";
    }).join("");
  }

  function pad(n) { return (n < 9 ? "0" : "") + (n + 1); }

  function linkAttrs(href) {
    return isURL(href) && href.indexOf(location.origin) !== 0 ? ' target="_blank" rel="noopener"' : "";
  }

  /* Accent colour: site.json "accent" holds one per theme ({ "trace": "#d0542c" }) and
     replaces that theme's accent, with the cover and spine accents that go with it.
     Themes without one keep their own. Applied again whenever the theme changes. */
  var accents = null;
  function isHex(v) { return /^#[0-9a-f]{6}$/i.test(v || ""); }
  function applyAccent(site) {
    if (site) accents = site.accent || {};
    if (!accents) return;
    var T = window.SITE_THEMES, v = T ? accents[T.current] : null, st = document.documentElement.style;
    ["--accent", "--cover-accent", "--tone-accent-bg"].forEach(function (k) { if (isHex(v)) st.setProperty(k, v); else st.removeProperty(k); });
  }
  window.addEventListener("site-theme", function () { applyAccent(); });

  /* Styles of single parts of a page, set in the editor. A map of part -> settings:
       content/site.json "styles"            every page (the timeline's parts, and project pages' parts for all projects)
       a timeline item's "style"             that item only
       project.json "styles"                 that project page
       a block's "style"                     that block only
     Settings by kind of part. Text: size (percent of the designed size, so it still follows the
     screen), color, weight. Year labels: also line (the underline). Hanging lines: color, width
     (px), style (dashed, solid, dotted), opacity. Time bar: color, size (its height in px).
     Circles: color, ink (the drawing). Everything left out keeps the design. */
  var PARTS = {
    "tl-h1": [".tl-head h1", "text", "Heading"], "tl-sub": [".tl-head-text > p", "text", "Line under the heading"], "tl-all": [".tl-all", "text", "All projects button"],
    "tl-year": [".tl-year", "year", "Year labels"], "tl-bar": [".tl-bar", "bar", "Time bar"], "tl-stem": [".tl-stem", "stem", "Hanging lines"],
    "tl-dot": [".tl-dot", "dot", "Circles"], "tl-num": [".tl-num", "text", "Numbers"], "tl-title": [".tl-title", "text", "Titles"], "tl-lines": [".tl-lines", "text", "Grey lines"],
    "top-name": [".top-name", "text", "Site name"], "top-nav": [".top-nav a", "text", "Top bar links"],
    "p-back": [".p-back", "text", "Back link"], "p-kicker": [".p-kicker", "text", "Category and year"], "p-title": [".p-title", "text", "Title"], "p-sub": [".p-sub", "text", "Line under the title"],
    "p-intro": [".p-intro", "text", "Introduction"], "p-fact-label": [".p-meta dt", "text", "Fact labels"], "p-fact": [".p-meta dd", "text", "Fact texts"],
    "p-caption": ["figcaption, .blk-caption", "text", "Captions"], "p-h2": [".blk-text h2, .blk-links h2", "text", "Headings"], "p-body": [".blk-text .prose", "text", "Text"],
    "p-quote": [".blk-quote p", "text", "Quotes"], "p-cite": [".blk-quote cite", "text", "Quote sources"]
  };
  function partCSS(map, scope) {
    var out = "";
    if (!map || typeof map !== "object") return out;
    function num(v, lo, hi) { v = parseFloat(v); return isNaN(v) ? null : Math.max(lo, Math.min(hi, v)); }
    Object.keys(map).forEach(function (key) {
      var P = PARTS[key], v = map[key]; if (!P || !v || typeof v !== "object") return;
      var kind = P[1], d = [], n;
      function sel(pre, post) { return P[0].split(",").map(function (s) { return "html " + (pre || "") + (scope || "") + s.trim() + (post || ""); }).join(","); }
      if (kind === "text" || kind === "year") {
        if ((n = num(v.size, 30, 400)) != null && n !== 100) d.push("zoom:" + n / 100);
        if (isHex(v.color)) d.push("color:" + v.color);
        if ((n = num(v.weight, 100, 900)) != null) d.push("font-weight:" + n);
        if (kind === "year" && isHex(v.line)) d.push("border-bottom-color:" + v.line);
      }
      if (kind === "stem") {
        if (isHex(v.color)) d.push("border-left-color:" + v.color);
        if ((n = num(v.width, 0.5, 8)) != null) d.push("border-left-width:" + n + "px", "margin-left:calc(var(--size) / 2 - " + n / 2 + "px)");
        if (/^(dashed|solid|dotted)$/.test(v.style || "")) d.push("border-left-style:" + v.style);
        if ((n = num(v.opacity, 0, 1)) != null) d.push("opacity:" + n);
      }
      if (kind === "bar") {
        if (isHex(v.color)) d.push("background:" + v.color);
        if ((n = num(v.size, 1, 40)) != null) d.push("height:" + n + "px");
      }
      if (kind === "dot") {
        if (isHex(v.color)) out += sel(".tl-look:not(.is-outline) ") + "{background:" + v.color + "!important}" + sel(".tl-look.is-outline ") + "{box-shadow:inset 0 0 0 1.5px " + v.color + "!important}";
        if (isHex(v.ink)) out += sel("", " .tl-canvas") + "{--cover-ink:" + v.ink + "!important;--cover-accent:" + v.ink + "!important}" + sel("", " .tl-logo") + "{background:" + v.ink + "!important}";
      }
      if (d.length) out += sel() + "{" + d.join("!important;") + "!important}";
    });
    return out;
  }
  /* list: [[map, scope], ...], later ones win; written into one style element of the page */
  function applyStyles(list) {
    var css = (list || []).map(function (x) { return partCSS(x[0], x[1]); }).join("");
    var el = document.getElementById("part-styles");
    if (!el) { if (!css) return; el = document.createElement("style"); el.id = "part-styles"; document.head.appendChild(el); }
    if (el.textContent !== css) el.textContent = css;
  }

  /* A project page's own look: project.json "look" is { "theme": "night" } (one of the themes,
     fixed for that page) or { "bg": "#2f7f86" } (its own background colour; the text turns black
     or near white, whichever reads better on it). The theme switch is hidden on such a page and
     the visitor's own choice is left alone for the rest of the site. */
  var LOOK_VARS = ["--bg", "--ink", "--ink-2", "--rule", "--img-blend", "color-scheme"];
  function rgbOf(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }); }
  function hexOf(c) { return "#" + c.map(function (v) { return ("0" + Math.round(Math.max(0, Math.min(255, v))).toString(16)).slice(-2); }).join(""); }
  function luminance(hex) {
    var c = rgbOf(hex).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function lookColors(bg) {
    var dark = luminance(bg) < 0.179, ink = dark ? "#f4f3ee" : "#000000", a = rgbOf(ink), b = rgbOf(bg);
    return { dark: dark, bg: bg.toLowerCase(), ink: ink,
      ink2: hexOf(a.map(function (v, i) { return v * 0.62 + b[i] * 0.38; })),
      rule: "rgba(" + a.join(", ") + ", " + (dark ? 0.2 : 0.16) + ")" };
  }
  function lookOf(p) {
    var l = p && p.look, T = window.SITE_THEMES;
    if (!l) return null;
    if (l.theme && T && T.THEMES[l.theme]) return { theme: l.theme };
    if (isHex(l.bg)) return { bg: l.bg.toLowerCase() };
    return null;
  }
  function applyLook(look) {
    var T = window.SITE_THEMES, root = document.documentElement, st = root.style;
    look = lookOf({ look: look });
    LOOK_VARS.forEach(function (k) { st.removeProperty(k); });
    root.classList.toggle("has-look", !!look);
    if (!look || !T) return;
    if (look.theme) { T.fix(look.theme); return; }
    var c = lookColors(look.bg);
    T.fix(c.dark ? "night" : T.DEFAULT);
    st.setProperty("--bg", c.bg); st.setProperty("--ink", c.ink); st.setProperty("--ink-2", c.ink2); st.setProperty("--rule", c.rule);
    st.setProperty("--img-blend", c.dark ? "normal" : "multiply"); st.setProperty("color-scheme", c.dark ? "dark" : "light");
  }

  /* The editor pages (page-layout) fill the window and scroll only inside their panels.
     If anything scrolls such a page anyway, put it back, so the top bar is never lost. */
  window.addEventListener("scroll", function () {
    var b = document.body;
    if (b && b.classList.contains("page-layout") && (window.scrollY || window.scrollX) && getComputedStyle(b).overflowY === "hidden") window.scrollTo(0, 0);
  }, { passive: true });

  /* The logos for the timeline circles: content/logos.json, written by
     tools/images.py logos from the files in logos/. Resolves to { "<id>": "logos/<id>.svg" }. */
  var logoList = null;
  function logos() {
    if (!logoList) logoList = fetch("content/logos.json", { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (d) { return (d && d.files) || {}; })
      .catch(function () { return {}; });
    return logoList;
  }

  function renderChrome(site) {
    applyAccent(site);
    var top = document.querySelector("[data-top]");
    if (top) {
      top.innerHTML =
        '<a class="top-name" href="index.html">' + esc(site.name) + "</a>" +
        '<nav class="top-nav">' + (site.nav || []).map(function (n) {
          return '<a href="' + esc(n.href) + '"' + linkAttrs(n.href) + ">" + esc(n.label) + "</a>";
        }).join("") + "</nav>";
      themeSwitch(top);
    }
    var foot = document.querySelector("[data-foot]");
    if (foot) {
      foot.innerHTML =
        '<div class="foot-about">' + md(site.about) + "</div>" +
        '<div class="foot-meta">' + esc(site.footer || site.name) + " · " + new Date().getFullYear() + "</div>";
    }
  }

  /* Trace / Night / Clay switch in the header. */
  function themeSwitch(top) {
    var T = window.SITE_THEMES;
    if (!T || !top) return;
    var box = document.createElement("div");
    box.className = "theme-switch";
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "Theme");
    box.innerHTML = Object.keys(T.THEMES).map(function (k) {
      return '<button type="button" data-set-theme="' + k + '" aria-pressed="' + (k === T.current) + '">' + esc(T.THEMES[k]) + "</button>";
    }).join("");
    box.addEventListener("click", function (e) {
      var b = e.target.closest("[data-set-theme]");
      if (b) T.set(b.dataset.setTheme);
    });
    window.addEventListener("site-theme", function (e) {
      [].forEach.call(box.children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.setTheme === e.detail)); });
    });
    top.appendChild(box);
  }

  /* Cover animation settings live in site.json "covers". Each front style has its own:
       bookshelf  "default": {...}, "books": { "<work id>": {...} }
       cards      "contents": { "default": {...}, "items": { "<card id>": {...} } }
       timeline   "timeline": { "default": {...}, "items": { "<item id>": {...} } }
     An item's own values override the default of its place.
     Values: size (1 = normal box), x and y (offset, % of the box width),
     speed, ink { weight, opacity }, accent { weight, opacity }. */
  var PLACES = { shelf: 1, contents: 1, timeline: 1 };
  function coverStyle(site, id, place) {
    var c = site.covers || {}, sec = place === "contents" || place === "timeline" ? c[place] || {} : null;
    var d = (sec || c)["default"] || {}, b = (sec ? sec.items || {} : c.books || {})[id] || {};
    return {
      size: pick(b.size, d.size), x: pick(b.x, d.x), y: pick(b.y, d.y), speed: pick(b.speed, d.speed),
      ink: Object.assign({}, d.ink || {}, b.ink || {}), accent: Object.assign({}, d.accent || {}, b.accent || {})
    };
  }
  function pick(a, b) { return a !== undefined ? a : b; }
  function applyCoverBox(canvas, cs) {
    function lim(v, lo, hi, dflt) { v = parseFloat(v); return isNaN(v) ? dflt : Math.min(hi, Math.max(lo, v)); }
    canvas.style.setProperty("--art-size", lim(cs.size, 0.4, 2, 1));
    canvas.style.setProperty("--art-x", lim(cs.x, -45, 45, 0));
    canvas.style.setProperty("--art-y", lim(cs.y, -60, 20, 0));
  }

  /* Which front page to show: ?front= in the address overrides site.json "front".
     ?all=1 is the timeline's All projects view. ?group=<id> opens the style that
     has a group of that id (a timeline group item or a contents card); when both
     do, the one that is the front page wins. */
  var FRONTS = ["shelf", "contents", "timeline"];
  var FRONT_NAMES = { shelf: "Bookshelf", contents: "Contents cards", timeline: "Timeline" };
  function frontStyle(site) {
    var q = new URLSearchParams(location.search), f = q.get("front"), g = q.get("group");
    if (FRONTS.indexOf(f) > -1) return f;
    if (q.get("all")) return "timeline";
    if (g && site) {
      var inTl = ((site.timeline || {}).items || []).some(function (it) { return it && it.id === g && Array.isArray(it.works) && it.works.length; });
      var inCt = ((site.contents || {}).cards || []).some(function (c) { return c && c.id === g; });
      if (inTl && inCt) return liveFront(site) === "contents" ? "contents" : "timeline";
      if (inTl) return "timeline";
      if (inCt) return "contents";
    }
    return liveFront(site);
  }
  function liveFront(site) { var f = site && site.front; return FRONTS.indexOf(f) > -1 ? f : "shelf"; }

  /* Book effect: site.json "book". Plain numbers in the units the editor shows.
     Defaults are the look the site was designed with. */
  var BOOK = {
    angle:  { def: 64,  min: 30, max: 90 },    // how far the open book turns toward you, degrees (90 = flat)
    depth:  { def: 95,  min: 0,  max: 100 },   // perspective strength
    edge:   { def: 100, min: 0,  max: 100 },   // thin dark strips at the spine edges (the fillet)
    curve:  { def: 0,   min: 0,  max: 100 },   // rounded spine, light across a cylinder
    crease: { def: 100, min: 0,  max: 100 },   // shading where the cover meets the spine
    shadow: { def: 100, min: 0,  max: 100 },   // floor shadow under the open book
    lift:   { def: 8,   min: 0,  max: 20 },    // px a spine rises on hover
    radius: { def: 0,   min: 0,  max: 8 },     // px corner rounding at the fore edge
    spine:  { def: 100, min: 60, max: 160 },   // spine width, percent of normal
    cover:  { def: 74,  min: 60, max: 90 },    // cover width as percent of its height
    gap:    { def: 4,   min: 0,  max: 12 },    // space between books, percent of book height
    speed:  { def: 0.9, min: 0.3, max: 2 }     // seconds for a book to turn
  };
  function bookValues(b) {
    var out = {};
    Object.keys(BOOK).forEach(function (k) {
      var d = BOOK[k], v = parseFloat((b || {})[k]);
      out[k] = isNaN(v) ? d.def : Math.min(d.max, Math.max(d.min, v));
    });
    return out;
  }
  function applyBook(el, b) {
    var v = bookValues(b), st = el.style;
    st.setProperty("--open-angle", v.angle);
    st.setProperty("--persp-k", (30 - 27.2 * v.depth / 100).toFixed(3));
    st.setProperty("--edge", v.edge / 100);
    st.setProperty("--curve", v.curve / 100);
    st.setProperty("--crease", v.crease / 100);
    st.setProperty("--shadow", v.shadow / 100);
    st.setProperty("--lift", v.lift);
    st.setProperty("--radius", v.radius);
    st.setProperty("--spine-k", v.spine / 100);
    st.setProperty("--cover-ratio", v.cover / 100);
    st.setProperty("--gap-k", v.gap / 100);
    st.setProperty("--dur", v.speed + "s");
    return v;
  }

  /* Light copies of project images (tools/images.py copies): the page shows the
     copy, a click opens the original. Resolves to { "projects/x/01.webp": {copy, w, h} }. */
  var copies = null;
  function webCopies() {
    if (!copies) copies = fetch("content/web-copies.json", { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (d) { return (d && d.files) || {}; })
      .catch(function () { return {}; });
    return copies;
  }

  /* The back link on project pages names the front page */
  function backLabel(site) { return { shelf: "Shelf", contents: "Contents", timeline: "Timeline" }[liveFront(site)]; }

  /* Typographic cover for entries without an image. */
  function typeCover(item, site) {
    var s = item.shelf || {};
    return '<div class="type-cover">' +
      '<div class="type-cover-title">' + esc(s.coverText || item.title) + "</div>" +
      (s.coverNote ? '<div class="type-cover-note">' + esc(s.coverNote) + "</div>" : "") +
      '<div class="type-cover-author">' + esc(site.name) + "</div></div>";
  }

  window.Site = {
    getJSON: getJSON, loadShelf: loadShelf, loadSite: loadSite, entryId: entryId, slugify: slugify, resolveEntry: resolveEntry, projectBase: projectBase,
    abs: abs, esc: esc, md: md, inline: inline, pad: pad, renderChrome: renderChrome,
    typeCover: typeCover, BOOK: BOOK, bookValues: bookValues, applyBook: applyBook, coverStyle: coverStyle, applyCoverBox: applyCoverBox, linkAttrs: linkAttrs, isURL: isURL,
    FRONTS: FRONTS, FRONT_NAMES: FRONT_NAMES, frontStyle: frontStyle, liveFront: liveFront, PLACES: PLACES,
    webCopies: webCopies, backLabel: backLabel, applyAccent: applyAccent, isHex: isHex, logos: logos, applyLook: applyLook, lookOf: lookOf, lookColors: lookColors, PARTS: PARTS, applyStyles: applyStyles
  };
})();
