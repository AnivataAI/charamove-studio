// Where a film cuts from one of her poses to another: she is in the new one from its first frame, all that hangs on
// her at rest, as if she had stood so for a while. What asks for it is a segment's `cut` (document.ts).

import type { Film, Segment } from './document.ts'
import { endOf } from './document.ts'

/** How far she is moved at a time: how she eases goes by it, so it is the same everywhere. */
export const STEP = 1 / 60
export const stepOf = (time: number) => Math.round(time / STEP)

export const cutsIn = ({ cut }: Pick<Segment, 'cut'>) => cut === 'in' || cut === 'both'
export const cutsOut = ({ cut }: Pick<Segment, 'cut'>) => cut === 'out' || cut === 'both'

/** Times that were each rounded may be so far (s) apart and are still one: where a segment ends, and the next begins. */
export const AS_ONE = 0.0021

const kept = new WeakMap<readonly Segment[], readonly number[]>()
/** `end`, or when one of `segments` begins that is right after it but for how the two were rounded: that is when what is seen changes. */
export const asNext = (end: number, segments: readonly Segment[], near = AS_ONE) => segments.find(({ start }) => Math.abs(start - end) < near)?.start ?? end

/** When she is cut to another pose, seconds, in order. An action has none: a game goes from one to another. */
export function cutsOf({ action, segments }: Pick<Film, 'action' | 'segments'>): readonly number[] {
  if (action) return []
  let cuts = kept.get(segments)
  if (!cuts) {
    const all = segments.filter(({ row }) => row === 'her')
    const hers = all.filter(({ cut }) => cut)
    cuts = [...new Set(hers.flatMap(segment => [...(cutsIn(segment) ? [segment.start] : []), ...(cutsOut(segment) ? [asNext(endOf(segment), all)] : [])]))].sort((a, b) => a - b)
    kept.set(segments, cuts)
  }
  return cuts
}

/** The first step of the pose that begins at `cut`. */
const firstStep = (cut: number) => Math.ceil(cut / STEP - 1e-6)
/** The step she was cut to last by `step`; null for none. */
export function cutBy(film: Pick<Film, 'action' | 'segments'>, step: number): number | null {
  const cut = cutsOf(film).findLast(each => firstStep(each) <= step)
  return cut === undefined ? null : firstStep(cut)
}
/** When she is asked what to do at `step`: on its own side of the cuts about it, however the two are rounded. */
export function timeOf(film: Pick<Film, 'action' | 'segments'>, step: number): number {
  const time = step * STEP
  for (const cut of cutsOf(film)) {
    if (firstStep(cut) > step) return Math.min(time, cut - AS_ONE)
    if (cut > time) return cut
  }
  return time
}
/** When she is cut to the next pose after `time`; Infinity for never. */
export const cutAfter = (film: Pick<Film, 'action' | 'segments'>, time: number) => cutsOf(film).find(each => each > time + 1e-6) ?? Infinity

/** The step she is seen at at `time`: the nearest one, but never of the pose on the other side of a cut. */
export function seenStep(film: Pick<Film, 'action' | 'segments'>, time: number): number {
  const step = Math.max(0, stepOf(time))
  for (const cut of cutsOf(film)) {
    const first = firstStep(cut)
    if (time >= cut - 1e-6 && step < first) return first
    if (time < cut - 1e-6 && step >= first) return Math.max(0, Math.min(step, first - 1))
  }
  return step
}
