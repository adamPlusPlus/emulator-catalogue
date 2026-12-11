# Format of `data/emulator-directory.json`

`schema` is the format's version. It goes up only when a change would break a reader.

```jsonc
{
  "schema": 1,
  "kinds":   [{ "kind": "playStore", "label": "Play Store" }, …],   // the order to show sources in, never a ranking
  "guides":  { "github": { "title": "From GitHub (an APK file)", "steps": ["…{asset}…"] }, … },
  "obtainium": { "name": "Obtainium", "github": "…/releases/latest", "website": "…" },
  "systems": [{ "id": "psx", "name": "PlayStation", "short": "PS1", "maker": "Sony", "year": 1995,
               "emulation": { "status": "experimental", "why": "…" } }],   // emulation only where it isn't plain
  "emulators": [{
    "id": "duckstation", "name": "DuckStation", "kind": "standalone" | "frontend" | "core",
    "parent": "retroarch", "core": "…_libretro_android.so",               // cores only
    "systems": ["psx"], "blurb": "…", "status": "active" | "beta" | "discontinued",
    "links": { "website": "…", "github": "…" }, "setup": ["…"], "bios": ["…"],
    "license": "…", "latest": { "version": "…", "date": "…" },           // where known
    "verified": ["…"],                                                    // pages fetched when it was last checked
    "apps": [{                                                            // one per build
      "os": "android" | "windows" | "mac" | "linux", "name": "…", "package": "…",
      "build": "what this build is, next to the others", "asset": "which file to pick (… = version)",
      "unavailable": "why there is no official download any more",
      "sources": [{ "kind": "playStore", "label": "Play Store", "url": "…" },
                  { "kind": "github", "label": "GitHub APK", "url": "…/releases/latest", "obtainium": "obtainium://add/…" }]
    }]
  }]
}
```

## Fields

- **Source kinds:** `playStore`, `store` (another store, such as Galaxy Store), `fdroid`, `izzy` (the IzzyOnDroid
  repository), `github`, `forge` (a project's own code site, such as Forgejo or GitLab), `site` (the project's own
  download page) and `steam`.
- **URLs:** every source URL is https.
- **Guides:** `guides` has a step list for every kind, plus `obtainium`. Replace `{asset}` in a step with the
  build's `asset` in brackets, or with nothing.
- **System ids:** the ids are stable, and new systems only add ids.

## Keeping it current

- A scheduled job may read each GitHub source's latest release (`GET /repos/{owner}/{repo}/releases/latest`, with
  a token). It checks `asset` hints against the real file names.
- Store pages are checked for a 404. A source that is gone is removed and the emulator is flagged for review.
