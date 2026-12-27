// The light that a picture or a video behind the figures would throw on them: which way it comes from, its colour and
// that of the shade. A picture is looked at once, a video at the same moments however it is played, so that she is lit
// the same on the page, in a file and in what an AI is shown.

import type { Film } from '../animate/document.ts'

/** Numbers for each time, as lights.ts has them. */
const MANY = 13
/** It is looked at so small. */
export const [WIDE, HIGH] = [32, 18]
/** So often (s) at the most, and so many times in all. */
const [OFTEN, TIMES] = [0.5, 240]

/** `told`: MANY numbers for each time, `every` so many seconds of it. */
export interface PictureLight { every: number, told: number[] }

/** When a video of so many seconds is looked at. */
export function looksAt(seconds: number): { every: number, times: number[] } {
  const every = Math.max(OFTEN, seconds / TIMES)
  return { every, times: Array.from({ length: Math.max(1, Math.ceil(seconds / every - 1e-6)) }, (_, index) => index * every) }
}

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

/** The lights of one moment after another, each with some of those next to it: what flickers in the picture does not shake her. */
export function smoothed(lights: readonly number[][]): number[] {
  return lights.flatMap((_, at) => {
    const near = [-2, -1, 0, 1, 2].flatMap(by => (lights[at + by] ? [{ light: lights[at + by], much: 3 - Math.abs(by) }] : []))
    const sum = near.reduce((all, { much }) => all + much, 0)
    return Array.from({ length: MANY }, (_, index) => Math.round(near.reduce((all, { light, much }) => all + light[index] * much, 0) / sum * 1000) / 1000)
  })
}

const held = new Map<string, PictureLight>()
/** What the light of `film`'s picture or video `id` goes by: what it is, how much of it is seen in the frame, and what is seen through it. */
export const keyOf = ({ frame, media }: Pick<Film, 'frame' | 'media'>, id: string): string => `${media[id].hash} ${Math.round(frame.width / frame.height * 100)}${media[id].kind === 'picture' ? ` ${frame.background}` : ''}`
/** How often one more was known. */
export let looks = 0
/** Keeps the light of `key`: that is always the same. */
export function hold(key: string, light: PictureLight): void {
  held.set(key, light)
  looks += 1
}
/** The light of `key`; undefined while it was not looked at. */
export const heldOf = (key: string): PictureLight | undefined => held.get(key)

/** How it is `into` seconds from the beginning of the picture; one that goes round begins again. */
export function pictureLightAt({ every, told }: PictureLight, into: number, seconds = Infinity): number[] {
  const last = told.length / MANY - 1
  const at = Math.max(0, Math.min(last, (Number.isFinite(seconds) && seconds > 0 ? into % seconds : 0) / every))
  const [a, b] = [Math.floor(at), Math.min(last, Math.floor(at) + 1)]
  return Array.from({ length: MANY }, (_, index) => told[a * MANY + index] + (told[b * MANY + index] - told[a * MANY + index]) * (at - a))
}
