// How scenes light the figures (`light` in guide.md): a backdrop with a sun to one side has her lit from there. Told
// beforehand (told.ts). A light the user puts on her goes before it.

import type { FigureLight, ResolvedFigureLight } from '@myriad-you/figure-player'
import type { Film, Segment } from '../animate/document.ts'
import { endOf, gone, seenIn } from '../animate/document.ts'
import { idOf, ofWhom } from '../animate/cast.ts'
import { fillsAt, opacityAt } from '../animate/changing.ts'
import { behindAt, onlyOf } from '../animate/sides.ts'
import { heldOf, keyOf, looks, partsOf, pictureLightAt } from './litBy.ts'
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

const dark = new WeakMap<Lit, boolean>()
/** Whether it lights nothing at any time. */
function isDark(lit: Lit): boolean {
  const had = dark.get(lit) ?? Object.values(mostOf(lit)).every(value => value === 0)
  dark.set(lit, had)
  return had
}

/** How much of `segment` there is at `time`, while it comes or goes. */
const shareOf = (segment: Segment, time: number) => share(Math.min(segment.fadeIn ? (time - segment.start) / segment.fadeIn : 1, segment.fadeOut ? (endOf(segment) - time) / segment.fadeOut : 1))

/** One over the other by so much; `null` is no light, and has no colour and comes from nowhere. */
function over(under: number[] | null, above: number[] | null, much: number): number[] | null {
  if (much <= 0 || (!under && !above)) return under
  if (much >= 1) return above
  const [a, b] = [under ?? above!, above ?? under!]
  return a.map((value, index) => (index < WAY - 1 ? (under ? value : 0) * (1 - much) + (above ? b[index] : 0) * much : value + (b[index] - value) * much))
}

/** So much of a light before her has all its say; with less, what is under it is seen through it: one that dies away does not leave her dark. */
const PLAIN = 0.5

/** Whether `segment` is for whom `film` is of: one before them may be for another figure alone. */
const isFor = (film: Pick<Film, 'scenes'>, segment: Segment) => { const only = onlyOf(film, segment); return only === undefined || only === idOf(ofWhom(film as Film)) }

/** How the scenes of `film` light her at `time`; null where none does. */
export function lightAt(film: Pick<Film, 'frame' | 'media' | 'scenes' | 'segments'>, time: number): FigureLight | null {
  if (!lights.any && !film.segments.some(({ lights }) => lights)) return null
  let light: number[] | null = null
  // Not by what they do to the picture: of one layer the light of the one that begins later goes before.
  const front = film.segments.filter(segment => segment.row === 'front' && isFor(film, segment) && time >= segment.start && time < endOf(segment)).sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0) || a.start - b.start)
  for (const segment of [...behindAt(film, time), ...front]) {
    const lit = lights.of(film, segment)
    const told = lit && !isDark(lit) ? toldAt(lit.told, LIT, time - segment.start) : null
    const own = byPicture(film, segment, time)
    const much = shareOf(segment, time) * opacityAt(segment, time)
    // What lights nothing leaves the light of what is under it, but a picture hides it.
    if (own) light = over(light, over(hides(film, segment, time) ? null : light, own, segment.lights!), much)
    else if (hides(film, segment, time)) light = over(light, null, much)
    else if (told) light = over(light, told, segment.row === 'front' ? much * Math.min(1, Math.max(...told.slice(0, WAY - 1)) / PLAIN) : much)
  }
  return light && made(light)
}

/** What the picture, or the video, of `segment` throws on her at `time`, all of it. */
function byPicture(film: Pick<Film, 'frame' | 'media'>, segment: Segment, time: number): number[] | undefined {
  const { seconds, kind } = (segment.lights && film.media[segment.media!]) || {}
  if (!kind) return undefined
  const at = gone(segment, time)
  const { out } = kind === 'video' && seconds ? seenIn(segment, at, seconds) : {}
  if (!out) return pictureLightAt(film, segment.media!, at)
  const [now, was] = [seenIn(segment, at, seconds!).at, out.at].map(each => pictureLightAt(film, segment.media!, each))
  return now && was ? now.map((value, index) => value + (was[index] - value) * out.share) : now ?? was
}

/** Whether `segment` is a picture, or a video, over what lights her. */
const mayHide = ({ row, kind, blend, mask }: Segment) => row === 'backdrop' && kind !== 'code' && !blend && !mask
const hides = (film: Pick<Film, 'frame' | 'media'>, segment: Segment, time: number) => mayHide(segment) && fillsAt(film, segment, time)

const marks = new WeakMap<Lit, string>()
/** The same for all that tell the same. */
function markOf(lit: Lit): string {
  const had = marks.get(lit)
  if (had) return had
  let [one, other] = [0x811c9dc5, 0]
  for (const bits of new Uint32Array(lit.told.buffer, lit.told.byteOffset, lit.told.length)) {
    one = Math.imul(one ^ bits, 0x01000193)
    other = Math.imul(other ^ (bits >>> 7) ^ one, 0x5bd1e995) + 1 | 0
  }
  const mark = `${lit.told.length}.${one >>> 0}.${other >>> 0}`
  marks.set(lit, mark)
  return mark
}

/** All that lights her in a film, or hides what does: what it goes by, and from when to when it is on. */
export type Lighting = ReadonlyMap<string, { from: number, to: number, lit: boolean }>
const known = new WeakMap<object, { turns: string, all: Lighting }>()

export function lightingOf(film: Pick<Film, 'frame' | 'media' | 'scenes' | 'segments'>): Lighting {
  const had = known.get(film)
  const turns = `${lights.turns} ${looks}`
  if (had?.turns === turns) return had.all
  const all = new Map<string, { from: number, to: number, lit: boolean }>()
  const begun = new Map<string, number>()
  for (const segment of film.segments) {
    if ((segment.row !== 'backdrop' && segment.row !== 'front') || !isFor(film, segment)) continue
    const lit = lights.of(film, segment)
    // Of two of a layer that begin at once, the later in the film is on top.
    const place = `${segment.row} ${segment.layer ?? 0} ${segment.start}`
    const nth = begun.get(place) ?? 0
    begun.set(place, nth + 1)
    const by = segment.lights && film.media[segment.media!] ? partsOf(segment, film.media[segment.media!].seconds).map(part => keyOf(film, segment.media!, part)).filter(key => heldOf(key)) : []
    const own = by.length > 0 ? [segment.lights, segment.into, by, segment.rate, segment.overlap] : null
    if (lit || own || mayHide(segment)) all.set(JSON.stringify([place, nth, segment.duration, segment.fadeIn, segment.fadeOut, segment.opacity, segment.place, segment.keys, mayHide(segment), (lit && markOf(lit)) || own]), { from: segment.start, to: endOf(segment), lit: !!lit || !!own })
  }
  known.set(film, { turns, all })
  return all
}

/** When the scenes light her otherwise in one than in the other; nowhere, where none lights her in either. */
export function litApart(one: Lighting, other: Lighting): { from: number, to: number }[] {
  if (one === other || ![...one.values(), ...other.values()].some(({ lit }) => lit)) return []
  return [...[...one].filter(([by]) => !other.has(by)), ...[...other].filter(([by]) => !one.has(by))].map(([, when]) => when)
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

/** What there is of each colour of a light. */
const MUCH: Partial<Record<keyof ResolvedFigureLight, readonly (keyof ResolvedFigureLight)[]>> = { keyColor: ['keyStrength'], keyShadowColor: ['keyShadow'], castHairColor: ['castHair'], rimColor: ['rimStrength'], glowColor: ['glowStrength'], gradeColor: ['gradeAmount'], atmosphereColor: ['bokeh', 'dust'], atmosphereAccent: ['bokeh', 'dust'] }
/** What has a side to it. */
const SIDED = ['keyStrength', 'keyShadow', 'castStrength', 'castHair', 'rimStrength'] as const

/** So much (`share`) of `from` still, on the way to `to`. Each colour, and the side it comes from, by how much there is of it in either. */
export function between(from: Readonly<ResolvedFigureLight>, to: Readonly<ResolvedFigureLight>, share: number): ResolvedFigureLight {
  const much = (light: Readonly<ResolvedFigureLight>, names: readonly (keyof ResolvedFigureLight)[]) => Math.max(...names.map(name => light[name] as number))
  /** The share of `from` in what goes by `names`. */
  const by = (names: readonly (keyof ResolvedFigureLight)[]) => {
    const [a, b] = [much(from, names) * share, much(to, names) * (1 - share)]
    return a + b > 0 ? a / (a + b) : share
  }
  const mix = (a: number, b: number, part: number) => b + (a - b) * part
  const all = Object.fromEntries(Object.entries(to).map(([name, value]) => {
    const [had, names] = [from[name as keyof ResolvedFigureLight], MUCH[name as keyof ResolvedFigureLight]]
    return [name, Array.isArray(value) ? value.map((one, index) => mix((had as number[])[index], one, by(names!))) : mix(had as number, value as number, share)]
  })) as unknown as ResolvedFigureLight
  const side = by(SIDED)
  const [x, y] = [mix(from.towardX, to.towardX, side), mix(from.towardY, to.towardY, side)]
  // As in `made`: from opposite sides, for a moment from none.
  const sided = Math.min(1, Math.hypot(x, y))
  for (const name of ['keyStrength', 'keyShadow', 'castStrength', 'castHair'] as const) all[name] *= sided
  return { ...all, rimWrap: 1 - (1 - all.rimWrap) * sided, ...(sided < 0.001 ? { towardX: 0, towardY: -1 } : { towardX: x / sided, towardY: y / sided }), seed: much(from, ['bokeh', 'dust']) > 0 ? from.seed : to.seed }
}
