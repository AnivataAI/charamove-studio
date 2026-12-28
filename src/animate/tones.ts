// How dark or light what stands behind the lettering is as the film goes on, so that its colours are chosen to be read
// on it (lettering.ts). The film is looked at small, at the same moments however it is played, so that the words have
// the same colours on the page, in a file and in what an AI is shown.

import type { Backdrops } from './backdrops.ts'
import type { Film, Segment } from './document.ts'
import { codeOf } from '../scenes/code.ts'
import { apart } from '../scenes/steer.ts'
import { fillsAt, opacityAt } from './changing.ts'
import { compose, shareOf } from './compose.ts'
import { endOf, isTune } from './document.ts'
import { behindAt, joins } from './sides.ts'

/** From one time to another; `colour`: a grey, #rrggbb. */
export interface Tone { from: number, to: number, colour: string }
/** Until such a share of a stretch, from the one before; null: the ground of the lettering is seen there. */
type Colours = { until: number, colour: string | null }[]

/** So often (s) what may change is looked at. */
const EVERY = 0.5
/** So many times closer it is looked at where it is suddenly dark or light, for the words to change with it; where it flashes they stay as they are. */
const CLOSER = 8
/** About so long (s) is what is looked at, and kept, at once: of a long one what is known stays so when the rest is not waited for. */
const LONG = 6
/** So high (px) it is looked at. */
const HIGH = 36
/** So many stretches are remembered, or twice those of the film. */
const MOST = 500
/** So far apart (0 to 255) two greys are when one is suddenly the other. */
const SUDDEN = 64
const known = new Map<string, Colours>()
/** The last of the same segments: until they are looked at again as they are now, so that nothing flickers as they are moved or set. */
const last = new Map<string, Colours>()
/** How often something new was learnt. */
let learnt = 0
function keep(map: Map<string, Colours>, key: string, colours: Colours, most: number) {
  map.delete(key)
  map.set(key, colours)
  learnt += 1
  while (map.size > most) map.delete(map.keys().next().value!)
}

/** One that covers the ground of the lettering, as compose.ts sees it. */
const covers = (film: Film, segment: Segment, ...times: number[]) => segment.row === 'backdrop' && !segment.blend && !segment.mask && times.some(time => fillsAt(film, segment, time))

export interface Stretch { from: number, to: number, /** It is looked at so many times, evenly. */ looks: number, /** It goes on from the one before, and into the next. */ on: [boolean, boolean], key: string, alike: string }
/** Whether the words are behind them: then they are under what is in front, too. */
const isUnder = (film: Film) => film.lettering?.place === 'behind'
const cut = new WeakMap<Film['segments'], { film: Film, stretches: Stretch[] }>()

/** When something of `segment` is set, from `from` to `to`: between those it may cover all, and at neither end. */
const keyedIn = ({ start, keys = {} }: Segment, from: number, to: number) => Object.values(keys).flatMap(moments => moments.map(({ at }) => start + at)).filter(at => at > from && at < to)

/** The times with the same pictures under the words, one after another, where a backdrop covers the ground. */
export function stretchesOf(film: Film): Stretch[] {
  const had = cut.get(film.segments)
  if (had && isUnder(had.film) === isUnder(film) && had.film.id === film.id && had.film.scenes === film.scenes && had.film.media === film.media && had.film.frame === film.frame && had.film.seconds === film.seconds && had.film.seed === film.seed) return had.stretches
  const all = film.segments.filter(({ row }) => row === 'backdrop' || (row === 'front' && !isUnder(film)))
  const edges = [...new Set(all.flatMap(segment => [segment.start, endOf(segment)]).map(at => Math.round(Math.min(film.seconds, at) * 1000) / 1000))].sort((a, b) => a - b)
  const { width, height, background } = film.frame
  const heard = shortOf(film.segments.filter(isTune).map(({ start, duration, into, gain, keys, media }) => [start, duration, into, gain, keys, film.media[media!]?.hash, film.media[media!]?.beats]))
  const touching = (one: Segment, from: number, to: number) => one.start < to - 0.001 && endOf(one) > from + 0.001
  const stretches = edges.slice(1).flatMap((to, index): Stretch[] => {
    const from = edges[index]
    const own = all.filter(segment => touching(segment, from, to))
    if (!own.some(segment => covers(film, segment, from, (from + to) / 2, to, ...keyedIn(segment, from, to)))) return []
    // A transition shows what comes after it, too.
    const over = own.filter(segment => joins(film, segment))
    const there = over.length === 0 ? own : all.filter(segment => own.includes(segment) || over.some(({ start, duration }) => touching(segment, start, start + duration)))
    const hashOf = (id: unknown) => (typeof id === 'string' && Object.hasOwn(film.media, id) ? film.media[id].hash : id)
    const what = there.map(({ row, text, look, values, opacity, dim, place, keys, blend, mask, only, media, scene }) => [row, text, look, values && Object.entries(values).map(([name, value]) => [name, hashOf(value)]), opacity, dim, place, keys, blend, hashOf(mask), only, hashOf(media), film.scenes?.[scene!] && codeOf(film.scenes[scene!])])
    const when = there.map(({ start, duration, into, rate, overlap, fadeIn, fadeOut, layer }) => [start, duration, into, fadeIn, fadeOut, layer, ...(rate === undefined && overlap === undefined ? [] : [rate, overlap])])
    const steady = there.every(({ kind, fadeIn, fadeOut, keys }) => (kind === 'picture' || kind === 'text') && !keys && !fadeIn && !fadeOut)
    const parts = steady ? 1 : Math.max(1, Math.round((to - from) / LONG))
    const alike = JSON.stringify([film.id, there.map(({ id }) => id)])
    const key = JSON.stringify([from, to, width, height, background, film.seed, film.seconds, what, when, there.some(({ kind }) => kind === 'code') && heard])
    const at = (part: number) => (part === parts ? to : from + (to - from) * part / parts)
    return Array.from({ length: parts }, (_, part) => ({ from: at(part), to: at(part + 1), looks: steady ? 1 : Math.max(1, Math.round((at(part + 1) - at(part)) / EVERY)), on: [part > 0, part < parts - 1], alike: `${alike}${part}`, key: `${key}${part}` }))
  })
  cut.set(film.segments, { film, stretches })
  return stretches
}

const told = new WeakMap<Stretch[], { learnt: number, tones: Tone[] }>()
/** The tones that are known behind `film`'s lettering, one after another, the same list while nothing is new; where none is, its own ground is seen or it is not known. */
export function tonesOf(film: Film): readonly Tone[] {
  const stretches = stretchesOf(film)
  const had = told.get(stretches)
  if (had?.learnt === learnt) return had.tones
  const tones = stretches.flatMap(({ from, to, key, alike }) => {
    const colours = known.get(key) ?? last.get(alike) ?? []
    const at = (share: number) => (share === 1 ? to : from + share * (to - from))
    return colours.map(({ until, colour }, index) => ({ from: at(index === 0 ? 0 : colours[index - 1].until), to: at(until), colour }))
      .filter((tone): tone is Tone => tone.colour !== null)
  })
  // Learnt of another film: what is made by this list stays.
  const same = had && JSON.stringify(had.tones) === JSON.stringify(tones) ? had.tones : tones
  told.set(stretches, { learnt, tones: same })
  return same
}

type Spans = readonly (readonly [number, number])[]
/** Those that could not be looked at, and when that was: not tried again with each change. */
const failed = new Map<string, number>()
const LATER = 60_000
/** Those not known yet, where they are of use: colours the user chose stay. */
const missing = (film: Film, { spans, again = false }: { spans?: Spans, again?: boolean } = {}) => (film.lettering && !film.lettering.colours
  ? stretchesOf(film).filter(({ from, to, key }) => !known.has(key) && (again || !(performance.now() - failed.get(key)! < LATER)) && (!spans || spans.some(([start, end]) => start < to && end > from)))
  : [])

/** Whether there is something to look at first. */
export const wantsTones = (film: Film): boolean => missing(film).length > 0

/**
 * Looks at what stands behind `film`'s lettering, by `backdrops`; `spans`: only where one of those times is touched.
 * `onLearnt` is told each time some of it is known.
 * What cannot be seen has no tone: the design's own colours stay there; `again`: it is tried even if it could not be lately.
 */
export async function tonesFor(film: Film, backdrops: Backdrops, { signal, onLearnt, ...which }: { signal?: AbortSignal, onLearnt?: () => void, spans?: Spans, again?: boolean } = {}): Promise<void> {
  const stretches = missing(film, which)
  if (stretches.length === 0 || signal?.aborted) return
  // What is under the words alone: without a shot, and nobody there.
  const bare = apart({ ...film, lettering: undefined, fades: undefined, segments: film.segments.filter(({ row }) => row === 'backdrop' || (row === 'front' && !isUnder(film)) || row === 'sound') }, false)
  // What never comes is not waited for once it is not wanted.
  const stopped = new Promise<void>(resolve => { signal?.addEventListener('abort', () => { resolve() }, { once: true }) })
  const page = new OffscreenCanvas(Math.max(1, Math.round(HIGH * film.frame.width / film.frame.height)), HIGH).getContext('2d', { alpha: false, willReadFrequently: true })!
  for (const { from, to, looks, on, key, alike } of stretches) {
    const lookAt = async (share: number): Promise<string | null> => {
      const time = from + share * (to - from)
      await Promise.race([backdrops.ready(bare, time, { run: null, high: HIGH }), stopped])
      signal?.throwIfAborted()
      const behind = behindAt(bare, time)
      if (behind.some(segment => !backdrops.still(segment))) throw new Error('not there')
      compose(page, bare, time, null, backdrops)
      const covered = Math.max(0, ...behind.filter(segment => covers(film, segment, time)).map(segment => shareOf(segment, time) * opacityAt(segment, time)))
      return covered < 0.5 ? null : middleOf(page.getImageData(0, 0, page.canvas.width, page.canvas.height).data)
    }
    const colours: Colours = []
    try {
      // Where it goes on it is looked at on the edge, too: what is sudden there is seen from both sides.
      const shares = [...(on[0] ? [0] : []), ...Array.from({ length: looks }, (_, index) => (index + 0.5) / looks), ...(on[1] ? [1] : [])]
      let sudden = 0
      for (const [index, share] of shares.entries()) {
        const colour = await lookAt(share)
        const [before, since] = [colours.at(-1), shares[index - 1]]
        if (before) before.until = (since + share) / 2
        // Forwards, not by halves: a video is slow to go back in.
        if (before && far(before.colour, colour) > SUDDEN && ++sudden <= Math.max(1, looks / 4)) {
          before.until = share
          for (let step = 1; step < CLOSER; step += 1) {
            const closer = since + (share - since) * step / CLOSER
            const seen = await lookAt(closer)
            if (far(seen, before.colour) < far(seen, colour)) continue
            before.until = closer
            break
          }
        }
        colours.push({ until: 1, colour })
      }
    } catch {
      if (signal?.aborted) return
      failed.set(key, performance.now())
      continue
    }
    const most = Math.max(MOST, 2 * stretchesOf(film).length)
    keep(known, key, colours, most)
    keep(last, alike, colours, most)
    onLearnt?.()
  }
}

/** How far one grey is from another, 0 to 255; it is farthest from none. */
const far = (one: string | null, other: string | null) => (one === null || other === null ? (one === other ? 0 : 255) : Math.abs(parseInt(one.slice(1, 3), 16) - parseInt(other.slice(1, 3), 16)))
/** Of something long a word that is another for another. */
const shortOf = (what: unknown) => [...JSON.stringify(what)].reduce(([one, other], letter) => [Math.imul(one ^ letter.charCodeAt(0), 16777619), Math.imul(other ^ letter.charCodeAt(0), 2654435761) + 1 | 0], [2166136261, 5381]).join()
const linear = (value: number) => (value <= 10.3 ? value / 3294.6 : ((value / 255 + 0.055) / 1.055) ** 2.4)
const coded = (value: number) => Math.round(255 * (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055))
/** The grey that half of a picture is darker than: a small sun does not make a night light. */
export function middleOf(data: Uint8ClampedArray): string {
  const lights: number[] = []
  for (let at = 0; at < data.length; at += 4) lights.push(0.2126 * linear(data[at]) + 0.7152 * linear(data[at + 1]) + 0.0722 * linear(data[at + 2]))
  const grey = coded(lights.sort((a, b) => a - b)[lights.length >> 1]).toString(16).padStart(2, '0')
  return `#${grey}${grey}${grey}`
}
