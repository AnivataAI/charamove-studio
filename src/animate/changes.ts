// From when on two states of a film differ in how she moves.

import type { Film, Segment } from './document.ts'
import { ofWhom, plainOf, showsOf } from './cast.ts'
import { endOf } from './document.ts'
import { linesChangedFrom } from './lines.ts'
import { loops } from './loop.ts'
import { fadesOf } from './sample.ts'

/** How far before its segment a change may be seen: what is asked for ahead, and the one before that passes into it. */
const BEFORE = 0.6
/** The mouth takes over from the face so long before it is heard, its lead and shift with it. */
const MOUTH_BEFORE = 1.3

const hers = ({ row }: Segment) => row === 'her' || row === 'mouth'
const touches = (before: Film, after: Film) => before.segments !== after.segments && JSON.stringify(before.segments.filter(hers)) !== JSON.stringify(after.segments.filter(hers))

/** When she is seen mirrored. */
function flipsOf(film: Film): string {
  const { stand: usual } = plainOf(film)
  const all = showsOf(film, ofWhom(film))
  return JSON.stringify(all.length === 0 ? (usual.flip ? [[0, null]] : []) : all.flatMap(({ start, duration, stand = usual }) => (stand.flip ? [[start, duration]] : [])))
}
/** Since when (seconds) she moves otherwise in `after` than in `before`; Infinity for never. */
export function changedFrom(before: Film, after: Film): number {
  // One film, looked at at two times.
  if (plainOf(before) === plainOf(after)) return Infinity
  if (before.seed !== after.seed || before.mouthShift !== after.mouthShift || before.mouthSize !== after.mouthSize || loops(before) !== loops(after)) return 0
  let from = before.seconds === after.seconds ? Infinity : Math.min(before.seconds, after.seconds)
  // Its blinks are where a frame sees them.
  if (after.action && before.frame.fps !== after.frame.fps) return 0
  if (after.action?.lines) return linesChangedFrom(before, after)
  // What is at the end of an action stays, or leads to its beginning; how long it is decides whether she breathes.
  if (after.action && (from < Infinity || touches(before, after))) return 0
  // The light falls on one from the other side who is mirrored.
  if (before !== after && flipsOf(before) !== flipsOf(after)) return 0
  if (before.segments === after.segments) return from
  // When one is seen is nothing to how they move, unless they come or go some way.
  const own = [before, after].map(film => showsOf(film, ofWhom(film)))
  const ways = own.some(shows => shows.some(({ enter, leave }) => enter || leave))
  const lanes = [before, after].map((film, index) => [...film.segments.filter(hers), ...(ways ? own[index] : [])])
  const was = new Map(lanes[0].map(segment => [segment.id, segment]))
  /** Those of a part, by when they begin, each with how long any of them so far goes on: there may be thousands. */
  const parts = new Map(lanes.flat().map(({ part, row }) => [`${row} ${part}`, [] as { each: Segment, until: number }[]]))
  for (const each of lanes.flat().sort((a, b) => a.start - b.start)) {
    const all = parts.get(`${each.row} ${each.part}`)!
    all.push({ each, until: Math.max(all.at(-1)?.until ?? 0, endOf(each)) })
  }
  const see = (segment: Segment) => {
    let earliest = segment.start
    const all = parts.get(`${segment.row} ${segment.part}`)!
    let [low, high] = [0, all.length]
    while (low < high) {
      const middle = (low + high) >> 1
      if (all[middle].until >= segment.start - 0.2) high = middle
      else low = middle + 1
    }
    // One that is held, or ends right before it, passes into it; one gone to in a way of its own takes its time only then.
    for (let index = low; index < all.length && all[index].each.start < segment.start; index += 1) {
      const { each } = all[index]
      if (endOf(each) >= segment.start - 0.2) earliest = Math.min(earliest, Math.max(each.start, each.shift ? 0 : endOf(each) - (each.row === 'her' ? fadesOf(each)[1] : 1)))
    }
    from = Math.min(from, Math.max(0, earliest - (segment.row === 'mouth' ? MOUTH_BEFORE : BEFORE) - (segment.kind === 'blink' ? 1.2 : 0)))
  }
  for (const segment of lanes[1]) {
    const old = was.get(segment.id)
    was.delete(segment.id)
    if (old === segment || JSON.stringify(old) === JSON.stringify(segment)) continue
    see(segment)
    if (old) see(old)
  }
  for (const segment of was.values()) see(segment)
  return from
}
