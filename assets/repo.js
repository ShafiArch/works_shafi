/* Saving from the site tools, without any token or login. Each tool reads the
   files as they are now on GitHub, keeps your work as a draft in this browser,
   and hands you a zip of only the changed files, to upload on GitHub yourself
   (Add file, Upload files). Nothing is ever sent from the tools.

   window.Repo:
     name() / setName(r)       "ShafiArch/works_shafi" (site.json "repo", or guessed from the Pages address)
     read(path)                Promise of a file's text as it is now in the repository, or null if missing
     list(prefix)              Promise of every file path under a folder
     refresh()                 forget the cached state, so the next read sees a new commit
     merge(base, mine, fresh)  three-way merge of two JSON objects by top level key: { value, conflicts }
     save(opts)                compare with GitHub, download the zip, then guide the upload (see below)

   Reads: on the published site, the tool asks GitHub once for the newest commit
   of main and reads files of exactly that commit from raw.githubusercontent.com,
   so it never starts from a copy the site has not caught up with yet. If GitHub
   cannot be reached it reads the published site. Opened from a local server, it
   reads the local files. */
(function () {
  "use strict";

  var BRANCH = "main", repoName = "", sha = null, shaAt = 0, tree = null;
  var LOCAL = !/\.github\.io$/i.test(location.hostname);

  function guess() {
    var m = location.hostname.match(/^([^.]+)\.github\.io$/i), seg = location.pathname.split("/")[1];
    return m && seg ? m[1] + "/" + seg : "";
  }
  function name() { return repoName || guess() || "ShafiArch/works_shafi"; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pretty(x) { return JSON.stringify(x, null, 2) + "\n"; }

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

  /* ---------- dialogs ---------- */
  function modal(html) {
    var wrap = document.createElement("div");
    wrap.className = "rp-modal";
    wrap.innerHTML = '<div class="rp-box" role="dialog" aria-modal="true">' + html + "</div>";
    document.body.appendChild(wrap);
    function close() { wrap.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);
    wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
    return { el: wrap, close: close };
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

  /* Save: compare with GitHub, merge, download the zip, then guide the upload.
     opts.tool      short name for the zip ("layout")
     opts.title     dialog title
     opts.json      [{ path, base, mine, why }]  JSON files merged by top level key
                    (base = as the tool loaded it, mine = the draft; base null for a new file)
     opts.files     [{ path, blob, why }]        other files (images), taken as they are
     opts.notes     ["..."]                      extra lines for the dialog and the notes file
     opts.done(result)  called once GitHub shows the upload: result.json[path] = the merged object */
  function save(opts) {
    var m = modal('<div class="rp-head"><h2>' + esc(opts.title || "Download changes") + '</h2><button type="button" class="m-icon" data-rp-close aria-label="Close">&#215;</button></div>' +
      '<div class="rp-body" data-rp-body><p class="m-muted">Comparing with ' + esc(name()) + " on GitHub...</p></div>" +
      '<div class="rp-foot" data-rp-foot><span class="rp-grow rp-msg" data-rp-msg></span><button type="button" class="m-btn" data-rp-close>Cancel</button></div>');
    var el = m.el, body = el.querySelector("[data-rp-body]"), foot = el.querySelector("[data-rp-foot]");
    function wireClose() { [].forEach.call(el.querySelectorAll("[data-rp-close]"), function (b) { b.onclick = m.close; }); }
    wireClose();
    var plan = { files: [], conflicts: [], merged: {} };
    refresh();
    Promise.all((opts.json || []).map(function (f) {
      return read(f.path, true).then(function (t) {
        var fresh = null;
        try { fresh = t == null ? null : JSON.parse(t); } catch (e) { fresh = null; }
        var res = f.base ? merge(f.base, f.mine, fresh || {}) : { value: f.mine, conflicts: fresh ? ["the whole file (it already exists on GitHub)"] : [] };
        var text = pretty(res.value);
        plan.merged[f.path] = res.value;
        res.conflicts.forEach(function (k) { plan.conflicts.push(f.path + ": " + k); });
        if (t === null || text !== pretty(fresh)) plan.files.push({ path: f.path, text: text, why: f.why || "" });
      });
    })).then(function () {
      (opts.files || []).forEach(function (f) { plan.files.push(f); });
      if (!plan.files.length) {
        body.innerHTML = "<p>Nothing to download: GitHub already has these changes.</p>";
        foot.innerHTML = '<span class="rp-grow"></span><button type="button" class="m-btn m-primary" data-rp-sync>Use what is on GitHub</button>';
        foot.querySelector("[data-rp-sync]").onclick = function () { m.close(); if (opts.done) opts.done({ json: plan.merged }); };
        return;
      }
      body.innerHTML =
        (plan.conflicts.length ? '<div class="m-alert is-bad"><strong>Changed on GitHub since you opened this tool</strong><ul>' +
          plan.conflicts.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>" +
          "<p>The zip keeps your version of these parts and GitHub's version of everything else. To keep GitHub's version instead, cancel, discard your draft and reload.</p>" +
          '<label class="m-check"><input type="checkbox" data-rp-force> Use my version of these parts</label></div>' : "") +
        ((opts.notes || []).length ? '<div class="m-alert"><ul>' + opts.notes.map(function (c) { return "<li>" + c + "</li>"; }).join("") + "</ul></div>" : "") +
        '<p class="m-label">Files in the zip</p><ul class="rp-files">' + plan.files.map(function (f) {
          return "<li><code>" + esc(f.path) + "</code>" + (f.why ? ' <span class="m-muted">' + esc(f.why) + "</span>" : "") + "</li>";
        }).join("") + "</ul>" +
        '<p class="m-hint">Only these files are in the zip. Other parts of <code>content/site.json</code> keep what is on GitHub now, so the tools never undo each other.</p>';
      foot.innerHTML = '<span class="rp-grow rp-msg" data-rp-msg></span><button type="button" class="m-btn" data-rp-close>Cancel</button><button type="button" class="m-btn m-primary" data-rp-go>Download the zip</button>';
      wireClose();
      var go = foot.querySelector("[data-rp-go]"), force = body.querySelector("[data-rp-force]");
      go.disabled = !!force;
      if (force) force.onchange = function () { go.disabled = !force.checked; };
      go.onclick = function () { download(plan, opts); steps(plan, opts, m); };
    }).catch(function (e) {
      body.innerHTML = '<p class="m-error">Could not prepare the zip: ' + esc(e.message) + "</p>";
    });
  }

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
      "<li>Write a short note, such as <em>" + esc(opts.title || "Update the site") + "</em>, and press <strong>Commit changes</strong>. The site updates in about a minute.</li>" +
      "<li>Come back and press <strong>I have uploaded it</strong>. The tool checks GitHub and clears your draft.</li></ol>" +
      '<p class="m-hint">Not uploading now? Close this window: your changes stay in this browser as a draft, and you can download again later.</p>';
    foot.innerHTML = '<span class="rp-grow rp-msg" data-rp-msg></span>' +
      '<button type="button" class="m-btn" data-rp-again>Download again</button>' +
      '<a class="m-btn" href="https://github.com/' + esc(name()) + "/upload/" + BRANCH + '" target="_blank" rel="noopener">Open GitHub upload</a>' +
      '<button type="button" class="m-btn m-primary" data-rp-check>I have uploaded it</button>';
    var msg = foot.querySelector("[data-rp-msg]");
    foot.querySelector("[data-rp-again]").onclick = function () { download(plan, opts); };
    foot.querySelector("[data-rp-check]").onclick = function () {
      var btn = this; btn.disabled = true; msg.textContent = "Checking GitHub...";
      refresh();
      var texts = plan.files.filter(function (f) { return f.text != null; });
      Promise.all(texts.map(function (f) { return read(f.path, true).then(function (t) { return t === f.text; }); })).then(function (ok) {
        var missing = texts.filter(function (f, i) { return !ok[i]; });
        if (missing.length) {
          btn.disabled = false;
          msg.textContent = (LOCAL ? "The local copy does not show " : "GitHub does not show ") + missing.map(function (f) { return f.path; }).join(", ") + " yet. If you have committed, wait a few seconds and press again.";
          return;
        }
        m.close(); toast("Uploaded. The site updates in about a minute.");
        if (opts.done) opts.done({ json: plan.merged });
      });
    };
  }

  function refresh() { sha = null; shaAt = 0; tree = null; }

  window.Repo = {
    name: name, setName: function (r) { if (r && /^[\w.-]+\/[\w.-]+$/.test(r)) repoName = r; },
    read: read, list: list, refresh: refresh, merge: merge, save: save, pretty: pretty, local: LOCAL, toast: toast, saveBlob: saveBlob
  };
})();
