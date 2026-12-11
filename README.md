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

Do not edit by hand. The files are generated in the Shelf repo (`node tools/build/gen-catalog.js`) and copied here,
`index.json` last.

## Licence

[CC-BY-4.0](LICENSE): reuse it freely, crediting "Emulator catalogue (github.com/adamPlusPlus/emulator-catalogue)".
The package names and launch commands taken from ES-DE for Android are MIT-licensed; see [NOTICE](NOTICE).
