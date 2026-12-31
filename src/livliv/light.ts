// The light on a LivLiv character: the film's own (a light the user puts on her, else that of the scenes), passing from one
// into another as it does on a figure of ours (../animate/figureRun.ts: litBy, shine). Only a function of the step, so that
// however a time is come to, she is lit the same there. It is laid over her finished picture by the pass that lights ours.

import type { FigureLight, ResolvedFigureLight } from '@charamove/player'
import type { Film, Segment } from '../animate/document.ts'
import { resolveFigureLight } from '@charamove/player'
import { easeFigureLight } from '@charamove/player/internals'
import { standing } from '../animate/cast.ts'
import { cutBy, STEP, stepOf, timeOf } from '../animate/cuts.ts'
import { endOf } from '../animate/document.ts'
import { asked, turnedLight } from '../animate/figureRun.ts'
import { LIGHT_PASSES } from '../animate/runUp.ts'
import { AT_REST, lightOf } from '../looking.ts'
import { between, lightAt } from '../scenes/lights.ts'

/** Seconds to where a third of a light that goes is left. */
const EASE = 1.2
const dark = () => resolveFigureLight(null)
const flipped = (film: Film, time: number) => standing(film, time).stand.flip === true
const own = (one: Segment, flip: boolean): ResolvedFigureLight => resolveFigureLight(turnedLight(lightOf({ ...AT_REST, light: one.kind as never }), { flip }))
/** That of the scenes, as she stands then. */
const theirs = (film: Film, time: number): FigureLight | null => turnedLight(lightAt(film, time), standing(film, time).stand)

/**
 * How she is lit at `step`; `seen`: when exactly she is looked at, which that of the scenes goes by; `floor`: the step at which
 * a light is taken as wholly there, for lights that follow one on another would else be gone through back to the film's start.
 */
export function shineAt(film: Film, step: number, seen = timeOf(film, step), floor = step - 2 * stepOf(LIGHT_PASSES)): ResolvedFigureLight {
  const time = Math.max(0, timeOf(film, step))
  const cut = cutBy(film, step) ?? -Infinity
  // The last that began has the say, also over a longer one that goes on under it.
  const one = film.segments.reduce<Segment | undefined>((last, each) => (each.part === 'light' && each.kind !== 'wind' && each.start <= time && !(last && last.start > each.start) ? each : last), undefined)
  const free = () => resolveFigureLight(theirs(film, Math.max(0, seen)))
  if (!one) return free()
  const ends = endOf(one)
  if (one.then === 'hold' || time < ends) {
    const flip = flipped(film, time)
    const full = own(one, flip)
    const since = Math.max(firstAt(film, one.start, step), step - stepOf(LIGHT_PASSES), floor)
    // It has been there a while; it began with the cut, or before it; or it is this film's first moment.
    if (since === step - stepOf(LIGHT_PASSES) || since === floor || step <= floor || since <= cut || since <= 0) return full
    const light = shineAt(film, since - 1, undefined, floor)
    for (let each = since; each <= step; each += 1) {
      // Seen from the other side from here on she is lit at once.
      if (flipped(film, Math.max(0, timeOf(film, each))) !== flipped(film, Math.max(0, timeOf(film, each - 1)))) return full
      easeFigureLight(light, own(one, flipped(film, Math.max(0, timeOf(film, each)))), STEP)
    }
    return light
  }
  // It goes: what is left of it is over what lights her now. Not over a cut.
  const gone = firstAt(film, ends, step)
  if (cut >= gone - 1 || time >= ends + LIGHT_PASSES || gone <= floor) return free()
  // With nothing to take over from it, it is not turned with her: seen from the other side it is gone.
  if (gone > 0 && !theirs(film, Math.max(0, seen)) && flipped(film, time) !== flipped(film, Math.max(0, timeOf(film, gone - 1)))) return dark()
  return between(gone > 0 ? shineAt(film, gone - 1, undefined, floor) : dark(), free(), Math.exp((ends - time) / EASE))
}

/**
 * Adapts a resolved light for a LivLiv character rendered without a surfaceAtlas:
 * - clears `key.round` and `key.cel` so internal alpha cutouts never paint hard dark blotches on the face;
 * - attenuates silhouette `rim` and `glow` (calibrated for surfaceAtlas normals) so dark outfits and full-body legs
 *   get crisp directional edge highlights instead of a uniform misty halo, while keeping `across`, `grade`, and `atmosphere`.
 */
export function outlineLight(light: Readonly<ResolvedFigureLight>): FigureLight {
  const fig = asked(light)
  return {
    ...fig,
    ...(fig.key ? { key: { ...fig.key, round: 0, cel: 0 } } : {}),
    ...(fig.rim ? { rim: { ...fig.rim, strength: fig.rim.strength * 0.62, width: light.rimWidth * 0.72, wrap: light.rimWrap * 0.45 } } : {}),
    ...(fig.glow ? { glow: { ...fig.glow, strength: fig.glow.strength * 0.35, radius: light.glowRadius * 0.55 } } : {}),
  }
}

/** The first step whose time is `time` or later, looked for from before `step`. */
function firstAt(film: Film, time: number, step: number): number {
  let first = Math.min(step, stepOf(time) + 1)
  while (first > 0 && timeOf(film, first - 1) >= time) first -= 1
  return first
}
