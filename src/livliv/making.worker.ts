// Makes a figure's playback and atlas of a LivLiv character off the page's own thread: it takes seconds.

import type { Asked, Done } from './making.ts'
import { make } from './making.ts'

export type Told = { done: Done } | { wrong: string }

self.onmessage = async ({ data }: MessageEvent<Asked>) => {
  try {
    const done = await make(data)
    self.postMessage({ done } satisfies Told, { transfer: [done.atlas.buffer as ArrayBuffer] })
  } catch (error) {
    self.postMessage({ wrong: String(error instanceof Error ? error.message : error) } satisfies Told)
  }
}
