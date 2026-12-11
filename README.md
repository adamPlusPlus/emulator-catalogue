# Emulator catalogue

Every emulator for every system, with **every official way to get each build side by side**: Play Store, other app
stores, F-Droid, IzzyOnDroid, the developers' own GitHub releases, and project websites. No source ranks above
another.

Each build says:

- what it is next to the others ("Classic: for older or weaker devices", "64-bit: best for a modern handheld");
- which file to pick on a releases page;
- how to install it, step by step, for that kind of source.

Builds from GitHub and F-Droid also carry an [Obtainium](https://github.com/ImranR98/Obtainium) link for updates.

Only official pages are listed. Mirrors and re-uploads never are. An app with no official download left is marked
as such, with the reason.

## Files

| File | What it is |
|---|---|
| `data/emulator-directory.json` | The catalogue: systems, emulators, builds, sources, install guides. Start here. |
| `data/emulator-sources.json` | The checked research behind the Android sources. Each app records what was looked up on the Play Store, F-Droid, IzzyOnDroid and its GitHub `/releases/latest` page, the real asset names, and the URLs that were fetched (`verified`). `unverified` lists apps with no official download left and what was tried. |
| `docs/format.md` | Field-by-field description of `emulator-directory.json`. |

Last checked: 2026-12-11.

**What's in it:** 176 systems and 209 emulators: 98 standalone apps, RetroArch, and 110 libretro cores.

**The systems:** system ids match those used by [Shelf](https://github.com/adamPlusPlus/ki-fu) for box art and
3D models.

## Using it

- **Read it:** fetch `data/emulator-directory.json` from the raw URL. It's plain JSON with no API key, and `schema`
  gives its version.
- **Show it:** list `emulators[].apps[].sources` as equal buttons in the order of `kinds`. Show each build's
  `build` and `asset` text, and the `guides[kind].steps` for the source a person picks. In `steps`, replace
  `{asset}` with ` (the asset)` or with nothing.

## Contributing

Corrections are welcome, especially moved repos, new builds, and apps that came back or went away. Each change
needs:

- the official page it came from: the developer's own repo, site, or store listing;
- for a GitHub build, the real asset filename from the latest release.
