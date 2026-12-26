// Where she is run up from to be as she would be at a time: a figure's player only goes forward.

import type { Film } from './document.ts'
import { BREATH, endOf } from './document.ts'
import { around, loops } from './loop.ts'

/** How far she is moved at a time: how she eases goes by it, so it is the same everywhere. */
export const STEP = 1 / 60
/** She is run up from at least this long before, seconds; what hangs is then where it would be. */
const RUN_UP = 3
/** A light passes into the next for so long after (seconds) before that is no longer seen. */
export const LIGHT_PASSES = 7
/** Where the film begins she has stood a whole breath. */
const STOOD = BREATH
/** A loop is run up over two: its first frame and its last are then hers as she goes round and round. */
const ROUND_UP = 2 * BREATH

export const stepOf = (time: number) => Math.round(time / STEP)

/** The step to run up to `step` from: early enough for what hangs, before a hand up then was raised, and before the light last changed. */
export function startFor(film: Pick<Film, 'segments' | 'action' | 'seconds'>, step: number): number {
  const round = loops(film)
  const time = step * STEP
  let start = time - (round ? ROUND_UP : RUN_UP)
  // Of a loop, those of the times round that it is run up over.
  const first = round ? Math.floor(time / film.seconds) : 0
  const segments = round ? around(film, Math.ceil(LIGHT_PASSES / film.seconds) + 1, 0).map(segment => ({ ...segment, start: segment.start + first * film.seconds })) : film.segments
  for (const segment of segments) {
    if (segment.part === 'gesture' && segment.start < time && endOf(segment) > start) start = Math.min(start, segment.start - 0.5)
    if (segment.part === 'light' && segment.kind !== 'wind') for (const edge of [segment.start, endOf(segment)]) if (edge < time && edge > time - LIGHT_PASSES) start = Math.min(start, edge - STEP)
  }
  if (round) return stepOf(start)
  // From the beginning, she has stood there a while.
  return start <= 0 ? -stepOf(STOOD) : stepOf(start)
}

/**
 * For her to get to `step` from where she stands, `at`, moved on without a break since `begun`: the step to begin
 * anew from, or null to go on. She is then the same wherever she came from.
 */
export function beginFrom(film: Pick<Film, 'segments' | 'action' | 'seconds'>, step: number, at: number | null, begun: number): number | null {
  const start = startFor(film, step)
  // On her way from there, however far it is, she is not sent back.
  return at === null || step < at || at < start || begun > start ? start : null
}

/** Of a loop, the step she next comes by `step` at, going round and round from `at` without a break, run up far enough. */
export function nextBy(film: Pick<Film, 'segments' | 'action' | 'seconds'>, step: number, at: number, begun: number): number {
  if (!loops(film)) return step
  const round = stepOf(film.seconds)
  let next = at + ((step - at) % round + round) % round
  while (begun > startFor(film, next)) next += round
  return next
}
