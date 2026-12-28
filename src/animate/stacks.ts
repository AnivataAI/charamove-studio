// Those that go on at once on one row of the timeline, one under the other: each hand, the wind under a light, and
// what is put together with another move of its part.

import type { Segment } from './document.ts'
import { endOf, laneOf } from './document.ts'

/** These are as long as they are over whatever is there: they lie on it. */
const OVER = new Set(['blink', 'open'])
/** Which is above: what the others go together with, then the left hand. */
const placeOf = ({ part, kind, side, together }: Segment): number => (part === 'gesture' ? side === 'R' ? 1 : 0 : kind === 'wind' || together ? 1 : kind.startsWith('wink') ? 2 : 0)

/** Of each of `line` that shares its room: which it is from above, and of how many. */
export function stacksOf(line: readonly Segment[]): ReadonlyMap<string, readonly [number, number]> {
  const stacks = new Map<string, readonly [number, number]>()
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
