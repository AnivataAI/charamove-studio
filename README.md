<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/charamove-studio-flat-on-dark.svg">
    <img src="docs/images/charamove-studio-flat.svg" alt="Charamove Studio" width="480">
  </picture>
</p>

<p align="center">
  A desktop app for editing 2.5D characters and making videos and game assets with them.
</p>

<p align="center">
  English · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <img src="docs/images/demo.webp" alt="A video made with the app: a character talks, turns her head and laughs" width="640">
</p>

Charamove Studio works with **figures**: flat drawings split into layers, which can turn their head, blink and speak, and whose hair and clothes swing as they move. You can change what a figure wears, correct how it moves, and put it in a video or a game. The work is done on your own computer and needs no account. It uses the network only to check for a newer version and for services you choose to connect.

> **Pre-release (0.1.1).** You need an existing figure to use the app, and none is included yet; see [Get a figure](#get-a-figure). Project files and behaviour may still change.

## What you can do

**Edit a figure**

- Recolour, remove and reorder clothes and ornaments, and set how each one swings.
- Split a brooch or a hair clip off the layer it was drawn on, or add a new piece from a picture or another figure.
- Adjust the skeleton, the swing of the hair, raised arms, and how the head turns.
- Each save makes a new version. Compare any two, and go back at any time.

![The figure workspace: a necklace is selected, with its colour, motion and order on the right](docs/images/figure-en.webp)

**Make a video**

- Add a voice and its text. The app drafts the lip sync, head and body movement, expressions, camera and captions, and you adjust them on a timeline. Text-based lip sync supports Japanese, Chinese, English and Korean.
- Add music, and the movement follows the beat.
- Put up to six characters in one scene, over a picture, a video or an animated background written in code.
- Capture a facial performance from a video. The video stays on your computer.
- Export MP4 from 720p to 4K.

![The animation workspace: a video with lip sync, movement, camera and captions on a timeline](docs/images/animation-en.webp)

**Prepare game assets**

- Export thirty preset actions, or your own, as PNG sequences, or as sprite sheets with a resource file for Godot.
- Turn a folder of voice files into dialogue, with mouth cues in the JSON format of [Rhubarb Lip Sync](https://github.com/DanielSWolf/rhubarb-lip-sync).
- Export the figure itself as a `.chara` file. Exported as a folder, it can be drawn live in Godot 4 with the extension from Charamove Player, the library that draws figures. Other engines can use the PNG sequences and sprite sheets.

**Work with an AI**

- AI programs that support [MCP](https://modelcontextprotocol.io), such as Claude, Codex and Cursor, can read and edit the open figure or video and check the result. To connect one, choose **AI access** in the animation workspace and paste the instructions to your AI. The top bar shows which program is connected.
- You see every step, and changes to drafts and videos can be undone. Deleting a figure and paid redrawing need your confirmation.

The [user guide](docs/guide.md) covers each feature in detail.

## Get a figure

The app edits figures that already exist. It does not turn a drawing into a figure, and no sample is included yet. It opens:

| Source | Edit | Use in a video |
| --- | --- | --- |
| A Charamove figure: a `.chara` file, or a folder with `manifest.json` and `atlas.png` | Yes | Yes |
| A project file of this app (`.charaproj`) | Yes | Yes |
| A [LivLiv](https://github.com/livliv-dev) character (`.livliv`) | Movement, outfit and layers; the rest after conversion | Yes |
| A [Catchlight](https://github.com/hyperlogue/catchlight) character (`.clm`) | No | Yes |

Characters belong to their authors. Check the terms of a character before you publish anything made with it.

## Install

Download the installer for your system from the [latest release](https://github.com/AnivataAI/charamove-studio/releases/latest).

| System | Installer | Status |
| --- | --- | --- |
| macOS, Apple silicon | `.dmg` | Developed and tested here |
| Windows (x64) | `.exe` or `.msi` | Less tested |
| Linux (x64) | `.AppImage`, `.deb` or `.rpm` | Not tested |
| macOS, Intel | None yet | Not tested |

The installers are not signed by a registered developer, so macOS and Windows block them the first time:

- macOS: try to open it once, then choose **Open Anyway** in System Settings › Privacy & Security.
- Windows: choose **More info**, then **Run anyway**.

### Build it yourself

You need:

- [Node.js](https://nodejs.org) 24
- [Rust](https://rustup.rs) through rustup, which picks the version this project uses
- [Tauri's prerequisites](https://tauri.app/start/prerequisites/) for your system

```bash
git clone --recurse-submodules <URL of this repository>
cd charamove-studio
npm ci
npm run tauri build
```

The app and its installer are written to `src-tauri/target/release/bundle/`. The first build compiles all dependencies, which needs several gigabytes of disk space, and downloads a Japanese dictionary. Your own builds are not signed either.

## Make your first video

1. Under **Figure**, choose **Open** and select a `.chara` file. For a figure folder, choose **Open figure folder…** or drop it on the window.
2. Switch to **Animation**. Under **Films**, choose **New**.
3. Choose the figure in the middle of the window, then add a voice under **Source** on the right. A draft is made at once.
4. Enter what is said under **Lines or lyrics**, one sentence per line. The mouth and captions follow the text. For different movement, choose **Regenerate**.
5. Play it, adjust any segment on the timeline, and choose **Export**.

## Privacy

Editing, lip sync, beat detection, face reading and export all run on your computer. The app connects to the network only to ask GitHub whether there is a newer version, and for services you set up:

- **An image service** (Google, OpenAI, OpenRouter or any OpenAI-compatible service at an address you enter), to redraw a layer from a description. The description, the layer and a picture of the figure are sent to that service. You use your own API key and pay the service directly.
- **Your Anivata account**, if you sign in to it in the settings. The app reads your account ID, name, picture and available points, and downloads a figure you sent to it from the website when you accept it. You sign in in your browser; the app never sees your password.

Keys are kept in the system's key store. An AI program you connect receives what it reads from the app, under that program's own terms.

## Develop

```bash
npm run tauri dev                 # run the app
npm run check                     # type check and page tests
(cd src-tauri && cargo test)      # Rust tests
```

The interface is React and TypeScript, and the desktop side is Tauri 2 and Rust. Drawing and saving use Charamove Player (the `player` submodule), so an edited figure looks the same here and in any other app built on it. See [docs/development.md](docs/development.md) for the code structure and the release steps.

Bug reports and ideas are welcome as issues. For a bug, include your system version, the steps, and a screenshot if possible. Pull requests are welcome too, under the licence below.

## Licence

[AGPL-3.0](LICENSE). You may use, change and share the app; if you share a changed version, or let others use one over a network, you must offer them its source under the same licence. What you make with the app is yours.

The Charamove and Anivata names, logos and mascots, and the characters pictured in these documents, are not covered by the licence.

The app includes work by others under their own licences, among them [JIZURA](https://github.com/852wa/JIZURA) (MIT), MediaPipe (Apache-2.0), Mediabunny (MPL-2.0) and jpreprocess (BSD-3-Clause). The full list is in [public/licences.txt](public/licences.txt) and in the app under **Settings › About**. The LivLiv and Catchlight names and marks belong to their owners and are used only to show where a character comes from; those of Google, OpenAI and OpenRouter, only to show which image service or model is chosen.
