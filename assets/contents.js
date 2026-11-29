/* Front page, "contents" layout: a row of numbered cards on a faint grid, each
   with a light grey block and a live line drawing, a title and up to three short
   lines. assets/front.js chooses the layout and calls Contents.build().

   site.json "contents": {
     "title": "Contents",
     "columns": "auto",          // or 4 to 8: cards per row on wide screens
     "numbers": "alternate",     // or "top", "bottom": where the card numbers sit
     "grid": true,               // the faint drafting grid behind the page
     "cards": [{ "id", "title", "art", "lines": ["...", "..."], "works": ["work id", ...], "url": "" }]
   }
   A card with one work opens it; with several it opens index.html?group=<id>,
   which shows those works as cards; with a url it opens that address; with
   nothing it shows as in preparation. */
(function () {
  "use strict";
  var S = window.Site, esc = S.esc;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function external(it) { return it.kind === "link" && it.open === "tab" ? S.linkAttrs(it.href) : ""; }

  /* card data -> { title, art, lines, href, ext } */
  function fromCard(card, byId) {
    var ws = (card.works || []).map(function (id) { return byId[id]; }).filter(Boolean);
    var href = "", ext = "";
    if (card.url) { href = card.url; ext = S.linkAttrs(card.url); }
    else if (ws.length === 1) { href = ws[0].href; ext = external(ws[0]); }
    else if (ws.length > 1) href = "index.html?group=" + encodeURIComponent(card.id);
    var lines = (card.lines || []).filter(function (l) { return l && String(l).trim(); });
    if (!href && !lines.length) lines = ["In preparation"];
    return { id: card.id, title: card.title || "", art: card.art || "web", lines: lines, href: href, ext: ext, count: ws.length };
  }
  function fromWork(it) {
    var lines = [it.category, it.year].filter(Boolean);
    return { id: it.id, title: it.title, art: (it.shelf && it.shelf.art) || "web", lines: lines, href: it.href, ext: external(it) };
  }

  function cardHTML(c, i, numbers) {
    var tag = c.href ? "a" : "div", low = numbers === "bottom" || (numbers !== "top" && i % 2);
    return "<" + tag + ' class="ct-card' + (c.href ? "" : " is-soon") + (low ? " is-even" : "") + '"' +
      (c.href ? ' href="' + esc(c.href) + '"' + c.ext : "") + ' data-i="' + i + '">' +
      '<span class="ct-fig"><span class="ct-block"></span><span class="ct-num">' + (i + 1) + ".</span>" +
      '<canvas class="ct-canvas" data-art="' + esc(c.art) + '" aria-hidden="true"></canvas></span>' +
      '<span class="ct-title">' + esc(c.title) + "</span>" +
      '<span class="ct-lines">' + c.lines.map(function (l) { return "<span>" + esc(l) + "</span>"; }).join("") + "</span>" +
      "</" + tag + ">";
  }

  /* cards per row on wide screens: a set number, or as many as fit in one or two even rows */
  function columns(conf, n) {
    var c = parseInt(conf.columns, 10);
    if (c >= 3 && c <= 8) return c;
    if (n <= 5) return 0;          // a few cards sit at the right, at their natural width
    return n <= 8 ? n : Math.min(8, Math.ceil(n / 2));
  }

  function build(root, site, works, groupId, opts) {
    opts = opts || {};
    document.body.classList.add("front-contents");
    var conf = site.contents || {}, byId = {};
    document.body.classList.toggle("no-grid", conf.grid === false);
    works.forEach(function (w) { byId[w.id] = w; });
    var cards, heading, group = null;
    if (groupId) group = (conf.cards || []).filter(function (c) { return c.id === groupId; })[0];
    if (group) {
      cards = (group.works || []).map(function (id) { return byId[id]; }).filter(Boolean).map(fromWork);
      heading = '<a class="ct-back" href="index.html"><span aria-hidden="true">&#8592;</span> ' + esc(conf.title || "Contents") + "</a>" +
        '<h1 class="ct-head">' + esc(group.title) + "</h1>";
      document.title = group.title + " · " + site.name;
    } else {
      cards = (conf.cards || []).map(function (c) { return fromCard(c, byId); });
      heading = '<h1 class="ct-head">' + esc(conf.title || "Contents") + "</h1>";
    }
    var api = { destroy: function () { document.body.classList.remove("front-contents", "no-grid"); root.innerHTML = ""; }, select: function () {} };
    if (!cards.length) { root.innerHTML = '<div class="ct-wrap">' + heading + '<p class="load-error">No cards yet. Add them in the layout editor, Contents cards.</p></div>'; return api; }
    var cols = group ? 0 : columns(conf, cards.length);
    root.innerHTML = '<div class="ct-wrap">' + heading + '<div class="ct-grid' + (cols ? "" : " is-fit") + '"' + (cols ? ' style="--ct-cols:' + cols + '"' : "") + ">" +
      cards.map(function (c, i) { return cardHTML(c, i, conf.numbers); }).join("") + "</div></div>";

    if (opts.onPick) root.querySelector(".ct-grid").addEventListener("click", function (e) {
      var card = e.target.closest(".ct-card"); if (!card) return;
      e.preventDefault(); opts.onPick(+card.dataset.i);
    });
    api.select = function (i) {
      [].forEach.call(root.querySelectorAll(".ct-card"), function (c) { c.classList.toggle("is-selected", +c.dataset.i === i); });
    };
    if (!window.Covers) return api;
    var canvases = [].slice.call(root.querySelectorAll(".ct-canvas"));
    canvases.forEach(function (c, i) {
      var cs = S.coverStyle(site, cards[i].id, "contents");
      S.applyCoverBox(c, cs);
      window.Covers.mount(c, window.Covers.has(c.dataset.art) ? c.dataset.art : "web", i, cs);
      if (!reduced) window.Covers.activate(c);
    });
    var rz;
    function onResize() { clearTimeout(rz); rz = setTimeout(function () { window.Covers.refresh(); }, 80); }
    function onTheme() { window.Covers.refresh(); }
    window.addEventListener("resize", onResize);
    window.addEventListener("site-theme", onTheme);
    api.destroy = function () {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("site-theme", onTheme);
      canvases.forEach(function (c) { window.Covers.unmount(c); });
      document.body.classList.remove("front-contents", "no-grid");
      root.innerHTML = "";
    };
    return api;
  }

  /* kept for older callers: which front page to show */
  function choose(site) { return S.frontStyle(site); }

  window.Contents = { build: build, choose: choose, fromCard: fromCard };
})();
