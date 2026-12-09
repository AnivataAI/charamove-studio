# Myriad Figure Studio

A desktop app for editing Myriad figures on your own computer. You open a figure package, change its pieces, and save it as a new package any Myriad player can draw.

Private. It depends on two public parts of the player repository, both MIT:

- the player (`player/`, a submodule pinned to a commit), built from source, for drawing and previewing;
- the edit program `myriad-figure-edit`, a git dependency pinned to the same commit, for saving.

## What it does (first version)

- **Open** a package folder (`manifest.json` + `atlas.png`), for example one exported from the site. It is kept in the app's library. A package that was already edited somewhere else (it carries `editBase`) can be edited here only when the package it was made from has been opened here too; otherwise it can be looked at and exported.
- **Edit** its pieces: take one off, change its colour (hue, saturation, lightness), or put it in front of or behind another. Click a piece on the figure to choose it. Taking off and colour show at once in a preview; a change of place shows once saved.
- **Save**: the whole list of changes (the edit record, see the player's `docs/edit-record.md`) is applied to the package as it was opened, and the result becomes a new version. Earlier versions are kept.
- **Add a piece**: from a picture (PNG, JPEG, WebP; cut to what is drawn) or taken from another figure in the library. Give it a name and a kind (hair accessory, earring, necklace, small thing worn on the body), say what it is worn on, move it, stack it and give it a motion. Added pieces show in the live preview as soon as they are placed, can be dragged on the figure to move them, and follow the head when it turns. Pictures are kept by their hash under `images/`.
- **Split off with the brush**: paint over something the import left inside another layer (a brooch in the blouse, a clip in the fringe); the layer it is taken from is found from what is painted, and it becomes a piece of its own (named, worn on a place) or part of a piece the figure has. Seen in a trial and once saved.
- **Joints**: the skeleton found on the portrait drawn over the figure; drag a joint that is off to where it belongs, or place one that was not found. Seen in a trial and once saved.
- **Motion**: say how a piece moves on its own (moves with the body, sways, hangs and swings, flutters, or does not move on its own), then "too stiff" / "too soft".
- **Try it**: the edit program makes what saving would make, shown but not kept, so a change of place or of motion (which the preview does not show) can be seen before saving.
- **Versions**: every version a figure has been stays in its list; any of them can be shown again, and *Back to the previous version* shows the one before.
- **Export** the version shown as a package folder.

Nothing needs an account or the network.

## How it is built

- `src/`: the page (React + TypeScript). It reaches the shell only through `StudioHost` (`src/host.ts`), so the same page can sit on another host later, such as the site. `src/edits.ts` is the panel's logic as plain data (rows, draft, record, preview), with tests beside it.
- `src-tauri/`: the shell (Tauri 2, Rust). `library.rs` keeps the packages and figures on disk; `package_id.rs` names packages.

### Package names

A package is kept under its id: the format's SHA-256 (`docs/format.md` §1.3), taken over the manifest as it appears in the file. The site takes the same hash after reading the manifest into its own typed form, which writes some numbers differently. So **a package from the site gets a different id here**, and a package edited on the site names a base this app does not know: such a package can be looked at and exported here, not edited. Bringing packages back to the site is a later step.

## Working on it

```bash
npm ci
npm run tauri dev        # the app
npm run check            # types and the page's tests
(cd src-tauri && cargo test)
```

`npm run dev` on its own opens the page in a browser, reading the package folders under `STUDIO_DEV_PACKAGES`, read only. It is for looking at the page while working on it; saving needs the app.

Installers: the `release` workflow builds them for macOS (Apple silicon, Intel), Windows and Linux. Run it by hand to get them as the run's artifacts; a `v*` tag makes a draft release. They are not signed yet: macOS asks to confirm opening an app from an unidentified developer (right-click → Open), Windows SmartScreen asks once.

To move the player forward, check out a new commit in `player/` and set the same commit on `myriad-figure-edit` in `src-tauri/Cargo.toml`.
