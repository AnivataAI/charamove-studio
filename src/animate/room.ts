// Making room on the rows where only one thing can be at a time: the mouth, what stands behind her
// and each kind of sound. What comes over a neighbour cuts it short; what it covers whole goes.

import type { Step } from './commands.ts'
import type { Film, Segment } from './document.ts'
import { endOf, laneOf, SHORTEST } from './document.ts'

/** What must become of the others for `segment` to stand where it does. */
export function roomFor(film: Pick<Film, 'segments'>, segment: Segment): Step[] {
  if (segment.row === 'her') return []
  const lane = laneOf(segment)
  const steps: Step[] = []
  for (const other of film.segments) {
    if (other.id === segment.id || laneOf(other) !== lane || other.start >= endOf(segment) - 0.0005 || endOf(other) <= segment.start + 0.0005) continue
    const before = segment.start - other.start
    const after = endOf(other) - endOf(segment)
    if (before >= SHORTEST && before >= after) {
      steps.push({ do: 'change', id: other.id, set: { duration: before, ...kept(other) } })
    } else if (after >= SHORTEST) {
      steps.push({ do: 'change', id: other.id, set: { start: endOf(segment), duration: after, ...(other.row === 'sound' ? { into: (other.into ?? 0) + endOf(segment) - other.start } : {}), ...kept(other) } })
    } else {
      steps.push({ do: 'remove', id: other.id })
    }
  }
  return steps
}

/** Cut short by another, a segment is no more its maker's choice than it was: its lock stays as it is. */
const kept = ({ locked }: Segment) => ({ locked: locked ?? false })

/** Where a moved time may catch: the nearest of `marks` within `reach` of `at`, or null. */
export function caught(at: number, marks: readonly number[], reach: number): number | null {
  let best: number | null = null
  for (const mark of marks) if (Math.abs(mark - at) <= reach && (best === null || Math.abs(mark - at) < Math.abs(best - at))) best = mark
  return best
}
