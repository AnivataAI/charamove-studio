// A host for the page alone in a browser (`npm run dev`, no desktop shell), to look at the page
// while working on it: the packages under STUDIO_DEV_PACKAGES (folders of manifest.json and
// atlas.png) and the pictures under its images/, read only. Saving needs the edit program, which
// only the desktop shell runs.

import type { Character } from './livliv/about'
import type { AccountKnown, AgentAnswer, AgentsPresent, Copying, Figure, ImageChosen, MediaKept, ProjectFigure, SiteShown, StudioHost, Voice } from './host'

/** Whether the page was told to connect: to a stand-in that has the first package on it. */
let connected = false
/** The image service it was told of: any key does, and what it draws is a stand-in. */
let painter: ImageChosen | null = null
let account: AccountKnown | null = null
async function standIn(): Promise<SiteShown> {
  const [name] = await names()
  const made = ['2026-12-20T03:04:00Z']
  return { url: 'https://site.example', accepted: ['remove', 'recolor'], figures: name ? [{ key: `site:${name}`, name: '', versions: [name], site: { kind: 'bust', worn: true, made } }] : [] }
}

const ROOT = '/@studio-dev-packages'

/** Pictures the page made here, by hash, for as long as the page is open (nothing is written). */
const made = new Map<string, Blob>()

/** Figures the page made of LivLiv characters, for as long as it is open. */
const converted = new Map<string, { manifest: Record<string, unknown>, atlas: string }>()

/** What figures were renamed or taken off the list, for as long as the page is open. */
const told = new Map<string, Partial<Figure>>()

/** Films and what was taken in for them, for as long as the page is open. */
const films = new Map<string, { film: { id: string, name: string, figure?: { package: string } | null, others?: { figure: { package: string } }[], action?: { lines?: unknown } }, changed: number }>()
const media = new Map<string, ArrayBuffer>()
const characters = new Map<string, Character>()
let scenes: { id: string, scene: unknown }[] = []
/** As a large file is copied, for `slowFiles` seconds, set by hand to see it. */
async function slowly({ onShare, signal }: Copying): Promise<void> {
  const seconds = (globalThis as { slowFiles?: number }).slowFiles ?? 0
  for (let at = 0; at < seconds * 10; at += 1) {
    if (signal.aborted) throw new Error('stopped')
    onShare(at / seconds / 10)
    await new Promise(resolve => setTimeout(resolve, 100))
  }
}
const looked = new Map<string, ArrayBuffer>()
const asked = new Map<number, (answer: AgentAnswer) => void>()
const gone = new Set<string>()
let agents: AgentsPresent = { clients: [], cut: false }
let frames = new Map<string, Blob>()
let file: { name: string, pieces: [number, Uint8Array][] } = { name: '', pieces: [] }

async function picture(hash: string): Promise<Blob> {
  return made.get(hash) ?? (await fetch(`${ROOT}/images/${hash}.png`)).blob()
}

async function names(): Promise<string[]> {
  return (await (await fetch(`${ROOT}/index.json`)).json() as string[]).filter(name => !gone.has(name))
}

export const devHost: StudioHost = {
  figures: async () => [...await names(), ...converted.keys()].filter(name => !gone.has(name)).map((name): Figure => ({ key: name, name, versions: [name], ...told.get(name) })),
  importPackage: async () => { throw new Error('opening a package needs the desktop app') },
  importMade: async (name, manifest, atlas) => {
    const key = [...new Uint8Array(await crypto.subtle.digest('SHA-256', atlas.slice()))].map(byte => byte.toString(16).padStart(2, '0')).join('')
    converted.set(key, { manifest, atlas: URL.createObjectURL(new Blob([atlas.slice()], { type: 'image/png' })) })
    told.set(key, { name, ...told.get(key) })
    return { key, name, versions: [key] }
  },
  manifest: async id => structuredClone(converted.get(id)?.manifest) ?? (await fetch(`${ROOT}/${id}/manifest.json`)).json(),
  atlasUrl: async id => {
    const there = converted.get(id)
    return there ? URL.createObjectURL(await (await fetch(there.atlas)).blob()) : `${ROOT}/${id}/atlas.png`
  },
  editBase: async id => {
    if (converted.has(id)) return id
    const manifest = await (await fetch(`${ROOT}/${id}/manifest.json`)).json()
    const base = manifest.anime25dPlayback?.editBase
    if (base === undefined) return id
    return typeof base === 'string' && (await names()).includes(base) ? base : null
  },
  save: async () => { throw new Error('saving needs the desktop app') },
  tryEdits: async () => { throw new Error('trying needs the desktop app') },
  lookEdits: async () => { throw new Error('looking needs the desktop app') },
  saveHere: async () => { throw new Error('saving needs the desktop app') },
  useVersion: async () => { throw new Error('needs the desktop app') },
  versionTimes: async () => [],
  fetchVersion: async () => {},
  rename: async (key, name) => { if (name.trim()) told.set(key, { ...told.get(key), name: name.trim() }) },
  setAside: async (key, aside) => { told.set(key, { ...told.get(key), aside }) },
  removeFigure: async key => {
    gone.add(key)
    return { packages: [key], whole: true }
  },
  version: async () => 'dev',
  // `newer`, set by hand in the page's address, is the version there is.
  updateLook: async () => {
    const version = new URLSearchParams(location.search).get('newer')
    return version === null ? { state: 'unset' } : version ? { state: 'there', version, notes: '- One\n- Two' } : { state: 'newest' }
  },
  updateTake: async onShare => {
    for (let at = 0; at <= 20; at += 1) {
      onShare(at / 20)
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    return new URLSearchParams(location.search).get('newer') ?? ''
  },
  updatePlace: async () => { throw new Error('update-place') },
  updateOpen: async () => {},
  siteAddress: async () => (connected ? 'https://site.example' : null),
  siteConnect: async code => {
    if (!code.includes('#mfs_')) throw new Error('site-code')
    connected = true
    return standIn()
  },
  siteDisconnect: async () => {
    connected = false
    return true
  },
  siteFigures: standIn,
  siteOpen: async key => (await standIn()).figures.find(figure => figure.key === key)!,
  exportPackage: async () => { throw new Error('needs the desktop app') },
  // Written in memory, to be looked at as those made last.
  beginBundleFrames: async () => {
    frames = new Map()
    return 'frames'
  },
  writeBundleFrameFile: async (_session, path, bytes) => { frames.set(path, new Blob([bytes.slice()])) },
  cleanupBundleFrames: async () => { frames = new Map() },
  exportFrames: async (_session, dir, name) => {
    ;(globalThis as { madeFrames?: Map<string, Blob> }).madeFrames = frames
    return `${dir}/${name}`
  },
  exportEngineBundle: async () => { throw new Error('needs the desktop app') },
  exportPicture: async () => { throw new Error('needs the desktop app') },
  layGround: async () => { throw new Error('needs the desktop app') },
  layCut: async () => { throw new Error('needs the desktop app') },
  takeLayer: async () => { throw new Error('needs the desktop app') },
  putLayer: async () => { throw new Error('needs the desktop app') },
  putLayerPicture: async () => { throw new Error('needs the desktop app') },
  layersAsMade: async (_base, _id, _look, layers) => layers.map(() => ({ of: 'dev', image: null, again: false, size: [1, 1], needs: [1, 1] })),
  imageService: async () => painter,
  imageServiceConnect: async (chosen, key) => {
    if (key === 'bad') throw new Error('image-key')
    return painter = chosen
  },
  imageServiceModel: async model => (painter = { ...painter!, model }),
  imageServiceDisconnect: async () => { painter = null },
  // Allowed by itself after a few seconds.
  account: async () => account,
  accountBegin: async () => ({ code: 'ABCD-2345', wait: 6 }),
  accountAsk: async () => ({ state: 'in', known: account = { name: 'Mira', points: 1200, ended: false, mode: 'saved', renew_at: Date.now() / 1000 + 3300 } }),
  accountStop: async () => {},
  accountLook: async () => account,
  accountLeave: async () => {
    account = null
    return true
  },
  accountPage: async () => {},
  // There is one when files are slow, to see it come.
  accountHandoff: async () => ({ session_hint: 'a1b2c3', pending: 'slowFiles' in globalThis ? { job_id: '0123456789abcdef0123456789abcdef', expires_at: Date.now() + 240_000 } : null }),
  accountReceive: async (_selection, how) => {
    await slowly(how)
    throw new Error('account-transfer-unavailable')
  },
  // The figure itself comes back, in another colour.
  repaintLayer: async (_base, _id, _layer, _drawn, words, figure) => {
    await new Promise(rested => setTimeout(rested, 2000))
    if (words === 'bad') throw new Error('image-blocked')
    const bitmap = await createImageBitmap(new Blob([figure.slice()]))
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d')!
    context.filter = `hue-rotate(${words.length * 40}deg)`
    context.drawImage(bitmap, 0, 0)
    const { image } = await devHost.keepPicture(new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer()))
    return { of: 'dev', image, again: false, size: [image.width, image.height], needs: [image.width, image.height] }
  },
  importImage: async () => { throw new Error('needs the desktop app') },
  readPicture: async () => { throw new Error('needs the desktop app') },
  imageUrl: async hash => URL.createObjectURL(await picture(hash)),
  takePiece: async () => { throw new Error('needs the desktop app') },
  // Kept as made (not cut: the brush's masks come cut already).
  keepPicture: async png => {
    const bytes = new Uint8Array(png)
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(byte => byte.toString(16).padStart(2, '0')).join('')
    const blob = new Blob([bytes], { type: 'image/png' })
    const bitmap = await createImageBitmap(blob)
    made.set(hash, blob)
    return { image: { hash, width: bitmap.width, height: bitmap.height }, left: 0, top: 0 }
  },
  // Decoded by the browser here (the shell decodes it exactly): close enough to look at.
  imagePixels: async hash => {
    const bitmap = await createImageBitmap(await picture(hash), { premultiplyAlpha: 'none' })
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
    context.drawImage(bitmap, 0, 0)
    return { width: bitmap.width, height: bitmap.height, pixels: context.getImageData(0, 0, bitmap.width, bitmap.height).data }
  },
  characters: async () => [...characters.values()],
  importCharacter: async path => (await devHost.importMedia(path)).hash,
  characterBytes: async hash => media.get(hash)!.slice(0),
  keepCharacter: async character => { characters.set(character.hash, character) },
  removeCharacter: async hash => {
    if ([...films.values()].some(({ film }) => [film, ...film.others ?? []].some(({ figure }) => figure?.package === hash))) throw new Error('livliv-used')
    characters.delete(hash)
  },
  keptScenes: async () => scenes,
  keepScene: async scene => {
    const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(scene))))].map(byte => byte.toString(16).padStart(2, '0')).join('')
    scenes = [{ id, scene: JSON.parse(JSON.stringify(scene)) }, ...scenes.filter(kept => kept.id !== id)]
    return id
  },
  removeScene: async id => { scenes = scenes.filter(kept => kept.id !== id) },
  sceneText: async path => (await fetch(path)).text(),
  films: async () => [...films.values()].map(({ film, changed }) => ({ id: film.id, name: film.name, changed, action: film.action !== undefined, lines: film.action?.lines !== undefined })).sort((a, b) => b.changed - a.changed),
  readFilm: async id => JSON.parse(JSON.stringify(films.get(id)?.film)),
  writeFilm: async film => { films.set(film.id, { film: JSON.parse(JSON.stringify(film)), changed: Date.now() }) },
  wordsIn: async path => (await fetch(path)).text(),
  // A folder is a list of its files here: `voices.json`, each `{ path, text? }`.
  voices: async paths => (await Promise.all(paths.map(async path => (path.endsWith('/') ? (await fetch(`${path}voices.json`)).json() as Promise<Voice[]> : [{ path }])))).flat(),
  // A URL here, where the desktop has a path.
  importMedia: async path => {
    const bytes = await (await fetch(path)).arrayBuffer()
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(byte => byte.toString(16).padStart(2, '0')).join('')
    const name = decodeURIComponent(path.split(/[\\/]/).pop()!)
    const ext = name.split('.').pop()!.toLowerCase()
    media.set(hash, bytes)
    return { hash, ext, name, kind: ['png', 'jpg', 'jpeg', 'webp'].includes(ext) ? 'picture' : ['mp4', 'mov', 'm4v', 'webm', 'mkv'].includes(ext) ? 'video' : 'sound', bytes: bytes.byteLength } satisfies MediaKept
  },
  mediaBytes: async hash => media.get(hash)!.slice(0),
  mediaPart: async (hash, _ext, at, length) => media.get(hash)!.slice(at, at + length),
  lookAtVideo: async path => {
    const bytes = await (await fetch(path)).arrayBuffer()
    looked.set(path, bytes)
    return { name: decodeURIComponent(path.split(/[\\/]/).pop()!), bytes: bytes.byteLength }
  },
  videoPart: async (path, at, length) => looked.get(path)!.slice(at, at + length),
  // What is in it stays in this page's memory: the file is what it says alone.
  saveProject: async ({ name, film, figures }, _dir, how) => {
    await slowly(how)
    const project = { format: 'charamove-project', film: film === undefined ? null : JSON.stringify(films.get(film)!.film), figures }
    ;(globalThis as { madeFile?: Blob }).madeFile = new Blob([JSON.stringify(project)])
    return `${name}.charaproj`
  },
  projectHasFilm: async path => (await (await fetch(path)).json()).film !== null,
  openProject: async (path, how) => {
    await slowly(how)
    const { film, figures } = await (await fetch(path)).json() as { film: string | null, figures: ProjectFigure[] }
    const here = await devHost.figures()
    return { film, characters: [], figures: figures.flatMap(({ key, versions, unsaved }) => {
      const figure = here.find(figure => versions.some(id => figure.versions.includes(id)))
      return figure ? [{ key, figure, unsaved: unsaved ?? null }] : []
    }) }
  },
  takeFilm: async (path, how) => {
    await slowly(how)
    const text = await (await fetch(path)).text()
    if (!text.includes('myriad-animation')) throw new Error('film-not-one')
    return text
  },
  // The dictionary is the shell's: kanji are passed over here.
  readings: async lines => lines,
  keepPackage: async () => {},
  // Written in memory, to be looked at as the last one made.
  beginFile: async (_dir, name, ext) => {
    file = { name: `${name}.${ext}`, pieces: [] }
    return 'file'
  },
  writeFile: async (_session, at, bytes) => { file.pieces.push([at, bytes.slice()]) },
  endFile: async (_session, keep) => {
    if (!keep) return null
    const whole = new Uint8Array(Math.max(0, ...file.pieces.map(([at, bytes]) => at + bytes.length)))
    for (const [at, bytes] of file.pieces) whole.set(bytes, at)
    ;(globalThis as { madeFile?: Blob }).madeFile = new Blob([whole])
    return file.name
  },
  filmsFolder: async () => '/films',
  // An AI's calls come from the page's console here: `await askStudio('get_project', {})`.
  agents: async ({ onCall, onPresent }) => {
    let count = 0
    Object.assign(globalThis, {
      askStudio: (tool: string, args: Record<string, unknown> = {}, client = 'claude-code') => new Promise<AgentAnswer>(resolve => {
        onPresent(agents = { clients: [client], cut: agents.cut })
        const call = ++count
        asked.set(call, resolve)
        onCall({ call, client, from: [...client].reduce((sum, one) => sum + one.charCodeAt(0), 0), tool, args })
      }),
    })
    return agents
  },
  answerAgent: async (call, answer) => {
    asked.get(call)?.(answer)
    asked.delete(call)
  },
  cutAgents: async cut => (agents = { clients: [], cut }),
  agentProgram: async () => '/Applications/Charamove Studio.app/Contents/MacOS/charamove-studio',
  onDropped: () => () => {},
}
