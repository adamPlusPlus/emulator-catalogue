# Format of `data/emulator-directory.json` (schema 2)

```jsonc
{
  "schema": 2,
  "built": "2026-12-11",                                   // when the sources were last checked
  "counts": { "systems": 176, "standalone": 0, "frontend": 1, "launcher": 0, "helper": 0, "core": 110, "unavailable": 0 },
  "kinds":  [{ "kind": "playStore", "label": "Play Store" }, …],   // the order to show sources in, never a ranking
  "guides": { "github": { "title": "…", "steps": ["…{asset}…"] }, "desktop-windows": { … }, … },
  "obtainium": { "name": "Obtainium", "github": "…/releases/latest", "website": "…" },
  "systems": [{ "id": "psx", "name": "PlayStation", "short": "PS1", "maker": "Sony", "year": 1995,
               "emulation": { "status": "experimental", "why": "…" } }],   // emulation only where it isn't plain
  "emulators": [{
    "id": "duckstation", "name": "DuckStation",
    "kind": "standalone" | "frontend" | "core" | "launcher" | "helper",
    "parent": "retroarch", "core": "…_libretro_android.so",               // cores only
    "systems": ["psx"], "blurb": "…", "status": "active" | "beta" | "discontinued",
    "price": "free" | "paid" | "freemium", "platforms": ["android", "windows"], // launchers and helpers
    "links": { "website": "…", "github": "…", "source": "…" }, "setup": ["…"], "bios": ["…"],
    "license": "…", "latest": { "version": "…", "date": "…" },
    "verified": ["…"],                                                    // pages fetched when it was last checked
    "apps": [{                                                            // one per build
      "os": "android" | "windows" | "mac" | "linux", "name": "…", "package": "…",
      "build": "what this build is, next to the others", "asset": "which file to pick (… = version)",
      "unavailable": "why there is no official download any more",
      "sources": [{ "kind": "github", "label": "GitHub releases", "url": "…", "note": "…",
                    "obtainium": "obtainium://add/…",   // Android builds from release pages and F-Droid repos
                    "unchecked": true }]                 // official, but the page refused an automated fetch
    }]
  }],
  "unavailable": [{ "name": "DraStic", "platforms": ["android"], "why": "…" }]
}
```

## Fields

- **Kinds:**
  - `standalone`: an emulator app.
  - `frontend`: RetroArch, which runs the libretro cores (each core is a `core` with `parent: "retroarch"`).
  - `launcher`: a frontend that lists your games and starts them in the emulators you have.
  - `helper`: a setup, scraping or update tool.
- **Source kinds:** `playStore`, `store` (Galaxy Store, AppGallery), `fdroid`, `izzy`, `github`, `forge` (a project's
  own code site), `site`, `flathub`, `msstore`, `winget`, `homebrew`, `steam` and `patreon`.
- **URLs:** every URL is https.
- **Guides:** there is a guide for every kind, plus `obtainium` and `desktop-<os>`. In a guide's steps, replace
  `{asset}` with the build's `asset` in brackets, or with nothing.
- **System ids:** the ids are stable. New systems only add ids.

## Keeping it current

- A scheduled job may read each GitHub source's latest release (`GET /repos/{owner}/{repo}/releases/latest`, with
  a token). It checks `asset` hints against the real file names.
- Store pages are checked for a 404. A source that is gone moves to research `unverified` and the entry is
  reviewed.
