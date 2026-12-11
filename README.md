# Emulator catalogue

Every emulator, frontend and emulation helper for Android, Windows, macOS and Linux, with **every official way to
get each build side by side**. Sources include the Play Store, other app stores, F-Droid, IzzyOnDroid, GitHub
releases, developers' own sites, Flathub, winget, Homebrew, the Microsoft Store and Steam. No source is ranked
above another.

Each build says:
- what it is next to the others ("Classic: for older or weaker devices", "arm64 for Apple silicon");
- which file to pick on a releases page;
- how to install it, step by step, for that kind of source.

Android builds from GitHub and F-Droid also carry an [Obtainium](https://github.com/ImranR98/Obtainium) link for
updates.

**Official pages only.** A project's own repo, site, store or Flathub listing counts. Mirrors, APK aggregators, and
ROM or BIOS sites never do. When an app has no official download left, it is listed under `unavailable` with the
reason.

## What's in it

`data/emulator-directory.json` (see `counts` in the file):

- 176 systems;
- about 235 standalone emulators;
- RetroArch and 110 libretro cores;
- 22 launchers (frontends such as ES-DE, Daijishō, LaunchBox, Playnite and Pegasus);
- 9 helpers (EmuDeck, RetroDECK, Steam ROM Manager, Skraper and others);
- apps that are gone, with why (`unavailable`), and apps left out on purpose, with why (`excluded`).

Sources were last checked on 2026-12-11. System ids match those used by
[Shelf](https://github.com/adamPlusPlus/ki-fu) for box art and 3D models.

## Files

| File | What it is |
|---|---|
| `data/emulator-directory.json` | **The catalogue.** Read this one. Built by `tools/build.js`, so don't edit it by hand. |
| `data/research/*.json` | The checked inputs. For each app: the sources found, the real asset names, and every URL that was fetched (`verified`). Each file's `unverified` lists what had no official download and what was tried. |
| `data/research/shelf-export.json` | The base: systems, install guides, emulators and cores, exported from Shelf. |
| `docs/format.md` | Every field, explained. |

## Using it

Fetch `data/emulator-directory.json` from the raw URL. It's plain JSON, needs no API key, and `schema` gives its
version.

To show it:
- Display each build's sources as equal buttons, in the order of `kinds`.
- Show the build's `build` and `asset` text.
- When someone picks a source, show `guides[kind].steps` for it.
- For a desktop file, also show the `guides["desktop-<os>"]` steps.

## Changing it

1. Edit the right file in `data/research/`.
2. Run `node tools/build.js`.
3. Commit both files. `node tools/build.js --check` fails if they don't match.

Corrections are welcome, especially moved repos, new builds, and apps that came back or went away. Each change
needs the official page it came from and, for a release-page build, the real file name from the latest release.
