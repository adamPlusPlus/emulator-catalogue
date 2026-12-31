# Emulator catalogue

The public catalogue Shelf reads: every system Shelf shows, and every emulator app and RetroArch core, with every
official place to get each one (Play Store, Galaxy Store, F-Droid, IzzyOnDroid, GitHub, the developers' own pages).

Served by GitHub Pages at `https://adamplusplus.github.io/emulator-catalogue/v1/`:

| File | What it holds |
|---|---|
| `v1/index.json` | The catalogue version, and each file's version, sha256, size and record count. Shelf reads this first. |
| `v1/systems.json` | One record per system: name, maker, year, facts, the drawn console, box size and media, art aspect, emulation status. |
| `v1/emulators.json` | One record per app or core: systems, status, sources, builds, which file to download, launch commands, setup. |

Every record has `rev` and `updatedAt`; a removed record stays with `retired: true`. Shelf checks once a day, downloads
only files whose sha256 changed, verifies them, and falls back to its built-in copy when offline.

PC emulators come from ES-DE's Windows, Linux and macOS lists; frontends sit beside RetroArch.

Each emulator record also carries what Shelf's emulator manager needs: `latest` (newest release: version, tag, date),
`downloads` (which file to pick), `license`, `flag` (an outdated, superseded or frozen core, with what to use instead),
`gpuDrivers` (the app loads a custom GPU driver such as Turnip) and, for cores, `freshness.pushedAt` (when its code
last changed). A [daily workflow](.github/workflows/refresh-latest.yml) (`scripts/refresh-latest.js`) refreshes
`latest` from each app's GitHub releases and `freshness` from each core's repository, and re-signs `index.json`; the
Shelf generator never moves a record back to an older release.

`cheats` says how an emulator takes cheats: `how` is `shelf` (Shelf hands them over at launch), `file` (it opens a cheat
file, in `format`), `app` (it has a cheat editor), `own` (it keeps its own list) or `none`; `steps` are what the user does,
and for a core `codes` is false when it ignores cheat codes. No `cheats` means it isn't known.

`config` says where an emulator keeps its settings and what can be set there:

| Field | What it says |
|---|---|
| `files` | `path` inside the emulator's folder (`*` stands for any name in one folder), `format`, what it `holds` (`settings`, `games`, `controls`, `hotkeys`), and `os` when it is only there on some systems |
| `where.windows`, `where.linux` | `dirs` to look in; `%EXE%` is the program's own folder |
| `where.android` | `access`: `folder` (another app may write there once the user picks that folder), `private` (Android lets no other app in) or `unknown`; `how`: what the user does |
| `hotkeys` | per system, for a controller: `combos`, `hold` (one hold button, then one each), `single`, `fixed`, `none` or `unknown` |
| `shelf` | per system, what Shelf writes itself |
| `from`, `note` | the first release that reads it; what else to know |
| `source`, `checked` | what it was read from and when. No `source` means its code was not read |

No `config` means it isn't known.

Do not edit by hand. The files are generated in the Shelf repo (`node tools/build/gen-catalog.js`) and copied here,
`index.json` last.

## Licence

[CC-BY-4.0](LICENSE): reuse it freely, crediting "Emulator catalogue (github.com/adamPlusPlus/emulator-catalogue)".
The package names and launch commands taken from ES-DE for Android are MIT-licensed; see [NOTICE](NOTICE).
