// The studio's host: where figures are kept and saved. The page talks to it only through this
// interface, so the same page can sit on another host with its own.

import type { CharacterRequest, CharacterResult, JobAccess } from './generation/types'
import type { EditRecord, Motion, Redrawn } from './edits'
import type { Part, Size } from './fitting'
import type { Character, CharacterFrom } from './livliv/about'
import { getVersion } from '@tauri-apps/api/app'
import type { Looked } from './updates'
import { Channel, invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { inHeader } from './inHeader.ts'
import { windows } from './system.ts'

/** What went wrong, by its code: the shell throws the bare word. */
export const codeOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

export interface Figure {
  key: string
  name: string
  /** The packages it has been, oldest first, each once. */
  versions: string[]
  /** Which of them is shown; the last when absent. */
  shown?: number
  /** Taken off the list, to be put back. */
  aside?: boolean
}

export type Outcome = { status: 'done' } | { status: 'skipped', reason: string }

export interface Saved {
  figure: Figure
  outcomes: Outcome[]
}

/** A record tried before saving: a package to show that is no version of any figure. */
export interface Tried {
  id: string
  outcomes: Outcome[]
}

export interface KeptImage {
  hash: string
  width: number
  height: number
}

/** A piece taken out of a package to add to a figure (docs/edit-record.md §4.8). */
export interface Taken {
  image: KeptImage
  x: number
  y: number
  role: string
  motion: Motion | null
  /** The bones the package gives it, each from its root to its tip, on that package's canvas. */
  chains: [number, number][][] | null
  mount: string | null
  label: string | null
}

/** Files or folders held over the window, let go on it, or taken away again. */
/** `x`, `y`: where on the page, in its pixels. */
export type Dropped = { kind: 'away' } | { kind: 'over' | 'drop', paths: string[], x: number, y: number }

/** Where a layer's picture was written, its size, and the canvas rectangle it is drawn over. */
export interface LayerTaken {
  path: string
  width: number
  height: number
  x: number
  y: number
  w: number
  h: number
}

export interface LayerPut {
  /** The fingerprint of the picture the package has. */
  of: string
  /** Null when it is not the size needed, or is the picture the package has. */
  image: KeptImage | null
  /** What was split off the layer or taken off it is still in the picture. */
  again: boolean
  size: [number, number]
  needs: [number, number]
}

/** The account signed in to. `name` is empty when it could not be read yet; `ended`: it has to be signed in to again. */
export interface AccountKnown {
  job_access?: JobAccess
  name: string
  avatar_png?: string | null
  points: number | null
  ended: boolean
  mode?: 'legacy' | 'short' | 'memory' | 'saved' | 'uncertain'
  /** Earliest automatic check in Unix seconds. A saved account needs one immediately on startup. */
  renew_at?: number | null
}
/** A handoff preview only. The transfer identifier, sign-in token and staging path stay in the shell. */
export interface AccountSelection { job_id: string, expires_at: number }
export interface AccountInbox { pending: AccountSelection | null, session_hint?: string }
/** The LivLiv account signed in to. `email` and `name` are empty until read; `ended`: it has to be signed in to again. */
export interface LivLivAccountKnown { email: string, name: string, ended: boolean }
/** One of the user's own LivLiv characters on livliv.ai. */
export interface LivLivRemoteCharacter {
  id: string
  name: string
  picture: string | null
  package: string | null
  rev: string
}
/** One of the user's LivLiv Market characters. */
export interface LivLivMarketCharacter {
  id: string
  name: Record<string, string>
  picture: string | null
  rev: string
  state: 'ok' | 'plus_expired' | 'removed' | 'refunded'
}
/** One public curated LivLiv sample character. */
export interface LivLivSampleCharacter {
  id: string
  name: string
  picture: string | null
  package: string
  rev: string
}
/** One page of a LivLiv shelf; `next` is given back for the one after it. */
export interface LivLivPage<T> {
  items: T[]
  next: string | null
}
/** Result of downloading a `.livliv` package from LivLiv into the local shelf. */
export interface LivLivDownloadResult {
  hash: string
  rev?: string
}
/** A Market character referenced by a `.charaproj` whose file was intentionally omitted from the zip. */
export interface ProjectElsewhere {
  hash: string
  name: string
  from: CharacterFrom
}
/** The image service in use, and which of its models draws. `address`: of a `compatible` one, any that answers as OpenAI does. */
export interface ImageChosen { service: 'google' | 'openai' | 'openrouter' | 'compatible', model: string, address?: string }

/** A film kept on this computer (./animate/document.ts), as the list has it; the one changed last first. */
export interface FilmKept {
  id: string
  name: string
  /** When it was last changed, ms since 1970. */
  changed: number
  /** It is an action, for a game. */
  action: boolean
  /** It is lines of dialogue, for a game: an action too. */
  lines: boolean
}

/** A voice to be a line of dialogue, and what is said in it where a text file of the same name is beside it. */
export interface Voice { path: string, text?: string }

/** A file taken in for a film: kept by its content, whatever becomes of the file. */
export interface MediaKept {
  hash: string
  ext: string
  name: string
  kind: 'sound' | 'picture' | 'video'
  bytes: number
}

/** What an AI of the user's asks of the studio (src-tauri/src/bridge.rs); answered by `call`. */
export interface AgentCall {
  call: number
  /** What its program calls itself. */
  client: string
  /** Which of those connected it is. */
  from: number
  tool: string
  args: Record<string, unknown>
}

export type AgentAnswer =
  | { ok: true, data: unknown, image?: { type: string, data: string } }
  /** `how`: what to do about it, for the AI to read. */
  | { ok: false, code: string, how: string, [more: string]: unknown }

export interface AgentsPresent {
  /** The names of the AIs' programs that are connected. */
  clients: string[]
  /** Cut off by the user, until they let them in again. */
  cut: boolean
}

/** What is told of copying or receiving a large file, once it takes a while, and what stops it: it throws 'stopped' then. */
export interface Copying { onShare: (share: number) => void, signal: AbortSignal }

async function copying<T = string>(command: string, args: Record<string, unknown>, { onShare, signal }: Copying): Promise<T> {
  if (signal.aborted) throw new Error('stopped')
  const [job, told] = [crypto.randomUUID(), new Channel<number>()]
  // One that was sent before the answer may be here after it.
  let on = true
  told.onmessage = share => { if (on) onShare(share) }
  const stop = () => { void invoke('stop_film_file', { job }) }
  signal.addEventListener('abort', stop)
  try { return await invoke<T>(command, { ...args, job, told }) } finally { on = false; signal.removeEventListener('abort', stop) }
}

/** A figure as a project file has her. */
export interface ProjectFigure {
  key: string
  name: string
  /** Oldest first. */
  versions: string[]
  shown?: string
  /** What is unsaved on her, and the package it is made on. */
  unsaved?: { base: string, draft: unknown } | null
}

/** What a project file is written of: a figure, or film `film` with its figures. `name`: the file's. */
export interface ProjectWanted { name: string, film?: string, figures: ProjectFigure[] }

export interface ProjectOpened {
  /** Each by its key there, and as she is here. */
  figures: { key: string, figure: Figure, unsaved: { base: string, draft: unknown } | null }[]
  /** The film's text; it is not kept yet. */
  film: string | null
  /** The characters of others' that came with it: they are there once `keepCharacter` says what they are. */
  characters: string[]
  /** Characters omitted from the project zip (e.g. LivLiv Market) that must be fetched from LivLiv. */
  elsewhere?: ProjectElsewhere[]
}

export interface StudioHost {
  figures(): Promise<Figure[]>
  importPackage(path: string): Promise<Figure>
  /** Takes in a package the page made as a figure called `name`; `atlas`: a PNG. */
  importMade(name: string, manifest: Record<string, unknown>, atlas: Uint8Array): Promise<Figure>
  /** The manifest of package `id`, parsed. */
  manifest(id: string): Promise<Record<string, unknown>>
  /** An object URL of package `id`'s atlas; the caller revokes it. */
  atlasUrl(id: string): Promise<string>
  /**
   * The package a figure's edits are made on, for the package `id` it shows; null when it was
   * edited elsewhere and that package is not here (it can be looked at and exported, not edited).
   */
  editBase(id: string): Promise<string | null>
  /** Saves the whole of `record` on figure `key`, as a new version. */
  save(key: string, record: EditRecord): Promise<Saved>
  /** What saving `record` would make; shown, not kept. */
  tryEdits(key: string, record: EditRecord): Promise<Tried>
  /** The same for an AI to look at: the trial the page shows is left alone. */
  lookEdits(key: string, record: EditRecord): Promise<Tried>
  /** Shows version `id` again; every version stays in the list. */
  useVersion(key: string, id: string): Promise<Figure>
  /** When each version of figure `key` was kept, ms since 1970. */
  versionTimes(key: string): Promise<(number | null)[]>
  /** Calls figure `key`, one on this computer, `name`. */
  rename(key: string, name: string): Promise<void>
  /** Takes figure `key`, one on this computer, off the list or puts it back; nothing of it is removed. */
  setAside(key: string, aside: boolean): Promise<void>
  /**
   * Removes a figure for good, with the packages and pictures nothing else here names; `kept`: those the page still has
   * a use for, `own`: the pictures only its drafts name. Gives its packages that are gone, and whether every file is.
   */
  removeFigure(key: string, kept: string[], own: string[]): Promise<{ packages: string[], whole: boolean }>
  /** The studio's own version. */
  version(): Promise<string>
  /** Whether there is a newer studio. */
  updateLook(): Promise<Looked>
  /** Downloads the one found, telling how much of it is here (0–1); gives which version it is. */
  updateTake(onShare: (share: number) => void): Promise<string>
  /** Puts it in this one's place. On Windows the window ends with that, and it is opened. */
  updatePlace(): Promise<void>
  /** Opens what was put there: the window ends. */
  updateOpen(): Promise<void>
  exportPackage(id: string, dir: string, name: string, folder: boolean): Promise<string>
  beginBundleFrames(dir?: string): Promise<string>
  writeBundleFrameFile(session: string, path: string, bytes: Uint8Array): Promise<void>
  cleanupBundleFrames(session: string): Promise<void>
  /** Puts what was written in `session`, sequence frames and their index, into a new folder `name` in `dir`; gives where. */
  exportFrames(session: string, dir: string, name: string): Promise<string>
  exportEngineBundle(id: string, dir: string, name: string, zip: boolean, framesSession?: string): Promise<string>
  /** Writes a PNG named after the figure in `dir`; gives where. */
  exportPicture(dir: string, name: string, png: Uint8Array): Promise<string>
  /**
   * Writes a `.livliv` v4 package named after the figure in `dir`; gives where. `of`: the character it was made of, by its
   * hash, or null. Refused (`livliv-market-locked`) of one that was ever had on LivLiv's Market.
   */
  exportLivLiv(dir: string, name: string, zip: Uint8Array, of: string | null): Promise<string>
  /** Makes the package a layer is drawn over on: `record` applied, kept until the next is made. */
  layGround(key: string, record: EditRecord): Promise<string>
  /** Makes the package a figure is changed on while something is split off her: `record`, those steps alone, applied; kept until the next is made. */
  layCut(key: string, record: EditRecord): Promise<string>
  /** Writes layer `layer` of package `id` into `dir` as a PNG, whole; `drawn` instead, when that is one made from it. */
  takeLayer(id: string, layer: string, drawn: Redrawn | null, dir: string, name: string): Promise<LayerTaken>
  /** Takes in the PNG at `path` as the new picture of that layer of package `id`, which was made from `base`. */
  putLayer(base: string, id: string, layer: string, path: string): Promise<LayerPut>
  /** The same with a picture the page made (a PNG): a file's fitted to that layer. */
  putLayerPicture(base: string, id: string, layer: string, png: Uint8Array): Promise<LayerPut>
  /** The pictures `layers` have in package `look`, taken in as `putLayer` does: how they look there. Null for one not in it. */
  layersAsMade(base: string, id: string, look: string, layers: readonly string[]): Promise<(LayerPut | null)[]>
  /** The image service in use, asking it nothing; null when none is. */
  imageService(): Promise<ImageChosen | null>
  /** Takes one into use, once it has taken `key`; that is kept in the system's key store. A `compatible` one may need none. */
  imageServiceConnect(chosen: ImageChosen, key: string): Promise<ImageChosen>
  imageServiceModel(model: string): Promise<ImageChosen>
  imageServiceDisconnect(): Promise<void>
  /** The Anivata account signed in to, as last read, asking it nothing; null when no one is. */
  account(): Promise<AccountKnown | null>
  /** Begins signing in: the code the user types into the account's page, and the seconds until `accountAsk`. */
  accountJobs(request: CharacterRequest, workspace?: string): Promise<CharacterResult>
  accountImportJob(id: string, workspace?: string): Promise<Figure>
  accountBegin(access?: JobAccess): Promise<{ code: string, wait: number }>
  /** Whether they have allowed it; if not, to be asked again after `wait` seconds. */
  accountAsk(): Promise<{ state: 'waiting', wait: number } | { state: 'in', known: AccountKnown }>
  accountStop(): Promise<void>
  accountLook(): Promise<AccountKnown | null>
  /** Signs out; false when the service could not be told, and the sign-in holds there until it ends. */
  accountLeave(): Promise<boolean>
  /** Opens the page a code is typed into, or the account's own, in the browser. */
  accountPage(page: 'connect' | 'account'): Promise<void>
  accountHandoff(): Promise<AccountInbox>
  accountReceive(selection: AccountSelection, how: Copying): Promise<Figure>
  /** The LivLiv account signed in to, as last read, asking livliv.ai nothing; null when no one is. */
  livlivAccount(): Promise<LivLivAccountKnown | null>
  /** Begins signing in to LivLiv: the code shown to the user, and the seconds until `livlivAccountAsk`. */
  livlivAccountBegin(): Promise<{ code: string, wait: number }>
  /** Whether they have allowed it; if not, to be asked again after `wait` seconds. */
  livlivAccountAsk(): Promise<{ state: 'waiting', wait: number } | { state: 'in', known: LivLivAccountKnown }>
  livlivAccountStop(): Promise<void>
  livlivAccountLook(): Promise<LivLivAccountKnown | null>
  /** Signs out of LivLiv; false when livliv.ai could not be told. Local characters stay untouched. */
  livlivAccountLeave(): Promise<boolean>
  /** Opens the validated LivLiv confirmation URL in the system browser. */
  livlivAccountOpen(): Promise<void>
  /** Lists one page of the signed-in user's own LivLiv characters, newest first. */
  livlivCharacters(before?: string | null, limit?: number): Promise<LivLivPage<LivLivRemoteCharacter>>
  /** Fetches a character avatar via Rust (Bearer for `/models/...`, unauthenticated for public paths); caller revokes URL. */
  livlivPicture(path: string): Promise<string>
  /** Downloads a `.livliv` package from `<package>` into the local character shelf; gives its SHA-256 and `X-LivLiv-Rev`. */
  livlivDownload(pkg: string): Promise<LivLivDownloadResult>
  /** Lists one page of the signed-in user's LivLiv Market characters. */
  livlivMarket(before?: string | null, limit?: number): Promise<LivLivPage<LivLivMarketCharacter>>
  /** Downloads an owned Market character's `.livliv` package (optionally at `rev`) into the local shelf. */
  livlivMarketDownload(listing: string, rev?: string | null): Promise<LivLivDownloadResult>
  /** Lists public curated LivLiv sample characters (no login required). */
  livlivSamples(): Promise<LivLivSampleCharacter[]>
  /** Downloads a public curated sample `.livliv` package into the local shelf. */
  livlivSampleDownload(pkg: string): Promise<LivLivDownloadResult>
  /** Opens a LivLiv Market listing page in the user's browser. */
  livlivOpenMarket(slug: string): Promise<void>
  /** Has it draw that layer anew by `words`, from `drawn` when that was made from it, and takes that in as `putLayer` does. `figure`: a PNG of all of her on the canvas. */
  repaintLayer(base: string, id: string, layer: string, drawn: Redrawn | null, words: string, figure: Uint8Array): Promise<LayerPut>
  /** Takes in a picture for a new piece; `left`, `top`: where its drawn part sat in the file. */
  importImage(path: string): Promise<{ image: KeptImage, left: number, top: number }>
  /** The picture at `path`, not kept: a PNG of its drawn part, where in the picture that is (its pixels), and the picture's size. */
  readPicture(path: string): Promise<{ png: Uint8Array<ArrayBuffer>, part: Part, size: Size }>
  /** An object URL of a kept image; the caller revokes it. */
  imageUrl(hash: string): Promise<string>
  takePiece(id: string, target: string): Promise<Taken>
  /** Keeps a picture the page made (a PNG: a mask the brush painted), cut to what is drawn; `left`, `top` as importImage's. */
  keepPicture(png: Uint8Array): Promise<{ image: KeptImage, left: number, top: number }>
  /** A kept image's straight (not premultiplied) 8-bit RGBA, rows top to bottom. */
  imagePixels(hash: string): Promise<{ width: number, height: number, pixels: Uint8ClampedArray }>
  /** The characters of others' (./characters.ts) kept on this computer. */
  characters(): Promise<Character[]>
  /** Copies the character's file at `path` in, by its content; gives its SHA-256. It is one of `characters` once `keepCharacter` says what it is. */
  importCharacter(path: string): Promise<string>
  /** Stores raw `.livliv` bytes generated/saved by the page into the local character shelf; gives its SHA-256. `of`, and refused, as for `exportLivLiv`. */
  importCharacterBytes(bytes: Uint8Array, of: string): Promise<string>
  characterBytes(hash: string): Promise<ArrayBuffer>
  keepCharacter(character: Character): Promise<void>
  /** Refused while a film kept here has it, or had. */
  removeCharacter(hash: string): Promise<void>
  /** The characters that were ever had on LivLiv's Market, by their hashes: those that are not here any more too. */
  hadOnMarket(): Promise<string[]>
  /** The scenes kept apart from the films (./scenes/kept.ts), the one kept last first. */
  keptScenes(): Promise<{ id: string, scene: unknown }[]>
  /** Keeps one; gives its id, the same for the same. */
  keepScene(scene: Record<string, unknown>): Promise<string>
  /** Takes one off the list; its file is put aside. */
  removeScene(id: string): Promise<void>
  /** The text of the file at `path`, one a scene comes in. */
  sceneText(path: string): Promise<string>
  films(): Promise<FilmKept[]>
  /** Film `id` as it was last written; what it was before is kept beside it. */
  readFilm(id: string): Promise<unknown>
  /** Writes a film whole; `film.id` says which. Refused when one of a newer format is there. */
  writeFilm(film: { id: string }): Promise<void>
  /** Writes a figure, or a film as it was last written with its figures, sounds, pictures and videos, as one project file in `dir`; gives where. */
  saveProject(wanted: ProjectWanted, dir: string, how: Copying): Promise<string>
  /** Whether the project in the file at `path` is a film's; a figure's own otherwise. */
  projectHasFilm(path: string): Promise<boolean>
  /** Takes in what is in the project in the file at `path` (./project.ts has what is left to do). */
  openProject(path: string, how: Copying): Promise<ProjectOpened>
  /** Takes in what is in the film in the file at `path`, one without its figures, as studios wrote before there were projects; gives the film, as text. */
  takeFilm(path: string, how: Copying): Promise<string>
  importMedia(path: string): Promise<MediaKept>
  /** The sounds among `paths`, and in the folders among them. */
  voices(paths: string[]): Promise<Voice[]>
  /** The words in the text file at `path`, whatever letters it is in. */
  wordsIn(path: string): Promise<string>
  mediaBytes(hash: string, ext: string): Promise<ArrayBuffer>
  /** `length` bytes of it from byte `at` on, fewer where it ends. */
  mediaPart(hash: string, ext: string, at: number, length: number): Promise<ArrayBuffer>
  /** What the video at `path` is called and how large it is; it is read where it is, by `videoPart`, and not taken in. */
  lookAtVideo(path: string): Promise<{ name: string, bytes: number }>
  videoPart(path: string, at: number, length: number): Promise<ArrayBuffer>
  /** How each of `lines`, Japanese, is said: in kana. */
  readings(lines: string[]): Promise<string[]>
  /** Begins a file of its own in `dir`, written in pieces and there under its name only once it is finished. */
  beginFile(dir: string, name: string, ext: string): Promise<string>
  writeFile(session: string, at: number, bytes: Uint8Array): Promise<void>
  /** Finishes the file and gives where it is; not `keep`: it is taken away again. */
  endFile(session: string, keep: boolean): Promise<string | null>
  /** The user's own folder of films, where one goes when nobody chose. */
  filmsFolder(): Promise<string>
  /** Tells what AIs ask and who is there; from when it resolves, they are answered. */
  agents(told: { onCall: (call: AgentCall) => void, onPresent: (present: AgentsPresent) => void }): Promise<AgentsPresent>
  answerAgent(call: number, answer: AgentAnswer): Promise<void>
  /** Cuts AIs off, or lets them in again. */
  cutAgents(cut: boolean): Promise<AgentsPresent>
  /** The path of the program an AI is to start. */
  agentProgram(): Promise<string>
  /** Tells `told` of files dragged over the window until the function it gives is called. */
  onDropped(told: (dropped: Dropped) => void): () => void
}

export function shownIndex(figure: Figure): number {
  const { shown, versions } = figure
  return shown !== undefined && shown < versions.length ? shown : versions.length - 1
}

export function current(figure: Figure): string {
  return figure.versions[shownIndex(figure)]
}

/** The desktop shell's host (src-tauri). */
export const desktopHost: StudioHost = {
  figures: () => invoke('figures'),
  importPackage: path => invoke('import_package', { path }),
  importMade: (name, manifest, atlas) => {
    const said = new TextEncoder().encode(JSON.stringify(manifest))
    const bytes = new Uint8Array(4 + said.length + atlas.length)
    new DataView(bytes.buffer).setUint32(0, said.length, true)
    bytes.set(said, 4)
    bytes.set(atlas, 4 + said.length)
    return invoke('import_made', bytes, { headers: { 'x-name': inHeader(name) } })
  },
  manifest: async id => JSON.parse(await invoke<string>('package_manifest', { id })),
  atlasUrl: async id => {
    const bytes = await invoke<ArrayBuffer>('package_atlas', { id })
    return URL.createObjectURL(new Blob([bytes], { type: 'image/png' }))
  },
  editBase: id => invoke('edit_base', { id }),
  save: (key, record) => invoke('save_edits', { key, record }),
  tryEdits: (key, record) => invoke('try_edits', { key, record }),
  lookEdits: (key, record) => invoke('look_edits', { key, record }),
  useVersion: (key, id) => invoke('use_version', { key, id }),
  versionTimes: key => invoke('version_times', { key }),
  rename: (key, name) => invoke('rename_figure', { key, name }),
  setAside: (key, aside) => invoke('set_aside', { key, aside }),
  removeFigure: (key, kept, own) => invoke('remove_figure', { key, kept, own }),
  version: () => getVersion(),
  updateLook: () => invoke('update_look'),
  updateTake: onShare => {
    const share = new Channel<number>()
    share.onmessage = onShare
    return invoke('update_take', { share })
  },
  updatePlace: () => invoke('update_place'),
  updateOpen: () => invoke('update_open'),
  exportPackage: (id, dir, name, folder) => invoke('export_package', { id, dir, name, folder }),
  beginBundleFrames: dir => invoke('begin_bundle_frames', { dir }),
  writeBundleFrameFile: (session, path, bytes) => invoke('write_bundle_frame_file', bytes, {
    headers: { 'x-frame-session': session, 'x-frame-path': inHeader(path) },
  }),
  cleanupBundleFrames: session => invoke('cleanup_bundle_frames', { session }),
  exportFrames: (session, dir, name) => invoke('export_frames', { session, dir, name }),
  exportEngineBundle: (id, dir, name, zip, framesSession) => invoke('export_engine_bundle', { id, dir, name, zip, framesSession }),
  exportPicture: (dir, name, png) => invoke('export_picture', png, {
    headers: { 'x-picture': inHeader([dir, name]) },
  }),
  exportLivLiv: (dir, name, zip, of) => invoke('export_livliv', zip, {
    headers: { 'x-livliv': inHeader([dir, name, of]) },
  }),
  layGround: (key, record) => invoke('lay_ground', { key, record }),
  layCut: (key, record) => invoke('lay_cut', { key, record }),
  takeLayer: (id, layer, drawn, dir, name) => invoke('take_layer', { id, layer, drawn, dir, name }),
  putLayer: (base, id, layer, path) => invoke('put_layer', { base, id, layer, path }),
  putLayerPicture: (base, id, layer, png) => invoke('put_layer_picture', png, {
    headers: { 'x-layer': inHeader({ base, id, layer }) },
  }),
  layersAsMade: (base, id, look, layers) => invoke('layers_as_made', { base, id, look, layers }),
  imageService: () => invoke('image_service'),
  imageServiceConnect: (chosen, key) => invoke('image_service_connect', { chosen, key }),
  imageServiceModel: model => invoke('image_service_model', { model }),
  imageServiceDisconnect: () => invoke('image_service_disconnect'),
  account: () => invoke('account'),
  accountBegin: access => invoke('account_begin', {access:access ?? null}),
  accountJobs: (request, workspace) => invoke('account_jobs',{request,workspace}),
  accountImportJob: (id,workspace) => invoke('account_import_job',{id,workspace}),
  accountAsk: () => invoke('account_ask'),
  accountStop: () => invoke('account_stop'),
  accountLook: () => invoke('account_look'),
  accountLeave: () => invoke('account_leave'),
  accountPage: page => invoke('account_page', { page }),
  accountHandoff: () => invoke('account_handoff'),
  accountReceive: (selection, how) => copying<Figure>('account_receive', { selection }, how),
  livlivAccount: () => invoke('livliv_account'),
  livlivAccountBegin: () => invoke('livliv_account_begin'),
  livlivAccountAsk: () => invoke('livliv_account_ask'),
  livlivAccountStop: () => invoke('livliv_account_stop'),
  livlivAccountLook: () => invoke('livliv_account_look'),
  livlivAccountLeave: () => invoke('livliv_account_leave'),
  livlivAccountOpen: () => invoke('livliv_account_open'),
  livlivCharacters: (before, limit) => invoke('livliv_characters', { before: before ?? null, limit: limit ?? null }),
  livlivPicture: async path => {
    const bytes = await invoke<ArrayBuffer>('livliv_picture', { path })
    return URL.createObjectURL(new Blob([bytes]))
  },
  livlivDownload: pkg => invoke('livliv_download', { package: pkg }),
  livlivMarket: (before, limit) => invoke('livliv_market', { before: before ?? null, limit: limit ?? null }),
  livlivMarketDownload: (listing, rev) => invoke('livliv_market_download', { listing, rev: rev ?? null }),
  livlivSamples: () => invoke('livliv_samples'),
  livlivSampleDownload: pkg => invoke('livliv_sample_download', { package: pkg }),
  livlivOpenMarket: slug => invoke('livliv_open_market', { slug }),
  repaintLayer: (base, id, layer, drawn, words, figure) => invoke('repaint_layer', figure, {
    headers: { 'x-layer': inHeader({ base, id, layer, drawn, words }) },
  }),
  importImage: path => invoke('import_image', { path }),
  readPicture: async path => {
    const bytes = await invoke<ArrayBuffer>('read_picture', { path })
    const told = new DataView(bytes)
    const [left, top, width, height, wide, high] = [0, 4, 8, 12, 16, 20].map(at => told.getUint32(at, true))
    return { png: new Uint8Array(bytes, 24), part: { left, top, width, height }, size: { width: wide, height: high } }
  },
  imageUrl: async hash => {
    const bytes = await invoke<ArrayBuffer>('image_bytes', { hash })
    return URL.createObjectURL(new Blob([bytes], { type: 'image/png' }))
  },
  takePiece: (id, target) => invoke('take_piece', { id, target }),
  keepPicture: png => invoke('keep_picture', { bytes: Array.from(png) }),
  imagePixels: async hash => {
    const bytes = await invoke<ArrayBuffer>('image_rgba', { hash })
    const size = new DataView(bytes, 0, 8)
    return { width: size.getUint32(0, true), height: size.getUint32(4, true), pixels: new Uint8ClampedArray(bytes, 8) }
  },
  characters: () => invoke('characters'),
  importCharacter: path => invoke('import_character', { path }),
  importCharacterBytes: (bytes, of) => invoke('import_character_bytes', bytes, { headers: { 'x-of': of } }),
  characterBytes: hash => invoke('character_bytes', { hash }),
  keepCharacter: character => invoke('keep_character', { character }),
  removeCharacter: hash => invoke('remove_character', { hash }),
  hadOnMarket: () => invoke('had_on_market'),
  keptScenes: () => invoke('kept_scenes'),
  keepScene: scene => invoke('keep_scene', { scene }),
  removeScene: id => invoke('remove_scene', { id }),
  sceneText: path => invoke('scene_text', { path }),
  films: () => invoke('films'),
  readFilm: async id => JSON.parse(await invoke<string>('read_film', { id })),
  saveProject: (wanted, dir, how) => copying('save_project', { wanted, dir }, how),
  projectHasFilm: path => invoke('project_has_film', { path }),
  openProject: (path, how) => copying('open_project_file', { path }, how),
  takeFilm: (path, how) => copying('take_film', { path }, how),
  writeFilm: film => invoke('write_film', { id: film.id, film: JSON.stringify(film) }),
  importMedia: path => invoke('import_media', { path }),
  wordsIn: async path => {
    const bytes = new Uint8Array(await invoke<ArrayBuffer>('words_in', { path }))
    return (await import('./animate/readText')).decoded(bytes)
  },
  voices: async paths => Promise.all((await invoke<(Voice & { letters?: number[] })[]>('voices', { paths })).map(async ({ letters, ...voice }) => {
    // One not in Unicode is read here, as those are that are chosen.
    const text = letters && (await import('./animate/readText')).decoded(new Uint8Array(letters)).trim()
    return text ? { ...voice, text } : voice
  })),
  mediaBytes: (hash, ext) => invoke('media_bytes', { hash, ext }),
  mediaPart: (hash, ext, at, length) => invoke('media_part', { hash, ext, at, length }),
  lookAtVideo: path => invoke('look_at_video', { path }),
  videoPart: (path, at, length) => invoke('video_part', { path, at, length }),
  readings: lines => invoke('readings', { lines }),
  beginFile: (dir, name, ext) => invoke('begin_file', { dir, name, ext }),
  writeFile: (session, at, bytes) => invoke('write_file', bytes, { headers: { 'x-file': session, 'x-at': String(at) } }),
  endFile: (session, keep) => invoke('end_file', { session, keep }),
  filmsFolder: () => invoke('films_folder'),
  agents: async ({ onCall, onPresent }) => {
    await Promise.all([listen<AgentCall>('ai-call', ({ payload }) => onCall(payload)), listen<AgentsPresent>('ai-present', ({ payload }) => onPresent(payload))])
    return invoke('ai_ready')
  },
  answerAgent: (call, answer) => invoke('ai_answer', { call, answer }),
  cutAgents: cut => invoke('ai_cut', { cut }),
  agentProgram: () => invoke('ai_program'),
  onDropped: told => {
    // What is carried is said once, as it comes in.
    let paths: string[] = []
    const listening = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === 'leave') return told({ kind: 'away' })
      if (payload.type !== 'over') ({ paths } = payload)
      // On Windows it is told in the screen's pixels; elsewhere in the page's, whatever it is called.
      const by = windows ? window.devicePixelRatio : 1
      told({ kind: payload.type === 'drop' ? 'drop' : 'over', paths, x: payload.position.x / by, y: payload.position.y / by })
    })
    return () => { listening.then(stop => stop(), () => {}) }
  },
}
