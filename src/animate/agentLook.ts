// What an AI is shown of a film: one moment, or a sheet of moments with what is heard, said and done
// at each written under it. Drawn by a figure of its own, so that the user's view stays where it is.

import type { Bench } from './bench.ts'
import type { Film } from './document.ts'
import type { Sounds } from './sounds.ts'
import { breathe } from '../breathe.ts'
import { compose, placeOf } from './compose.ts'
import { endOf } from './document.ts'
import { FigureRun } from './figureRun.ts'
import { momentOf } from './sample.ts'
import { loudness } from './waveform.ts'

export type View = 'whole' | 'her' | 'face'

/** What there is at a moment, in words. */
export interface Told {
  at: number
  /** How loud the voice is, 0 to 1. */
  voice: number
  mouth: string | null
  doing: string[]
  said: string
}

const MOST_BYTES = 600_000
/** How long (ms) her figure is kept for the next look. */
const KEPT = 120_000
const STRIP = 38
export const GAP = 6

export function toldOf(film: Film, sounds: Sounds, time: number): Told {
  const on = film.segments.filter(segment => time >= segment.start && time < endOf(segment))
  const voice = on.filter(({ kind, row }) => row === 'sound' && kind === 'voice').map(segment => {
    const sound = sounds.get(segment.media!)
    const at = (segment.into ?? 0) + time - segment.start
    return sound ? loudness(sound).between(Math.max(0, at - 0.03), at + 0.03) * Math.min(1, segment.gain ?? 1) : 0
  })
  return {
    at: Math.round(time * 1000) / 1000,
    voice: Math.round(Math.max(0, ...voice) * 100) / 100,
    mouth: momentOf(film, time).mouth,
    doing: on.filter(({ row }) => row === 'her').map(({ part, kind, side, amount }) => `${part} ${kind}${side ? ` ${side}` : ''} ${amount}`),
    said: film.segments.filter(({ row, text, start }) => row === 'mouth' && text && start > time - 0.6 && start < time + 0.6).map(({ text }) => text).join(''),
  }
}

/** What of the frame is seen, in its pixels. */
function regionOf(film: Film, view: View, run: FigureRun | null): { x: number, y: number, width: number, height: number } {
  const { frame } = film
  const all = { x: 0, y: 0, width: frame.width, height: frame.height }
  if (view === 'whole' || !run) return all
  const place = placeOf(film, run.size)
  let box = place
  if (view === 'face') {
    const face = run.face
    if (!face) return all
    // Room for her to turn and nod in.
    const scale = place.height / run.size.height
    const side = Math.max(face.width, face.height) * 1.5 * scale
    box = { x: place.x + (face.x + face.width / 2) * scale - side / 2, y: place.y + (face.y + face.height / 2) * scale - side / 2, width: side, height: side }
  }
  const [left, top] = [Math.max(0, box.x), Math.max(0, box.y)]
  const [right, bottom] = [Math.min(frame.width, box.x + box.width), Math.min(frame.height, box.y + box.height)]
  return right - left < 16 || bottom - top < 16 ? all : { x: left, y: top, width: right - left, height: bottom - top }
}

/** How many across so that `count` cells of `aspect` (wide by high) fill a sheet best. */
export function acrossOf(count: number, aspect: number): number {
  let [best, most] = [1, 0]
  for (let across = 1; across <= count; across += 1) {
    const down = Math.ceil(count / across)
    // The sheet's longer side is given: how large a cell is then.
    const cell = Math.min(1 / across, aspect / down)
    if (cell > most + 1e-9) [best, most] = [across, cell]
  }
  return best
}

export class Looker {
  private run: { package: string, run: FigureRun } | null = null
  private leaving: ReturnType<typeof setTimeout> | null = null
  private last: Promise<unknown> = Promise.resolve()

  /** One at a time: she can only be at one moment. */
  look(bench: Bench, ask: { times: readonly number[], view: View, size: number }): Promise<{ image: { type: string, data: string }, moments: Told[] }> {
    const look = this.last.then(() => this.draw(bench, ask))
    this.last = look.catch(() => {})
    return look
  }

  private async draw(bench: Bench, { times, view, size }: { times: readonly number[], view: View, size: number }) {
    if (this.leaving !== null) clearTimeout(this.leaving)
    await Promise.all([bench.loaded(), bench.loadMedia()])
    const { film } = bench
    const { her } = bench.state
    if (!film) throw new Error('no-film')
    if (film.figure && !her) throw new Error('figure-not-ready')
    try {
      if (this.run?.package !== her?.package) {
        this.drop()
        if (her) this.run = { package: her.package, run: await FigureRun.make(her.manifest, her.atlasUrl) }
      }
      const run = this.run?.run ?? null
      const region = regionOf(film, view, run)
      const aspect = region.width / region.height
      const across = acrossOf(times.length, aspect)
      const down = Math.ceil(times.length / across)
      const strip = times.length > 1 ? STRIP : 0
      const width = Math.floor(Math.min((size - GAP * (across - 1)) / across, ((size - GAP * (down - 1)) / down - strip) * aspect))
      const height = Math.round(width / aspect)
      const sheet = document.createElement('canvas')
      sheet.width = across * width + (across - 1) * GAP
      sheet.height = down * (height + strip) + (down - 1) * GAP
      const context = sheet.getContext('2d', { alpha: false })!
      context.fillStyle = '#17181b'
      context.fillRect(0, 0, sheet.width, sheet.height)
      const scale = Math.min(2, width / region.width)
      const whole = document.createElement('canvas')
      whole.width = Math.max(1, Math.round(film.frame.width * scale))
      whole.height = Math.max(1, Math.round(film.frame.height * scale))
      const into = whole.getContext('2d', { alpha: false })!
      if (run) {
        run.fit(film.stand.size * whole.height)
        run.setFilm(film)
        await run.shade(film)
      }
      const moments: Told[] = []
      for (const [index, time] of times.entries()) {
        while (run && !run.go(time, 12)) await breathe()
        if (bench.film?.id !== film.id) throw new Error('film-changed')
        compose(into, film, time, run?.canvas ?? null, bench.pictures)
        const [x, y] = [index % across * (width + GAP), Math.floor(index / across) * (height + strip + GAP)]
        context.drawImage(whole, region.x * scale, region.y * scale, region.width * scale, region.height * scale, x, y, width, height)
        const told = toldOf(film, bench.sounds, time)
        moments.push(told)
        if (strip) write(context, told, x, y + height, width)
      }
      return { image: await jpeg(sheet), moments }
    } finally {
      this.leaving = setTimeout(() => this.drop(), KEPT)
    }
  }

  private drop() {
    this.run?.run.dispose()
    this.run = null
  }

  dispose() {
    if (this.leaving !== null) clearTimeout(this.leaving)
    this.drop()
  }
}

/** Under a cell: its time, how loud the voice is, the mouth; then what is said and done. */
function write(context: CanvasRenderingContext2D, told: Told, x: number, y: number, width: number) {
  context.save()
  context.beginPath()
  context.rect(x, y, width, STRIP)
  context.clip()
  context.textBaseline = 'middle'
  context.fillStyle = '#ffffff'
  context.font = '600 13px system-ui, sans-serif'
  const time = `${told.at.toFixed(2)}s`
  context.fillText(time, x + 4, y + 11)
  const bar = x + 12 + context.measureText(time).width
  const long = Math.max(16, Math.min(60, width * 0.25))
  context.fillStyle = '#4a4c52'
  context.fillRect(bar, y + 7, long, 8)
  context.fillStyle = '#8fd18a'
  context.fillRect(bar, y + 7, long * told.voice, 8)
  context.fillStyle = '#ffd27a'
  context.fillText(told.mouth ?? '–', bar + long + 8, y + 11)
  context.fillStyle = '#c9cbd1'
  context.font = '12px system-ui, sans-serif'
  context.fillText([told.said, told.doing.join(', ')].filter(Boolean).join(' · '), x + 4, y + 28)
  context.restore()
}

export async function jpeg(canvas: HTMLCanvasElement): Promise<{ type: string, data: string }> {
  for (let quality = 0.86; ; quality -= 0.12) {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob) throw new Error('the picture could not be made')
    if (blob.size > MOST_BYTES && quality > 0.4) continue
    const url = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
    return { type: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) }
  }
}
