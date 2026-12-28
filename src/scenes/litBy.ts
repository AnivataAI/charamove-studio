// The light that a picture or a video behind the figures would throw on them: which way it comes from, its colour and
// that of the shade. A picture is looked at once, a video at the same moments however it is played, so that she is lit
// the same on the page, in a file and in what an AI is shown.

import type { Film, Segment } from '../animate/document.ts'
import { roundOf, seenIn } from '../animate/document.ts'

/** Numbers for each time, as lights.ts has them. */
const MANY = 13
/** It is looked at so small. */
export const [WIDE, HIGH] = [32, 18]
/** So often (s) a video is looked at, and so much of it (s) at once: only what the film shows of it. */
const [OFTEN, PART] = [0.5, 10]
const EACH = PART / OFTEN

/** MANY numbers for each time, OFTEN after another, from the beginning of the part to its end. */
export type PictureLight = readonly number[]

/** Which part of a video, `seconds` long, is shown at `at` of it; adding up times leaves a little too little. */
const partAt = (at: number, seconds: number) => Math.min(Math.ceil(seconds / PART - 1e-9) - 1, Math.floor(at / PART + 1e-9))

/** Which parts of its picture or video, `seconds` long, `segment` shows; a video goes round. */
export function partsOf(segment: Pick<Segment, 'kind' | 'into' | 'duration' | 'rate' | 'overlap'>, seconds = 0): number[] {
  const { kind, into = 0, duration, rate = 1 } = segment
  if (kind !== 'video' || !(seconds > 0)) return [0]
  const parts = new Set<number>()
  const all = Math.ceil(seconds / PART - 1e-9)
  const round = roundOf(seconds, segment)
  // How far it goes before another part is seen.
  for (let at = 0; parts.size < all && (at === 0 || at < duration * rate);) {
    const { at: now, out } = seenIn(segment, into + at, seconds)
    const part = partAt(now, seconds)
    parts.add(part)
    // Its last seconds are fewer than PART.
    if (out) for (const each of [out.at, seconds]) parts.add(partAt(each, seconds))
    at += Math.max(0.001, Math.min((part + 1) * PART, out ? seconds - round : round) - now)
  }
  return [...parts]
}

/** When a video is looked at for `part` of it: a little before and after it too, to go by what is next to it. */
export const timesOf = (part: number, seconds: number): number[] => Array.from({ length: EACH + 1 + 2 * BESIDE }, (_, index) => Math.max(0, Math.min(seconds - 0.05, part * PART + (index - BESIDE) * OFTEN)))
const BESIDE = 2

const bounded = (value: number) => Math.max(0, Math.min(1, value))

/** The light of one moment; `data`: WIDE by HIGH pixels, four numbers each. */
export function lightOf(data: Uint8ClampedArray): number[] {
  const all = Array.from({ length: WIDE * HIGH }, (_, index) => {
    const [r, g, b] = [0, 1, 2].map(each => (data[index * 4 + each] / 255) ** 2.2)
    return { rgb: [r, g, b], light: 0.2126 * r + 0.7152 * g + 0.0722 * b, x: (index % WIDE + 0.5) / WIDE * 2 - 1, y: 1 - (Math.floor(index / WIDE) + 0.5) / HIGH * 2 }
  }).sort((a, b) => a.light - b.light)
  const many = all.length
  const mean = (some: typeof all, of: (each: typeof all[number]) => number) => some.reduce((sum, each) => sum + of(each), 0) / some.length
  const middle = all[many >> 1].light
  const bright = mean(all.slice(-Math.round(many * 0.12)), each => each.light)
  const night = bounded(1 - mean(all, each => each.light) / 0.25)
  const contrast = bounded((bright - middle) / (bright + middle + 0.02) * 1.15)
  // It comes from where it is brighter than in most places. What is bright below is mostly a floor or a table that is lit itself.
  let [x, y, sum] = [0, 0, 0]
  for (const each of all) {
    const much = Math.max(0, each.light - middle) * (each.y > 0 ? 1 : 0.25)
    x += much * each.x
    y += much * each.y
    sum += much
  }
  const from = Math.atan2(0.35 + (sum ? y / sum : 0), (sum ? x / sum : 0) * 2.4)
  // A lamp is white in its middle: its colour is about that, and where there is most of it.
  const lamp = all.slice(-Math.round(many * 0.25), -Math.round(many * 0.03))
  const strong = ({ rgb }: typeof all[number]) => { const most = Math.max(...rgb, 1e-4); return 0.15 + (most - Math.min(...rgb)) / most }
  const own = [0, 1, 2].map(each => mean(lamp, one => one.rgb[each] * strong(one)))
  const low = [0, 1, 2].map(each => mean(all.slice(0, Math.round(many * 0.35)), one => one.rgb[each]) + 0.15 * mean(all, one => one.rgb[each]))
  /** As bright as `to`, as the page writes it. */
  const seen = (rgb: number[], to: number) => rgb.map(value => bounded(Math.max(...rgb) < 1e-4 ? to : value / Math.max(...rgb) * to) ** (1 / 2.2))
  const much = Math.max(...own) < 1e-4 ? 0 : (Math.max(...own) - Math.min(...own)) / Math.max(...own)
  return [
    0.2 + 0.4 * contrast, 0.2 + 0.25 * contrast + 0.4 * night, 0.25 + 0.5 * contrast * (0.5 + 0.5 * night), 0.1 + 0.25 * much + 0.15 * night, 0.15,
    Math.cos(from), Math.sin(from), ...seen(own, 1), ...seen(low, 0.2 - 0.17 * night),
  ].map(value => Math.round(value * 1000) / 1000)
}

/** The light of a part by what was seen at `timesOf`, each with some of those next to it: what flickers in the picture does not shake her. */
export const smoothed = (lights: readonly number[][]): PictureLight => lights.slice(BESIDE, -BESIDE).flatMap((_, at) => {
  const near = lights.slice(at, at + 2 * BESIDE + 1).map((light, index) => ({ light, much: BESIDE + 1 - Math.abs(index - BESIDE) }))
  const sum = near.reduce((all, { much }) => all + much, 0)
  return Array.from({ length: MANY }, (_, index) => Math.round(near.reduce((all, { light, much }) => all + light[index] * much, 0) / sum * 1000) / 1000)
})

const held = new Map<string, PictureLight>()
/** What the light of `part` of `film`'s picture or video `id` goes by: what it is, and how much of it is seen in the frame. */
export const keyOf = ({ frame, media }: Pick<Film, 'frame' | 'media'>, id: string, part = 0): string => `${media[id].hash} ${Math.round(frame.width / frame.height * 100)} ${part}`
/** How often one more was known. */
export let looks = 0
/** Keeps the light of `key`: that is always the same. */
export function hold(key: string, light: PictureLight): void {
  held.set(key, light)
  looks += 1
}
/** The light of `key`; undefined while it was not looked at. */
export const heldOf = (key: string): PictureLight | undefined => held.get(key)

/** The light `into` seconds from the beginning of `film`'s picture or video `id`; undefined while it was not looked at there. */
export function pictureLightAt(film: Pick<Film, 'frame' | 'media'>, id: string, into: number): number[] | undefined {
  const { kind, seconds = 0 } = film.media[id]
  const around = kind === 'video' && seconds > 0
  // At the very end of what is shown the next part may be meant already, that nobody looked at.
  const [found] = [0, -1e-6, 1e-6].flatMap(off => {
    const at = around ? (into + off + seconds) % seconds : 0
    const part = around ? partAt(at, seconds) : 0
    const told = held.get(keyOf(film, id, part))
    return told ? [{ at, part, told }] : []
  })
  if (!found) return undefined
  const { at, part, told } = found
  const last = told.length / MANY - 1
  const by = Math.min(last, Math.max(0, at - part * PART) / OFTEN)
  const [a, b] = [Math.floor(by), Math.min(last, Math.floor(by) + 1)]
  return Array.from({ length: MANY }, (_, index) => told[a * MANY + index] + (told[b * MANY + index] - told[a * MANY + index]) * (by - a))
}
