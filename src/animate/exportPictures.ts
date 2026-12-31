// Pictures of a film as PNGs, drawn as its MP4 is: one moment, a stretch of it frame by frame on sheets, or the last
// frames before each cut beside the first after it.

import type { StudioHost } from '../host.ts'
import type { Film } from './document.ts'
import type { Pictures, Sheet } from './written.ts'
import { breathe } from '../breathe.ts'
import { togetherIn } from './atOnce.ts'
import { cutsOf } from './cuts.ts'
import { endOf } from './document.ts'
import { drawer, ExportFailed, type Drawn } from './exportFilm.ts'

/** Frames on each side of a cut. */
export const BESIDE = 3
/** So many cells across (a cut's row is its frames), and so many on a sheet at most. */
const ACROSS = 6
const ON_A_SHEET = 60
const GAP = 6
const STRIP = 22
/** The longer side of a cell. */
const CELL = 400

export interface Cell { time: number, mark: string, /** The first after a cut. */ after?: boolean }

/** Where the picture changes at once: a shot or a backdrop begins or ends, one comes or goes, she is cut to. */
export function changesOf(film: Film): number[] {
  const seen = film.segments.filter(({ row }) => row === 'camera' || row === 'backdrop' || row === 'show')
  const times = new Set([...seen.flatMap(segment => [segment.start, endOf(segment)]), ...cutsOf(film)])
  // The renderer shows changes of different segments together from the first of them (onceAt).
  // A foreground layer or a keyframe can bring a cut forward, but does not add a cut of its own.
  for (const { first, all } of togetherIn(film)) {
    if (all.every(({ segment }) => segment === all[0].segment)) continue
    for (const { time } of all) if (times.delete(time)) times.add(first)
  }
  // Keep nearby rounded cuts together too: cutsOf can move a pose's end to the next pose's start.
  return [...times].map(time => Math.round(time * 1000)).sort((a, b) => a - b).filter((time, at, all) => at === 0 || time - all[at - 1] > 5).map(time => time / 1000).filter(time => time > 0.01 && time < film.seconds - 0.01)
}

const told = (time: number, index: number) => `${Math.floor(time / 60)}:${(time % 60).toFixed(2).padStart(5, '0')}  ${index}`

/** What is on the sheets, as frames of a film with `fps`. */
export function cellsOf(film: Film, as: Sheet | { what: 'cuts' }, fps: number): Cell[] {
  const count = Math.max(1, Math.round(film.seconds * fps))
  const cell = (index: number): Cell => ({ time: index / fps, mark: told(index / fps, index) })
  if (as.what === 'cuts') {
    return changesOf(film).flatMap(cut => {
      // The first frame that is after it.
      const first = Math.ceil(cut * fps - 1e-6)
      return Array.from({ length: 2 * BESIDE }, (_, at) => ({ ...cell(Math.min(count - 1, Math.max(0, first - BESIDE + at))), ...(at === BESIDE ? { after: true } : {}) }))
    })
  }
  const [from, to] = [Math.max(0, Math.ceil(as.from * fps - 1e-6)), Math.min(count - 1, Math.floor(as.to * fps + 1e-6))]
  return Array.from({ length: Math.max(1, Math.floor((to - from) / as.every) + 1) }, (_, at) => cell(Math.min(count - 1, from + at * as.every)))
}

export const sheetsOf = (cells: number) => Math.ceil(cells / ON_A_SHEET)

/** Gives where they are, in turn. */
export async function exportPictures({ host, as, fps, dir, name, ...drawn }: Drawn & {
  host: Pick<StudioHost, 'beginFile' | 'writeFile' | 'endFile'>
  as: Pictures
  fps: number
  dir: string
  name: string
  onProgress: (share: number) => void
}): Promise<string[]> {
  const { film, signal, onProgress } = drawn
  const put = async (canvas: HTMLCanvasElement, name: string) => {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('the picture could not be made')
    if (signal.aborted) throw new ExportFailed('stopped')
    const session = await host.beginFile(dir, name, 'png')
    try {
      await host.writeFile(session, 0, new Uint8Array(await blob.arrayBuffer()))
    } catch (error) {
      await host.endFile(session, false).catch(() => {})
      throw error
    }
    return (await host.endFile(session, true))!
  }
  const frames = await drawer(drawn)
  try {
    if (as.what === 'picture') {
      await frames.draw(Math.min(as.at, film.seconds - 0.001))
      const path = await put(frames.canvas, name)
      onProgress(1)
      return [path]
    }
    const cells = cellsOf(film, as, fps)
    if (cells.length === 0) throw new ExportFailed('no-cuts')
    const scale = CELL / Math.max(frames.canvas.width, frames.canvas.height)
    const [width, height] = [Math.round(frames.canvas.width * scale), Math.round(frames.canvas.height * scale)]
    const paths: string[] = []
    for (let first = 0; first < cells.length; first += ON_A_SHEET) {
      const on = cells.slice(first, first + ON_A_SHEET)
      const across = Math.min(ACROSS, on.length)
      const sheet = document.createElement('canvas')
      sheet.width = across * (width + GAP) - GAP
      sheet.height = Math.ceil(on.length / across) * (height + STRIP + GAP) - GAP
      const context = sheet.getContext('2d', { alpha: false })!
      context.fillStyle = '#17181b'
      context.fillRect(0, 0, sheet.width, sheet.height)
      context.font = '600 13px system-ui, sans-serif'
      context.textBaseline = 'middle'
      context.imageSmoothingQuality = 'high'
      for (const [at, { time, mark, after }] of on.entries()) {
        await breathe()
        if (signal.aborted) throw new ExportFailed('stopped')
        await frames.draw(time)
        const [x, y] = [at % across * (width + GAP), Math.floor(at / across) * (height + STRIP + GAP)]
        context.drawImage(frames.canvas, x, y, width, height)
        context.fillStyle = after ? '#ffd27a' : '#ffffff'
        context.fillText(mark, x + 4, y + height + STRIP / 2)
        // The cut itself, between the two.
        if (after) context.fillRect(x - GAP + 1, y, GAP - 2, height + STRIP)
        onProgress((first + at) / cells.length)
      }
      paths.push(await put(sheet, cells.length > ON_A_SHEET ? `${name} ${first / ON_A_SHEET + 1}` : name))
    }
    onProgress(1)
    return paths
  } finally {
    frames.done()
  }
}
