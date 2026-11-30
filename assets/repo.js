/* Saving from the site tools, without any token or login in the tools. Each tool
   reads the files as they are now on GitHub and keeps your work as a draft in this
   browser. Saving offers two ways, both under your own GitHub account:

     Commit on GitHub   opens a new issue on GitHub with the change already filled
                        in; you press Create, and the workflow
                        .github/workflows/commit-from-tools.yml (tools/apply-commit.mjs)
                        commits it to main under your name and closes the issue.
                        For text changes (content/site.json, project.json files).
     Download the zip   only the changed files, to upload yourself on GitHub
                        (Add file, Upload files). Works for images too.

   window.Repo:
     name() / setName(r)       "ShafiArch/works_shafi" (site.json "repo", or guessed from the Pages address)
     read(path)                Promise of a file's text as it is now in the repository, or null if missing
     list(prefix)              Promise of every file path under a folder
     refresh()                 forget the cached state, so the next read sees a new commit
     merge(base, mine, fresh)  three-way merge of two JSON objects by top level key: { value, conflicts }
     rebase(base, mine, fresh) the same, all the way down: for a draft kept in the browser while
                               GitHub moved on, so the draft keeps only what you changed
     findBase(path, draft)     the recent version of a file a draft most likely started from
     save(opts)                compare with GitHub, then commit or download (see below)

   Reads: on the published site, the tool asks GitHub once for the newest commit
   of main and reads files of exactly that commit from raw.githubusercontent.com,
   so it never starts from a copy the site has not caught up with yet. If GitHub
   cannot be reached it reads the published site. Opened from a local server, it
   reads the local files. */
(function () {
  "use strict";

  var BRANCH = "main", repoName = "", sha = null, shaAt = 0, tree = null;
  var LOCAL = !/\.github\.io$/i.test(location.hostname);
  var MARK = "<!-- works-commit:v1 -->", MAX_URL = 7800;
  var TOOL_NAMES = { site: "site manager", layout: "layout editor", covers: "cover animation", book: "book effect", texts: "text editor" };

  function guess() {
    var m = location.hostname.match(/^([^.]+)\.github\.io$/i), seg = location.pathname.split("/")[1];
    return m && seg ? m[1] + "/" + seg : "";
  }
  function name() { return repoName || guess() || "ShafiArch/works_shafi"; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pretty(x) { return JSON.stringify(x, null, 2) + "\n"; }
  /* the same content whatever the key order */
  function canon(x) {
    function sort(v) {
      if (Array.isArray(v)) return v.map(sort);
      if (v && typeof v === "object") { var o = {}; Object.keys(v).sort().forEach(function (k) { o[k] = sort(v[k]); }); return o; }
      return v;
    }
    return x === undefined ? "undefined" : JSON.stringify(sort(x));
  }

  /* the newest commit of main, asked at most once a minute unless refreshed */
  function head(force) {
    if (LOCAL) return Promise.resolve(null);
    if (sha && !force && Date.now() - shaAt < 60000) return Promise.resolve(sha);
    return fetch("https://api.github.com/repos/" + name() + "/commits/" + BRANCH, { headers: { Accept: "application/vnd.github.sha" }, cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (t) { t = t.trim(); if (!/^[0-9a-f]{40}$/.test(t)) throw new Error("no sha"); if (t !== sha) tree = null; sha = t; shaAt = Date.now(); return sha; })
      .catch(function () { return null; });   // rate limit or offline: read the published site instead
  }
  function fromSite(path) {
    return fetch(path, { cache: "no-cache" }).then(function (r) { return r.ok ? r.text() : null; }).catch(function () { return null; });
  }
  function read(path, force) {
    return head(force).then(function (s) {
      if (!s) return fromSite(path);
      return fetch("https://raw.githubusercontent.com/" + name() + "/" + s + "/" + path.split("/").map(encodeURIComponent).join("/"), { cache: "no-store" })
        .then(function (r) { if (r.status === 404) return null; if (!r.ok) throw new Error(r.status); return r.text(); })
        .catch(function () { return fromSite(path); });
    });
  }
  /* every file under a folder ("projects/lego-city/"), from GitHub's public tree */
  function list(prefix) {
    return head().then(function (s) {
      if (!tree) tree = fetch("https://api.github.com/repos/" + name() + "/git/trees/" + (s || BRANCH) + "?recursive=1", { cache: "no-store" })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (t) { return (t.tree || []).filter(function (n) { return n.type === "blob"; }).map(function (n) { return n.path; }); })
        .catch(function () { tree = null; return null; });
      return tree;
    }).then(function (paths) { return paths ? paths.filter(function (p) { return p.indexOf(prefix) === 0; }) : null; });
  }

  /* Three-way merge by top level key. Keys you did not change take GitHub's version
     (so tools never undo each other); keys you changed take yours, and are reported
     as conflicts when GitHub changed them too since you opened the tool. */
  function merge(base, mine, fresh) {
    base = base || {}; mine = mine || {}; fresh = fresh || {};
    var out = {}, conflicts = [], keys = [];
    [mine, fresh, base].forEach(function (o) { Object.keys(o).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); }); });
    keys.forEach(function (k) {
      var b = JSON.stringify(base[k]), m = JSON.stringify(mine[k]), f = JSON.stringify(fresh[k]);
      if (m === b) { if (fresh[k] !== undefined) out[k] = fresh[k]; return; }
      if (f !== b && f !== m) conflicts.push(k);
      if (mine[k] !== undefined) out[k] = mine[k];
    });
    // keep the key order of my version, then anything new from GitHub
    var ordered = {};
    Object.keys(mine).concat(Object.keys(out)).forEach(function (k) { if (out[k] !== undefined && ordered[k] === undefined) ordered[k] = out[k]; });
    return { value: ordered, conflicts: conflicts };
  }
  /* A draft kept in the browser while the files on GitHub changed: apply what you changed
     (base to mine) over GitHub's version (fresh), all the way down. Objects merge key by key,
     lists of the same length item by item; where both sides changed the same value, yours
     wins and its place is reported. Returns { value, conflicts: ["timeline.circle.color", ...] }. */
  function rebase(base, mine, fresh) {
    var conflicts = [];
    function isObj(x) { return !!x && typeof x === "object" && !Array.isArray(x); }
    function same(a, b) { return canon(a) === canon(b); }
    function walk(b, m, f, path) {
      if (same(m, b)) return f;                          // you left it: GitHub's version
      if (same(f, b) || same(f, m)) return m;            // only you changed it, or both alike
      if (isObj(m) && isObj(f) && (b === undefined || isObj(b))) {
        b = b || {};
        var out = {}, keys = [];
        [m, f, b].forEach(function (o) { Object.keys(o).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); }); });
        keys.forEach(function (k) { var v = walk(b[k], m[k], f[k], path.concat(k)); if (v !== undefined) out[k] = v; });
        return out;
      }
      if (Array.isArray(b) && Array.isArray(m) && Array.isArray(f) && b.length === m.length && m.length === f.length)
        return b.map(function (x, i) { return walk(b[i], m[i], f[i], path.concat(i)); });
      // in words: "timeline item 4 title"
      conflicts.push(path.map(function (k) { return typeof k === "number" ? "item " + (k + 1) : k; }).join(" ") || "the whole file");
      return m;
    }
    return { value: walk(base, mine, fresh, []), conflicts: conflicts };
  }
  /* How many values differ between two JSON documents (for findBase) */
  function diffCount(a, b) {
    if (canon(a) === canon(b)) return 0;
    if (a && b && typeof a === "object" && typeof b === "object" && Array.isArray(a) === Array.isArray(b)) {
      var n = 0, keys = Object.keys(a).concat(Object.keys(b)).filter(function (k, i, l) { return l.indexOf(k) === i; });
      keys.forEach(function (k) { n += diffCount(a[k], b[k]); });
      return n;
    }
    return 1;
  }
  /* For a draft saved without its starting point (older tools): of the last versions of the
     file on GitHub, the one closest to the draft. Null when GitHub cannot be asked. */
  function findBase(path, draft) {
    if (LOCAL) return Promise.resolve(null);
    return fetch("https://api.github.com/repos/" + name() + "/commits?path=" + encodeURIComponent(path) + "&per_page=8", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (list) {
        return Promise.all((list || []).map(function (c) {
          return fetch("https://raw.githubusercontent.com/" + name() + "/" + c.sha + "/" + path.split("/").map(encodeURIComponent).join("/"), { cache: "force-cache" })
            .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
        }));
      })
      .then(function (versions) {
        var best = null, score = Infinity;
        versions.forEach(function (v) { if (!v) return; var d = diffCount(v, draft); if (d < score) { score = d; best = v; } });
        return best;
      })
      .catch(function () { return null; });
  }

  /* what differs from GitHub, by top level key */
  function keyChanges(fresh, value) {
    var set = {}, del = [];
    Object.keys(value).forEach(function (k) { if (JSON.stringify(value[k]) !== JSON.stringify(fresh[k])) set[k] = value[k]; });
    Object.keys(fresh).forEach(function (k) { if (value[k] === undefined) del.push(k); });
    return { set: set, del: del };
  }

  /* ---------- dialogs ---------- */
  function modal(html) {
    var wrap = document.createElement("div");
    wrap.className = "rp-modal";
    wrap.innerHTML = '<div class="rp-box" role="dialog" aria-modal="true">' + html + "</div>";
    document.body.appendChild(wrap);
    var api = { el: wrap, closed: false };
    api.close = function () { api.closed = true; wrap.remove(); document.removeEventListener("keydown", onKey); };
    function onKey(e) { if (e.key === "Escape") api.close(); }
    document.addEventListener("keydown", onKey);
    wrap.addEventListener("click", function (e) { if (e.target === wrap) api.close(); });
    return api;
  }
  function toast(text) {
    var t = document.createElement("div"); t.className = "m-toast"; t.textContent = text; document.body.appendChild(t);
    setTimeout(function () { t.classList.add("out"); }, 3400); setTimeout(function () { t.remove(); }, 4000);
  }
  function saveBlob(blob, fname) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = fname;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function stamp() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }

  /* Save: compare with GitHub, merge, then commit through an issue or download the zip.
     opts.tool      short name ("layout"): the zip name and the issue
     opts.title     dialog title
     opts.message   what the change is, for the commit ("Timeline: seven highlights")
     opts.json      [{ path, base, mine, why }]  JSON files merged by top level key
                    (base = as the tool loaded it, mine = the draft; base null for a new file)
     opts.files     [{ path, blob, why }]        other files (images), taken as they are: zip only
     opts.remove    ["projects/old-folder"]      folders to delete (the commit deletes them;
                                                 with the zip you delete them by hand)
     opts.notes     ["..."]                      extra lines for the dialog and the notes file
     opts.done(result)  called once GitHub shows the change: result.json[path] = the merged object */
  function save(opts) {
    var m = modal('<div class="rp-head"><h2>' + esc(opts.title || "Save changes") + '</h2><button type="button" class="m-icon" data-rp-close aria-label="Close">&#215;</button></div>' +
      '<div class="rp-body" data-rp-body><p class="m-muted">Comparing with ' + esc(name()) + " on GitHub...</p></div>" +
      '<div class="rp-foot" data-rp-foot><span class="rp-grow rp-msg" data-rp-msg></span><button type="button" class="m-btn" data-rp-close>Cancel</button></div>');
    var el = m.el, body = el.querySelector("[data-rp-body]"), foot = el.querySelector("[data-rp-foot]");
    function wireClose() { [].forEach.call(el.querySelectorAll("[data-rp-close]"), function (b) { b.onclick = m.close; }); }
    wireClose();
    var plan = { files: [], conflicts: [], merged: {}, remove: (opts.remove || []).slice() };
    refresh();
    Promise.all((opts.json || []).map(function (f) {
      return read(f.path, true).then(function (t) {
        var fresh = null;
        try { fresh = t == null ? null : JSON.parse(t); } catch (e) { fresh = null; }
        var res = f.base ? merge(f.base, f.mine, fresh || {}) : { value: f.mine, conflicts: fresh ? ["the whole file (it already exists on GitHub)"] : [] };
        var text = pretty(res.value);
        plan.merged[f.path] = res.value;
        res.conflicts.forEach(function (k) { plan.conflicts.push(f.path + ": " + k); });
        if (t === null || text !== pretty(fresh)) {
          var c = fresh ? keyChanges(fresh, res.value) : null;
          plan.files.push({ path: f.path, text: text, why: f.why || "", value: res.value, fresh: fresh, change: c });
        }
      });
    })).then(function () {
      (opts.files || []).forEach(function (f) { plan.files.push(f); });
      if (!plan.files.length && !plan.remove.length) {
        body.innerHTML = "<p>Nothing to save: GitHub already has these changes.</p>";
        foot.innerHTML = '<span class="rp-grow"></span><button type="button" class="m-btn m-primary" data-rp-sync>Use what is on GitHub</button>';
        foot.querySelector("[data-rp-sync]").onclick = function () { m.close(); if (opts.done) opts.done({ json: plan.merged }); };
        return;
      }
      var images = plan.files.some(function (f) { return f.blob; });
      body.innerHTML =
        (plan.conflicts.length ? '<div class="m-alert is-bad"><strong>Changed on GitHub since you opened this tool</strong><ul>' +
          plan.conflicts.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>" +
          "<p>Saving keeps your version of these parts and GitHub's version of everything else. To keep GitHub's version instead, cancel, discard your draft and reload.</p>" +
          '<label class="m-check"><input type="checkbox" data-rp-force> Use my version of these parts</label></div>' : "") +
        ((opts.notes || []).length ? '<div class="m-alert"><ul>' + opts.notes.map(function (c) { return "<li>" + c + "</li>"; }).join("") + "</ul></div>" : "") +
        '<p class="m-label">What changes</p><ul class="rp-files">' + plan.files.map(function (f) {
          var keys = f.change ? Object.keys(f.change.set).concat(f.change.del) : null;
          return "<li><code>" + esc(f.path) + "</code>" + (f.why ? ' <span class="m-muted">' + esc(f.why) + "</span>" : "") +
            (keys && keys.length && keys.some(function (k) { return (f.why || "").toLowerCase().indexOf(k.toLowerCase()) < 0; }) ? ' <span class="m-muted">(' + esc(keys.join(", ")) + ")</span>" : "") + "</li>";
        }).join("") + plan.remove.map(function (p) { return "<li><code>" + esc(p) + '/</code> <span class="m-muted">delete the folder</span></li>'; }).join("") + "</ul>" +
        '<div class="rp-ways">' +
        '<div class="rp-way' + (images ? " is-off" : "") + '"><strong>Commit on GitHub</strong><span>' + (images
          ? "Not for this change: images go up with the zip."
          : "GitHub opens with the change filled in. Press <em>Create</em> and it is committed under your name, usually within a minute. Nothing to upload.") + "</span></div>" +
        '<div class="rp-way"><strong>Download the zip</strong><span>Only the changed files, to upload on GitHub yourself (Add file, Upload files).' + (plan.remove.length ? " Folders to delete you delete by hand." : "") + "</span></div></div>" +
        '<p class="m-hint">Other parts of <code>content/site.json</code> keep what is on GitHub now, so the tools never undo each other.</p>';
      foot.innerHTML = '<span class="rp-grow rp-msg" data-rp-msg></span><button type="button" class="m-btn" data-rp-close>Cancel</button>' +
        '<button type="button" class="m-btn" data-rp-zip>Download the zip</button>' +
        '<button type="button" class="m-btn m-primary" data-rp-commit disabled>Commit on GitHub</button>';
      wireClose();
      var zip = foot.querySelector("[data-rp-zip]"), commit = foot.querySelector("[data-rp-commit]"), force = body.querySelector("[data-rp-force]"), info = null;
      function gate() { var ok = !force || force.checked; zip.disabled = !ok; commit.disabled = !ok || images || !info; }
      if (force) force.onchange = gate;
      zip.onclick = function () { download(plan, opts); steps(plan, opts, m); };
      // the issue is prepared now, so the click can open GitHub at once (a late window would be blocked)
      if (!images) prepare(plan, opts).then(function (x) { info = x; gate(); }).catch(function (e) { commit.title = "Could not prepare: " + e.message; });
      commit.onclick = function () {
        if (!info) return;
        if (info.paste) copyText(info.body);
        window.open(info.url, "_blank", "noopener");
        committing(plan, opts, m, info);
      };
      gate();
    }).catch(function (e) {
      body.innerHTML = '<p class="m-error">Could not compare with GitHub: ' + esc(e.message) + "</p>";
    });
  }

  /* ---------- the zip ---------- */
  function download(plan, opts) {
    var enc = new TextEncoder();
    return Promise.all(plan.files.map(function (f) {
      return f.blob ? f.blob.arrayBuffer().then(function (b) { return { name: f.path, data: new Uint8Array(b) }; }) : Promise.resolve({ name: f.path, data: enc.encode(f.text) });
    })).then(function (entries) {
      var note = "Upload the folders in this zip to the root of " + name() + " on GitHub:\n" +
        "https://github.com/" + name() + "/upload/" + BRANCH + "\n" +
        "Unzip first, then drag the folders (not the zip) into that page, and press Commit changes.\n" +
        "Files with the same path are replaced. Nothing else in the repository changes.\n\n" +
        plan.files.map(function (f) { return f.path + (f.why ? "    " + f.why : ""); }).join("\n") + "\n" +
        (plan.remove.length ? "\nDelete these folders on GitHub by hand (folder, menu, Delete directory):\n" + plan.remove.join("\n") + "\n" : "") +
        ((opts.notes || []).length ? "\n" + opts.notes.map(function (n) { return n.replace(/<[^>]+>/g, ""); }).join("\n") + "\n" : "");
      entries.push({ name: "UPLOAD-NOTES.txt", data: enc.encode(note) });
      saveBlob(window.Zip.make(entries), "works-" + (opts.tool || "changes") + "-" + stamp() + ".zip");
    });
  }

  /* after the download: how to upload, and a check that GitHub has it */
  function steps(plan, opts, m) {
    var el = m.el, body = el.querySelector("[data-rp-body]"), foot = el.querySelector("[data-rp-foot]");
    var folders = [];
    plan.files.forEach(function (f) { var top = f.path.split("/")[0]; if (folders.indexOf(top) < 0) folders.push(top); });
    body.innerHTML =
      '<p class="rp-ok">The zip is in your downloads.</p>' +
      '<ol class="m-steps">' +
      "<li>Unzip it. You get " + folders.map(function (f) { return "<code>" + esc(f) + "</code>"; }).join(" and ") + (folders.length > 1 ? " folders" : " folder") + ".</li>" +
      '<li>Open <a href="https://github.com/' + esc(name()) + "/upload/" + BRANCH + '" target="_blank" rel="noopener">the upload page of ' + esc(name()) + "</a> (signed in to GitHub).</li>" +
      "<li>Drag the unzipped " + (folders.length > 1 ? "folders" : "folder") + " (not the zip) into the page. Files with the same path are replaced.</li>" +
      "<li>Write a short note, such as <em>" + esc(opts.message || "Update the site") + "</em>, and press <strong>Commit changes</strong>. The site updates in about a minute.</li>" +
      (plan.remove.length ? "<li>Delete " + plan.remove.map(function (p) { return "<code>" + esc(p) + "/</code>"; }).join(", ") + " on GitHub: open the folder, the menu (three dots), <strong>Delete directory</strong>, and commit.</li>" : "") +
      "<li>Come back and press <strong>I have uploaded it</strong>. The tool checks GitHub and clears your draft.</li></ol>" +
      '<p class="m-hint">Not uploading now? Close this window: your changes stay in this browser as a draft, and you can save again later.</p>';
    foot.innerHTML = '<span class="rp-grow rp-msg" data-rp-msg></span>' +
      '<button type="button" class="m-btn" data-rp-again>Download again</button>' +
      '<a class="m-btn" href="https://github.com/' + esc(name()) + "/upload/" + BRANCH + '" target="_blank" rel="noopener">Open GitHub upload</a>' +
      '<button type="button" class="m-btn m-primary" data-rp-check>I have uploaded it</button>';
    var msg = foot.querySelector("[data-rp-msg]");
    foot.querySelector("[data-rp-again]").onclick = function () { download(plan, opts); };
    foot.querySelector("[data-rp-check]").onclick = function () {
      var btn = this; btn.disabled = true; msg.textContent = "Checking GitHub...";
      landed(plan).then(function (missing) {
        if (missing.length) {
          btn.disabled = false;
          msg.textContent = (LOCAL ? "The local copy does not show " : "GitHub does not show ") + missing.join(", ") + " yet. If you have committed, wait a few seconds and press again.";
          return;
        }
        finish(plan, opts, m, "Uploaded. The site updates in about a minute.");
      });
    };
  }

  /* GitHub has the change when every key the tool changed reads back the same
     (key order aside); images are not checked */
  function landed(plan) {
    refresh();
    var texts = plan.files.filter(function (f) { return f.text != null; });
    return Promise.all(texts.map(function (f) {
      return read(f.path, true).then(function (t) {
        var now = null;
        try { now = t == null ? null : JSON.parse(t); } catch (e) { return false; }
        if (!now) return false;
        if (!f.change) return canon(now) === canon(f.value);
        return Object.keys(f.change.set).every(function (k) { return canon(now[k]) === canon(f.change.set[k]); }) &&
          f.change.del.every(function (k) { return now[k] === undefined; });
      });
    })).then(function (ok) { return texts.filter(function (f, i) { return !ok[i]; }).map(function (f) { return f.path; }); });
  }
  function finish(plan, opts, m, text) {
    m.close(); toast(text);
    if (opts.done) opts.done({ json: plan.merged });
  }

  /* ---------- commit on GitHub, through a prefilled issue ---------- */
  function b64url(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  /* the change, compressed: "z:" deflate-raw then base64url, or "j:" plain JSON in base64url */
  function pack(obj) {
    var bytes = new TextEncoder().encode(JSON.stringify(obj)), cs = null;
    try { cs = window.CompressionStream ? new CompressionStream("deflate-raw") : null; } catch (e) { cs = null; }
    if (!cs) return Promise.resolve("j:" + b64url(bytes));
    return new Response(new Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer()
      .then(function (buf) { return "z:" + b64url(new Uint8Array(buf)); })
      .catch(function () { return "j:" + b64url(bytes); });
  }
  function prepare(plan, opts) {
    var message = String(opts.message || "Update the site").replace(/\s+/g, " ").trim().slice(0, 120);
    var files = plan.files.filter(function (f) { return f.text != null; }).map(function (f) {
      return f.change ? { path: f.path, mode: "keys", set: f.change.set, del: f.change.del } : { path: f.path, mode: "whole", json: f.value };
    });
    var payload = { v: 1, tool: opts.tool || "", message: message, files: files, remove: plan.remove };
    return pack(payload).then(function (packed) {
      var tool = TOOL_NAMES[opts.tool] || "site tools";
      var lines = plan.files.map(function (f) {
        var keys = f.change ? Object.keys(f.change.set).concat(f.change.del) : null;
        return "- `" + f.path + "`" + (keys && keys.length ? ": " + keys.join(", ") : f.change ? "" : " (new or whole file)");
      }).concat(plan.remove.map(function (p) { return "- delete `" + p + "/`"; }));
      var text = MARK + "\n" +
        "Sent from the " + tool + ". Creating this issue commits the change below to `" + BRANCH + "` under your name: " +
        "the workflow *Commit from the site tools* applies it, checks the site, and closes this issue with a note. " +
        "Do not edit the block at the end.\n\n" +
        "**" + message + "**\n\n" + lines.join("\n") + "\n\n" +
        "```works-commit\n" + packed + "\n```\n";
      var title = "Site tools: " + message;
      var base = "https://github.com/" + name() + "/issues/new?title=" + encodeURIComponent(title);
      var url = base + "&body=" + encodeURIComponent(text);
      // very long changes do not fit in an address: the text goes on the clipboard to paste
      return url.length <= MAX_URL ? { url: url, body: text, paste: false } : { url: base, body: text, paste: true };
    });
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).catch(function () {});
    var ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    ta.remove();
  }

  /* after opening GitHub: what to press, then watch for the commit */
  function committing(plan, opts, m, info) {
    var el = m.el, body = el.querySelector("[data-rp-body]"), foot = el.querySelector("[data-rp-foot]");
    var actions = "https://github.com/" + name() + "/actions/workflows/commit-from-tools.yml";
    body.innerHTML =
      '<p class="rp-ok">GitHub opened in a new tab with your change.</p>' +
      '<ol class="m-steps">' +
      "<li>Check you are signed in to GitHub as the owner of <code>" + esc(name()) + "</code>.</li>" +
      (info.paste ? "<li>The change is too long for the address, so it is on your clipboard: click in the description box and paste it (Ctrl+V, or Cmd+V on a Mac).</li>" : "") +
      "<li>Press <strong>Create</strong>. Change nothing in the text.</li>" +
      "<li>Stay here. This window watches GitHub and clears your draft once the commit is in, usually within a minute. The site itself updates a minute after that.</li></ol>" +
      (info.paste ? '<p class="m-hint">Clipboard empty? <button type="button" class="m-btn m-small" data-rp-copy>Copy the change again</button></p>' : "") +
      '<p class="m-hint">The tab did not open? <a href="' + esc(info.url) + '" target="_blank" rel="noopener">Open GitHub</a>. Nothing is committed until you press Create; close this window to keep the draft. ' +
      'If it takes long, the workflow writes what went wrong on the issue and under <a href="' + esc(actions) + '" target="_blank" rel="noopener">Actions</a>.</p>' +
      (LOCAL ? '<p class="m-hint">This tool reads your local files, so it sees the commit only after you pull it.</p>' : "");
    foot.innerHTML = '<span class="rp-grow rp-msg" data-rp-msg>Waiting for the commit...</span>' +
      '<button type="button" class="m-btn" data-rp-close>Close</button>' +
      '<button type="button" class="m-btn m-primary" data-rp-check>Check now</button>';
    var msg = foot.querySelector("[data-rp-msg]"), btn = foot.querySelector("[data-rp-check]"), copy = body.querySelector("[data-rp-copy]");
    var tries = 0, timer = null, busy = false;
    function stop() { clearTimeout(timer); timer = null; }
    foot.querySelector("[data-rp-close]").onclick = function () { stop(); m.close(); };
    if (copy) copy.onclick = function () { copyText(info.body); toast("Copied"); };
    function check(byHand) {
      if (busy || m.closed) return;
      busy = true; btn.disabled = true; msg.textContent = "Checking GitHub...";
      landed(plan).then(function (missing) {
        busy = false; btn.disabled = false;
        if (m.closed) return;
        if (!missing.length) { stop(); finish(plan, opts, m, "Committed on GitHub. The site updates in about a minute."); return; }
        tries++;
        // every 15 seconds for about four minutes (GitHub allows a few dozen checks an hour)
        if (tries < 16) { msg.textContent = "Waiting for the commit..."; stop(); timer = setTimeout(check, 15000); }
        else { stop(); msg.textContent = "GitHub does not show it yet. If you pressed Create, look at the issue for a note from the workflow, then Check now."; }
        if (byHand && missing.length) msg.textContent = "Not on GitHub yet. " + msg.textContent;
      });
    }
    btn.onclick = function () { check(true); };
    timer = setTimeout(check, 20000);
  }

  function refresh() { sha = null; shaAt = 0; tree = null; }

  window.Repo = {
    name: name, setName: function (r) { if (r && /^[\w.-]+\/[\w.-]+$/.test(r)) repoName = r; },
    read: read, list: list, refresh: refresh, merge: merge, rebase: rebase, findBase: findBase, save: save, pretty: pretty, canon: canon, local: LOCAL, toast: toast, saveBlob: saveBlob
  };
})();
