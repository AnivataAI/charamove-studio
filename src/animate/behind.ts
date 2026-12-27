// What stands behind them in a first draft, until something better is put there: a backdrop for each part of the song,
// the same one whenever it comes again, so that a chorus is seen to be one. In the figures' own colours: a ready scene
// as it comes goes with nobody.

import type { Asked, Step } from './commands.ts'
import type { Film } from './document.ts'
import type { SongPart } from './songParts.ts'
import type { SceneValues } from '../scenes/params.ts'
import { type ReadyScene, readyScene } from '../scenes/ready.ts'
import { newFilm } from './document.ts'
import { sceneTaken } from './sceneSteps.ts'

/** `h` in degrees, `s` and `l` 0 to 1. */
function hsl(h: number, s: number, l: number): string {
  const at = (n: number) => { const k = (n + (((h % 360) + 360) % 360) / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0') }
  return `#${at(0)}${at(8)}${at(4)}`
}

const BINS = 36
/** The colours of a picture so far apart (degrees) are two. */
const APART = 40
const apart = (a: number, b: number) => { const by = Math.abs(a - b) % 360; return Math.min(by, 360 - by) }

/** The hues `data` is mostly in, the most first, each by how much of it there is; skin, black, white and greys are none. */
export function huesOf(data: Uint8ClampedArray): { hue: number, much: number }[] {
  const bins = new Float64Array(BINS)
  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] < 128) continue
    const [r, g, b] = [data[index], data[index + 1], data[index + 2]]
    const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)]
    const spread = most - least
    if (spread < 24) continue
    const hue = 60 * (most === r ? ((g - b) / spread + 6) % 6 : most === g ? (b - r) / spread + 2 : (r - g) / spread + 4)
    if (hue < 42 && most > 190 && spread < 110) continue
    bins[Math.floor(hue / 360 * BINS) % BINS] += spread * spread
  }
  const smooth = Array.from(bins, (value, at) => value + (bins[(at + 1) % BINS] + bins[(at + BINS - 1) % BINS]) / 2)
  const found: { hue: number, much: number }[] = []
  for (const [at, much] of [...smooth.entries()].sort((a, b) => b[1] - a[1])) {
    const hue = (at + 0.5) * 360 / BINS
    if (much > 0 && found.every(other => apart(other.hue, hue) >= APART)) found.push({ hue, much })
  }
  return found
}

/** Where a picture has no colour of its own; and a second is so far from the first, where there is but one. */
const PLAIN = 250
const BESIDE = -50
/** One that is less than so much of the first is hardly seen. */
const SEEN = 0.12

/** Two hues for all of them: of one figure its two, of several the first of each. */
export function twoHues(figures: readonly (readonly { hue: number, much: number }[])[]): [number, number] {
  const own = figures.filter(hues => hues.length > 0)
  if (own.length === 0) return [PLAIN + BESIDE, PLAIN]
  const [first] = own[0]
  const others = [...own.slice(1).map(([one]) => one), ...own[0].slice(1).filter(({ much }) => much > SEEN * first.much)]
  return [first.hue, others.find(({ hue }) => apart(hue, first.hue) >= APART)?.hue ?? first.hue + BESIDE]
}

type Look = readonly [ReadyScene, (a: number, b: number) => SceneValues]
/** What there is for the quiet, the usual and the loud parts: dark, coloured, and bright or full. Each made again is another. */
const LOOKS: readonly (readonly Look[])[] = [
  [
    ['stars', (_, b) => ({ sky: hsl(b, 0.5, 0.1), glow: hsl(b, 0.42, 0.32) })],
    ['rain', (a, b) => ({ night: hsl(b, 0.45, 0.12), light: hsl(a, 0.75, 0.66), other: hsl(b, 0.6, 0.6) })],
  ],
  [
    ['flow', (a, b) => ({ deep: hsl(b, 0.38, 0.3), warm: hsl(a, 0.55, 0.64), cool: hsl(b, 0.5, 0.58), speed: 0.6 })],
    ['flow', (a, b) => ({ deep: hsl(b, 0.45, 0.84), warm: hsl(a, 0.7, 0.86), cool: hsl(b, 0.6, 0.76), speed: 0.6 })],
  ],
  [
    ['rays', (a, b) => ({ ground: hsl(b, 0.5, 0.55), ray: hsl(b, 0.55, 0.62), dot: hsl(a, 0.85, 0.84) })],
    ['petals', (a, b) => ({ sky: hsl(b, 0.5, 0.82), ground: hsl(a, 0.65, 0.92), petal: hsl(a, 0.7, 0.76), count: 140, wind: 2 })],
    ['spectrum', (a, b) => ({ ground: hsl(b, 0.45, 0.88), bar: hsl(a, 0.65, 0.64), second: hsl(b, 0.4, 0.42) })],
  ],
]

/** Whether a draft of `film` may have a backdrop: there is none but those made so before, and where all were taken out there is none again. */
export function mayStand(film: Film): boolean {
  const own = film.segments.filter(({ row }) => row === 'backdrop')
  if (own.some(({ source, locked }) => source !== 'auto' || locked)) return false
  return own.length > 0 || (film.frame.background === newFilm('', '').frame.background && !film.segments.some(({ row, source }) => row === 'her' && source === 'auto'))
}

/** Puts one behind each of `parts`, by how loud they are. `named`: what a ready scene is called in the film. */
export async function behindParts(film: Film, parts: readonly SongPart[], hues: readonly [number, number], take: number, named: (id: ReadyScene) => string): Promise<Step[]> {
  const steps: Step[] = []
  const segments: Asked[] = []
  const chosen = new Map<number, { scene: string, values: SceneValues }>()
  let scenes = film.scenes ?? {}
  for (const { start, end, loud } of parts) {
    let look = chosen.get(loud)
    if (!look) {
      const all = LOOKS[loud]
      const [id, values] = all[take % all.length]
      const scene = await readyScene(id, named(id))
      const taken = sceneTaken({ ...film, scenes }, scene)
      steps.push(...taken.steps)
      scenes = { ...scenes, [taken.id]: scene }
      chosen.set(loud, look = { scene: taken.id, values: values(...hues) })
    }
    segments.push({ row: 'backdrop', kind: 'code', scene: look.scene, values: look.values, start, duration: end - start })
  }
  return [...steps, { do: 'redo', rows: ['backdrop'], segments, all: true }]
}
