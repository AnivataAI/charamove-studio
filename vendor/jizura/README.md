# JIZURA

The engine of [JIZURA](https://github.com/852wa/JIZURA) (MIT, `LICENSE`), which makes moving typography out of lyrics: version 0.14.1, commit 71d916f.

`src/` is its own `src/`, unchanged, without what is not used here: `10_audio.js` (beats; the studio has its own), `11_export.js` (video) and `12_ui.js` (its page). `engine.js` is ours: it loads them in their order and hands on what they fill.

What the studio asks of it, and what it changes while it runs (its fonts, how lyrics are read, where they go), is in `src/animate/lettering.ts`. Nothing is fetched: of the fonts it names, the computer's own are taken.

To take a later version, copy `src/*.js` again but for those three, `LICENSE` and the version, and run `node tools/licences.mjs`.
