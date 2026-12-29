#!/usr/bin/env node
/**
 * The emulators Shelf can install itself (android/app/src/installer/assets/installers.json): who signs each one, read from the APK its own
 * developers publish. Shelf refuses to install an APK whose package name or signing key is not the one pinned here
 * (android/.../install/InstallPlan.kt), so a hijacked release or a look-alike repo can't get onto the device.
 *
 * For every build in the list this finds the newest matching file, reads only its signing block and manifest (HTTP
 * ranges, a few hundred KB of an APK of any size) and compares.
 *
 *   node tools/build/pin-installers.js            check: exit 1 when a file is gone, or its package or key changed
 *   node tools/build/pin-installers.js --write    fill in empty "certs", and minSdk, targetSdk, abis. A key that CHANGED is never written:
 *                                                 look at why first, then empty that build's "certs" by hand
 *   --file <path>   the list (default the one above, or ./installers.json beside scripts/ in the
 *                   public catalogue repo, whose weekly workflow runs a copy of this file)
 *
 * GITHUB_TOKEN (optional) raises GitHub's limit from 60 to 5,000 calls an hour.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const crypto = require("crypto");

const UA = "shelf-installer-pins";

// ---------- where a build's file is ----------

/** releases/latest; the release of one rolling "tag"; or the newest of any kind for a project that only makes test releases ("pre") */
async function release(app, api) {
  const base = "https://api.github.com/repos/" + app.repo + "/releases/";
  if (app.pre) return (await api(base.slice(0, -1) + "?per_page=1"))[0] || null;
  return api(app.tag ? base + "tags/" + encodeURIComponent(app.tag) : base + "latest");
}

/** the file of one build in a release: { name, url, version }, or null */
function fileOf(app, build, rel) {
  if (!rel) return null;
  const version = String(rel.tag_name || "");
  if (app.url) {
    const v = version.replace(/^v/, "");
    if (!/^[0-9][0-9.]*$/.test(v)) return null;
    return { name: build.file, version, url: app.url.replace("{version}", v).replace("{file}", build.file) };
  }
  const re = new RegExp(build.file);
  const hits = (rel.assets || []).filter((a) => re.test(a.name));
  // two files that both fit would make the choice a guess
  return hits.length === 1 ? { name: hits[0].name, version, url: hits[0].browser_download_url } : null;
}

// ---------- reading an APK in pieces ----------

/** read(start, end) -> Buffer over HTTP ranges; size known after the first call */
async function remote(fetchFn, url) {
  const get = async (range) => {
    const r = await fetchFn(url, { headers: { Range: range, "User-Agent": UA }, redirect: "follow" });
    if (r.status !== 206) throw new Error("HTTP " + r.status + " (no ranges) " + url);
    return { buf: Buffer.from(await r.arrayBuffer()), size: Number(/\/(\d+)$/.exec(r.headers.get("content-range") || "")[1]) };
  };
  // GitHub's file store has no "last N bytes" ranges, so ask for the size first
  const { size } = await get("bytes=0-0");
  const tail = Object.assign(await get("bytes=" + Math.max(0, size - 65557) + "-" + (size - 1)), { size });
  return {
    size: tail.size,
    read: async (from, to) => {
      const start = tail.size - tail.buf.length;
      return from >= start ? tail.buf.subarray(from - start, to - start) : (await get("bytes=" + from + "-" + (to - 1))).buf;
    },
  };
}

function local(buf) { return { size: buf.length, read: async (a, b) => buf.subarray(a, b) }; }

async function directory(src) {
  const from = Math.max(0, src.size - 65557);
  const tail = await src.read(from, src.size);
  let i = tail.length - 22;
  while (i >= 0 && tail.readUInt32LE(i) !== 0x06054b50) i--;
  if (i < 0) throw new Error("not a zip");
  const size = tail.readUInt32LE(i + 12), at = tail.readUInt32LE(i + 16);
  const cd = await src.read(at, at + size);
  const entries = [];
  for (let p = 0; p + 46 <= cd.length && cd.readUInt32LE(p) === 0x02014b50;) {
    const n = cd.readUInt16LE(p + 28), x = cd.readUInt16LE(p + 30), c = cd.readUInt16LE(p + 32);
    entries.push({ name: cd.toString("utf8", p + 46, p + 46 + n), method: cd.readUInt16LE(p + 10), packed: cd.readUInt32LE(p + 20), at: cd.readUInt32LE(p + 42) });
    p += 46 + n + x + c;
  }
  return { at, entries };
}

async function unpack(src, e) {
  const h = await src.read(e.at, e.at + 30);
  const from = e.at + 30 + h.readUInt16LE(26) + h.readUInt16LE(28);
  const raw = await src.read(from, from + e.packed);
  return e.method === 0 ? raw : zlib.inflateRawSync(raw);
}

/** SHA-256 of each current signer's certificate, from the APK Signature Scheme v2 and v3 blocks */
async function signers(src, cdAt) {
  const foot = await src.read(cdAt - 24, cdAt);
  if (foot.toString("latin1", 8) !== "APK Sig Block 42") throw new Error("no v2/v3 signature");
  const size = Number(foot.readBigUInt64LE(0));
  const block = await src.read(cdAt - size, cdAt - 24);
  const out = new Set();
  const parts = (b) => { const r = []; for (let p = 0; p + 4 <= b.length;) { const n = b.readUInt32LE(p); r.push(b.subarray(p + 4, p + 4 + n)); p += 4 + n; } return r; };
  for (let p = 0; p + 12 <= block.length;) {
    const n = Number(block.readBigUInt64LE(p)), id = block.readUInt32LE(p + 8);
    if (id === 0x7109871a || id === 0xf05368c0 || id === 0x1b93ad61) {
      for (const signer of parts(parts(block.subarray(p + 12, p + 8 + n))[0])) {
        const signed = parts(signer)[0];
        const skip = 4 + signed.readUInt32LE(0); // the digests
        const certs = parts(signed.subarray(skip + 4, skip + 4 + signed.readUInt32LE(skip)));
        if (certs[0]) out.add(crypto.createHash("sha256").update(certs[0]).digest("hex"));
      }
    }
    p += 8 + n;
  }
  if (!out.size) throw new Error("no signer found");
  return [...out].sort();
}

/** { package, versionCode, minSdk, targetSdk } from a compiled AndroidManifest.xml */
function manifest(b) {
  const sp = 8, count = b.readUInt32LE(sp + 8), utf8 = !!(b.readUInt32LE(sp + 16) & 256), base = sp + b.readUInt32LE(sp + 20);
  const text = (i) => {
    if (i < 0 || i >= count) return "";
    let p = base + b.readUInt32LE(sp + 28 + 4 * i);
    if (!utf8) { let n = b.readUInt16LE(p); p += 2; if (n & 0x8000) { n = ((n & 0x7fff) << 16) | b.readUInt16LE(p); p += 2; } return b.toString("utf16le", p, p + 2 * n); }
    p += b[p] & 0x80 ? 2 : 1;
    let n = b[p++];
    if (n & 0x80) n = ((n & 0x7f) << 8) | b[p++];
    return b.toString("utf8", p, p + n);
  };
  const out = { package: "", versionCode: 0, minSdk: 1, targetSdk: 0 };
  for (let p = sp + b.readUInt32LE(sp + 4); p + 8 <= b.length;) {
    const type = b.readUInt16LE(p), size = b.readUInt32LE(p + 4);
    if (size < 8) break;
    if (type === 0x0102) {
      const tag = text(b.readInt32LE(p + 20)), from = p + 16 + b.readUInt16LE(p + 24), step = b.readUInt16LE(p + 26);
      for (let i = 0; i < b.readUInt16LE(p + 28); i++) {
        const a = from + i * step, name = text(b.readInt32LE(a + 4)), num = b.readInt32LE(a + 16);
        if (tag === "manifest" && name === "package") out.package = text(b.readInt32LE(a + 8));
        if (tag === "manifest" && name === "versionCode") out.versionCode = num;
        if (tag === "uses-sdk" && name === "minSdkVersion") out.minSdk = num;
        if (tag === "uses-sdk" && name === "targetSdkVersion") out.targetSdk = num;
      }
      if (tag === "uses-sdk") break;
    }
    p += size;
  }
  out.targetSdk = out.targetSdk || out.minSdk; // Android's own rule when the app names none
  return out;
}

async function inspect(src) {
  const d = await directory(src);
  const e = d.entries.find((x) => x.name === "AndroidManifest.xml");
  if (!e) throw new Error("no AndroidManifest.xml");
  const abis = [...new Set(d.entries.map((x) => (/^lib\/([^/]+)\//.exec(x.name) || [])[1]).filter(Boolean))].sort();
  return Object.assign(manifest(await unpack(src, e)), { abis, certs: await signers(src, d.at), size: src.size });
}

// ---------- the list ----------

/** compares one build with what its file says; fills in what was empty when write is set. -> a problem, or "" */
function settle(build, found, write) {
  if (found.package !== build.package) return "package is " + found.package + ", the list says " + build.package;
  if ((build.certs || []).length) {
    if (!found.certs.some((c) => build.certs.includes(c))) return "SIGNING KEY CHANGED: " + found.certs.join(", ");
  } else if (!write) return "no key pinned yet: " + found.certs.join(", ");
  if (write) {
    if (!(build.certs || []).length) build.certs = found.certs;
    build.minSdk = found.minSdk;
    build.targetSdk = found.targetSdk;
    build.abis = found.abis;
  }
  return "";
}

async function run(doc, opts) {
  const fetchFn = opts.fetch || global.fetch;
  const headers = { Accept: "application/vnd.github+json", "User-Agent": UA };
  if (opts.token) headers.Authorization = "Bearer " + opts.token;
  const api = async (url) => { const r = await fetchFn(url, { headers }); if (!r.ok) throw new Error("HTTP " + r.status + " " + url); return r.json(); };
  const rows = [], jobs = doc.apps.slice();
  const worker = async () => {
    for (let app; (app = jobs.shift());) {
      let rel = null, err = "";
      try { rel = await release(app, api); } catch (e) { err = String(e.message || e); }
      for (const build of app.builds) {
        const row = { id: app.id, package: build.package, problem: err };
        rows.push(row);
        if (err) continue;
        const f = fileOf(app, build, rel);
        if (!f) { row.problem = "no single file matches " + build.file + " in " + rel.tag_name + " [" + (rel.assets || []).map((a) => a.name).join(", ") + "]"; continue; }
        try {
          const found = await inspect(await remote(fetchFn, f.url));
          Object.assign(row, { file: f.name, version: f.version, found });
          row.problem = settle(build, found, opts.write);
        } catch (e) { row.problem = f.name + ": " + String(e.message || e); }
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return rows.sort((a, b) => (a.id + a.package < b.id + b.package ? -1 : 1));
}

if (require.main === module) {
  const at = process.argv.indexOf("--file");
  const beside = path.join(__dirname, "..", "installers.json");
  const file = at > 0 ? path.resolve(process.argv[at + 1]) : fs.existsSync(beside) ? beside : path.join(__dirname, "..", "..", "android", "app", "src", "installer", "assets", "installers.json");
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  const write = process.argv.includes("--write");
  run(doc, { write, token: process.env.GITHUB_TOKEN }).then((rows) => {
    rows.forEach((r) => console.log((r.problem ? "FAIL " : "ok   ") + r.id + " " + r.package + " " + (r.version || "") + " " + (r.file || "") + (r.found ? " " + JSON.stringify(r.found) : "") + (r.problem ? " :: " + r.problem : "")));
    if (write) { doc.checked = new Date().toISOString().slice(0, 10); fs.writeFileSync(file, JSON.stringify(doc, null, 1) + "\n"); }
    const bad = rows.filter((r) => r.problem).length;
    console.log(rows.length - bad + " of " + rows.length + " builds match");
    process.exit(bad ? 1 : 0);
  }).catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { fileOf, inspect, local, manifest, settle, run };
