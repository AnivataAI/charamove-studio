// What a scene is told of the film it is in, by the scene's own time: its beats, how loud it is, what is said when.

import type { Film, Segment } from '../animate/document.ts'
import type { Levels } from './levels.ts'
import type { Letter, Room, SaidLine, Sheet } from './sense.js'
import { endOf, isTune } from '../animate/document.ts'
import { standsMost } from '../animate/cast.ts'
import { gainAt } from '../animate/changing.ts'
import { roomBeside } from '../animate/lettering.ts'
import { pulseOf } from '../animate/pulse.ts'
import { RATE } from './levels.ts'
import { BANDS } from './sense.js'
import { lettersIn } from './type.js'

const tidy = (value: number) => Math.round(value * 10000) / 10000

/** When a scene's time is 0, seconds into the film. */
export const zeroOf = ({ start, into = 0 }: Pick<Segment, 'start' | 'into'>) => start - into

/** The mouth begins a little before what is heard. */
const SOONER = 0.15

/** The letters of a line, each with when it is said: by how the mouth goes meanwhile, one after another, or where it does not, evenly. */
function lettersOf(line: Segment, mouth: readonly Segment[]): { letters: Letter[], timed: boolean } {
  const letters = lettersIn(line.text!).filter(letter => letter.trim() !== '')
  const said = mouth.filter(({ start, who }) => who === line.who && start >= line.start - SOONER && start < endOf(line))
    .flatMap(({ text, start, duration }) => [...text!].map((_, index, all) => [start + duration * index / all.length, start + duration * (index + 1) / all.length]))
  const at = (share: number) => {
    if (said.length === 0) return line.start + line.duration * share
    const place = Math.min(said.length - 1e-9, share * said.length)
    const [from, to] = said[Math.floor(place)]
    return Math.min(endOf(line), Math.max(line.start, from + (to - from) * (place % 1)))
  }
  return { letters: letters.map((text, index) => ({ text, start: at(index / letters.length), end: at((index + 1) / letters.length) })), timed: said.length > 0 }
}

/** Beside whoever stands in `film`, where they do the longest, or all of the frame where nobody does. */
export function roomsOf(film: Pick<Film, 'segments' | 'seconds' | 'stand' | 'frame' | 'figure'>): Room[] {
  const { width, height } = film.frame
  const free = film.figure ? roomBeside({ ...film, stand: standsMost(film as Film) }, [width, height]) : null
  return (free ?? [{ x: 0, y: 0, w: width, h: height, side: 'all' }]).map(({ x, y, w, h, side = 'all' }) => ({ x: x + w / 2, y: y + h / 2, width: w, height: h, side }))
}

export function sheetOf(film: Pick<Film, 'segments' | 'media' | 'seconds' | 'stand' | 'frame' | 'figure'>, scene: Pick<Segment, 'start' | 'into' | 'duration'>, levels: ReadonlyMap<string, Levels>): Sheet {
  const zero = zeroOf(scene)
  const own = (time: number) => tidy(time - zero)
  const pulse = pulseOf(film)
  const count = Math.ceil(((scene.into ?? 0) + scene.duration) * RATE) + 2
  const rows = { loud: new Uint8Array(count), bands: new Uint8Array(count * BANDS), voice: new Uint8Array(count) }
  for (const segment of film.segments) {
    const { row, kind, start, duration, into = 0, media } = segment
    // What goes with the music does not go with a sound here and there.
    const levelled = isTune({ row, kind }) ? levels.get(media!) : undefined
    if (!levelled) continue
    for (let index = Math.max(0, Math.ceil((start - zero) * RATE)); index < Math.min(count, (start + duration - zero) * RATE); index += 1) {
      const at = Math.round((index / RATE + zero - start + into) * RATE)
      const gain = gainAt(segment, index / RATE + zero)
      const put = (into: Uint8Array, at: number, value = 0) => { into[at] = Math.max(into[at], Math.min(255, value * gain)) }
      if (kind === 'voice') put(rows.voice, index, levelled.loud[at])
      else {
        put(rows.loud, index, levelled.loud[at])
        for (let band = 0; band < BANDS; band += 1) put(rows.bands, index * BANDS + band, levelled.bands[at * BANDS + band])
      }
    }
  }
  const mouth = film.segments.filter(({ row, text }) => row === 'mouth' && text).sort((a, b) => a.start - b.start)
  const lines = film.segments.filter(({ row }) => row === 'caption').sort((a, b) => a.start - b.start).map((line, index): SaidLine => {
    const { letters, timed } = lettersOf(line, mouth)
    return { index, text: line.text!, under: line.under ?? null, strong: line.strong === true, start: own(line.start), end: own(endOf(line)), timed, letters: letters.map(({ text, start, end }) => ({ text, start: own(start), end: own(end) })) }
  })
  return {
    beats: pulse?.beats.map(own) ?? [], bars: pulse?.bars.map(({ start, end, loud }) => ({ start: own(start), end: own(end), loud })) ?? [],
    inBar: pulse?.bar ?? 4, each: pulse?.each ?? 0.5, rate: RATE, lines, rooms: roomsOf(film), ...rows,
  }
}
