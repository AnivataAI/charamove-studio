// A host for the page alone in a browser (`npm run dev`, no desktop shell), to look at the page
// while working on it: the packages under STUDIO_DEV_PACKAGES (folders of manifest.json and
// atlas.png) and the pictures under its images/, read only. Saving needs the edit program, which
// only the desktop shell runs.

import type { Figure, StudioHost } from './host'

const ROOT = '/@studio-dev-packages'

async function names(): Promise<string[]> {
  return (await fetch(`${ROOT}/index.json`)).json()
}

export const devHost: StudioHost = {
  figures: async () => (await names()).map((name): Figure => ({ key: name, name, versions: [name] })),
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
  stepBack: async () => { throw new Error('needs the desktop app') },
  useVersion: async () => { throw new Error('needs the desktop app') },
  exportPackage: async () => { throw new Error('needs the desktop app') },
  importImage: async () => { throw new Error('needs the desktop app') },
  imageUrl: async hash => URL.createObjectURL(await (await fetch(`${ROOT}/images/${hash}.png`)).blob()),
  takePiece: async () => { throw new Error('needs the desktop app') },
  // Decoded by the browser here (the shell decodes it exactly): close enough to look at.
  imagePixels: async hash => {
    const bitmap = await createImageBitmap(await (await fetch(`${ROOT}/images/${hash}.png`)).blob(), { premultiplyAlpha: 'none' })
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
    context.drawImage(bitmap, 0, 0)
    return { width: bitmap.width, height: bitmap.height, pixels: context.getImageData(0, 0, bitmap.width, bitmap.height).data }
  },
}
