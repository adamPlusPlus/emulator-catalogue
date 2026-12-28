#!/usr/bin/env node
/**
 * Checks manuals/games/<system>/<id>.json (one file per game edition, edited by hand) and manuals/sets/*.json (lists of
 * scans that have no controls yet), and writes the files apps read:
 *
 *   manuals/v1/index.json      { format, version, updatedAt, files: { gba: { path, version, sha256, bytes, count } } }
 *   manuals/v1/<system>.json   { format, kind: "manuals", system, version, updatedAt, records }
 *
 * "checked" is never written by hand. It is true only when a record's controls were read from a picture of the manual's
 * page AND confirmed a second way (see README). A record that disappears stays in v1 with retired: true.
 *
 *   node scripts/build-manuals.js [--date YYYY-MM-DD]   check and write
 *   node scripts/build-manuals.js --check               check only; exit 1 on an error or when v1 is behind
 */
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const FORMAT = 1;
const REGIONS = ["US", "EU", "JP", "AU", "KR", "World"];
const METHODS = ["page-picture", "page-picture-other-language", "ocr-text", "second-source", "played"];
// guide sites found printing controls that contradict the real manual: never a confirmation (see README)
const UNRELIABLE = ["almarsguides.com"];
const DIRECTIONS = ["up", "down", "left", "right", "up/down", "left/right", "diagonally down"];
const FIELDS = {
  record: ["id", "title", "alt", "region", "serial", "manual", "controls", "sections", "sources", "checks", "note"],
  manual: ["archive", "file", "pages", "cover", "coverSide", "spreads", "lang", "region"],
  control: ["press", "how", "does", "mode"],
  section: ["heading", "text", "page"],
  source: ["archive", "page", "printed"],
  check: ["method", "archive", "page", "url", "date", "note"],
};

const isText = (v, max) => typeof v === "string" && v.trim() === v && v.length > 0 && v.length <= max;
const isIndex = (v) => Number.isInteger(v) && v >= 0;
const isItem = (v) => typeof v === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{1,99}$/.test(v);

/** a pressed control: a button the console has, the pad optionally with a direction ("+ Control Pad down") */
function knownButton(token, buttons) {
  if (buttons.includes(token)) return true;
  return DIRECTIONS.some((d) => token.endsWith(" " + d) && /pad|stick|directional/i.test(token) && buttons.includes(token.slice(0, -d.length - 1)));
}

/** every fault in one record, as plain sentences */
function faults(rec, fileId, buttons) {
  const out = [];
  const bad = (m) => out.push(m);
  if (!rec || typeof rec !== "object" || Array.isArray(rec)) return ["is not an object"];
  const extra = (o, kind, at) => Object.keys(o || {}).forEach((k) => { if (!FIELDS[kind].includes(k)) bad(`${at}: unknown field "${k}"`); });
  extra(rec, "record", "record");
  if (rec.id !== fileId || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(rec.id || "")) bad(`id must be lower-case words with hyphens and match the file name (${fileId})`);
  if (!isText(rec.title, 120)) bad("title is missing");
  if (rec.alt && !(Array.isArray(rec.alt) && rec.alt.every((a) => isText(a, 120)))) bad("alt must be a list of titles");
  if (rec.region !== undefined ? !REGIONS.includes(rec.region) : (rec.controls || []).length) bad("region must be one of " + REGIONS.join(", "));
  if (!rec.manual && !(rec.controls || []).length) bad("needs a manual, controls, or both");

  if (rec.manual) {
    const m = rec.manual;
    extra(m, "manual", "manual");
    if (!isItem(m.archive)) bad("manual.archive must be an archive.org item name");
    if (!isIndex(m.cover)) bad("manual.cover must be a scan picture's number, from 0");
    if (m.coverSide !== undefined && !["left", "right"].includes(m.coverSide)) bad("manual.coverSide must be left or right");
    if (!isIndex(m.pages) || m.pages <= m.cover) bad("manual.pages must be the number of scan pictures");
    if (m.file !== undefined && !(isText(m.file, 200) && /\.pdf$/i.test(m.file) && !/[/\\]/.test(m.file))) bad("manual.file must be the PDF's name in the item");
    if (m.spreads !== undefined && typeof m.spreads !== "boolean") bad("manual.spreads must be true (two pages in a picture) or false");
    if (!Array.isArray(m.lang) || !m.lang.length || !m.lang.every((l) => /^[a-z]{2}$/.test(l))) bad("manual.lang must list language codes");
    if (m.region && !REGIONS.includes(m.region)) bad("manual.region is not a known region");
  }

  const controls = rec.controls || [];
  const seen = new Set();
  controls.forEach((c, i) => {
    const at = `controls[${i}]`;
    extra(c, "control", at);
    if (!Array.isArray(c.press) || !c.press.length) bad(`${at}: press must list the buttons`);
    else c.press.forEach((t) => { if (!knownButton(t, buttons)) bad(`${at}: this console has no "${t}"`); });
    if (!isText(c.does, 90)) bad(`${at}: does must be short text (90 characters at most)`);
    ["how", "mode"].forEach((k) => { if (c[k] !== undefined && !isText(c[k], 50)) bad(`${at}: ${k} must be short text`); });
    const key = JSON.stringify([c.press, c.how, c.does, c.mode]);
    if (seen.has(key)) bad(`${at}: is listed twice`);
    seen.add(key);
  });
  (rec.sections || []).forEach((s, i) => {
    extra(s, "section", `sections[${i}]`);
    if (!isText(s.heading, 60) || !isText(s.text, 600)) bad(`sections[${i}]: needs a heading and text of 600 characters at most`);
  });
  if ((controls.length || (rec.sections || []).length) && !(rec.sources || []).length) bad("controls and sections need sources");
  (rec.sources || []).forEach((s, i) => {
    extra(s, "source", `sources[${i}]`);
    if (!isItem(s.archive) || !isIndex(s.page)) bad(`sources[${i}]: needs an archive item and a scan picture's number`);
  });
  (rec.checks || []).forEach((c, i) => {
    const at = `checks[${i}]`;
    extra(c, "check", at);
    if (!METHODS.includes(c.method)) bad(`${at}: method must be one of ${METHODS.join(", ")}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date || "")) bad(`${at}: needs a date`);
    if (/^page-picture/.test(c.method || "") && (!isItem(c.archive) || !isIndex(c.page))) bad(`${at}: needs the archive item and the scan picture's number`);
    if (c.method === "ocr-text" && !isItem(c.archive)) bad(`${at}: needs the archive item`);
    if (c.method === "second-source") {
      let host = "";
      try { const u = new URL(c.url); if (u.protocol === "https:") host = u.hostname.replace(/^www\./, ""); } catch (e) { /* reported below */ }
      if (!host) bad(`${at}: needs an https address`);
      if (UNRELIABLE.some((h) => host === h || host.endsWith("." + h))) bad(`${at}: ${host} is not accepted, its controls contradict real manuals`);
    }
  });
  return out;
}

/** a title as the last part of a record's id */
function slug(title) {
  return title.normalize("NFKD").replace(/[\u0300-\u036f']/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** a set's lines as records with only a manual; region, lang and archive can stand once for the whole set */
function fromSet(set) {
  return (set.manuals || []).map((m) => {
    const region = m.region || set.region;
    const rec = { id: slug(m.title) + (region ? "-" + region.toLowerCase() : ""), title: m.title };
    if (m.alt) rec.alt = m.alt;
    if (region) rec.region = region;
    if (m.serial) rec.serial = m.serial;
    rec.manual = { archive: m.archive || set.archive };
    if (m.file) rec.manual.file = m.file;
    Object.assign(rec.manual, { pages: m.pages, cover: m.cover || 0, lang: m.lang || set.lang });
    return rec;
  });
}

/** read from the page's picture, and confirmed by something else */
function isChecked(rec) {
  const checks = rec.checks || [];
  return !!(rec.controls || []).length && checks.some((c) => c.method === "page-picture") && checks.some((c) => c.method !== "page-picture");
}

/** what apps read: the pressed buttons also as one line, and checked worked out */
function published(rec) {
  const out = Object.assign({}, rec);
  if (rec.controls) {
    out.controls = rec.controls.map((c) => Object.assign({ button: c.press.join(" + ").replace("+ + Control Pad", "+ Control Pad") }, c));
  }
  out.checked = isChecked(rec);
  return out;
}

function canon(rec) {
  const r = Object.assign({}, rec);
  delete r.rev;
  delete r.updatedAt;
  return JSON.stringify(r);
}

/** carry rev and dates over from the last build, and retire what is gone */
function revise(system, records, prev, today) {
  const old = new Map(((prev && prev.records) || []).map((r) => [r.id, r]));
  let changed = !prev;
  const out = records.map((r) => {
    const o = old.get(r.id);
    if (o && canon(o) === canon(r)) return Object.assign({}, r, { rev: o.rev, updatedAt: o.updatedAt });
    changed = true;
    return Object.assign({}, r, { rev: o ? o.rev + 1 : 1, updatedAt: today });
  });
  const ids = new Set(records.map((r) => r.id));
  for (const o of old.values()) {
    if (ids.has(o.id)) continue;
    if (o.retired) { out.push(o); continue; }
    changed = true;
    out.push(Object.assign({}, o, { retired: true, rev: o.rev + 1, updatedAt: today }));
  }
  out.sort((a, b) => (a.id < b.id ? -1 : 1));
  return { format: FORMAT, kind: "manuals", system, version: prev ? prev.version + (changed ? 1 : 0) : 1, updatedAt: changed ? today : prev.updatedAt, records: out };
}

const text = (o) => JSON.stringify(o, null, 1) + "\n";
/** a console's file: one record on each line, so it stays small and a change shows as one line */
const textOfDoc = (d) => {
  const head = JSON.stringify(Object.assign({}, d, { records: [] })).slice(0, -2);
  return head + "\n" + d.records.map((r) => JSON.stringify(r)).join(",\n") + "\n]}\n";
};
const read = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null);

function build(root, today) {
  const dir = path.join(root, "manuals");
  const v1 = path.join(dir, "v1");
  const buttons = read(path.join(dir, "buttons.json"));
  const systems = new Set(read(path.join(root, "v1", "systems.json")).records.map((r) => r.id));
  const errors = [];
  const files = {};
  const prevIndex = read(path.join(v1, "index.json"));
  const index = { format: FORMAT, version: 0, updatedAt: "", files: {} };
  const gamesDir = path.join(dir, "games");
  const now = fs.readdirSync(gamesDir).filter((d) => fs.statSync(path.join(gamesDir, d)).isDirectory());
  const setsDir = path.join(dir, "sets");
  const sets = (fs.existsSync(setsDir) ? fs.readdirSync(setsDir) : []).filter((n) => n.endsWith(".json")).sort().map((n) => Object.assign({ name: n }, read(path.join(setsDir, n))));
  const all = new Set(now.concat(sets.map((s) => s.system)).concat(Object.keys((prevIndex && prevIndex.files) || {})));
  for (const system of [...all].sort()) {
    if (!systems.has(system)) { errors.push(`games/${system}: not a system id in v1/systems.json`); continue; }
    if (!buttons[system]) { errors.push(`games/${system}: add the console's buttons to manuals/buttons.json first`); continue; }
    const records = [];
    const sysDir = path.join(gamesDir, system);
    for (const f of (fs.existsSync(sysDir) ? fs.readdirSync(sysDir) : []).filter((n) => n.endsWith(".json")).sort()) {
      let rec;
      try { rec = read(path.join(sysDir, f)); } catch (e) { errors.push(`games/${system}/${f}: ${e.message}`); continue; }
      const found = faults(rec, f.slice(0, -5), buttons[system]);
      found.forEach((m) => errors.push(`games/${system}/${f}: ${m}`));
      if (!found.length) records.push(published(rec));
    }
    // a game's own file wins over a set's line with the same id
    const ids = new Set(records.map((r) => r.id));
    for (const set of sets.filter((s) => s.system === system)) {
      const mine = new Set();
      for (const rec of fromSet(set)) {
        const found = faults(rec, rec.id, buttons[system]);
        if (mine.has(rec.id)) found.push("two lines give this id");
        mine.add(rec.id);
        found.forEach((m) => errors.push(`sets/${set.name}: ${rec.title}: ${m}`));
        if (!found.length && !ids.has(rec.id)) { ids.add(rec.id); records.push(published(rec)); }
      }
    }
    const doc = revise(system, records, read(path.join(v1, system + ".json")), today);
    const body = textOfDoc(doc);
    files[system + ".json"] = body;
    index.files[system] = {
      path: system + ".json", version: doc.version, sha256: crypto.createHash("sha256").update(body).digest("hex"),
      bytes: Buffer.byteLength(body), count: doc.records.filter((r) => !r.retired).length,
    };
  }
  const same = prevIndex && JSON.stringify(prevIndex.files) === JSON.stringify(index.files);
  index.version = prevIndex ? prevIndex.version + (same ? 0 : 1) : 1;
  index.updatedAt = same ? prevIndex.updatedAt : today;
  files["index.json"] = text(index);
  return { files, errors };
}

function main(argv) {
  const root = path.join(__dirname, "..");
  const di = argv.indexOf("--date");
  const { files, errors } = build(root, di >= 0 ? argv[di + 1] : new Date().toISOString().slice(0, 10));
  if (errors.length) { console.error(errors.join("\n")); return 1; }
  const v1 = path.join(root, "manuals", "v1");
  const behind = Object.keys(files).filter((f) => !fs.existsSync(path.join(v1, f)) || fs.readFileSync(path.join(v1, f), "utf8") !== files[f]);
  if (argv.includes("--check")) {
    if (behind.length) { console.error("manuals/v1 is behind: run node scripts/build-manuals.js"); return 1; }
    console.log("manuals are valid and up to date");
    return 0;
  }
  fs.mkdirSync(v1, { recursive: true });
  // index.json last, so it never names a file that isn't there yet
  behind.sort((a, b) => (a === "index.json") - (b === "index.json")).forEach((f) => fs.writeFileSync(path.join(v1, f), files[f]));
  console.log(behind.length ? "wrote " + behind.join(", ") : "nothing changed");
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { faults, isChecked, published, revise, knownButton, fromSet };
