// What an AI is shown of a film: one moment, or a sheet of moments with what is heard, said and done
// at each written under it. Drawn by a figure of its own, so that the user's view stays where it is.

import type { Bench } from './bench.ts'
import type { Film } from './document.ts'
import type { Sounds } from './sounds.ts'
import { breathe } from '../breathe.ts'
import { Backdrops } from './backdrops.ts'
import type { Found, Stood } from './checking.ts'
import { laidOn } from './captions.ts'
import { highAt, placeOf, viewAt } from './camera.ts'
import { captionsWrong, cutOff, endsAt, faceSeen, jumps, mouthAgainst, letteringOver, offBeat, seam, shotsWrong, SIDE, stiff, unlike } from './checking.ts'
import { compose } from './compose.ts'
import { drawLettering, letteringFor } from './lettering.ts'
import { framesOf } from './exportFrames.ts'
import { lineAt } from './lines.ts'
import { loops } from './loop.ts'
import { endOf } from './document.ts'
import type { Run } from './figureRun.ts'
import { momentOf } from './sample.ts'
import { loudness } from './waveform.ts'

export type View = 'whole' | 'her' | 'face'
/** `tries`: the film as it might be, each to be seen at each of the times, in place of the one that is open. */
interface Asked { times: readonly number[], view: View, size: number, tries?: readonly Film[], /** A place in the whole frame, its pixels, to be drawn over it. */ framed?: { x: number, y: number, width: number, height: number } }

/** What there is at a moment, in words. */
export interface Told {
  at: number
  /** How loud the voice is, 0 to 1, over that where it is played louder than it is. */
  voice: number
  mouth: string | null
  doing: string[]
  said: string
}

const MOST_BYTES = 600_000
/** How long (ms) her figure is kept for the next look. */
const KEPT = 120_000
const STRIP = 38
/** How high (px) she is drawn to be checked. */
const CHECKED = 640
/** How wide (px) the lettering is drawn to be checked. */
const LETTERED = 240
export const GAP = 6

/**
 * How loud the voice is at a time, 0 to 1 with the loudest of its sound 1; null when the film has none. `mixed`: as
 * loud as it is set in the film, over 1 where that is more than its own. Otherwise as it was spoken: her mouth goes by that, however softly it is played.
 */
export function voiceOver(film: Film, sounds: Sounds, mixed = false): ((time: number) => number) | null {
  const voices = film.segments.flatMap(segment => {
    const sound = segment.row === 'sound' && segment.kind === 'voice' && sounds.get(segment.media!)
    return sound ? [{ segment, loud: loudness(sound) }] : []
  })
  if (voices.length === 0) return null
  return time => Math.max(0, ...voices.filter(({ segment }) => time >= segment.start && time < endOf(segment)).map(({ segment, loud }) => {
    const at = (segment.into ?? 0) + time - segment.start
    const gain = segment.gain ?? 1
    return loud.between(Math.max(0, at - 0.03), at + 0.03) * (mixed ? gain : Math.sign(gain))
  }))
}

export function toldOf(film: Film, sounds: Sounds, time: number): Told {
  // What is said in the next line of dialogue is not said yet.
  const line = film.action?.lines && lineAt(film, time)
  const [begins, ends] = line ? [line.start, endOf(line)] : [0, Infinity]
  const on = film.segments.filter(segment => time >= segment.start && time < endOf(segment))
  return {
    at: Math.round(time * 1000) / 1000,
    voice: Math.round((voiceOver(film, sounds, true)?.(time) ?? 0) * 100) / 100,
    mouth: momentOf(film, time).mouth,
    doing: [...on.filter(({ row }) => row === 'camera').slice(-1).map(({ kind, move }) => `shot ${kind}${move ? ` ${move}` : ''}`), ...on.filter(({ row }) => row === 'her').map(({ part, kind, side, amount }) => `${part} ${kind}${side ? ` ${side}` : ''} ${amount}`)],
    said: film.segments.filter(({ row, text, start }) => row === 'mouth' && text && start > time - 0.6 && start < time + 0.6 && start >= begins && start < ends).map(({ text }) => text).join(''),
  }
}

/** What of the frame is seen, in its pixels. */
function regionOf(film: Film, view: View, run: Run | null): { x: number, y: number, width: number, height: number } {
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

/** A frame on a picture, seen on whatever it lies. */
export function drawFrame(context: CanvasRenderingContext2D, [left, top]: readonly [number, number], [right, bottom]: readonly [number, number]) {
  for (const [width, colour] of [[4, 'rgba(255, 255, 255, 0.85)'], [2, '#d2461e']] as const) {
    context.lineWidth = width
    context.strokeStyle = colour
    context.strokeRect(left, top, right - left, bottom - top)
  }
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
  private run: { package: string, run: Run } | null = null
  private leaving: ReturnType<typeof setTimeout> | null = null
  private last: Promise<unknown> = Promise.resolve()

  /** One at a time: she can only be at one moment. */
  look(bench: Bench, ask: Asked): Promise<{ image: { type: string, data: string }, moments: Told[] }> {
    const look = this.last.then(() => this.draw(bench, ask))
    this.last = look.catch(() => {})
    return look
  }

  private async draw(bench: Bench, { times, view, size, tries, framed }: Asked) {
    const { film, run } = await this.ready(bench)
    // While another look or check went on, another may have been opened.
    if (tries?.some(({ id }) => id !== film.id)) throw new Error('film-changed')
    const backdrops = new Backdrops(bench.pictures, bench.videos, (media, moving) => bench.lose(film, media, moving))
    try {
      const region = regionOf(film, view, run)
      const aspect = region.width / region.height
      // One after another in time: to go back she would have to be moved up to there again. The moments of a try stand side by side.
      const films = tries ?? [film]
      const shown = times.flatMap((time, at) => films.map((film, index) => ({ film, time, cell: index * times.length + at, mark: tries ? `${index + 1} · ` : '' })))
      const across = tries ? times.length * acrossOf(tries.length, aspect * times.length) : acrossOf(shown.length, aspect)
      const down = Math.ceil(shown.length / across)
      const strip = shown.length > 1 ? STRIP : 0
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
      const into = whole.getContext('2d', { alpha: film.action !== undefined })!
      if (run) {
        run.setFilm(film)
        await run.shade(film)
      }
      for (const { film } of shown) await letteringFor(film)
      const moments: Told[] = []
      let part: CanvasRenderingContext2D | undefined
      // She alone, or her face, is looked for where she stands: not as the shot there sees her.
      for (const { film: wanted, time, cell: index, mark } of shown) {
        const seen = view === 'whole' ? wanted : { ...wanted, segments: wanted.segments.filter(({ row }) => row !== 'camera') }
        run?.fit(highAt(seen, time, run, whole.height))
        while (run && !run.go(time, 12)) await breathe()
        // Each has its lettering designed first, which takes a while.
        if (tries) await breathe()
        if (bench.film?.id !== film.id) throw new Error('film-changed')
        await backdrops.ready(seen, time).catch(error => { throw bench.film?.id === film.id ? error : new Error('film-changed') })
        compose(into, seen, time, run, backdrops)
        const [x, y] = [index % across * (width + GAP), Math.floor(index / across) * (height + strip + GAP)]
        if (film.action) {
          // On nothing, dark hair and light would be lost against the sheet.
          context.fillStyle = '#84868c'
          context.fillRect(x, y, width, height)
        }
        context.drawImage(whole, region.x * scale, region.y * scale, region.width * scale, region.height * scale, x, y, width, height)
        // The corner its mark is in is not in a part of the frame: that part has it too.
        if (view !== 'whole' && run?.sign) {
          part ??= Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!
          part.drawImage(sheet, x, y, width, height, 0, 0, width, height)
          run.sign(part, film, time, true)
          context.drawImage(part.canvas, x, y)
        }
        if (framed) {
          const put = (px: number, py: number): [number, number] => [x + (px - region.x) * width / region.width, y + (py - region.y) * height / region.height]
          drawFrame(context, put(framed.x, framed.y), put(framed.x + framed.width, framed.y + framed.height))
        }
        const told = toldOf(film, bench.sounds, time)
        moments.push(told)
        if (strip) write(context, told, x, y + height, width, mark)
      }
      return { image: await jpeg(sheet), moments }
    } finally {
      backdrops.dispose()
      this.leaving = setTimeout(() => this.drop(), KEPT)
    }
  }

  /** Goes through the film from `from` to `to`, and tells what may be wrong there. Takes a while for a long one. */
  check(bench: Bench, ask: { from: number, to: number, signal?: AbortSignal }): Promise<Found[]> {
    const check = this.last.then(() => this.measure(bench, ask))
    this.last = check.catch(() => {})
    return check
  }

  private async measure(bench: Bench, { from, to, signal }: { from: number, to: number, signal?: AbortSignal }): Promise<Found[]> {
    const { film, run } = await this.ready(bench)
    if (!run) throw new Error('no-figure')
    try {
      run.fit(CHECKED)
      // How she moves is the same in any light; a glow would lie over where she is cut off.
      const unlit = { ...film, segments: film.segments.filter(({ part }) => part !== 'light') }
      run.setFilm(unlit)
      const small = new OffscreenCanvas(run.canvas.width, run.canvas.height).getContext('2d', { willReadFrequently: true })!
      const pixels = () => {
        small.clearRect(0, 0, small.canvas.width, small.canvas.height)
        small.drawImage(run.canvas, 0, 0)
        return small.getImageData(0, 0, small.canvas.width, small.canvas.height).data
      }
      let breathed = performance.now()
      const at = async (time: number) => {
        while (!run.go(time, 12)) await breathe()
        if (performance.now() - breathed > 12) {
          await breathe()
          breathed = performance.now()
        }
        if (signal?.aborted) throw new Error('stopped')
        if (bench.film?.id !== film.id) throw new Error('film-changed')
      }
      // The sides of her picture that are in the frame, looked at while a hand is up.
      const place = placeOf(film, run.size)
      const wide = Math.max(2, Math.ceil(SIDE * run.canvas.width))
      const strip = new OffscreenCanvas(wide, run.canvas.height).getContext('2d', { willReadFrequently: true })!
      const ends = (side: 'left' | 'right', view = { y: 0, height: film.frame.height }) => {
        const { width, height } = run.canvas
        strip.clearRect(0, 0, wide, height)
        strip.drawImage(run.canvas, side === 'left' ? 0 : width - wide, 0, wide, height, 0, 0, wide, height)
        const found = endsAt(strip.getImageData(0, 0, wide, height), side)
        // Not what is above what is seen or below it.
        return found.fill(0, 0, Math.max(0, Math.ceil((view.y - place.y) / place.height * height))).fill(0, Math.max(0, Math.floor((view.y + view.height - place.y) / place.height * height)))
      }
      const raised = film.segments.filter(({ part }) => part === 'gesture')
      const shown = raised.length === 0 ? [] : [...(place.x + SIDE * place.width > 0 ? ['left' as const] : []), ...(place.x + (1 - SIDE) * place.width < film.frame.width ? ['right' as const] : [])]
      const still: Record<'left' | 'right', Uint8Array> = { left: new Uint8Array(run.canvas.height), right: new Uint8Array(run.canvas.height) }
      if (shown.length > 0) {
        run.setFilm({ ...film, segments: [] })
        await at(0)
        for (const side of shown) still[side] = ends(side)
        run.setFilm(unlit)
      }
      const cut: { time: number, side: 'left' | 'right', ends: Uint8Array }[] = []
      const stood: Stood[] = []
      // By whole steps of hers, or some would be as far again as others.
      for (let index = Math.floor(from * 30); index / 30 < to; index += 1) {
        await at(index / 30)
        stood.push({ time: index / 30, driver: run.driver })
        const time = index / 30
        const up = index % 3 === 0 && raised.some(segment => time >= segment.start && (segment.then === 'hold' || time < endOf(segment) + 0.5))
        if (!up) continue
        const view = viewAt(film, time, run)
        for (const side of shown) {
          const edge = place.x + (side === 'left' ? 0 : place.width)
          if (edge > view.x && edge < view.x + view.width) cut.push({ time, side, ends: ends(side, view) })
        }
      }
      const loud = voiceOver(film, bench.sounds)
      const found = [...jumps(film, stood), ...(loud ? stiff(film, from, to, loud) : []), ...mouthAgainst(stood, loud), ...cutOff(film, still, cut), ...captionsWrong(film, from, to, segment => laidOn(small, film, segment), time => faceSeen(film, time, run)), ...shotsWrong(film, from, to, run), ...offBeat(film, from, to)]
      if (film.lettering && film.lettering.place !== 'behind') {
        await letteringFor(film)
        const { width, height } = film.frame
        const page = new OffscreenCanvas(LETTERED, Math.round(LETTERED * height / width)).getContext('2d', { willReadFrequently: true })!
        // The letters are looked for a caption at a time, so that the page goes on.
        for (const caption of film.segments.filter(({ row }) => row === 'caption')) {
          await breathe()
          if (signal?.aborted) throw new Error('stopped')
          found.push(...letteringOver({ ...film, segments: [caption] }, from, to, (time) => {
            const face = faceSeen(film, time, run)
            if (!face) return 0
            const scale = page.canvas.width / width
            const [left, top] = [Math.max(0, Math.round(face.x * scale)), Math.max(0, Math.round(face.y * scale))]
            const [right, bottom] = [Math.min(page.canvas.width, Math.round((face.x + face.width) * scale)), Math.min(page.canvas.height, Math.round((face.y + face.height) * scale))]
            if (right <= left || bottom <= top) return 0
            page.clearRect(0, 0, page.canvas.width, page.canvas.height)
            drawLettering(page as unknown as CanvasRenderingContext2D, film, time, 'front')
            const { data } = page.getImageData(left, top, right - left, bottom - top)
            let over = 0
            for (let at = 3; at < data.length; at += 4) if (data[at] > 128) over += 1
            return over / (data.length / 4)
          }))
        }
      }
      if (loops(film) && from === 0 && to >= film.seconds) {
        // Its first pictures and its last, as they are exported.
        run.setFilm(film)
        const count = framesOf(film)
        const seen: Uint8ClampedArray[] = []
        for (const frame of [0, 1, count - 2, count - 1]) {
          await at(frame / film.frame.fps)
          seen.push(pixels())
        }
        found.push(...seam(film, unlike(seen[3], seen[0]), 1.5 * Math.max(unlike(seen[0], seen[1]), unlike(seen[2], seen[3]))))
      }
      return found
    } finally {
      this.leaving = setTimeout(() => this.drop(), KEPT)
    }
  }

  /** The film that is open, and a figure of its own to move through it. */
  private async ready(bench: Bench): Promise<{ film: Film, run: Run | null }> {
    if (this.leaving !== null) clearTimeout(this.leaving)
    await Promise.all([bench.loaded(), bench.loadMedia()])
    const { film } = bench
    const { her } = bench.state
    if (!film) throw new Error('no-film')
    if (film.figure && !her) throw new Error('figure-not-ready')
    if (this.run?.package !== her?.package || this.run?.run.gone) {
      this.drop()
      if (her) this.run = { package: her.package, run: await her.make() }
    }
    return { film, run: this.run?.run ?? null }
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
function write(context: CanvasRenderingContext2D, told: Told, x: number, y: number, width: number, mark: string) {
  context.save()
  context.beginPath()
  context.rect(x, y, width, STRIP)
  context.clip()
  context.textBaseline = 'middle'
  context.fillStyle = '#ffffff'
  context.font = '600 13px system-ui, sans-serif'
  const time = `${mark}${told.at.toFixed(2)}s`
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
