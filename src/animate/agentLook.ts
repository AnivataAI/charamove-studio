// What an AI is shown of a film: one moment, or a sheet of moments with what is heard, said and done
// at each written under it. Drawn by a figure of its own, so that the user's view stays where it is.

import type { Bench } from './bench.ts'
import { onceAt } from './atOnce.ts'
import type { Film } from './document.ts'
import type { Sounds } from './sounds.ts'
import { breathe } from '../breathe.ts'
import { loadKey } from '../livliv/toggles.ts'
import { Backdrops } from './backdrops.ts'
import { Scenes } from '../scenes/scenes.ts'
import type { Stopped } from './agentScenes.ts'
import type { Found, Stood } from './checking.ts'
import { laidOn } from './captions.ts'
import { placeOf, shotAt, shotViewAt, shownIn, viewAt } from './camera.ts'
import { captionsWrong, cutOff, cutsApart, endsAt, faceSeen, jumps, mouthAgainst, letteringOver, mouthless, offBeat, seam, shotsWrong, SIDE, stiff, unlike } from './checking.ts'
import type { Who } from './cast.ts'
import { alike, everyone, filmOf, idOf, seenOf, showsOf, standing } from './cast.ts'
import { boundsOf, isTurned, turnedTo } from './turned.ts'
import { onWay } from './entrances.ts'
import { gainAt } from './changing.ts'
import { castFor, compose } from './compose.ts'
import { drawLettering, letteringFor, spansAt } from './lettering.ts'
import { framesOf } from './exportFrames.ts'
import { lineAt } from './lines.ts'
import { loops } from './loop.ts'
import { endOf } from './document.ts'
import type { Run } from './figureRun.ts'
import { momentOf } from './sample.ts'
import { loudness } from './waveform.ts'

export type View = 'whole' | 'her' | 'face'
/** `tries`: the film as it might be, each to be seen at each of the times, in place of the one that is open. */
interface Asked { /** Is given the whole frame of each of the times as it is drawn. */ each?: (index: number, frame: HTMLCanvasElement) => void, times: readonly number[], view: View, /** Whom a view of one is of. */ who?: Who, size: number, tries?: readonly Film[], /** A place in the whole frame, its pixels, to be drawn over it. */ framed?: { x: number, y: number, width: number, height: number }, /** The film as it might be, to be seen alone in place of the open one. */ instead?: Film }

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
 * One that is silent all along beside music is there for her mouth alone, and is heard in that: the finished song.
 */
export function voiceOver(film: Film, sounds: Sounds, mixed = false): ((time: number) => number) | null {
  const voices = film.segments.flatMap(segment => {
    const sound = segment.row === 'sound' && segment.kind === 'voice' && sounds.get(segment.media!)
    return sound ? [{ segment, loud: loudness(sound), silent: segment.gain === 0 && !segment.keys?.gain && film.segments.some(({ kind }) => kind === 'backing') }] : []
  })
  if (voices.length === 0) return null
  return time => Math.max(0, ...voices.filter(({ segment }) => time >= segment.start && time < endOf(segment)).map(({ segment, loud, silent }) => {
    const at = (segment.into ?? 0) + time - segment.start
    const gain = silent ? 1 : gainAt(segment, time)
    return loud.between(Math.max(0, at - 0.03), at + 0.03) * (mixed ? gain : Math.sign(gain))
  }))
}

/** `who`: whose mouth and words. */
export function toldOf(film: Film, sounds: Sounds, time: number, who?: Who): Told {
  const theirs = filmOf(film, who)
  // What is said in the next line of dialogue is not said yet.
  const line = film.action?.lines && lineAt(film, time)
  const [begins, ends] = line ? [line.start, endOf(line)] : [0, Infinity]
  const on = film.segments.filter(segment => time >= segment.start && time < endOf(segment))
  return {
    at: Math.round(time * 1000) / 1000,
    voice: Math.round((voiceOver(film, sounds, true)?.(time) ?? 0) * 100) / 100,
    mouth: momentOf(theirs, time).mouth,
    doing: [
      ...(film.others ? [`seen ${everyone(film).filter(who => shownIn(film, who, time) > 0).map(idOf).join(' ') || 'no one'}`] : []),
      ...on.filter(({ row }) => row === 'show').flatMap(visit => {
        const now = onWay(visit, time)
        return now ? [`${film.others ? `${idOf(visit.who)} ` : ''}${now.out ? 'leaves' : 'enters'} ${now.way}`] : []
      }),
      ...on.filter(({ row }) => row === 'camera').slice(-1).map(({ kind, move, who }) => `shot ${kind}${move ? ` ${move}` : ''}${who ? ` of ${who}` : ''}`),
      ...on.filter(({ row }) => row === 'her').map(({ part, kind, side, amount, who }) => `${film.others ? `${idOf(who)} ` : ''}${part} ${kind}${side ? ` ${side}` : ''} ${amount}`),
    ],
    said: theirs.segments.filter(({ row, text, start }) => row === 'mouth' && text && start > time - 0.6 && start < time + 0.6 && start >= begins && start < ends).map(({ text }) => text).join(''),
  }
}

/** The run of `who` among those of `run`'s film. */
const one = (run: Run, who: Who): Run => run.cast?.get(who) ?? run

/** What of the frame is seen, in its pixels. */
function regionOf(film: Film, view: View, run: Run | null): { x: number, y: number, width: number, height: number } {
  const { frame } = film
  const all = { x: 0, y: 0, width: frame.width, height: frame.height }
  if (view === 'whole' || !run) return all
  const place = placeOf(film, run.size)
  let box = boundsOf(film, place)
  if (view === 'face') {
    const face = run.face
    if (!face) return all
    // Room for her to turn and nod in.
    const scale = place.height / run.size.height
    const side = Math.max(face.width, face.height) * 1.5 * scale
    const at = turnedTo(film, { x: place.x + (face.x + face.width / 2) * scale, y: place.y + (face.y + face.height / 2) * scale })
    box = { x: at.x - side / 2, y: at.y - side / 2, width: side, height: side }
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
  /** `of`: who it is of, as each is loaded. */
  private run: { of: string, run: Run } | null = null
  private leaving: ReturnType<typeof setTimeout> | null = null
  private last: Promise<unknown> = Promise.resolve()

  /** One at a time: she can only be at one moment. */
  look(bench: Bench, ask: Asked): Promise<{ image: { type: string, data: string }, moments: Told[], stopped: Stopped[] }> {
    const look = this.last.then(() => this.draw(bench, ask))
    this.last = look.catch(() => {})
    return look
  }

  private async draw(bench: Bench, { times, view, who, size, tries, framed, instead, each }: Asked) {
    const { film: open, run } = await this.ready(bench, [...instead ? [instead] : [], ...tries ?? []])
    const film = instead ?? open
    // While another look or check went on, another may have been opened.
    if ([film, ...tries ?? []].some(({ id }) => id !== open.id)) throw new Error('film-changed')
    const scenes = new Scenes(bench, { needed: true, patient: true })
    const backdrops = new Backdrops(bench.pictures, bench.videos, (media, moving) => bench.lose(film, media, moving), scenes)
    try {
      // They may stand elsewhere at another of the times: each picture is of where they are then, on as much room as the first.
      const regionAt = (film: Film, time: number) => regionOf(standing(filmOf(film, who), time), view, run && one(run, who))
      const region = regionAt(film, times[0])
      const aspect = region.width / region.height
      // One after another in time: to go back she would have to be moved up to there again. The moments of a try stand side by side.
      const films: Film[] = []
      // She alone, or her face, is looked for where she stands: neither as the shot there sees her, nor as a scene does.
      for (const each of tries ?? [film]) {
        const same = tries?.indexOf(tries.find(({ segments, scenes, words }) => segments === each.segments && scenes === each.scenes && words === each.words)!) ?? -1
        // Their lettering alone is another: their scenes are the same.
        films.push(films[same] ? { ...each, segments: films[same].segments } : await scenes.steered(each, view === 'whole'))
      }
      const shown = times.flatMap((time, at) => films.map((film, index) => ({ film, time: onceAt(film, time), cell: index * times.length + at, mark: tries ? `${index + 1} · ` : '' })))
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
      const scale = Math.min(2, Math.max(...times.map(time => width / regionAt(film, time).width)))
      const whole = document.createElement('canvas')
      whole.width = Math.max(1, Math.round(film.frame.width * scale))
      whole.height = Math.max(1, Math.round(film.frame.height * scale))
      const into = whole.getContext('2d', { alpha: film.action !== undefined })!
      for (const each of run ? run.cast?.keys() ?? [undefined] : []) {
        const [own, theirs] = [one(run!, each), filmOf(films[0], each)]
        own.setFilm(theirs)
        await own.shade(theirs)
      }
      for (const film of films) {
        await letteringFor(film)
        await bench.toned(film, { spans: spansAt(film, times) })
      }
      const moments: Told[] = []
      const stopped: Stopped[] = []
      let part: CanvasRenderingContext2D | undefined
      for (const { film: wanted, time, cell: index, mark } of shown) {
        const seen = view === 'whole' ? wanted : { ...wanted, segments: wanted.segments.filter(({ row }) => row !== 'camera') }
        for (const { run: own, high } of run ? castFor(seen, run, time, whole.height) : []) {
          own.fit(high)
          while (!own.go(time, 12)) await breathe()
        }
        // Each has its lettering designed first, which takes a while.
        if (tries) await breathe()
        if (bench.film?.id !== film.id) throw new Error('film-changed')
        await backdrops.ready(seen, time, { run, high: whole.height }).catch(error => { throw bench.film?.id === film.id ? error : new Error('film-changed') })
        for (const { id, kind } of seen.segments) {
          const trouble = kind === 'code' && scenes.known(id)?.trouble
          if (trouble && !stopped.some(({ segment }) => segment === id)) stopped.push({ segment: id, at: time, trouble })
        }
        compose(into, seen, time, run, backdrops)
        each?.(index, whole)
        const [x, y] = [index % across * (width + GAP), Math.floor(index / across) * (height + strip + GAP)]
        const region = regionAt(wanted, time)
        const near = Math.min(width / region.width, height / region.height)
        const [w, h] = [region.width * near, region.height * near]
        const [left, top] = [x + (width - w) / 2, y + (height - h) / 2]
        if (film.action) {
          // On nothing, dark hair and light would be lost against the sheet.
          context.fillStyle = '#84868c'
          context.fillRect(x, y, width, height)
        }
        context.drawImage(whole, region.x * scale, region.y * scale, region.width * scale, region.height * scale, left, top, w, h)
        // The corner its mark is in is not in a part of the frame: that part has it too.
        const signer = run && one(run, who)
        if (view !== 'whole' && signer?.sign) {
          part ??= Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!
          part.drawImage(sheet, x, y, width, height, 0, 0, width, height)
          signer.sign(part, film, time, true)
          context.drawImage(part.canvas, x, y)
        }
        if (framed) {
          const put = (px: number, py: number): [number, number] => [left + (px - region.x) * near, top + (py - region.y) * near]
          drawFrame(context, put(framed.x, framed.y), put(framed.x + framed.width, framed.y + framed.height))
        }
        const told = toldOf(film, bench.sounds, time, who)
        // Where a scene takes the camera, no row says how near it is.
        const [taken, shot] = [viewAt(film, time, run), shotViewAt(film, time, run)]
        const { hand, beat } = shotAt(film, time) ?? {}
        if (!hand && !beat && (taken.width !== shot.width || taken.x !== shot.x || taken.y !== shot.y)) told.doing.push(`camera ${Math.round(film.frame.width / taken.width * 100) / 100}x`)
        if (taken.roll) told.doing.push(`leaning ${Math.round(taken.roll * 10) / 10}°`)
        moments.push(told)
        if (strip) write(context, told, x, y + height, width, mark)
      }
      return { image: await jpeg(sheet), moments, stopped }
    } finally {
      backdrops.dispose()
      this.leaving = setTimeout(() => this.drop(), KEPT)
    }
  }

  /** Goes through the film from `from` to `to`, and tells what may be wrong there. Takes a while for a long one. */
  check(bench: Bench, ask: { from: number, to: number, who?: Who, signal?: AbortSignal, instead?: Film }): Promise<Found[]> {
    const check = this.last.then(() => this.measure(bench, ask))
    this.last = check.catch(() => {})
    return check
  }

  private async measure(bench: Bench, { from, to, who, signal, instead }: { from: number, to: number, who?: Who, signal?: AbortSignal, instead?: Film }): Promise<Found[]> {
    const { film: open, run: first } = await this.ready(bench, instead ? [instead] : [])
    const whole = instead ?? open
    if (whole.id !== open.id) throw new Error('film-changed')
    if (!first) throw new Error('no-figure')
    // One of them, as if alone.
    const [film, run] = [filmOf(whole, who), one(first, who)]
    try {
      run.fit(CHECKED)
      // How she moves is the same in any light; a glow would lie over where she is cut off.
      const unlit = alike(film, { ...film, segments: film.segments.filter(({ part, kind }) => part !== 'light' && kind !== 'code').map(segment => (segment.lights ? { ...segment, lights: undefined } : segment)) })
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
      const placeAt = (time: number) => placeOf(standing(film, time), run.size)
      const places = [placeAt(from), ...showsOf(whole, who).filter(({ start }) => start > from && start < to).map(({ start }) => placeAt(start))]
      const wide = Math.max(2, Math.ceil(SIDE * run.canvas.width))
      const strip = new OffscreenCanvas(wide, run.canvas.height).getContext('2d', { willReadFrequently: true })!
      const ends = (side: 'left' | 'right', place: { y: number, height: number }, view: { y: number, height: number }) => {
        const { width, height } = run.canvas
        strip.clearRect(0, 0, wide, height)
        strip.drawImage(run.canvas, side === 'left' ? 0 : width - wide, 0, wide, height, 0, 0, wide, height)
        const found = endsAt(strip.getImageData(0, 0, wide, height), side)
        // Not what is above what is seen or below it.
        return found.fill(0, 0, Math.max(0, Math.ceil((view.y - place.y) / place.height * height))).fill(0, Math.max(0, Math.floor((view.y + view.height - place.y) / place.height * height)))
      }
      const raised = film.segments.filter(({ part }) => part === 'gesture')
      const shown = raised.length === 0 ? [] : [...(places.some(place => place.x + SIDE * place.width > 0) ? ['left' as const] : []), ...(places.some(place => place.x + (1 - SIDE) * place.width < film.frame.width) ? ['right' as const] : [])]
      const still: Record<'left' | 'right', Uint8Array> = { left: new Uint8Array(run.canvas.height), right: new Uint8Array(run.canvas.height) }
      if (shown.length > 0) {
        run.setFilm({ ...film, segments: [] })
        await at(0)
        for (const side of shown) still[side] = ends(side, places[0], places[0])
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
        const view = shotViewAt(film, time, run)
        const place = placeAt(time)
        // Turned, or mirrored, the sides of her picture are not at the sides she is seen at.
        if (isTurned(standing(film, time))) continue
        for (const side of shown) {
          const edge = place.x + (side === 'left' ? 0 : place.width)
          if (edge > view.x && edge < view.x + view.width && shownIn(whole, who, time) > 0) cut.push({ time, side, ends: ends(side, place, view) })
        }
      }
      // Another's voice is no fault of one who only listens to it.
      const sings = who === undefined || film.segments.some(segment => segment.row === 'mouth' || (segment.kind === 'voice' && segment.who === who))
      const loud = sings ? voiceOver(film, bench.sounds) : null
      const on = showsOf(whole, who)
      const moves = [...jumps(film, stood), ...(loud ? stiff(film, from, to, loud) : []), ...mouthAgainst(stood, loud, film.segments), ...cutOff(film, still, cut), ...offBeat(film, from, to)]
      const found = [
        ...moves.filter(({ from, to }) => on.length === 0 || on.some(each => each.start <= to && endOf(each) >= from)),
        ...mouthless(whole, who, singer => voiceOver({ ...whole, segments: whole.segments.filter(({ kind, who }) => kind === 'backing' || (kind === 'voice' && who === singer)) }, bench.sounds), from, to),
        ...captionsWrong(film, from, to, segment => laidOn(small, film, segment), time => faceSeen(film, time, run, who)), ...shotsWrong(film, from, to, run, who), ...cutsApart(whole, from, to),
      ]
      if (film.lettering && film.lettering.place !== 'behind') {
        await letteringFor(film)
        const { width, height } = film.frame
        const page = new OffscreenCanvas(LETTERED, Math.round(LETTERED * height / width)).getContext('2d', { willReadFrequently: true })!
        // The letters are looked for a caption at a time, so that the page goes on.
        for (const caption of film.segments.filter(({ row }) => row === 'caption')) {
          await breathe()
          if (signal?.aborted) throw new Error('stopped')
          found.push(...letteringOver({ ...film, segments: [caption] }, from, to, (time) => {
            const face = faceSeen(film, time, run, who)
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
  private async ready(bench: Bench, others: readonly Film[] = []): Promise<{ film: Film, run: Run | null }> {
    if (this.leaving !== null) clearTimeout(this.leaving)
    this.leaving = null
    await Promise.all([bench.loaded(), bench.loadMedia(others)])
    const { film } = bench
    if (!film) throw new Error('no-film')
    await Promise.all([film, ...others].map(each => bench.lit(each)))
    // It may have been another by then.
    if (bench.film?.id !== film.id) throw new Error('film-changed')
    if (!bench.complete) throw new Error('figure-not-ready')
    const all = everyone(film)
    const of = all.map(who => `${idOf(who)} ${loadKey(bench.member(who))}`).join()
    if (this.run?.of !== of || [...this.run.run.cast?.values() ?? [this.run.run]].some(({ gone }) => gone)) {
      this.drop()
      const cast = new Map<Who, Run>()
      try {
        for (const who of all) cast.set(who, await bench.member(who)!.make())
      } catch (error) {
        for (const run of cast.values()) run.dispose()
        throw error
      }
      if (cast.size > 1) for (const run of cast.values()) run.cast = cast
      const run = cast.get(undefined)
      if (run) this.run = { of, run }
    }
    return { film, run: this.run?.run ?? null }
  }

  private drop() {
    if (this.run) for (const run of this.run.run.cast?.values() ?? [this.run.run]) run.dispose()
    this.run = null
  }

  /** Lets go of its figures, unless they are looked at right now. */
  leave() {
    if (this.leaving === null) return
    clearTimeout(this.leaving)
    this.leaving = null
    this.drop()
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
