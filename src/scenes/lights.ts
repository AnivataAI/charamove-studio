// How scenes light the figures (`light` in guide.md): a backdrop with a sun to one side has her lit from there. Told
// beforehand (told.ts). A light the user puts on her goes before it.

import type { FigureLight, ResolvedFigureLight } from '@myriad-you/figure-player'
import type { Film, Segment } from '../animate/document.ts'
import { endOf } from '../animate/document.ts'
import { Told, toldAt } from './told.ts'

/** What is told each time: how strong, how dark the far side, how much on her outline and over all of her, how much of the outline goes all round her; which way it comes from; its colour and that of the shade. */
export const LIT = 13
/** Where in it the way it comes from is, and where the colours begin. */
const [WAY, COLOURS] = [5, 7]
export interface Lit { told: Float32Array }

const share = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0)

/** What a room told, taken for no more than numbers. */
export function litOf(told: Float32Array): Lit {
  return { told: told.map((value, index) => (index % LIT === WAY || index % LIT === WAY + 1 ? (Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0) : share(value))) }
}

export const lights = new Told<Lit>()

/** How much there is at most of each, in all it told. */
export function mostOf({ told }: Lit): { strength: number, shade: number, rim: number, tint: number } {
  const most = [0, 0, 0, 0]
  for (let at = 0; at < told.length; at += LIT) for (let index = 0; index < 4; index += 1) most[index] = Math.max(most[index], told[at + index])
  const [strength, shade, rim, tint] = most.map(value => Math.round(value * 100) / 100)
  return { strength, shade, rim, tint }
}

const on = (segment: Segment, time: number) => time >= segment.start && time < endOf(segment)
/** How much of `segment` there is at `time`, while it comes or goes. */
const shareOf = (segment: Segment, time: number) => share(Math.min(segment.fadeIn ? (time - segment.start) / segment.fadeIn : 1, segment.fadeOut ? (endOf(segment) - time) / segment.fadeOut : 1))

/** One over the other by so much; `null` is no light, and has no colour and comes from nowhere. */
function over(under: number[] | null, above: number[] | null, much: number): number[] | null {
  if (much <= 0 || (!under && !above)) return under
  if (much >= 1) return above
  const [a, b] = [under ?? above!, above ?? under!]
  return a.map((value, index) => (index < WAY - 1 ? (under ? value : 0) * (1 - much) + (above ? b[index] : 0) * much : value + (b[index] - value) * much))
}

/** So much of a light before her has all its say; with less, what is under it is seen through it. */
const PLAIN = 0.2

/** How the scenes of `film` light her at `time`; null where none does. */
export function lightAt(film: Pick<Film, 'scenes' | 'segments'>, time: number): FigureLight | null {
  if (!lights.any) return null
  const now = film.segments.filter(segment => (segment.row === 'backdrop' || segment.row === 'front') && on(segment, time)).sort((a, b) => a.start - b.start)
  let light: number[] | null = null
  for (const row of ['backdrop', 'front'] as const) {
    for (const segment of now) {
      if (segment.row !== row) continue
      const lit = lights.of(film, segment)
      const told = lit ? toldAt(lit.told, LIT, time - segment.start) : null
      // A backdrop that lights nothing hides one that does; what is before her leaves it.
      if (row === 'backdrop') light = over(light, told, shareOf(segment, time))
      else if (told) light = over(light, told, shareOf(segment, time) * Math.min(1, Math.max(...told.slice(0, WAY - 1)) / PLAIN))
    }
  }
  return light && made(light)
}

const numbers = new WeakMap<Lit, number>()
let last = 0
const numberOf = (lit: Lit) => {
  if (!numbers.has(lit)) numbers.set(lit, last += 1)
  return numbers.get(lit)!
}
const known = new WeakMap<object, { turns: number, by: string }>()

/** What the scenes' light in `film` goes by, over all of it: the same as long as no moment of it is another. */
export function litBy(film: Pick<Film, 'scenes' | 'segments'>): string {
  if (!lights.any) return ''
  const had = known.get(film)
  if (had?.turns === lights.turns) return had.by
  const all = film.segments.flatMap(segment => {
    const lit = segment.row === 'backdrop' || segment.row === 'front' ? lights.of(film, segment) : undefined
    return lit || segment.row === 'backdrop' ? [{ segment, lit }] : []
  })
  const by = all.some(({ lit }) => lit) ? JSON.stringify(all.map(({ segment: { id, row, start, duration, fadeIn, fadeOut }, lit }) => [id, row, start, duration, fadeIn, fadeOut, lit ? numberOf(lit) : 0])) : ''
  known.set(film, { turns: lights.turns, by })
  return by
}

const colour = ([r, g, b]: number[]) => [r, g, b] as const

function made(light: number[]): FigureLight | null {
  const [strength, shade, rim, tint, around, x, y] = light
  if (strength + shade + rim + tint < 0.004) return null
  const [own, dark] = [colour(light.slice(COLOURS, COLOURS + 3)), colour(light.slice(COLOURS + 3, COLOURS + 6))]
  // Between two from opposite sides it comes from nowhere: there is no side to it then.
  const sided = Math.min(1, Math.hypot(x, y))
  return {
    angle: sided < 0.001 ? 90 : Math.atan2(y, x) * 180 / Math.PI,
    key: { strength: strength * 0.8 * sided, color: own, shadow: shade * sided, shadowColor: dark, spread: 1.3, round: 0.9 },
    cast: { strength: shade * 0.6 * sided, hair: Math.min(1, shade * 1.3) * sided },
    rim: { strength: rim, width: 0.007, wrap: 1 - (1 - around) * sided, color: own },
    glow: { strength: rim * 0.35, radius: 0.025, color: own },
    // Toward it, not all the way to it: her own colours are still told from each other.
    grade: { amount: tint, color: colour(own.map(value => 0.4 + 0.6 * value)) },
  }
}

/** A colour of a light, and what there has to be some of for it to be seen. */
const SEEN = { keyColor: ['keyStrength'], keyShadowColor: ['keyShadow'], castHairColor: ['castHair'], rimColor: ['rimStrength'], glowColor: ['glowStrength'], gradeColor: ['gradeAmount'], atmosphereColor: ['bokeh', 'dust'], atmosphereAccent: ['bokeh', 'dust'] } as const
const OF_ALL = ['keyStrength', 'keyShadow', 'castStrength', 'castHair', 'rimStrength', 'glowStrength', 'gradeAmount', 'bokeh', 'dust'] as const

/** So much (`share`) of `from` still, on the way to `to`. A colour nothing is seen of is that of the other. */
export function between(from: Readonly<ResolvedFigureLight>, to: Readonly<ResolvedFigureLight>, share: number): ResolvedFigureLight {
  const some = (light: Readonly<ResolvedFigureLight>, names: readonly (keyof ResolvedFigureLight)[]) => names.some(name => (light[name] as number) > 0)
  const by = (names: readonly (keyof ResolvedFigureLight)[]) => (!some(from, names) ? 0 : !some(to, names) ? 1 : share)
  const mix = (a: number, b: number, much: number) => b + (a - b) * much
  const [a, b, turned] = [Math.atan2(from.towardY, from.towardX), Math.atan2(to.towardY, to.towardX), by(OF_ALL)]
  const angle = b + Math.atan2(Math.sin(a - b), Math.cos(a - b)) * turned
  const all = Object.fromEntries(Object.entries(to).map(([name, value]) => {
    const had = from[name as keyof ResolvedFigureLight]
    return [name, Array.isArray(value) ? value.map((one, index) => mix((had as number[])[index], one, by(SEEN[name as keyof typeof SEEN]))) : mix(had as number, value as number, share)]
  })) as unknown as ResolvedFigureLight
  return { ...all, towardX: Math.cos(angle), towardY: Math.sin(angle), seed: some(from, ['bokeh', 'dust']) ? from.seed : to.seed }
}
