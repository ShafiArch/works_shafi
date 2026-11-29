/* Front page. Loads content/site.json and draws one of three layouts, chosen by
   "front" in site.json (?front= in the address overrides it, see Site.frontStyle):
     shelf     the bookshelf carousel   assets/shelf.js
     contents  the contents cards       assets/contents.js
     timeline  the timeline             assets/timeline.js
   and the Work list under it.

   Preview mode, used by the site tools (index.html?front=<style>&preview=1 in a
   frame): the tool sends { type: "works-front", site, front } to redraw with its
   draft, { type: "works-front-select", index } to mark an item, and
   { type: "works-book", book } to change the book effect live. The page answers
   "works-front-ready" once drawn and "works-front-pick" when an item is clicked. */
(function () {
  "use strict";
  var S = window.Site, esc = S.esc;
  var q = new URLSearchParams(location.search);
  var PREVIEW = (q.get("preview") === "1" || q.get("bookpreview") === "1") && window.parent !== window;
  var view = null, style = null, seq = 0;
  var roots = { shelf: "[data-shelf]", contents: "[data-contents]", timeline: "[data-timeline]" };

  S.getJSON("content/site.json").then(function (site) {
    S.renderChrome(site);
    document.title = site.name + (site.tagline ? ", " + site.tagline : "");
    return draw(site);
  }).then(function () {
    if (PREVIEW) startPreview();
  }).catch(function (err) {
    console.error(err);
    document.querySelector("[data-shelf]").innerHTML =
      '<p class="load-error">The site content could not be loaded. If you opened this file directly, run a small local server (see GUIDE.md).</p>';
  });

  function root(name) { return document.querySelector(roots[name]); }

  function draw(site, forced) {
    var mine = ++seq;
    return S.loadSite(site).then(function (r) {
      if (mine !== seq) return;                       // a newer draft arrived meanwhile
      if (view) { view.destroy(); view = null; }
      style = S.FRONTS.indexOf(forced) > -1 ? forced : S.frontStyle(site);
      Object.keys(roots).forEach(function (k) { var el = root(k); if (el) el.hidden = k !== style; });
      document.body.setAttribute("data-front", style);
      var pick = PREVIEW ? function (i) { window.parent.postMessage({ type: "works-front-pick", front: style, index: i }, location.origin); } : null;
      if (style === "contents" && window.Contents) view = window.Contents.build(root("contents"), site, r.works, q.get("group"), { onPick: pick });
      else if (style === "timeline" && window.Timeline) view = window.Timeline.build(root("timeline"), site, r.works, { onPick: pick });
      else view = window.Shelf.build(root("shelf"), site, r.books, { onPick: pick, still: PREVIEW });
      buildIndex(site.showIndex !== false ? r.works : []);
    });
  }

  /* ---------- preview for the site tools ---------- */
  function startPreview() {
    document.body.classList.add("is-front-preview");
    var pending = null, timer = null;
    window.addEventListener("message", function (e) {
      if (e.origin !== location.origin || !e.data) return;
      var d = e.data;
      if (d.type === "works-front" && d.site) {
        pending = d; clearTimeout(timer);
        timer = setTimeout(function () { var p = pending; pending = null; draw(p.site, p.front).then(function () { if (p.select != null && view && view.select) view.select(p.select); }); }, 60);
      }
      if (d.type === "works-front-select" && view && view.select) view.select(d.index);
      if (d.type === "works-book" && style === "shelf" && view && view.relayout) {
        S.applyBook(root("shelf"), d.book);
        view.relayout();
      }
    });
    // links do nothing inside a tool (the shelf still turns its books)
    document.addEventListener("click", function (e) { if (e.target.closest("a")) e.preventDefault(); }, true);
    window.parent.postMessage({ type: "works-front-ready", front: style }, location.origin);
    window.parent.postMessage({ type: "works-book-ready" }, location.origin);
  }

  /* ---------- Work list: a small button under the front page that opens the full list ---------- */
  var listening = false;
  function buildIndex(items) {
    var box = document.querySelector("[data-index]");
    if (!box) return;
    if (!items.length) { box.innerHTML = ""; return; }
    box.innerHTML =
      '<button type="button" class="wl-toggle" aria-expanded="false" aria-controls="work-list">' +
      'Work list <span class="wl-count">' + S.pad(items.length - 1) + '</span><span class="wl-chev" aria-hidden="true"></span></button>' +
      '<div class="wl-panel" id="work-list" inert><div class="wl-inner"><ol class="wl-list">' + items.map(function (it, i) {
        var ext = it.kind === "link" && it.open === "tab" ? S.linkAttrs(it.href) : "";
        return '<li><a href="' + esc(it.href) + '"' + ext + ">" +
          '<span class="wl-n">' + S.pad(i) + "</span>" +
          '<span class="wl-t">' + esc(it.title) + "</span>" +
          '<span class="wl-c">' + esc(it.category || "") + "</span>" +
          '<span class="wl-y">' + esc(it.year || "") + "</span></a></li>";
      }).join("") + "</ol></div></div>";
    var btn = box.querySelector(".wl-toggle");
    btn.addEventListener("click", function () { setOpen(btn.getAttribute("aria-expanded") !== "true", true); });
    if (!listening) { listening = true; window.addEventListener("hashchange", fromHash); }
    fromHash();
  }
  function setOpen(open, scroll) {
    var box = document.querySelector("[data-index]"), btn = box && box.querySelector(".wl-toggle"), panel = box && box.querySelector(".wl-panel");
    if (!btn) return;
    btn.setAttribute("aria-expanded", String(open));
    box.classList.toggle("is-open", open);
    if (open) panel.removeAttribute("inert"); else panel.setAttribute("inert", "");
    if (open && scroll) setTimeout(function () {
      var over = box.getBoundingClientRect().bottom - window.innerHeight + 24;
      if (over > 0) window.scrollBy({ top: over, behavior: "smooth" });
    }, 480);
  }
  function fromHash() { if (location.hash === "#index") setOpen(true, true); }
})();
