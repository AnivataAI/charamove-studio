// Where she is run up from to be as she would be at a time: a figure's player only goes forward.

import type { Film } from './document.ts'
import { endOf } from './document.ts'

/** How far she is moved at a time: how she eases goes by it, so it is the same everywhere. */
export const STEP = 1 / 60
/** One breath of hers, seconds: what the player's clock is put in step by. */
export const BREATH = 3.4
/** She is run up from at least this long before, seconds; what hangs is then where it would be. */
const RUN_UP = 3
/** A light passes into the next for so long after (seconds) before that is no longer seen. */
const LIGHT_PASSES = 7
/** Where the film begins she has stood a whole breath. */
const STOOD = BREATH

export const stepOf = (time: number) => Math.round(time / STEP)

/** The step to run up to `step` from: early enough for what hangs, before a hand up then was raised, and before the light last changed. */
export function startFor(film: Pick<Film, 'segments'>, step: number): number {
  const time = step * STEP
  let start = time - RUN_UP
  for (const segment of film.segments) {
    if (segment.part === 'gesture' && segment.start < time && endOf(segment) > start) start = Math.min(start, segment.start - 0.5)
    if (segment.part === 'light' && segment.kind !== 'wind') for (const edge of [segment.start, endOf(segment)]) if (edge < time && edge > time - LIGHT_PASSES) start = Math.min(start, edge - STEP)
  }
  // From the beginning, she has stood there a while.
  return start <= 0 ? -stepOf(STOOD) : stepOf(start)
}

/**
 * For her to get to `step` from where she stands, `at`, moved on without a break since `begun`: the step to begin
 * anew from, or null to go on. She is then the same wherever she came from.
 */
export function beginFrom(film: Pick<Film, 'segments'>, step: number, at: number | null, begun: number): number | null {
  const start = startFor(film, step)
  // On her way from there, however far it is, she is not sent back.
  return at === null || step < at || at < start || begun > start ? start : null
}
