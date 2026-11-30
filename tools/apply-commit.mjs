#!/usr/bin/env node
/* Applies a change sent from the site tools (Commit on GitHub, assets/repo.js).
   The tool opens a new issue with the change in a works-commit block; when the
   owner creates it, .github/workflows/commit-from-tools.yml runs this script,
   checks the site and commits under the owner's name.

   Input: the issue text in the environment variable BODY (TITLE as a fallback
   message). The block holds "z:" + base64url(deflate-raw(JSON)) or "j:" +
   base64url(JSON), where the JSON is
     { "v": 1, "tool": "layout", "message": "...",
       "files": [ { "path": "content/site.json", "mode": "keys", "set": { key: value }, "del": [key] },
                  { "path": "projects/x/project.json", "mode": "whole", "json": { ... } } ],
       "remove": ["projects/old-folder"] }
   "keys" replaces only those top level keys in the file as it is now, so other
   changes made meanwhile stay. Only content/site.json and projects/<folder>/project.json
   can be written, and only folders directly in projects/ removed.

   Output: the files changed in place; the commit message in
   $RUNNER_TEMP/works-commit-message.txt; "summary" and "error" in $GITHUB_OUTPUT.
   Exit code 1 (with the reason) when the change cannot be applied.
   Try it locally:  BODY="$(cat issue.md)" node tools/apply-commit.mjs */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const MARK = "<!-- works-commit:v1 -->";
const SLUG = "[a-z0-9][a-z0-9-]*";
const WRITABLE = new RegExp(`^(content/site\\.json|projects/${SLUG}/project\\.json)$`);
const REMOVABLE = new RegExp(`^projects/${SLUG}$`);
const TOOLS = { site: "site manager", layout: "layout editor", covers: "cover animation", book: "book effect", texts: "text editor" };

function output(key, value) {
  if (!process.env.GITHUB_OUTPUT) return;
  const v = String(value).replace(/\r/g, "");
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `${key}<<WORKS_EOF\n${v}\nWORKS_EOF\n`);
}
function fail(reason) {
  console.error(reason);
  output("error", reason);
  process.exit(1);
}
const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const pretty = (x) => JSON.stringify(x, null, 2) + "\n";

/* ---------- read the block ---------- */
const body = process.env.BODY || "";
if (!body.includes(MARK)) fail("This issue has no change from the site tools in it.");
const block = body.match(/```works-commit\s*([\s\S]*?)```/);
if (!block) fail("The works-commit block is missing. Save again from the tool, and create the issue without editing its text.");
const packed = block[1].replace(/\s+/g, "");
const kind = packed.slice(0, 2), data = packed.slice(2);
if ((kind !== "z:" && kind !== "j:") || !/^[A-Za-z0-9_-]+$/.test(data)) fail("The works-commit block is damaged. Save again from the tool.");
let payload;
try {
  const bytes = Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  const text = kind === "z:" ? zlib.inflateRawSync(bytes, { maxOutputLength: 4 * 1024 * 1024 }).toString("utf8") : bytes.toString("utf8");
  payload = JSON.parse(text);
} catch (e) {
  fail(`The works-commit block could not be read (${e.message}). Save again from the tool.`);
}
if (!isObj(payload) || payload.v !== 1 || !Array.isArray(payload.files)) fail("The change is not in a form this script knows (expected version 1).");

/* ---------- check everything first, then write ---------- */
const writes = [], removes = [];
for (const f of payload.files) {
  if (!isObj(f) || typeof f.path !== "string" || !WRITABLE.test(f.path)) fail(`The tools may not write \`${f && f.path}\`.`);
  const abs = path.join(ROOT, f.path);
  if (f.mode === "keys") {
    if (!isObj(f.set) || (f.del !== undefined && !Array.isArray(f.del))) fail(`The change to \`${f.path}\` is incomplete.`);
    let now = {};
    if (fs.existsSync(abs)) {
      try { now = JSON.parse(fs.readFileSync(abs, "utf8")); } catch (e) { fail(`\`${f.path}\` in the repository is not valid JSON, so it cannot be changed safely.`); }
      if (!isObj(now)) fail(`\`${f.path}\` in the repository is not a JSON object.`);
    }
    const keys = [];
    for (const [k, v] of Object.entries(f.set)) { now[k] = v; keys.push(k); }   // a key already there keeps its place
    for (const k of f.del || []) { if (typeof k === "string" && k in now) { delete now[k]; keys.push(k); } }
    writes.push({ path: f.path, abs, text: pretty(now), keys });
  } else if (f.mode === "whole") {
    if (!isObj(f.json)) fail(`The new \`${f.path}\` is not a JSON object.`);
    writes.push({ path: f.path, abs, text: pretty(f.json), keys: null });
  } else fail(`Unknown kind of change for \`${f.path}\`.`);
}
for (const r of payload.remove || []) {
  const p = String(r).replace(/\/+$/, "");
  if (!REMOVABLE.test(p)) fail(`The tools may not delete \`${r}\`.`);
  if (fs.existsSync(path.join(ROOT, p))) removes.push(p);
}

let changed = 0;
for (const w of writes) {
  const before = fs.existsSync(w.abs) ? fs.readFileSync(w.abs, "utf8") : null;
  if (before === w.text) continue;
  fs.mkdirSync(path.dirname(w.abs), { recursive: true });
  fs.writeFileSync(w.abs, w.text);
  changed++;
}
for (const p of removes) { fs.rmSync(path.join(ROOT, p), { recursive: true, force: true }); changed++; }

/* ---------- the commit message and a summary ---------- */
const clean = (s) => String(s || "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
let message = clean(payload.message) || clean(process.env.TITLE).replace(/^Site tools:\s*/i, "") || "Update the site";
if (message.length > 120) message = message.slice(0, 117) + "...";
const from = TOOLS[payload.tool] || "site tools";
const number = process.env.ISSUE ? ` (#${process.env.ISSUE})` : "";
fs.writeFileSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), "works-commit-message.txt"), `${message}\n\nFrom the ${from}${number}.\n`);

const lines = writes.map((w) => `- \`${w.path}\`` + (w.keys && w.keys.length ? `: ${w.keys.join(", ")}` : w.keys ? "" : " (whole file)"))
  .concat(removes.map((p) => `- deleted \`${p}/\``));
const summary = `**${message}**\n\n${lines.join("\n")}` + (changed ? "" : "\n\nThe repository already had this, so nothing changed.");
output("summary", summary);
output("changed", changed ? "yes" : "no");
console.log(summary);
