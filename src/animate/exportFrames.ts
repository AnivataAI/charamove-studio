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

/** Files beside an export's own: by their path in its folder. */
export type Beside = ReadonlyMap<string, object>
export async function writeBeside(host: Pick<StudioHost, 'writeBundleFrameFile'>, session: string, beside: Beside | undefined): Promise<void> {
  for (const [path, value] of beside ?? []) await host.writeBundleFrameFile(session, path, new TextEncoder().encode(`${JSON.stringify(value, null, 1)}\n`))
}

export async function exportFrames({ host, films, run, dir, name, beside, signal, onProgress }: {
  host: Pick<StudioHost, 'beginBundleFrames' | 'writeBundleFrameFile' | 'cleanupBundleFrames' | 'exportFrames'>
  /** The actions, all with the frame of the first. */
  films: readonly Film[]
  /** Hers alone while it goes on. */
  run: FigureRun
  dir: string
  name: string
  beside?: Beside
  signal: AbortSignal
  onProgress: (share: number) => void
}): Promise<string> {
  const { frame } = films[0]
  const all = films.reduce((sum, film) => sum + framesOf(film), 0)
  const clips: { name: string, loop: boolean, frames: string[] }[] = []
  const canvas = document.createElement('canvas')
  canvas.width = frame.width
  canvas.height = frame.height
  const context = canvas.getContext('2d')!
  const check = () => { if (signal.aborted) throw new ExportFailed('stopped') }
  check()
  const session = await host.beginBundleFrames(dir)
  const writing: Promise<void>[] = []
  try {
    run.fit(films[0].stand.size * frame.height)
    for (const film of films) {
      const { clip, loop } = film.action!
      run.setFilm(film)
      await run.shade(film)
      /** The first of each picture, by what is in it: one held is written once and named again. */
      const made = new Map<string, string>()
      const frames: string[] = []
      clips.push({ name: clip, loop, frames })
      for (let index = 0; index < framesOf(film); index += 1) {
        while (!run.go(index / frame.fps, 24)) {
          await breathe()
          check()
        }
        compose(context, film, index / frame.fps, run, null)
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
        if (writing.length > AT_ONCE) await writing[writing.length - 1 - AT_ONCE]
        check()
        if (writing.length % 5 === 0) onProgress(writing.length / all)
      }
    }
    await Promise.all(writing)
    const index = { framesVersion: 1, fps: frame.fps, width: frame.width, height: frame.height, clips }
    await host.writeBundleFrameFile(session, 'index.json', new TextEncoder().encode(`${JSON.stringify(index, null, 2)}\n`))
    await writeBeside(host, session, beside)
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
