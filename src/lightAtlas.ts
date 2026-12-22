// A package's light atlas (the player's docs/light.md §7): which way her surface faces and how far forward it is, for a
// key light to shade her by and her hair and hands to cast shadows. No package carries one, so it is made here from the
// package's own atlas, the first time such a light is on her. Nothing of it is saved.

import type { FigureLight } from '@myriad-you/figure-player'
import type { Playback } from './edits'

/** How many are kept: hers as saved, as the draft is made on, and as the trial made her. Each is as large as the atlas. */
const KEPT = 3

let kept: { url: string, atlas: Promise<ImageBitmap> }[] = []

/** Whether `light` shades by the light atlas; the others only touch her outline and her colours. */
export function shades(light: FigureLight | null): boolean {
  return light?.key !== undefined
}

/** The light atlas of the package `playback` whose atlas is at `atlasUrl`. Rejects when it cannot be made: she is then lit by her outline alone. */
export function lightAtlasOf(playback: Playback, atlasUrl: string): Promise<ImageBitmap> {
  let found = kept.find(each => each.url === atlasUrl)
  if (!found) {
    const atlas = make(playback, atlasUrl)
    atlas.catch(() => { kept = kept.filter(each => each.atlas !== atlas) })
    found = { url: atlasUrl, atlas }
  }
  kept = [...kept.filter(each => each !== found), found].slice(-KEPT)
  return found.atlas
}

async function make(playback: Playback, atlasUrl: string): Promise<ImageBitmap> {
  const picture = await (await fetch(atlasUrl)).blob()
  const layers = (playback.layers as { atlas?: unknown, role: string, depth?: number }[]).map(({ atlas, role, depth }) => ({ atlas, role, depth }))
  const worker = new Worker(new URL('./lightAtlas.worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<ImageBitmap | null>) => data ? resolve(data) : reject(new Error('light atlas'))
      worker.onerror = worker.onmessageerror = () => reject(new Error('light atlas'))
      worker.postMessage({ picture, layers })
    })
  } finally {
    worker.terminate()
  }
}
