// Actions written as sprite sheets: for each one picture with all its frames and a file that says where they are,
// and for all together a resource that Godot plays (sheet.ts). All are of one size, so that she does not jump
// where a game goes from one to the other: each is drawn once to see what room it needs, and once onto its sheet.

import type { StudioHost } from '../host.ts'
import type { Film } from './document.ts'
import type { Beside } from './exportFrames.ts'
import type { FigureRun } from './figureRun.ts'
import type { Box, Sheet, Size } from './sheet.ts'
import { breathe } from '../breathe.ts'
import { compose } from './compose.ts'
import { ExportFailed } from './exportFilm.ts'
import { framesOf, writeBeside } from './exportFrames.ts'
import { apart, around, boundsOf, boxAt, describe, fitting, FOR_GODOT, forGodot, layout, placeIn } from './sheet.ts'

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('')

function canvasOf({ width, height }: Size) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, context: canvas.getContext('2d', { willReadFrequently: true })! }
}

export async function exportSheet({ host, films, run, dir, name, beside, signal, onProgress }: {
  host: Pick<StudioHost, 'beginBundleFrames' | 'writeBundleFrameFile' | 'cleanupBundleFrames' | 'exportFrames'>
  /** The actions, all with the frame's size and her place of the first. */
  films: readonly Film[]
  /** Hers alone while it goes on. */
  run: FigureRun
  dir: string
  name: string
  beside?: Beside
  signal: AbortSignal
  onProgress: (share: number) => void
}): Promise<{ path: string, sheets: Sheet[] }> {
  const { width, height } = films[0].frame
  const frame = { width, height }
  const check = () => { if (signal.aborted) throw new ExportFailed('stopped') }
  check()
  const all = 2 * films.reduce((sum, film) => sum + framesOf(film), 0)
  let past = 0
  /** Draws each frame of `film` that `wanted` says as large as `size`, in order. */
  const draw = async (film: Film, size: Size, wanted: (index: number) => boolean, seen: (context: CanvasRenderingContext2D, index: number) => void | Promise<void>) => {
    const { canvas, context } = canvasOf(size)
    run.fit(film.stand.size * size.height)
    run.setFilm(film)
    await run.shade(film)
    for (let index = 0; index < framesOf(film); index += 1) {
      if (wanted(index)) {
        const time = index / film.frame.fps
        while (!run.go(time, 24)) {
          await breathe()
          check()
        }
        compose(context, film, time, run, null)
        await seen(context, index)
      }
      check()
      past += 1
      if (past % 5 === 0) onProgress(past / all)
    }
    canvas.width = 0
  }
  const session = await host.beginBundleFrames(dir)
  try {
    const drawings: { cells: number[], firsts: number[], count: number, box: Box }[] = []
    for (const film of films) {
      let box: Box | null = null
      const made = new Map<string, number>()
      const [cells, firsts]: [number[], number[]] = [[], []]
      await draw(film, frame, () => true, async (context, index) => {
        const { data } = context.getImageData(0, 0, width, height)
        const key = hex(await crypto.subtle.digest('SHA-256', data))
        if (!made.has(key)) {
          made.set(key, made.size)
          firsts.push(index)
          box = around(box, boundsOf(data, frame))
        }
        cells.push(made.get(key)!)
      })
      drawings.push({ cells, firsts, count: made.size, box: box ?? { x: 0, y: 0, width: 1, height: 1 } })
    }
    // Of a loop she goes round a second time for this: her lids part otherwise by up to a hundredth of a second, no more.
    const size = fitting(frame, drawings)
    const clips = apart(films.map(({ action }) => action!.clip))
    const sheets: Sheet[] = []
    for (const [at, film] of films.entries()) {
      const { cells, firsts, count } = drawings[at]
      const box = boxAt(drawings[at].box, frame, size)
      const laid = layout(count, box)
      if (!laid) throw new ExportFailed('sheet-full')
      const sheet: Sheet = { clip: clips[at], loop: film.action!.loop, fps: film.frame.fps, frame: size, box, cells, ...laid }
      const { canvas, context: onto } = canvasOf(sheet.size)
      await draw(film, size, index => firsts.includes(index), ({ canvas: from }, index) => {
        const to = placeIn(sheet, cells[index])
        onto.drawImage(from, box.x, box.y, box.width, box.height, to.x, to.y, box.width, box.height)
      })
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
      // So large, it is given back at once.
      canvas.width = 0
      if (!blob) throw new Error('the picture could not be made')
      check()
      await host.writeBundleFrameFile(session, `${sheet.clip}.png`, new Uint8Array(await blob.arrayBuffer()))
      await host.writeBundleFrameFile(session, `${sheet.clip}.json`, new TextEncoder().encode(`${JSON.stringify(describe(sheet), null, 1)}\n`))
      sheets.push(sheet)
    }
    await host.writeBundleFrameFile(session, FOR_GODOT, new TextEncoder().encode(forGodot(sheets)))
    await writeBeside(host, session, beside)
    check()
    const path = await host.exportFrames(session, dir, name)
    onProgress(1)
    return { path, sheets }
  } finally {
    await host.cleanupBundleFrames(session).catch(() => {})
  }
}
