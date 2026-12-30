// Those that go on at once on one row of the timeline, one under the other: each hand, the wind under a light, what is
// put together with another move of its part, and sounds.

import type { Segment } from './document.ts'
import { isAdded } from '../livliv/acts.ts'
import { endOf, laneOf } from './document.ts'

/** These are as long as they are over whatever is there: they lie on it. */
const OVER = new Set(['blink', 'open'])
/** Which is above: what the others go together with, then the left hand. */
const placeOf = ({ part, kind, side, together }: Segment): number => (part === 'gesture' ? side === 'R' ? 1 : 0 : kind === 'wind' || together || isAdded(kind) ? 1 : kind.startsWith('wink') ? 2 : 0)

/** Of each of `line` that shares its room: which it is from above, and of how many. */
export function stacksOf(line: readonly Segment[]): ReadonlyMap<string, readonly [number, number]> {
  const stacks = new Map<string, readonly [number, number]>()
  put(line.filter(({ kind }) => kind === 'effect'), stacks)
  const sorted = line.filter(({ row, kind }) => row === 'her' && !OVER.has(kind)).sort((a, b) => a.start - b.start)
  let [held, until]: [Segment[], number] = [[], -Infinity]
  const close = () => {
    const lanes = [...new Map([...held].sort((a, b) => placeOf(a) - placeOf(b) || laneOf(a).localeCompare(laneOf(b))).map(segment => [laneOf(segment), segment])).keys()]
    if (lanes.length > 1) for (const segment of held) stacks.set(segment.id, [lanes.indexOf(laneOf(segment)), lanes.length])
  }
  for (const segment of sorted) {
    if (segment.start >= until - 1e-6) {
      close()
      held = []
    }
    held.push(segment)
    until = Math.max(held.length === 1 ? -Infinity : until, endOf(segment))
  }
  close()
  return stacks
}

/** Puts each of `sounds` that others are heard with on the first place that is free. */
function put(sounds: readonly Segment[], stacks: Map<string, readonly [number, number]>): void {
  let held: [Segment, number][] = []
  /** Until when each place is taken. */
  let ends: number[] = []
  const close = () => { if (ends.length > 1) for (const [{ id }, place] of held) stacks.set(id, [place, ends.length]) }
  for (const segment of [...sounds].sort((a, b) => a.start - b.start)) {
    if (ends.every(end => segment.start >= end - 1e-6)) {
      close()
      ;[held, ends] = [[], []]
    }
    const free = ends.findIndex(end => segment.start >= end - 1e-6)
    const place = free < 0 ? ends.length : free
    ends[place] = endOf(segment)
    held.push([segment, place])
  }
  close()
}
