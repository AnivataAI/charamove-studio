# Myriad Figure Studio

A desktop app for editing Myriad figures on your own computer, and for making short films with them. You open a figure package, change its pieces, and save it as a new package any Myriad player can draw; or you give her a voice and words, have her move and her mouth follow, and export an MP4; or you take one of her ready actions, change it, and export it as frames for a game.

Private. It depends on two public parts of the player repository, both MIT:

- the player (`player/`, a submodule pinned to a commit), built from source, for drawing and previewing;
- the edit program `myriad-figure-edit`, a git dependency pinned to the same commit, for saving.

## What it does with a figure

- **Open** a package folder (`manifest.json` + `atlas.png`), for example one exported from the site, with *Open…* or by dropping the folder on the window. It is kept in the app's library, which is the list on the left. A package that was already edited somewhere else (it carries `editBase`) can be edited here only when the package it was made from has been opened here too; otherwise it can be looked at and exported.
- **Rename** a figure on this computer or **take it off the list**, with the ⋯ beside it. Nothing of it is removed: it is put back, with its versions and any changes not saved, from the end of the list or by opening its package again.
- Four tools, at the head of the panel on the right (keys 1–4):
  - **Edit** its pieces: choose one in the list or on the figure, take it off, change its colour (hue, vividness, lightness, and a dye, which gives white, grey and black pieces one), put it in front of or behind another, or say how it moves on its own (still, with the body, sways, hangs and swings, flutters): how soft and how heavy it is, and where it hangs from, a point to drag on the figure. Taking off and colour show at once; the rest in a trial. A garment's sleeves are part of her arms' pictures: they are found by themselves (on a package split into pieces) and change colour with it.
  - **Split off**: paint over something the import left inside another layer (a brooch in the blouse, a clip in the fringe); the layer it is taken from is guessed from what is painted on top, and it becomes a piece of its own (named, worn on a place) or part of a piece the figure has.
  - **Add** a piece from another figure in the library or from a picture (PNG, JPEG, WebP; cut to what is drawn; a picture can also be dropped on the window). Give it a name and a kind, say what it is worn on, move it (drag, or the arrow keys), stack it, give it a motion, and make it larger, smaller, turned or mirrored (its picture is drawn again from the one it came as). On a hand held up, it is put where it is seen: choose that hand under *Worn on* and drag it into place (gestures with a modelled arm; the hand is held still meanwhile). It goes with that arm from then on. Pictures are kept by their hash under `images/`.
  - **Joints**: the skeleton found on the portrait drawn over the figure; drag a joint that is off to where it belongs, or place one that was not found. Those missing are put all at once at a press: a whole skeleton, or down to the elbows on a half figure. The bones a piece bends by are put, moved, made longer and branched the same way, and so are the strands her hair swings by, the points her head, body, eyes and mouth move about, the joints of her raised arms, and how each part of her head lies at a full turn. All of it is seen at once, and saved.
- **Rename** a piece by writing over its name, when the package lists its pieces.
- **Redraw** a piece: save the picture of one of its layers, change it in a drawing app and put it back at the same size. A picture of all of her at that place is saved beside it to draw by. It goes with the layer as it was when put back: once a piece is split off that layer or taken off it, or the figure is made again and drawn otherwise, it has to be saved and redrawn again, and this is said. Her hair is redrawn the same way, which is also how its colour is changed. All the layers of a piece can be saved and put back together: each file is known by its name.
- **Look her over** with the bar under the figure: the head turned any way, gestures (when she was drawn with them), faces and mouths, the light on her (as the site lights her, or the player's presets), wind, a shake, or all of them in turn. Nothing of it is saved; a picture is exported as she is held and lit.
- **See an arm's bones**: choose a hand, and they are drawn over it, hanging (as far as the package says where its joints are) or held up (gestures with a modelled arm).
- **Place a raised hand**: with a gesture held, drag the point on her hand to where it should be, or choose the hand and set its elbow and how near it is beside it; each hand and gesture by itself (gestures with a modelled arm).
- **Check-up**: how near the package is to what the format allows, which pieces take the most of its atlas, and what will be in the way (pieces in a layer with skin, places never drawn, steps a save or trial could not do since the app was opened).
- **Undo and redo** every change (⌘Z, ⇧⌘Z), across saving and choosing another version; *Discard* can be undone too. Changes not saved are kept when the app is closed and picked up the next time.
- **Try it**: the edit program makes what saving would make, shown but not kept (⌘T, and again to go back).
- **Save**: the whole list of changes (the edit record, see the player's `docs/edit-record.md`) is applied to the package as it was opened, and the result becomes a new version. Every version stays in the list under the figures; any of them can be shown again.
- **Export** the version shown as a package folder, for a game engine (a folder or a ZIP, with sequence frames if wanted: which clips, how large and how many a second), or as one see-through PNG of her as she is held on the stage. With changes not saved, it says so and offers to save first.
- **Connect a site**: on the site, on her page in System Configuration under *Figure Studio*, the owner makes a connection code; pasted here, her figures there (the bust she wears, every full-body set) are listed on the left and opened like any other. *Save to site* sends the changes, not a package; the site makes the package with its own edit program and it is in use there at once. Its versions are the site's. A figure changed on the site since the draft was made is not saved over unasked: it is shown as it is now, with the changes still on it and that said. Changes the site's version does not take yet are named before anything is sent. A code edits her figure and nothing else, and is removed on the site or by disconnecting here; when the site cannot be told, that is said.
- Every key is listed in a sheet (⌘/). In Chinese, Japanese and English, following the system.

## What it does with a film

The switch at the top left goes between *Figure* and *Animation*.

- **Put in** a figure (a version stays the one the film was made with; one of a connected site's is copied to this computer), a voice, its words (typed, or from a text file, an LRC or an SRT), a backing and a picture behind her. They are copied into the app's folder.
- **First draft**: moves of her head, body, face, eyes and hands by the voice's phrases and loudness, and the mouth by the words. Japanese is read by a dictionary, Chinese by pinyin, English by a pronouncing dictionary; a reading that is wrong is corrected beside the words. Without words the mouth goes by the sound alone. No model is used and nothing is downloaded.
- **On the beat**: a backing put in is listened to: its beats, how many are in a bar, and where it is quiet or loudest. The draft then goes by them: she sways and nods on the beat, a little where it is quiet and farther where it is loud, less in a near shot, and a hand goes up and a shot changes where a bar begins, when one is near. Music alone gives a draft too, with her mouth still. The beats are marked on the timeline, segments catch on them, and they can be clicked while it plays (not in the export). Heard wrong, one press puts them right (another beat first, half a beat over, twice or half as fast, three or four in a bar), and what was drafted follows. Speech, or music that does not keep time, is said not to be clear, and she goes by the voice alone. No model is used.
- **Timeline**: only segments, no keyframes. Drag one to another time or by its ends, split it, delete it; on the right are what it is, how far it goes and how it comes and goes. What was changed by hand is kept when the draft is made again.
- **Captions** are made of the words with the draft: each line when it is heard, or at the time an LRC or SRT gives it; a line of another language at the same time goes under it, smaller. What each says and when is changed on the timeline. One font, size, colour, edge and place is for all of them, and they are dragged on the picture. A long line goes on even rows, and never within a word. Taken out, they do not come back by themselves.
- **Shots** are made with the draft too: the whole, from the waist, from the chest or her face, found by where her face is, changing where a phrase begins. Each can be nearer or farther, aimed by dragging the picture, moved slowly, and cut to or passed into. Captions stay where they are. Every shot has her drawn as large as it needs, up to her own size; where she is enlarged beyond that a good deal, the panel says that it is soft. Taken out, they do not come back by themselves.
- **Export** an MP4 (H.264 and AAC; 24, 30 or 60 frames a second; wide, tall or square). What is exported is computed frame by frame from the same steps as what is looked at.
- **Actions for a game**: under *Actions*, thirty ready ones (idle and talking loops, mouth shapes, faces, looks) open to be seen, and are kept once changed. She is alone on nothing. A loop is whole breaths of hers, what goes over its end goes on at its beginning, and its last frame leads to its first; one that does not loop begins at rest and stays as it ends. *Export frames* writes a folder: 8-bit RGBA PNGs and an `index.json`, as `player/docs/engine-export.md` has them.
- **Let an AI help**: an AI's program the user has (Claude, Codex, Cursor) starts this app with `--mcp` and is given sixteen tools: it reads the film, looks at frames, has it measured (jumps, a stiff stretch, a mouth that does not go with the voice, a hand cut off, a caption gone too soon or over her face, a shot that is soft or without her hand, a sway or nod off the beat, a loop's ends), changes the timeline, puts in media, puts its beats right, drafts, begins an action, exports, and undoes what it did itself. It changes a figure too, on the same draft the user has open: recolours a piece, takes it off or puts it back, renames it, puts it in front or behind, sets how it moves; looks at her as a save would make her, held in several poses; and saves a version on this computer (one of a site's is saved as a figure here). What the user changed since it last looked is not changed over. It cannot delete films or figures, paint, move bones, nor save to a site. The user pastes one setting into that program, sees when one is connected, and can cut it off.

Nothing needs an account, and only a connected site needs the network.

## How it is built

- `src/`: the page (React + TypeScript). It reaches the shell only through `StudioHost` (`src/host.ts`), so the same page can sit on another host later, such as the site. `src/edits.ts` is the panel's logic as plain data (rows, draft, record, preview), with tests beside it.
- `src-tauri/`: the shell (Tauri 2, Rust). `library.rs` keeps the packages and figures on disk; `package_id.rs` names packages; `site.rs` is the one place that talks to a site. Its key is in the system's key store, its address in `site.json`; what is fetched of its figures is emptied each time the app starts. `animations.rs` keeps the films, `readings.rs` reads Japanese, `mcp.rs` is the program an AI's program starts (its tools are in `tools.json`) and `bridge.rs` the window's end of it: a socket only this user can open, no port.
- `src/animate/`: the animation workspace. `document.ts` is a film as plain data and `commands.ts` every change to it, whoever makes it; `figureRun.ts` moves her in steps of 1/60 s; `loop.ts` has an action go round, `readyActions.ts` the ready ones, `exportFrames.ts` writes one and `checking.ts` measures; `align.ts` finds when each sound of the words is heard; `captions.ts` times the captions, breaks them into rows and draws them; `beats.ts` finds the beats of music (in `beats.worker.ts`) and `pulse.ts` is those beats on the film's own time; `camera.ts` is what a shot sees and `shots.ts` the first draft of them; `agent.ts` does what an AI asks of a film and `agentFigure.ts` of a figure, through `src/figureDesk.ts`; `src/figureLog.ts` remembers who changed what of her.

The first build of the shell downloads the Japanese dictionary it carries.

Parts by others, besides the frameworks: Mediabunny (MPL-2.0), pinyin-pro (MIT), the CMU Pronouncing Dictionary (its own BSD-like licence; packed under ISC), jpreprocess with the NAIST Japanese dictionary (BSD-3-Clause). Their notices have to go along when the app is given to others.

### Package names

A package is kept under its id: the format's SHA-256 (`docs/format.md` §1.3), taken over the manifest as it appears in the file. The site takes the same hash after reading the manifest into its own typed form, which writes some numbers differently, so **a package folder exported from the site can get a different id here**; one already edited there names a base this app does not know, and can be looked at and exported here, not edited. A figure opened through a connected site has no such trouble: the site gives the manifest as it hashed it, so both sides name it the same.

## Working on it

```bash
npm ci
npm run tauri dev        # the app
npm run check            # types and the page's tests
(cd src-tauri && cargo test)
```

`npm run dev` on its own opens the page in a browser, reading the package folders under `STUDIO_DEV_PACKAGES`, read only. It is for looking at the page while working on it; saving needs the app.

Installers: the `release` workflow builds them for macOS (Apple silicon, Intel), Windows and Linux. Run it by hand to get them as the run's artifacts; a `v*` tag makes a draft release. They are not signed yet: macOS asks to confirm opening an app from an unidentified developer (right-click → Open), Windows SmartScreen asks once.

To move the player forward, check out a new commit in `player/` and set the same commit on `myriad-figure-edit` and `myriad-figure-export` in `src-tauri/Cargo.toml`.
