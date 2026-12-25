// An action written as see-through sequence frames, one PNG after another, in the layout an engine
// bundle's frames have (player/docs/engine-export.md §4): a folder with index.json and, under the
// clip's name, its pictures. Drawn by a figure of its own, as a film's export is (exportFilm.ts).

import type { StudioHost } from '../host.ts'
import type { Film } from './document.ts'
import type { FigureRun } from './figureRun.ts'
import { breathe } from '../breathe.ts'
import { compose } from './compose.ts'
import { ExportFailed } from './exportFilm.ts'

/** How many pictures an action has. */
export const framesOf = ({ seconds, frame }: Pick<Film, 'seconds' | 'frame'>) => Math.max(1, Math.round(seconds * frame.fps))

/** How many are being made into PNGs at once. */
const AT_ONCE = 4

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('')

export async function exportFrames({ host, film, run, dir, name, signal, onProgress }: {
  host: Pick<StudioHost, 'beginBundleFrames' | 'writeBundleFrameFile' | 'cleanupBundleFrames' | 'exportFrames'>
  film: Film
  /** Hers alone while it goes on. */
  run: FigureRun
  dir: string
  name: string
  signal: AbortSignal
  onProgress: (share: number) => void
}): Promise<string> {
  const { frame, action } = film
  const { clip, loop } = action!
  const count = framesOf(film)
  const canvas = document.createElement('canvas')
  canvas.width = frame.width
  canvas.height = frame.height
  const context = canvas.getContext('2d')!
  const check = () => { if (signal.aborted) throw new ExportFailed('stopped') }
  check()
  const session = await host.beginBundleFrames(dir)
  const writing: Promise<void>[] = []
  try {
    run.fit(film.stand.size * frame.height)
    run.setFilm(film)
    await run.shade(film)
    /** The first of each picture, by what is in it: one held is written once and named again. */
    const made = new Map<string, string>()
    const frames: string[] = []
    for (let index = 0; index < count; index += 1) {
      while (!run.go(index / frame.fps, 24)) {
        await breathe()
        check()
      }
      compose(context, film, index / frame.fps, run.canvas, new Map())
      const png = new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
      const before = writing.at(-1)
      writing.push((async () => {
        const blob = await png
        if (!blob) throw new Error('the picture could not be made')
        const bytes = new Uint8Array(await blob.arrayBuffer())
        const key = hex(await crypto.subtle.digest('SHA-256', bytes))
        // In turn: which is the first of its like is decided in order.
        await before
        const path = made.get(key) ?? `${clip}/${String(index).padStart(4, '0')}.png`
        frames.push(path)
        if (made.has(key)) return
        made.set(key, path)
        await host.writeBundleFrameFile(session, path, bytes)
      })())
      // Told of when it is waited for.
      writing.at(-1)!.catch(() => {})
      if (index >= AT_ONCE) await writing[index - AT_ONCE]
      check()
      if (index % 5 === 0) onProgress(index / count)
    }
    await Promise.all(writing)
    const index = { framesVersion: 1, fps: frame.fps, width: frame.width, height: frame.height, clips: [{ name: clip, loop, frames }] }
    await host.writeBundleFrameFile(session, 'index.json', new TextEncoder().encode(`${JSON.stringify(index, null, 2)}\n`))
    check()
    const path = await host.exportFrames(session, dir, name)
    onProgress(1)
    return path
  } finally {
    // Those still being written would be there again after it.
    await Promise.allSettled(writing)
    await host.cleanupBundleFrames(session).catch(() => {})
  }
}
