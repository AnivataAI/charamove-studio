// What stands behind them in a first draft, until something better is put there: a backdrop for each part of the song,
// the same one whenever it comes again, so that a chorus is seen to be one. In the figures' own colours: a ready scene
// as it comes goes with nobody.

import type { Asked, Step } from './commands.ts'
import type { Film, Scene } from './document.ts'
import type { SongPart } from './songParts.ts'
import type { SceneValues } from '../scenes/params.ts'
import { type ReadyScene, readyScene } from '../scenes/ready.ts'
import { MOST_SCENES, newFilm } from './document.ts'
import { sceneTaken } from './sceneSteps.ts'

/** Red, green and blue, 0 to 1 where it is one of the screen's, of a colour `l` light, `c` strong and of the hue `h` (radians): OKLCH, in which those as light and as strong look so, whatever their hue. */
function screenOf(l: number, c: number, h: number): number[] {
  const [a, b] = [c * Math.cos(h), c * Math.sin(h)]
  const [x, y, z] = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b].map(each => each ** 3)
  return [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z]
}
/** `#rrggbb` of it; as strong as the screen can where it cannot so strong. `hue`: degrees. */
export function colour(hue: number, light: number, strong: number): string {
  const h = hue * Math.PI / 180
  let own = screenOf(light, strong, h)
  while (strong > 0.002 && own.some(each => each < -0.001 || each > 1.001)) own = screenOf(light, strong *= 0.94, h)
  return `#${own.map(each => { const at = Math.max(0, Math.min(1, each)); return Math.round(255 * (at <= 0.0031308 ? 12.92 * at : 1.055 * at ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0') }).join('')}`
}
/** The hue of a colour of the screen (0 to 255) as `colour` counts it, and how strong it is. */
function seenAs(rgb: readonly number[]): { hue: number, strong: number } {
  const [r, g, b] = rgb.map(each => { const at = each / 255; return at <= 0.04045 ? at / 12.92 : ((at + 0.055) / 1.055) ** 2.4 })
  const [x, y, z] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt)
  const [across, along] = [1.9779984951 * x - 2.428592205 * y + 0.4505937099 * z, 0.0259040371 * x + 0.7827717662 * y - 0.808675766 * z]
  return { hue: (Math.atan2(along, across) * 180 / Math.PI + 360) % 360, strong: Math.hypot(across, along) }
}

const BINS = 36
/** The colours of a picture so far apart (degrees) are two. */
const APART = 40
const apart = (a: number, b: number) => { const by = Math.abs(a - b) % 360; return Math.min(by, 360 - by) }

export interface Hue { hue: number, /** How much of it there is, by all of the picture. */ much: number }
/** Weaker than this a colour is a grey. */
const GREY = 0.035
/** The hues of skin, and how strong it is at most. */
const [SKIN_FROM, SKIN_TO, SKIN] = [20, 85, 0.085]

/** The hues `data` is mostly in, the most first; skin, black, white and greys are none. */
export function huesOf(data: Uint8ClampedArray): Hue[] {
  const bins = new Float64Array(BINS)
  let all = 0
  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] < 128) continue
    all += 1
    const { hue, strong } = seenAs([data[index], data[index + 1], data[index + 2]])
    if (strong < GREY || (strong < SKIN && hue > SKIN_FROM && hue < SKIN_TO)) continue
    bins[Math.floor(hue / 360 * BINS) % BINS] += strong
  }
  const smooth = Array.from(bins, (value, at) => value + (bins[(at + 1) % BINS] + bins[(at + BINS - 1) % BINS]) / 2)
  const found: Hue[] = []
  for (const [at, much] of [...smooth.entries()].sort((a, b) => b[1] - a[1])) {
    const hue = (at + 0.5) * 360 / BINS
    if (much > 0 && found.every(other => apart(other.hue, hue) >= APART)) found.push({ hue, much: much / all })
  }
  return found
}

/** Where nobody has a colour of their own; and a second is so far from the first, where there is but one. */
const PLAIN = 285
const BESIDE = -55
/** One that is less than so much of the first is hardly seen: a clasp, a stone. */
const SEEN = 0.15

/** The two hues there are most of on all of them together. */
export function twoHues(figures: readonly (readonly Hue[])[]): [number, number] {
  const [first, ...others] = figures.flat().sort((a, b) => b.much - a.much)
  if (!first) return [PLAIN + BESIDE, PLAIN]
  return [first.hue, others.find(({ hue, much }) => much > SEEN * first.much && apart(hue, first.hue) >= APART)?.hue ?? first.hue + BESIDE]
}
/** A dark ground is a night, not mud: of a warm hue it is this one. */
const night = (hue: number) => { const at = (hue + 360) % 360; return at > 190 && at < 330 ? at : 280 }

/** The cooler of two and the other: a cool ground leaves faces and most hair apart from it. */
const cooler = (a: number, b: number) => (apart(a, 270) <= apart(b, 270) ? [a, b] : [b, a]) as readonly [number, number]

/** From the warmer hue and the cooler. */
type Look = readonly [ReadyScene, (warm: number, cool: number) => SceneValues]
/** What there is. A plain ground is neither as light as light hair nor as dark as dark. */
const LOOKS = {
  stars: ['stars', (_, b) => ({ sky: colour(night(b), 0.2, 0.06), glow: colour(night(b), 0.42, 0.1) })],
  rain: ['rain', (a, b) => ({ night: colour(night(b), 0.24, 0.05), light: colour(a, 0.78, 0.12), other: colour(b, 0.68, 0.11) })],
  deep: ['flow', (a, b) => ({ deep: colour(b, 0.46, 0.09), warm: colour(a, 0.76, 0.1), cool: colour(b, 0.66, 0.11), speed: 0.6 })],
  pale: ['flow', (a, b) => ({ deep: colour(b, 0.8, 0.07), warm: colour(a, 0.9, 0.06), cool: colour(b, 0.86, 0.06), speed: 0.6 })],
  rays: ['rays', (a, b) => ({ ground: colour(b, 0.61, 0.13), ray: colour(b, 0.67, 0.125), dot: colour(a, 0.88, 0.08) })],
  petals: ['petals', (a, b) => ({ sky: colour(b, 0.86, 0.06), ground: colour(a, 0.95, 0.03), petal: colour(a, 0.8, 0.11), count: 140, wind: 2 })],
  spectrum: ['spectrum', (a, b) => ({ ground: colour(b, 0.93, 0.035), bar: colour(a, 0.76, 0.12), second: colour(b, 0.55, 0.11) })],
} satisfies Record<string, Look>
/** For the quiet, the usual and the loud parts: a draft made again has the next. In each a loud part is unlike a usual one at a glance: light after dark, or of another kind. */
const SETS: readonly (readonly [Look, Look, Look])[] = [
  [LOOKS.stars, LOOKS.deep, LOOKS.rays],
  [LOOKS.rain, LOOKS.deep, LOOKS.petals],
  [LOOKS.stars, LOOKS.pale, LOOKS.rays],
  [LOOKS.rain, LOOKS.deep, LOOKS.spectrum],
]

/** Whether a draft of `film` may have a backdrop: there is none but those made so before, and where all were taken out there is none again. */
export function mayStand(film: Film): boolean {
  const own = film.segments.filter(({ row }) => row === 'backdrop')
  if (own.some(({ source, locked }) => source !== 'auto' || locked)) return false
  return own.length > 0 || (film.frame.background === newFilm('', '').frame.background && !film.segments.some(({ row, source }) => row === 'her' && source === 'auto'))
}

/** The scenes there are behind the quiet, the usual and the loud parts, of the draft made for the `take`th time. */
export interface Behind { take: number, scenes: readonly Scene[] }
/** `named`: what a ready scene is called in the film. */
export const behindOf = async (take: number, named: (id: ReadyScene) => string): Promise<Behind> => ({ take, scenes: await Promise.all(SETS[take % SETS.length].map(([id]) => readyScene(id, named(id)))) })

/** Puts one behind each of `parts`, by how loud they are; none where the film has no room for more scenes. */
export function behindParts(film: Film, parts: readonly SongPart[], hues: readonly [number, number], { take, scenes: ready }: Behind): Step[] {
  const steps: Step[] = []
  const segments: Asked[] = []
  const [cool, warm] = cooler(...hues)
  const chosen = new Map<number, { scene: string, values: SceneValues }>()
  let scenes = film.scenes ?? {}
  for (const { start, end, loud } of parts) {
    let look = chosen.get(loud)
    if (!look) {
      const taken = sceneTaken({ ...film, scenes }, ready[loud])
      steps.push(...taken.steps)
      scenes = { ...scenes, [taken.id]: ready[loud] }
      chosen.set(loud, look = { scene: taken.id, values: SETS[take % SETS.length][loud as 0 | 1 | 2][1](warm, cool) })
    }
    segments.push({ row: 'backdrop', kind: 'code', scene: look.scene, values: look.values, start, duration: end - start })
  }
  return Object.keys(scenes).length > MOST_SCENES ? [] : [...steps, { do: 'redo', rows: ['backdrop'], segments, all: true }]
}
