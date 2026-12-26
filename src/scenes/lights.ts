// How scenes light the figures (`light` in guide.md): a backdrop with a sun to one side has her lit from there. Told
// beforehand (told.ts). A light the user puts on her goes before it.

import type { FigureLight } from '@myriad-you/figure-player'
import type { Film, Segment } from '../animate/document.ts'
import { endOf } from '../animate/document.ts'
import { Told, toldAt } from './told.ts'

/** What is told each time: how strong, how dark the far side, how much on her outline and over all of her; which way it comes from; its colour and that of the shade. */
export const LIT = 12
export interface Lit { told: Float32Array }

const share = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0)

/** What a room told, taken for no more than numbers. */
export function litOf(told: Float32Array): Lit {
  return { told: told.map((value, index) => (index % LIT === 4 || index % LIT === 5 ? (Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0) : share(value))) }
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
  return a.map((value, index) => (index < 4 ? (under ? value : 0) * (1 - much) + (above ? b[index] : 0) * much : value + (b[index] - value) * much))
}

/** How the scenes of `film` light her at `time`; null where none does. */
export function lightAt(film: Pick<Film, 'scenes' | 'segments'>, time: number): FigureLight | null {
  if (!lights.any) return null
  const now = film.segments.filter(segment => (segment.row === 'backdrop' || segment.row === 'front') && on(segment, time)).sort((a, b) => a.start - b.start)
  let light: number[] | null = null
  for (const row of ['backdrop', 'front'] as const) {
    for (const segment of now) {
      if (segment.row !== row) continue
      const lit = lights.of(film, segment)
      // A backdrop that lights nothing hides one that does; what is before her leaves it.
      if (!lit && row === 'front') continue
      light = over(light, lit ? toldAt(lit.told, LIT, time - segment.start) : null, shareOf(segment, time))
    }
  }
  return light && made(light)
}

const colour = ([r, g, b]: number[]) => [r, g, b] as const

function made(light: number[]): FigureLight | null {
  const [strength, shade, rim, tint, x, y] = light
  if (strength + shade + rim + tint < 0.004) return null
  const [own, dark] = [colour(light.slice(6, 9)), colour(light.slice(9, 12))]
  return {
    angle: Math.hypot(x, y) < 0.001 ? 90 : Math.atan2(y, x) * 180 / Math.PI,
    key: { strength: strength * 0.8, color: own, shadow: shade, shadowColor: dark, spread: 1.3, round: 0.9 },
    cast: { strength: shade * 0.6, hair: Math.min(1, shade * 1.3) },
    rim: { strength: rim, width: 0.007, wrap: 0.25, color: own },
    glow: { strength: rim * 0.35, radius: 0.025, color: own },
    // Toward it, not all the way to it: her own colours are still told from each other.
    grade: { amount: tint, color: colour(own.map(value => 0.4 + 0.6 * value)) },
  }
}
