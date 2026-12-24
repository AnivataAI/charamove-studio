// A host for the page alone in a browser (`npm run dev`, no desktop shell), to look at the page
// while working on it: the packages under STUDIO_DEV_PACKAGES (folders of manifest.json and
// atlas.png) and the pictures under its images/, read only. Saving needs the edit program, which
// only the desktop shell runs.

import type { Figure, SiteShown, StudioHost } from './host'

/** Whether the page was told to connect: to a stand-in that has the first package on it. */
let connected = false
async function standIn(): Promise<SiteShown> {
  const [name] = await names()
  const made = ['2026-12-20T03:04:00Z']
  return { url: 'https://site.example', accepted: ['remove', 'recolor'], figures: name ? [{ key: `site:${name}`, name: '', versions: [name], site: { kind: 'bust', worn: true, made } }] : [] }
}

const ROOT = '/@studio-dev-packages'

/** Pictures the page made here, by hash, for as long as the page is open (nothing is written). */
const made = new Map<string, Blob>()

/** What figures were renamed or taken off the list, for as long as the page is open. */
const told = new Map<string, Partial<Figure>>()

async function picture(hash: string): Promise<Blob> {
  return made.get(hash) ?? (await fetch(`${ROOT}/images/${hash}.png`)).blob()
}

async function names(): Promise<string[]> {
  return (await fetch(`${ROOT}/index.json`)).json()
}

export const devHost: StudioHost = {
  figures: async () => (await names()).map((name): Figure => ({ key: name, name, versions: [name], ...told.get(name) })),
  importPackage: async () => { throw new Error('opening a package needs the desktop app') },
  manifest: async id => (await fetch(`${ROOT}/${id}/manifest.json`)).json(),
  atlasUrl: async id => `${ROOT}/${id}/atlas.png`,
  editBase: async id => {
    const manifest = await (await fetch(`${ROOT}/${id}/manifest.json`)).json()
    const base = manifest.anime25dPlayback?.editBase
    if (base === undefined) return id
    return typeof base === 'string' && (await names()).includes(base) ? base : null
  },
  save: async () => { throw new Error('saving needs the desktop app') },
  tryEdits: async () => { throw new Error('trying needs the desktop app') },
  useVersion: async () => { throw new Error('needs the desktop app') },
  rename: async (key, name) => { if (name.trim()) told.set(key, { ...told.get(key), name: name.trim() }) },
  setAside: async (key, aside) => { told.set(key, { ...told.get(key), aside }) },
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
  beginBundleFrames: async () => { throw new Error('needs the desktop app') },
  writeBundleFrameFile: async () => { throw new Error('needs the desktop app') },
  cleanupBundleFrames: async () => { throw new Error('needs the desktop app') },
  exportEngineBundle: async () => { throw new Error('needs the desktop app') },
  exportPicture: async () => { throw new Error('needs the desktop app') },
  layGround: async () => { throw new Error('needs the desktop app') },
  takeLayer: async () => { throw new Error('needs the desktop app') },
  putLayer: async () => { throw new Error('needs the desktop app') },
  importImage: async () => { throw new Error('needs the desktop app') },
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
  onDropped: () => () => {},
}
