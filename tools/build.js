"use strict";
// Builds data/emulator-directory.json from the files in data/research/:
//   shelf-export.json  the base: systems, install guides, emulators and libretro cores (exported by Shelf)
//   pc.json            desktop emulators (Windows, macOS, Linux) and their official sources
//   android-more.json  Android emulators beyond the base (optional)
//   frontends.json     frontends (launchers) and helper tools, Android and desktop
// android.json is the research the base's Android sources came from; it is kept for reference.
// Usage: node tools/build.js [--check]
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const R = (f) => path.join(ROOT, "data", "research", f);
const OUT = path.join(ROOT, "data", "emulator-directory.json");
const read = (f) => (fs.existsSync(R(f)) ? JSON.parse(fs.readFileSync(R(f), "utf8")) : null);

// ---------- source kinds: one fixed order (never a ranking), a label, and a guide for each ----------
const KINDS = ["playStore", "store", "fdroid", "izzy", "github", "forge", "site", "flathub", "msstore", "winget", "homebrew", "steam", "patreon"];
const LABEL = {
  playStore: "Play Store", store: "Other app store", fdroid: "F-Droid", izzy: "IzzyOnDroid", github: "GitHub releases",
  forge: "Releases page", site: "Project website", flathub: "Flathub", msstore: "Microsoft Store", winget: "winget",
  homebrew: "Homebrew", steam: "Steam", patreon: "Patreon",
};
const EXTRA_GUIDES = {
  flathub: { title: "From Flathub (Linux)", steps: [
    "Flathub is the main app store for Linux. Most desktops (and the Steam Deck's Discover store) already have it.",
    "Tap Flathub: the app's page opens. Click Install, or open your software store and search for the app's name.",
    "From a terminal instead: flatpak install flathub <the app id shown on the page>. Updates come through your software store.",
  ] },
  msstore: { title: "From the Microsoft Store (Windows)", steps: [
    "Tap Microsoft Store: the app's page opens. Click Get or Install; Windows keeps it updated.",
  ] },
  winget: { title: "With winget (Windows)", steps: [
    "winget is Windows' own package installer (built into Windows 10 and 11).",
    "Open Terminal or PowerShell and run the command shown on the source: winget install <id>.",
    "Later, winget upgrade --all updates it along with your other apps.",
  ] },
  homebrew: { title: "With Homebrew (macOS)", steps: [
    "Homebrew is a free package manager for macOS (brew.sh has the one-line install).",
    "Open Terminal and run: brew install --cask <name shown on the page>.",
    "brew upgrade keeps it updated. If macOS says the app is from an unidentified developer, open it once from System Settings > Privacy & Security.",
  ] },
  patreon: { title: "From the developer's Patreon", steps: [
    "Some developers sell their app through Patreon: support them there and the download (and its updates) appears in your Patreon posts.",
    "Tap Patreon, join the tier the developer names for the app, then open the newest post with the download.",
    "On Android, open the downloaded .apk; the first time, allow your browser to install apps, then tap Install.",
  ] },
};
const DESKTOP_STEPS = {
  windows: "On Windows: unzip it (right-click > Extract All) into a folder you'll keep, then run the .exe; an installer (.exe/.msi) installs like any program. If SmartScreen warns, choose More info > Run anyway only for files from the official page.",
  mac: "On a Mac: open the .dmg and drag the app to Applications. The first time, right-click it and choose Open (or allow it in System Settings > Privacy & Security).",
  linux: "On Linux: an .AppImage runs after you mark it executable (right-click > Properties > Allow executing, or chmod +x); a Flatpak comes from Flathub; .deb/.rpm install with your package manager.",
};

// Apps found in research but left out on purpose, and why. They are listed in the file's "excluded".
const EXCLUDED = {
  damonps2: "Accused by the PCSX2 and PPSSPP teams of shipping their GPL code without the source; not listed while that stands.",
  capyps5: "Billed as a PS5 emulator; no independent evidence it runs PS5 games, and there is no PS5 system here yet.",
  "x360-mobile": "Its repository holds only signed APKs: no source code and no package name to check.",
};

// launchers in research that are the same app as an emulator entry (an all-in-one), so they merge into it
const ALSO_EMULATORS = { lemuroid: 1 };

const host = (u) => ((/^https:\/\/([^/?#]+)/i.exec(u || "") || [])[1] || "").toLowerCase().replace(/^www\./, "");
const norm = (s) => String(s || "").toLowerCase().replace(/\(.*?\)/g, "").replace(/\b(emulator|emu|frontend|standalone|for android)\b/g, "").replace(/[^a-z0-9]+/g, "");

/** a research source as a catalogue source, or null when it is not a page to get the app from */
function source(s, checked) {
  if (!s || !s.url || String(s.url).toLowerCase().indexOf("https:" + "//") !== 0) return null;
  const h = host(s.url);
  let kind = s.kind;
  let label = null;
  if ((kind === "fdroid" || kind === "izzy") && h === "apt.izzysoft.de") kind = "izzy";
  if (kind === "gitlab" || kind === "codeberg") kind = "forge";
  if (kind === "other") {
    if (h === "galaxystore.samsung.com") { kind = "store"; label = "Galaxy Store"; }
    else if (h === "appgallery.huawei.com") { kind = "store"; label = "Huawei AppGallery"; }
    else if (h === "formulae.brew.sh") kind = "homebrew";
    else if (h === "flathub.org") kind = "flathub";
    else if (h === "apps.microsoft.com") kind = "msstore";
    else if (/\/releases\/?($|\?)/.test(s.url)) kind = "forge";
    else kind = "site";
  }
  if (kind === "github" && h !== "github.com") kind = "forge";
  // a repository with no releases page is the source code (links.github), not a place to get the app
  if (kind === "github" && !/\/releases(\/|$)/.test(s.url)) return null;
  if (KINDS.indexOf(kind) < 0) return null; // discord and the like
  if (kind === "forge" && h !== "github.com") label = label || "Releases page (" + h + ")";
  const o = { kind: kind, label: label || LABEL[kind], url: s.url };
  if (s.note) o.note = String(s.note).slice(0, 240);
  if (checked && !checked(s.url)) o.unchecked = true; // official, but the page refused an automated look
  return o;
}
const verifier = (list) => { const v = list || []; return (u) => v.some((x) => x === u || x.indexOf(u.replace(/\/releases\/latest$/, "")) === 0 || u.indexOf(x) === 0); };
const asset = (f) => (f ? String(f).replace(/<ver>/g, "…").replace(/\s*\((tag|[0-9]{4}-)[^)]*\)/g, "") : undefined);
function app(os, b, sources) {
  const a = { os: os, name: b.name };
  if (b.package) a.package = b.package;
  if (b.pick) a.build = b.pick;
  if (b.file) a.asset = asset(b.file);
  a.sources = sources;
  if (os === "android") sources.forEach((s) => { if (/^(github|fdroid|izzy|forge)$/.test(s.kind)) s.obtainium = "obtainium://add/" + s.url; });
  return a;
}
const sortSources = (l) => l.sort((x, y) => KINDS.indexOf(x.kind) - KINDS.indexOf(y.kind));

function build() {
  const base = read("shelf-export.json");
  const sysIds = new Set(base.systems.map((s) => s.id));
  const list = base.emulators.map((e) => JSON.parse(JSON.stringify(e)));
  list.forEach((e) => (e.apps || []).forEach((a) => { if (a.os === "macos") a.os = "mac"; })); // one name per OS
  const find = (r) => list.find((e) => e.kind !== "core" && (e.id === r.id || norm(e.name) === norm(r.name) ||
    (r.packages || []).some((p) => (e.apps || []).some((a) => a.package === p))));
  const unavailable = [];
  const stamp = (e, r, chk) => {
    if (r.license && !e.license) e.license = r.license;
    if (r.latest && (r.latest.version || r.latest.date)) e.latest = e.latest || { version: r.latest.version || null, date: r.latest.date || null };
    e.verified = [...new Set((e.verified || []).concat(r.verified || []))].sort();
    e.links = e.links || {};
    const L = r.links || {};
    if (!e.links.github && L.github) e.links.github = L.github;
    if (!e.links.website && L.website) e.links.website = L.website;
    if (!e.links.source && L.source) e.links.source = L.source;
  };

  // ---------- desktop emulators ----------
  const pc = read("pc.json");
  if (pc) {
    pc.apps.forEach((r) => {
      const chk = verifier(r.verified);
      const apps = r.builds.map((b) => app(b.os, b, sortSources(b.sources.map((s) => source(s, chk)).filter(Boolean)))).filter((a) => a.sources.length);
      if (!apps.length) return;
      let e = find(r);
      if (e) {
        const oses = new Set(apps.map((a) => a.os));
        e.apps = (e.apps || []).filter((a) => !oses.has(a.os)).concat(apps);
        r.systems.forEach((s) => { if (sysIds.has(s) && e.systems.indexOf(s) < 0 && e.kind !== "frontend") e.systems.push(s); });
      } else {
        e = { id: r.id, name: r.name, kind: "standalone", systems: r.systems.filter((s) => sysIds.has(s)), blurb: r.blurb || "",
          status: r.status || "active", links: {}, setup: [], bios: [], apps: apps };
        list.push(e);
      }
      stamp(e, r, chk);
    });
    (pc.unverified || []).forEach((u) => unavailable.push({ name: u.name, platforms: ["desktop"], why: u.finding }));
  }

  // ---------- more Android emulators ----------
  const more = read("android-more.json");
  if (more) {
    more.apps.forEach((r) => {
      if (EXCLUDED[r.id]) return;
      const chk = verifier(r.verified);
      const all = (r.sources || []).map((s) => source(s, chk)).filter(Boolean);
      const builds = (r.builds && r.builds.length ? r.builds : [{ name: r.name }]).filter((b) => !/not installable|^\.aab/i.test((b.name || "") + " " + (b.pick || "")));
      const apps = builds.map((b) => {
        const pkg = b.package || (r.packages && r.packages.length === 1 ? r.packages[0] : null);
        const mine = b.url ? [source({ kind: host(b.url) === "github.com" ? "github" : "forge", url: b.url }, null)].filter(Boolean)
          : all.filter((s) => { const m = /[?&]id=([\w.]+)|packages\/([\w.]+)|\/apk\/([\w.]+)/.exec(s.url); const p = m && (m[1] || m[2] || m[3]); return !p || !pkg || p === pkg; });
        const nm = !b.name || b.name === r.name ? r.name : norm(b.name).indexOf(norm(r.name)) >= 0 ? b.name : r.name + " (" + b.name + ")";
        return app("android", Object.assign({}, b, { name: nm, package: pkg }), sortSources(mine.map((s) => Object.assign({}, s))));
      }).filter((a) => a.sources.length);
      if (!apps.length) return;
      let e = find(r);
      if (e) {
        // builds can share a package (forks that replace each other): add the ones not there by name
        const names = new Set((e.apps || []).map((a) => a.os + ":" + norm(a.name)));
        e.apps = (e.apps || []).filter((a) => a.os !== "android" || (a.sources || []).length || a.unavailable)
          .concat(apps.filter((a) => !names.has("android:" + norm(a.name))));
      } else {
        e = { id: r.id, name: r.name, kind: "standalone", systems: (r.systems || []).filter((s) => sysIds.has(s)), blurb: r.blurb || "",
          status: r.status || "active", links: {}, setup: [], bios: [], apps: apps };
        list.push(e);
      }
      stamp(e, r, chk);
    });
    (more.unverified || []).forEach((u) => unavailable.push({ name: u.name, platforms: ["android"], why: u.finding }));
  }
  const android = read("android.json");
  if (android) (android.unverified || []).forEach((u) => unavailable.push({ name: u.name, platforms: ["android"], why: u.finding }));

  // ---------- frontends and helpers ----------
  const fe = read("frontends.json");
  if (fe) {
    fe.apps.forEach((r) => {
      const chk = verifier(r.verified);
      const apps = r.builds.map((b) => app(b.os, b, sortSources(b.sources.map((s) => source(s, chk)).filter(Boolean)))).filter((a) => a.sources.length);
      if (!apps.length) return;
      let e = find(r);
      // a launcher only joins an entry of its own id (Lemuroid); one that merely shares a name is another app
      if (e && !(e.id === r.id && ALSO_EMULATORS[r.id])) {
        const what = r.kind === "helper" ? "tool" : "launcher";
        r = Object.assign({}, r, {
          id: list.some((x) => x.id === r.id) ? r.id + "-" + what : r.id,
          name: norm(e.name) === norm(r.name) ? r.name + " (" + what + ")" : r.name,
        });
        e = null;
      }
      if (e && e.kind === "standalone") { // an all-in-one emulator (Lemuroid) stays an emulator, and gains any builds
        const have = new Set((e.apps || []).map((a) => a.os + ":" + (a.package || a.name)));
        apps.forEach((a) => { if (!have.has(a.os + ":" + (a.package || a.name))) e.apps.push(a); });
      } else if (!e) {
        e = { id: r.id, name: r.name, kind: r.kind === "helper" ? "helper" : "launcher", systems: [], blurb: r.blurb || "",
          status: r.status || "active", price: r.price || null, platforms: r.platforms || [], links: {}, setup: [], bios: [], apps: apps };
        list.push(e);
      }
      stamp(e, r, chk);
    });
    (fe.unverified || []).forEach((u) => unavailable.push({ name: u.name, platforms: ["frontend"], why: u.finding }));
  }

  // ---------- the file ----------
  const guides = Object.assign({}, base.guides, EXTRA_GUIDES);
  Object.keys(DESKTOP_STEPS).forEach((os) => { guides["desktop-" + os] = { title: "Installing a download on " + { windows: "Windows", mac: "a Mac", linux: "Linux" }[os], steps: [DESKTOP_STEPS[os]] }; });
  list.sort((a, b) => (a.kind === "core") - (b.kind === "core") || a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
  const count = (k) => list.filter((e) => e.kind === k).length;
  return {
    schema: 2,
    note: "Built by tools/build.js from data/research/. Every source is an official page; see README.md.",
    built: [pc && pc.fetched, fe && fe.fetched, more && more.fetched, android && android.fetched].filter(Boolean).sort().pop(),
    counts: { systems: base.systems.length, standalone: count("standalone"), frontend: count("frontend"), launcher: count("launcher"), helper: count("helper"), core: count("core"), unavailable: unavailable.length },
    kinds: KINDS.map((k) => ({ kind: k, label: LABEL[k] })),
    guides: guides,
    obtainium: base.obtainium,
    systems: base.systems,
    emulators: list,
    unavailable: unavailable,
    excluded: Object.keys(EXCLUDED).map((id) => ({ id: id, why: EXCLUDED[id] })),
  };
}

const text = () => JSON.stringify(build(), null, 1) + "\n";
if (require.main === module) {
  const t = text();
  if (process.argv.includes("--check")) {
    if (!fs.existsSync(OUT) || fs.readFileSync(OUT, "utf8") !== t) { console.error("data/emulator-directory.json is out of date: run node tools/build.js"); process.exit(1); }
    console.log("up to date");
  } else {
    fs.writeFileSync(OUT, t);
    console.log("wrote data/emulator-directory.json", JSON.stringify(JSON.parse(t).counts));
  }
}
module.exports = { build, text, source };
