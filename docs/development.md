# Development

How the code is organised, and how to build, check and release it. For what the app does, see the [user guide](guide.md).

## Build and check

You need Node.js 24 (the checks use an option that Node.js 26 removed), Rust through rustup (`rust-toolchain.toml` picks the version), and [Tauri's prerequisites](https://tauri.app/start/prerequisites/). On Ubuntu, `.github/workflows/release.yml` lists the packages to install.

```bash
git submodule update --init       # if you cloned without --recurse-submodules
npm ci
npm run tauri dev                 # run the app
npm run check                     # type check and page tests
npm run build                     # the page, needed before the Rust checks below
cd src-tauri
cargo clippy --all-targets --locked -- -D warnings
cargo test --locked
```

The first build of the shell downloads the Japanese dictionary it contains.

`npm run dev` opens the page alone in a browser, with the package folders under `STUDIO_DEV_PACKAGES`, read only. It is meant for working on the interface; saving needs the app. In the page's console, `await askStudio('get_project', {})` calls the AI tools.

`node tools/scene-check/run.mjs [chrome|webkit]` checks that code scenes cannot reach anything outside their sandbox, are stopped when they do not finish, and draw the same picture each time.

Commits follow [Conventional Commits](https://www.conventionalcommits.org). Do not run `cargo fmt` over the whole crate; keep to the style of the file you change.

## Structure

| Path | Contents |
| --- | --- |
| `src/` | The page, in React and TypeScript |
| `src/animate/` | The animation workspace |
| `src/scenes/` | Code scenes: their sandbox, runtime, guide and the included scenes |
| `src/scenes/paint.ts` | The same sandbox for one picture: a figure’s layer drawn by code |
| `src/scenes/lights.ts`, `litBy.ts` | How scenes, pictures and videos light the characters |
| `src/livliv/`, `src/catchlight/` | Characters from other platforms |
| `src-tauri/` | The shell, in Tauri 2 and Rust |
| `player/` | Charamove Player, a submodule pinned to a commit |
| `vendor/` | JIZURA's sources and MediaPipe's face model |
| `tools/` | The licence list and the scene check |

The page works with files, packages and services only through `StudioHost` (`src/host.ts`), so it can run on another host later. Window controls and file dialogs call Tauri directly. Text in all three languages is in `src/copy.ts` and `src/animate/copy.ts`.

### Figures

| File | Purpose |
| --- | --- |
| `src/edits.ts` | Pieces, draft, edit record and preview as plain data |
| `src/differences.ts` | Differences between two versions |
| `src/figureDesk.ts`, `figureSteps.ts`, `boneSteps.ts` | Changes to a figure, shared by the interface and the AI tools |
| `src/figureLog.ts` | Who changed what |
| `src/livliv/convert.ts` and the files beside it | Converting a LivLiv character |
| `src/livliv/exportLivLiv.ts`, `exportModel.ts`, `exportTurns.ts` | Writing a figure as a `.livliv` file |
| `src/livliv/adjust/` | Changing a LivLiv character as it is |
| `src/signIn.ts` | What signing in to Anivata and to LivLiv share |

### Animation

| File | Purpose |
| --- | --- |
| `document.ts`, `commands.ts` | A film as plain data, and every change to it |
| `figureRun.ts`, `sample.ts` | Moving a figure in steps of 1/60 s |
| `align.ts`, `captions.ts` | Timing of sounds and captions |
| `arranged.ts`, `sung.ts` | Captions whose phrases have places of their own; when each letter is sung |
| `beats.ts`, `pulse.ts` | Beat detection, and beats on the film's time |
| `face.worker.ts`, `performance.ts` | Reading a face, and turning it into movement |
| `cast.ts`, `camera.ts`, `lens.ts`, `shots.ts`, `turns.ts` | Characters and shots |
| `cuts.ts` | Cutting from one pose to another |
| `lettering.ts` | Animated captions with JIZURA |
| `aside.ts` | Keeping lettering and captions off the faces |
| `tones.ts` | How dark what is behind the lettering is, to choose its colours |
| `exportFilm.ts`, `exportPictures.ts` | Videos, and pictures of a film |
| `exportFrames.ts`, `exportSheet.ts`, `exportMouths.ts` | Game assets |
| `checking.ts` | The checks an AI can run |
| `agent.ts`, `agentFigure.ts` | The AI tools for films and figures |
| `figurePaint.ts`, `paintCode.ts` | Pictures an AI draws with code: what the code is given, and the code itself, kept in local storage |

### Shell

| File | Purpose |
| --- | --- |
| `library.rs`, `package_id.rs`, `chara_file.rs` | Packages and figures on disk, and the `.chara` file |
| `project_file.rs` | A figure with all its versions, or a film with its figures and media, as one file, `.charaproj` |
| `film_file.rs` | A film's media in such a file, and `.charafilm`, the earlier file without figures, which is only read |
| `animations.rs`, `characters.rs` | Films, media and other platforms' characters |
| `painter.rs` | The only code that connects to an image service |
| `account.rs`, `account/session.rs`, `account/handoff.rs` | Anivata sign-in and renewal, profile, points and one-time imports of figures sent to this Studio session |
| `secrets.rs` | Keys in the system key store |
| `readings.rs` | Japanese readings |
| `scenes.rs` | Serves the code scenes' sandbox |
| `mcp.rs`, `tools.json`, `bridge.rs` | The MCP server an AI program starts (`--mcp`), its tools, and its connection to the window: a socket for the current user only, without a network port |
| `moved.rs` | Moves data from the app's earlier identifier (macOS) |

The Anivata access token stays in shell memory. Only a rotating refresh token approved by the user can be saved in the system key store, under the app identifier, client ID and service address. If saving fails, renewal lasts for the current process. The page receives the public comparison code, profile, session mode and next check time. `account.json` holds profile metadata, permissions, mode and deadlines. Keys for sites and image services are entered in the page, which passes them to the shell. The shell keeps them in the system's key store and never sends them back to the page. The AI tools have no access to them.

Studio asks for `profile avatar:read points:read` as `charamove-studio`. After an explicit sign-in, the shell opens the system browser at `https://anivata.app/connect#app/charamove-studio/<user_code>`. Only the public comparison code goes in the fragment. The web page checks the request and waits for consent. The shell verifies the grant and checks the profile's client and scopes before requesting points. Opening settings or returning to the window with settings open checks the session again. The profile picture is a 64 × 64 PNG held in memory. Studio moves earlier access tokens out of the keychain and preserves their original scope and expiry.

The device request includes `keep_signed_in: true`. A 400 or 422 allows one attempt without this field for older services. Only a grant with both refresh fields supports renewal. The shell restores it on startup and renews it within five minutes of the one-hour access deadline while the window is active. Each renewal starts a new 90-day idle period. Session operations use the same native lock, including sign-out and manual delivery. A 401 clears the local sign-in. Sign-out attempts remote revocation with the refresh credential even after access expires.

Right before the refresh token goes out, once there is a connection, the shell writes an atomic marker to prevent reuse if the process closes or a reply is lost. A 429 or a connection failure before the request body was read allows a later retry. If the result is ambiguous, Studio can use any remaining access until expiry and only uses the old refresh credential for sign-out. When the key store refuses to give the token, it is asked again only when the user says so, as it may ask them each time. It never retries a delivery. Only an explicit request checks for a pending figure and a separate confirmation imports it. The account tests use a loopback server, a temporary directory and an in-memory key store.

## How the page moves

`src/motion.css` has the rules, the times and the easings; `src/motion.tsx` does what CSS cannot do alone.

- A box that comes up for a while is a `Passing` with its class in `motion.css`: it comes and goes by itself. Sheets, menus and messages do already.
- A list whose rows come and go is a `Rows`. One of a few to choose from is `Segments` or `PanelTabs`: the ground goes to the chosen one.
- Write no times of your own: use `--quick`, `--come`, `--go` and `--move`.
- Light and dark fade over all of the page (`fadeInto`): one still picture into the page, and nothing can be pressed for as long as `--come`.
- Otherwise the figure, the film, the timeline and whatever is being dragged are never moved by the page.
- With less motion asked for of the system there is none; look at that too.

## The player

The player is used in two forms, both MIT: its TypeScript source for drawing and preview, and its two Rust crates, in `player/edit` and `player/export`, for saving and export. The Rust crates make the same package from the same edits wherever they run.

To update it, check out the new commit in `player/` and set the same commit for both crates in `src-tauri/Cargo.toml`. They must always match.

## Package ids

A package is stored under the SHA-256 defined in the Charamove format (`player/docs/format.md`, §1.3; that document still uses an earlier name), taken over the manifest as it is in the file.

A `.chara` file is a ZIP with the package's two files at its root: `manifest.json`, deflated, and `atlas.png`, stored. The bytes are those of the folder, so both have the same id. The player's readers take the folder only.

## Which packages open

A package says how its figure is made in `figureGeneration` (`a1` when it says nothing) and which version of the format it is written in, in `anime25dPlayback.version`. The app opens the generation in `src/generation.ts` and the versions the player's export crate lists. A later one is refused with `package-newer` and an earlier one with `package-older`, never opened by guess. Saving and exporting keep `figureGeneration` as it is, and the figures the app makes itself carry it.

## Project files

A `.charaproj` file is a ZIP. `project.json` has `format` (`charamove-project`), `version`, the version of the app that wrote it, and the figures with their versions and unsaved changes. Beside it are `packages/<id>/`, `images/<hash>.png` and, for a film, `animation.json`, `media/<hash>.<ext>` and `characters/<hash>.<ext>`. Everything is taken in by its content: a package or file that is not what its name says makes the whole file refused, and no figure or film is added. Raise `VERSION` in `project_file.rs` when an earlier app could not open the file in full.

## Third-party work

After any change to the dependencies, run `node tools/licences.mjs`. It writes `public/licences.txt`, which the app shows under Settings › About. JIZURA's sources in `vendor/jizura` are unmodified.

## Release

The `release` workflow builds installers for macOS (Apple silicon and Intel), Windows and Linux. Started by hand, it keeps them as artifacts of the run; a `v*` tag creates a draft release with them. Installers are not signed.

### Updates

The app looks for a newer version in the latest release of this repository (`plugins.updater` in `src-tauri/tauri.conf.json`) and takes only what is signed with the key whose public half is there. The signature covers the version number too. The private half is with the maintainer, and in the secret `TAURI_SIGNING_PRIVATE_KEY` of the `release-signing` environment on GitHub; without it, installed copies cannot be updated.

To release a version:

1. Set it in `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `package.json`, and push the tag `v<version>`.
2. Once the draft release has all installers, run the `sign` workflow on `main` with the version and the notes the app shows, and approve it. It signs the installers and uploads the `.sig` files and `latest.json` to the draft. `main` must still be at that version.
3. Publish the draft. From then on the app offers it.

To sign on your own computer instead, download the draft's files into a folder, run `node tools/updates.mjs <folder> [notes.md]`, and upload the `.sig` files and `latest.json`.

The `release-signing` environment (Settings › Environments) must have a required reviewer and allow only the `main` branch. Set that up before the secret: a workflow that names an environment which does not exist makes one without any protection.

A build of your own that is given to others should name its own `endpoints` and `pubkey`, or an empty list of endpoints: then it neither looks nor mentions updates.
