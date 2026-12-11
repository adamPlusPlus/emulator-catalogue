#!/usr/bin/env node
/**
 * The emulator manager's daily refresh: newest releases and core freshness, written into the public catalogue.
 *
 * Runs once a day in the catalogue repo (adamPlusPlus/emulator-catalogue, .github/workflows/refresh-latest.yml, with
 * this file copied to scripts/refresh-latest.js), and by hand here. For each record in v1/emulators.json:
 *
 *   an app with a GitHub source   GET /repos/{o}/{r}/releases/latest -> latest { version, tag, date } (only ever newer)
 *   a core with a GitHub link     GET /repos/{o}/{r}                  -> freshness { pushedAt } (js/shelf-emulator-
 *                                 updates.js flags a core whose code hasn't changed in 3 years)
 *
 * A changed record gets rev + 1 and updatedAt; the file's version goes up; index.json gets the new sha256, bytes and
 * version, last. gen-catalog.js in the Shelf repo keeps the newer of its own and the published latest (keepNewer), so
 * the two never fight. Nothing else in a record is touched. Shelf reads the result once a day (js/shelf-catalog-remote.js).
 *
 *   node scripts/refresh-latest.js --dir v1 (here; in the Shelf repo: node tools/build/refresh-latest.js) [--date YYYY-MM-DD] [--dry-run]
 *   GITHUB_TOKEN (optional) raises GitHub's limit from 60 to 5,000 calls an hour; a run makes about 200.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const API = "https://api.github.com";

function repoOf(url) {
  const m = /^https:\/\/github\.com\/([^/]+)\/([^/#?]+)/.exec(String(url || ""));
  return m ? m[1] + "/" + m[2].replace(/\.git$/, "") : "";
}

/** the GitHub repo a record's releases come from (apps), or its code lives in (cores) */
function targetOf(rec) {
  if (rec.retired) return null;
  if (rec.kind === "core") {
    const r = repoOf(rec.links && rec.links.github);
    return r ? { kind: "core", repo: r } : null;
  }
  const gh = (rec.sources || []).filter((s) => s.kind === "github").map((s) => repoOf(s.url)).filter(Boolean)[0];
  return gh ? { kind: "app", repo: gh } : null;
}

/** apply one answer to a record; true when it changed */
function apply(rec, target, body, today) {
  if (!body) return false;
  if (target.kind === "core") {
    const pushedAt = String(body.pushed_at || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pushedAt)) return false;
    if (rec.freshness && rec.freshness.pushedAt === pushedAt) return false;
    rec.freshness = { pushedAt: pushedAt, checked: today };
    return true;
  }
  const date = String(body.published_at || "").slice(0, 10);
  const tag = String(body.tag_name || "");
  if (!tag || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const cur = rec.latest || {};
  if (cur.tag === tag || (cur.date && cur.date >= date)) return false;
  rec.latest = { version: String(body.name || tag).slice(0, 120), tag: tag.slice(0, 80), date: date };
  return true;
}

async function getJson(fetchFn, url, token) {
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "emulator-catalogue-refresh" };
  if (token) headers.Authorization = "Bearer " + token;
  const r = await fetchFn(url, { headers });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("HTTP " + r.status + " " + url);
  return r.json();
}

function sha(text) { return crypto.createHash("sha256").update(text).digest("hex"); }
function text(o) { return JSON.stringify(o, null, 1) + "\n"; }

/**
 * -> { changed: [id], failed: [{ id, error }], files: { "emulators.json": text, "index.json": text } | null }
 * opts: { dir, today, fetch, token, concurrency }
 */
async function refresh(opts) {
  const dir = opts.dir;
  const today = opts.today || new Date().toISOString().slice(0, 10);
  const fetchFn = opts.fetch || global.fetch;
  const doc = JSON.parse(fs.readFileSync(path.join(dir, "emulators.json"), "utf8"));
  const index = JSON.parse(fs.readFileSync(path.join(dir, "index.json"), "utf8"));
  const jobs = doc.records.map((rec) => ({ rec, target: targetOf(rec) })).filter((j) => j.target);
  const changed = [], failed = [];
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const j = jobs[next++];
      const url = API + "/repos/" + j.target.repo + (j.target.kind === "app" ? "/releases/latest" : "");
      try {
        const body = await getJson(fetchFn, url, opts.token);
        if (apply(j.rec, j.target, body, today)) {
          j.rec.rev = (j.rec.rev || 0) + 1;
          j.rec.updatedAt = today;
          changed.push(j.rec.id);
        }
      } catch (e) {
        failed.push({ id: j.rec.id, error: String(e && e.message || e) });
      }
    }
  }
  await Promise.all(Array.from({ length: opts.concurrency || 4 }, worker));
  if (!changed.length) return { changed, failed, files: null };
  doc.version += 1;
  doc.updatedAt = today;
  const body = text(doc);
  const f = index.files.emulators;
  index.files.emulators = Object.assign({}, f, { version: doc.version, sha256: sha(body), bytes: Buffer.byteLength(body) });
  index.version += 1;
  index.updatedAt = today;
  return { changed: changed.sort(), failed, files: { "emulators.json": body, "index.json": text(index) } };
}

if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const dir = path.resolve(arg("--dir", path.join(__dirname, "..", "..", "catalog", "public", "v1")));
  refresh({ dir, today: arg("--date"), token: process.env.GITHUB_TOKEN }).then((r) => {
    r.failed.forEach((x) => console.warn("skipped " + x.id + ": " + x.error));
    if (!r.files) { console.log("no newer releases"); return; }
    if (!process.argv.includes("--dry-run")) {
      fs.writeFileSync(path.join(dir, "emulators.json"), r.files["emulators.json"]);
      fs.writeFileSync(path.join(dir, "index.json"), r.files["index.json"]); // last: readers see a whole catalogue
    }
    console.log(r.changed.length + " records newer: " + r.changed.join(", "));
  }).catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { refresh, targetOf, apply, repoOf };
