/* Text editor (texts.html): every text on the site in one place, to change it
   quickly. The left lists the parts of the site (the site itself, the timeline,
   the cards, the websites, then each project); the right shows their texts as
   plain fields. A search finds a text anywhere. Changes stay in this browser as a
   draft until saved with Save changes: commit on GitHub, or download a zip
   (assets/repo.js). Only texts change here; layout and images stay as they are.

   What it writes: content/site.json (name, tagline, footer, top bar labels,
   timeline and card texts, website entries) and the project.json of each
   project whose texts changed. */
(function () {
  "use strict";

  var S = window.Site, esc = S.esc;
  var DRAFT_KEY = "works-texts-draft-v1";
  var DASH = /[\u2013\u2014]/;
  var BLOCKS = { image: "Image", gallery: "Gallery", text: "Text", quote: "Quote", video: "Video", embed: "Embedded page", links: "Links", spacer: "Spacer" };
  var st = { site: null, draftSite: null, slugs: [], live: {}, draft: {}, sec: "site", q: "", fields: [] };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function pretty(x) { return JSON.stringify(x, null, 2) + "\n"; }
  function attr(v) { return esc(v == null ? "" : v); }

  /* ---------- load ---------- */
  window.Repo.read("content/site.json").then(function (t) { if (t == null) throw new Error("content/site.json not found"); return JSON.parse(t); }).then(function (site) {
    window.Repo.setName(site.repo);
    st.site = site;
    st.slugs = (site.works || []).filter(function (e) { return e.project && !S.isURL(e.project); }).map(function (e) { return e.project; });
    return Promise.all(st.slugs.map(function (slug) {
      return window.Repo.read("projects/" + slug + "/project.json").then(function (t) { if (t != null) st.live[slug] = JSON.parse(t); }).catch(function () {});
    }));
  }).then(function () {
    st.slugs = st.slugs.filter(function (s) { return st.live[s]; });
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch (e) {}
    return restore(saved);
  }).then(function () {
    var q = new URLSearchParams(location.search).get("p");
    if (q && st.slugs.indexOf(q) > -1) st.sec = "p:" + q;
    wireTop(); render();
    if (changedDocs().length) toast("Restored your unsaved text changes");
  }).catch(function (err) {
    $("[data-main]").innerHTML = '<p class="m-error">Could not load the site (' + esc(err.message) + "). Open this page from the published site or a local server.</p>";
  });

  /* a draft from an earlier visit: its changes applied over what is on GitHub now */
  function restore(saved) {
    st.draftSite = clone(st.site);
    st.slugs.forEach(function (s) { st.draft[s] = clone(st.live[s]); });
    if (!saved) return Promise.resolve();
    function one(path, mine, base, now, put) {
      if (!mine) return null;
      if (base && pretty(base) === pretty(now)) { put(mine); return null; }
      return (base ? Promise.resolve(base) : window.Repo.findBase(path, mine)).then(function (b) { put(b ? window.Repo.rebase(b, mine, now).value : mine); });
    }
    var jobs = [one("content/site.json", saved.site, saved.base, st.site, function (v) { st.draftSite = v; })];
    st.slugs.forEach(function (s) { jobs.push(one("projects/" + s + "/project.json", saved.projects && saved.projects[s], saved.bases && saved.bases[s], st.live[s], function (v) { st.draft[s] = v; })); });
    return Promise.all(jobs);
  }

  /* ---------- documents and paths ---------- */
  function doc(d) { return d === "site" ? st.draftSite : st.draft[d]; }
  function base(d) { return d === "site" ? st.site : st.live[d]; }
  function getAt(o, path) { for (var i = 0; i < path.length; i++) { if (o == null) return undefined; o = o[path[i]]; } return o; }
  function setAt(o, path, v, optional) {
    for (var i = 0; i < path.length - 1; i++) {
      if (o[path[i]] == null) o[path[i]] = typeof path[i + 1] === "number" ? [] : {};
      o = o[path[i]];
    }
    var k = path[path.length - 1];
    if (optional && (v === "" || (Array.isArray(v) && !v.length))) delete o[k]; else o[k] = v;
  }
  function changedDocs() {
    var out = [];
    if (st.draftSite && pretty(st.draftSite) !== pretty(st.site)) out.push("site");
    st.slugs.forEach(function (s) { if (pretty(st.draft[s]) !== pretty(st.live[s])) out.push(s); });
    return out;
  }

  /* ---------- the parts of the site and their texts ---------- */
  function F(d, path, label, o) { o = o || {}; return { doc: d, path: path, label: label, kind: o.kind || "text", ph: o.ph || "", hint: o.hint || "", optional: o.optional !== false, head: o.head || "", half: o.half || "" }; }
  function workOf(id) { return (st.draftSite.works || []).filter(function (e) { return S.entryId(e) === id; })[0]; }
  function workTitle(id) {
    var e = workOf(id); if (!e) return id;
    return e.title || (e.project && st.draft[e.project] && st.draft[e.project].title) || id;
  }
  function workLines(id) {
    var e = workOf(id); if (!e) return [];
    var p = e.project && st.draft[e.project] || {};
    return [e.category || p.category, e.subtitle || p.subtitle].filter(Boolean);
  }
  function sections() {
    var s = st.draftSite, out = [];
    // the site
    var site = { id: "site", title: "Site", sub: "Name, footer, top bar", open: "index.html", fields: [
      F("site", ["name"], "Name", { optional: false, hint: "Top left of every page." }),
      F("site", ["tagline"], "Tagline", { hint: "In the browser tab title." }),
      F("site", ["about"], "About, in the footer", { kind: "area", hint: "**bold**, *italic* and [links](https://...) work." }),
      F("site", ["footer"], "Footer name")
    ] };
    (s.nav || []).forEach(function (n, i) { site.fields.push(F("site", ["nav", i, "label"], "Top bar link " + (i + 1), { optional: false, hint: n.href, head: i ? "" : "Top bar" })); });
    out.push(site);
    // the timeline
    var tl = s.timeline || {}, tf = [
      F("site", ["timeline", "title"], "Title", { ph: "Timeline", head: "Front page" }),
      F("site", ["timeline", "subtitle"], "Line under the title"),
      F("site", ["timeline", "allButton"], "Button to All projects", { ph: "All projects", optional: false, hint: "Empty hides the button." }),
      F("site", ["timeline", "otherLabel"], "Year heading for items without a year", { hint: "Empty shows none." })
    ];
    (tl.items || []).forEach(function (it, k) {
      var w = it.work ? workTitle(it.work) : "", head = S.pad(k) + ". " + (it.title || w || it.id || "Item");
      tf.push(F("site", ["timeline", "items", k, "title"], "Title", { ph: w, head: head, hint: it.work ? "Empty uses the work's title." : "" }));
      tf.push(F("site", ["timeline", "items", k, "year"], "Year", { ph: it.work ? String((workOf(it.work) || {}).year || (st.draft[it.work] || {}).year || "") : "", hint: "2021, or a range: 2024-25." }));
      tf.push(F("site", ["timeline", "items", k, "lines"], "Lines under the title", { kind: "lines", ph: it.work ? workLines(it.work).join("\n") : "", hint: "One per line, up to three." + (it.work ? " Empty uses the work's." : "") }));
    });
    tf.push(F("site", ["timeline", "all", "title"], "Title", { ph: "All projects", head: "All projects" }));
    tf.push(F("site", ["timeline", "all", "subtitle"], "Line under the title", { ph: "Every work, newest first" }));
    tf.push(F("site", ["timeline", "all", "otherLabel"], "Year heading for works without a year", { ph: "Other works" }));
    // projects given their own settings in All projects (layout editor): their texts there
    var own = tl.all && tl.all.items && typeof tl.all.items === "object" && !Array.isArray(tl.all.items) ? tl.all.items : {};
    Object.keys(own).forEach(function (id) {
      if (!own[id] || typeof own[id] !== "object") return;
      var w = workTitle(id);
      tf.push(F("site", ["timeline", "all", "items", id, "title"], "Title in All projects", { ph: w, head: w + ", in All projects", hint: "Empty uses the work's title." }));
      tf.push(F("site", ["timeline", "all", "items", id, "lines"], "Lines under the title", { kind: "lines", ph: workLines(id).join("\n"), hint: "One per line, up to three. Empty uses the work's." }));
    });
    out.push({ id: "timeline", title: "Timeline", sub: "Front page and All projects", open: "index.html", fields: tf });
    // the cards
    var ct = s.contents || {}, cf = [F("site", ["contents", "title"], "Heading", { ph: "Contents" })];
    (ct.cards || []).forEach(function (c, k) {
      cf.push(F("site", ["contents", "cards", k, "title"], "Title", { head: (k + 1) + ". " + (c.title || c.id), optional: false }));
      cf.push(F("site", ["contents", "cards", k, "lines"], "Lines", { kind: "lines", hint: "One per line, up to three." }));
    });
    out.push({ id: "cards", title: "Contents cards", sub: "The other front page style", open: "index.html?front=contents", fields: cf });
    // websites and other entries without a project page
    var wf = [];
    (s.works || []).forEach(function (e, i) {
      if (e.project) return;
      var head = e.title || S.entryId(e);
      wf.push(F("site", ["works", i, "title"], "Title", { head: head, optional: false, hint: e.url || "" }));
      wf.push(F("site", ["works", i, "subtitle"], "Description", { kind: "area" }));
      wf.push(F("site", ["works", i, "category"], "Category"));
      wf.push(F("site", ["works", i, "year"], "Year"));
    });
    if (wf.length) out.push({ id: "websites", title: "Websites", sub: "Works that open another site", open: "index.html?all=1", fields: wf });
    // each project
    st.slugs.forEach(function (slug) {
      var p = st.draft[slug], d = slug, pf = [
        F(d, ["title"], "Title", { optional: false, head: "Header" }),
        F(d, ["subtitle"], "Description", { kind: "area", hint: "One line under the title; also on the book cover." }),
        F(d, ["category"], "Category"),
        F(d, ["year"], "Year"),
        F(d, ["intro"], "Introduction", { kind: "area", hint: "A blank line starts a new paragraph. **bold**, *italic*, [links](https://...)." })
      ];
      (p.meta || []).forEach(function (m, i) {
        pf.push(F(d, ["meta", i, 0], "Fact " + (i + 1), { optional: false, head: i ? "" : "Facts", half: "a" }));
        pf.push(F(d, ["meta", i, 1], "Text", { optional: false, half: "b" }));
      });
      (p.actions || []).forEach(function (a, i) { pf.push(F(d, ["actions", i, "label"], "Button " + (i + 1), { optional: false, hint: a.url, head: i ? "" : "Buttons" })); });
      (p.blocks || []).forEach(function (b, i) {
        var name = "Block " + (i + 1) + ", " + (BLOCKS[b.type] || b.type).toLowerCase(), path = ["blocks", i];
        if (b.type === "text") { pf.push(F(d, path.concat("heading"), "Heading", { head: name })); pf.push(F(d, path.concat("body"), "Text", { kind: "area" })); }
        else if (b.type === "quote") { pf.push(F(d, path.concat("text"), "Quote", { kind: "area", head: name, optional: false })); pf.push(F(d, path.concat("by"), "By")); }
        else if (b.type === "image" || b.type === "gallery" || b.type === "video" || b.type === "embed") pf.push(F(d, path.concat("caption"), "Caption", { head: name, hint: b.type === "image" ? b.src : b.type === "gallery" ? (b.items || []).map(function (x) { return typeof x === "string" ? x : x.src; }).join(", ") : "" }));
        else if (b.type === "links") {
          pf.push(F(d, path.concat("heading"), "Heading", { head: name }));
          (b.items || []).forEach(function (x, j) { pf.push(F(d, path.concat("items", j, "label"), "Link " + (j + 1), { optional: false, hint: x.url })); });
        }
      });
      out.push({ id: "p:" + slug, title: p.title || slug, sub: [p.category, p.year].filter(Boolean).join(" · "), open: "project.html?p=" + encodeURIComponent(slug), fields: pf, project: true });
    });
    return out;
  }

  /* ---------- values ---------- */
  function valueOf(f, obj) {
    var v = getAt(obj, f.path);
    if (f.kind === "lines") return Array.isArray(v) ? v.join("\n") : "";
    return v == null ? "" : String(v);
  }
  function changed(f) { return valueOf(f, doc(f.doc)) !== valueOf(f, base(f.doc)); }
  function countChanged(sec) { return sec.fields.filter(changed).length; }

  /* ---------- drawing ---------- */
  function render() {
    var secs = sections(), sec = secs.filter(function (x) { return x.id === st.sec; })[0] || secs[0];
    st.sec = sec.id;
    var nav = $("[data-nav]");
    nav.innerHTML = '<label class="t-pick"><span class="visually-hidden">Part of the site</span><select data-pick>' + secs.map(function (x) {
      var n = countChanged(x);
      return '<option value="' + attr(x.id) + '"' + (x.id === sec.id ? " selected" : "") + ">" + esc(x.title) + (n ? " (" + n + " changed)" : "") + "</option>";
    }).join("") + "</select></label>" +
      '<ol class="t-list">' + secs.map(function (x, i) {
        var n = countChanged(x);
        return (x.project && !(secs[i - 1] || {}).project ? '<li class="t-group">Projects</li>' : "") +
          '<li><button type="button" class="t-sec' + (x.id === sec.id && !st.q ? " is-on" : "") + '" data-sec="' + attr(x.id) + '"><span>' + esc(x.title) + "</span>" +
          (n ? '<em class="t-count">' + n + "</em>" : "") + "</button></li>";
      }).join("") + "</ol>";
    var main = $("[data-main]"), q = st.q.trim().toLowerCase(), groups = [];
    st.fields = [];
    if (q) {
      secs.forEach(function (x) {
        var hits = x.fields.filter(function (f) { return (f.label + " " + f.head + " " + valueOf(f, doc(f.doc)) + " " + f.ph).toLowerCase().indexOf(q) > -1; });
        if (hits.length) groups.push({ sec: x, fields: hits });
      });
    } else groups.push({ sec: sec, fields: sec.fields });
    main.innerHTML = (q ? '<div class="t-head"><h1>Found ' + groups.reduce(function (n, g) { return n + g.fields.length; }, 0) + " texts</h1>" +
        '<p class="m-muted">for "' + esc(st.q) + '". <button type="button" class="m-btn m-small" data-clear>Show all</button></p></div>'
      : '<div class="t-head"><h1>' + esc(sec.title) + '</h1><p class="m-muted">' + esc(sec.sub || "") + (sec.open ? ' · <a href="' + attr(sec.open) + '" target="_blank" rel="noopener">Open the page</a>' : "") + "</p></div>") +
      (groups.length ? groups.map(function (g) {
        return (q ? '<h2 class="t-sechead"><button type="button" class="t-go" data-sec="' + attr(g.sec.id) + '">' + esc(g.sec.title) + "</button></h2>" : "") +
          g.fields.map(fieldHTML).join("");
      }).join("") : '<p class="m-empty">No text has these words.</p>');
    $$("[data-f]", main).forEach(wireField);
    $$("[data-sec]").forEach(function (b) { b.onclick = function () { st.sec = b.dataset.sec; st.q = ""; $("[data-search]").value = ""; render(); window.scrollTo(0, 0); }; });
    var pick = $("[data-pick]"); if (pick) pick.onchange = function () { st.sec = pick.value; st.q = ""; $("[data-search]").value = ""; render(); window.scrollTo(0, 0); };
    var clear = $("[data-clear]"); if (clear) clear.onclick = function () { st.q = ""; $("[data-search]").value = ""; render(); };
    status();
  }
  function fieldHTML(f) {
    var i = st.fields.push(f) - 1, v = valueOf(f, doc(f.doc)), id = "tf-" + i, isChanged = changed(f);
    var input = f.kind === "text" ? '<input id="' + id + '" data-f="' + i + '" value="' + attr(v) + '" placeholder="' + attr(f.ph) + '">'
      : '<textarea id="' + id + '" data-f="' + i + '" rows="2" placeholder="' + attr(f.ph) + '">' + esc(v) + "</textarea>";
    return (f.head ? '<h3 class="t-sub">' + esc(f.head) + "</h3>" : "") +
      '<div class="m-field t-field' + (f.half ? " is-half is-half-" + f.half : "") + (isChanged ? " is-changed" : "") + '"><label class="m-label" for="' + id + '">' + esc(f.label) + ' <em class="t-mark">changed</em></label>' + input +
      (f.hint ? '<span class="m-hint">' + esc(f.hint) + "</span>" : "") +
      '<span class="m-hint t-warn"' + (DASH.test(v) ? "" : " hidden") + ">A long dash: the writing rule is a comma, semicolon, parentheses or a period.</span>" +
      '<button type="button" class="t-undo" data-undo-f="' + i + '"' + (isChanged ? "" : " hidden") + ">Undo</button></div>";
  }
  function grow(el) { if (el.tagName === "TEXTAREA") { el.style.height = "auto"; el.style.height = Math.min(480, el.scrollHeight + 2) + "px"; } }
  function wireField(el) {
    var f = st.fields[+el.dataset.f], box = el.closest(".t-field");
    grow(el);
    el.addEventListener("input", function () {
      var v = el.value;
      if (f.kind === "lines") v = v.split("\n").map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 3);
      else if (f.kind === "text") v = v.replace(/\s*\n\s*/g, " ");
      setAt(doc(f.doc), f.path, v, f.optional);
      grow(el);
      var c = changed(f);
      box.classList.toggle("is-changed", c);
      $(".t-undo", box).hidden = !c;
      $(".t-warn", box).hidden = !DASH.test(el.value);
      saveDraft(); navCounts();
    });
    $(".t-undo", box).onclick = function () {
      var b = getAt(base(f.doc), f.path);
      setAt(doc(f.doc), f.path, b === undefined ? "" : clone(b), b === undefined);
      el.value = valueOf(f, doc(f.doc)); grow(el);
      box.classList.remove("is-changed"); this.hidden = true;
      $(".t-warn", box).hidden = !DASH.test(el.value);
      saveDraft(); navCounts();
    };
  }
  function navCounts() {
    var secs = sections();
    secs.forEach(function (x) {
      var n = countChanged(x), b = $('.t-sec[data-sec="' + x.id + '"]'), o = $('[data-pick] option[value="' + x.id + '"]');
      if (b) { var em = $(".t-count", b); if (n && !em) b.insertAdjacentHTML("beforeend", '<em class="t-count">' + n + "</em>"); else if (n) em.textContent = n; else if (em) em.remove(); }
      if (o) o.textContent = x.title + (n ? " (" + n + " changed)" : "");
    });
    status();
  }

  /* ---------- draft, status, saving ---------- */
  function saveDraft() {
    var projects = {}, bases = {}, docs = changedDocs(), site = docs.indexOf("site") > -1;
    docs.forEach(function (d) { if (d !== "site") { projects[d] = st.draft[d]; bases[d] = st.live[d]; } });
    // each draft keeps the published version it started from (see restore)
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ site: site ? st.draftSite : null, base: site ? st.site : null, projects: projects, bases: bases })); } catch (e) {}
    status();
  }
  function status() {
    var n = sections().reduce(function (a, x) { return a + countChanged(x); }, 0), el = $("[data-status]");
    el.textContent = n ? n + (n === 1 ? " text changed" : " texts changed") : "No changes";
    el.classList.toggle("has-changes", !!n);
    $("[data-revert]").disabled = !n;
  }
  function wireTop() {
    var search = $("[data-search]"), t = null;
    search.addEventListener("input", function () { clearTimeout(t); t = setTimeout(function () { st.q = search.value; render(); }, 150); });
    $("[data-save]").onclick = save;
    $("[data-revert]").onclick = function () {
      var b = this;
      if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Sure? Undo all"; setTimeout(function () { b.dataset.sure = ""; b.textContent = "Undo all"; }, 3000); return; }
      b.dataset.sure = ""; b.textContent = "Undo all";
      st.draftSite = clone(st.site); st.slugs.forEach(function (s) { st.draft[s] = clone(st.live[s]); });
      saveDraft(); render(); toast("Back to the published texts");
    };
    window.addEventListener("beforeunload", function () { saveDraft(); });
  }
  function save() {
    var docs = changedDocs();
    if (!docs.length) { toast("Nothing has changed yet"); return; }
    var names = sections().filter(function (x) { return countChanged(x); }).map(function (x) { return x.title; });
    var json = docs.map(function (d) {
      return d === "site" ? { path: "content/site.json", base: st.site, mine: st.draftSite, why: "Texts of the site, timeline, cards or websites" }
        : { path: "projects/" + d + "/project.json", base: st.live[d], mine: st.draft[d], why: "Texts of " + (st.draft[d].title || d) };
    });
    window.Repo.save({
      tool: "texts", title: "Save text changes", json: json,
      message: "Texts: " + (names.length > 4 ? names.slice(0, 4).join(", ") + " and " + (names.length - 4) + " more" : names.join(", ")),
      notes: docs.some(function (d) { return DASH.test(pretty(doc(d))); }) ? ["Some text has long dashes (en or em). The writing rule is commas, semicolons, parentheses or periods."] : [],
      done: function (res) {
        var site = res.json["content/site.json"];
        if (site) { st.site = clone(site); st.draftSite = clone(site); }
        docs.forEach(function (d) { var p = res.json["projects/" + d + "/project.json"]; if (p) { st.live[d] = clone(p); st.draft[d] = clone(p); } });
        saveDraft(); render();
      }
    });
  }
  function toast(msg) {
    var t = document.createElement("div"); t.className = "m-toast"; t.textContent = msg; document.body.appendChild(t);
    setTimeout(function () { t.classList.add("out"); }, 3400); setTimeout(function () { t.remove(); }, 4000);
  }

  window.TextEditor = { state: st, sections: sections };
})();
