// Where several are there, the near shots of the first draft are not all of the first: whoever sings then is seen,
// and those who sing together in turn. From one to another it is cut: to go over between them would be to pan past both.

import type { Asked } from './commands.ts'
import type { Framing } from './camera.ts'
import type { Who } from './cast.ts'

export interface Seen {
  who: Who
  /** The kinds of shots there are for them, each so many times as near as the whole frame. */
  framings: Partial<Record<Framing, number>>
  /** So long (s) between the two their mouth moves. */
  sings: (from: number, to: number) => number
  /** They are there all that time. */
  there: (from: number, to: number) => boolean
  /** Whether a shot of them that comes from beside ends where it is to. */
  lands: (shot: Asked) => boolean
}

/** One who sings less than so much of what the other does is not whom it is about. */
const TOGETHER = 0.5
/** A shot no nearer than this looks, next to one of all, like that one gone wrong. */
const NEARER = 1.3
const NEARING = ['waist', 'bust', 'close'] as const

/** `shot` of `one`, who may stand so large that it would show nearly all there is: then the next nearer there is. */
function nearEnough(shot: Asked, { who, framings }: Seen, before: Asked | undefined): Asked {
  if ((framings[shot.kind as Framing] ?? NEARER) >= NEARER) return shot
  const kind = NEARING.find(kind => (framings[kind] ?? 0) >= NEARER)
  return kind && !(before?.kind === kind && before.who === who) ? { ...shot, kind } : shot
}

/**
 * A near shot of one that would have another only in part has that one alone. To such a shot, and from it, it is cut:
 * whoever is gone would be seen to go.
 */
export function apart(shots: readonly Asked[], cutsOthers: (shot: Asked) => boolean): Asked[] {
  let last: Asked | undefined
  return shots.map(shot => {
    const { alone: _, ...plain } = shot
    const next: Asked = cutsOthers(plain) ? { ...plain, alone: true } : plain
    if (last && !next.alone !== !last.alone) delete next.fadeIn
    return last = next
  })
}

export function inTurns(shots: readonly Asked[], cast: readonly Seen[]): Asked[] {
  if (cast.length < 2) return [...shots]
  const seen = new Map<Who, number>()
  let last: Asked | undefined
  return shots.map((shot, index) => {
    const before = last
    if (shot.kind === 'whole') return last = shot
    const [from, to] = [shot.start, shot.start + shot.duration]
    const here = cast.filter(({ framings, there }) => framings[shot.kind as Framing] !== undefined && there(from, to))
    const most = Math.max(0, ...here.map(({ sings }) => sings(from, to)))
    const those = here.filter(({ sings }) => sings(from, to) >= most * TOGETHER)
    // Whoever was seen the least so far; of two seen as long, not the one it was just of.
    const justSeen = (who: Who) => before !== undefined && before.kind !== 'whole' && before.who === who
    /** The picture there is already, once more. */
    const again = (one: Seen) => before !== undefined && before.who === one.who && before.kind === nearEnough(shot, one, before).kind
    const [one] = those.sort((a, b) => Number(again(a)) - Number(again(b)) || (seen.get(a.who) ?? 0) - (seen.get(b.who) ?? 0) || Number(justSeen(a.who)) - Number(justSeen(b.who)))
    if (!one) return last = shot
    // Nobody else to be seen: all of them, where that is not what comes next.
    if (again(one) && shots[index + 1]?.kind !== 'whole') {
      const { start, duration, depth, row } = shot
      return last = { row, kind: 'whole', start, duration, ...(depth === undefined ? {} : { depth }) }
    }
    seen.set(one.who, (seen.get(one.who) ?? 0) + shot.duration)
    let next: Asked = { ...nearEnough(shot, one, before), who: one.who }
    if (one.who === undefined) delete next.who
    if (before && before.kind !== 'whole' && before.who !== one.who) delete next.fadeIn
    // It was laid out for another, who stands elsewhere.
    if ((next.x !== undefined || next.y !== undefined) && !one.lands(next)) {
      const { move, amount, x, y, ease, ...still } = next
      next = still as Asked
    }
    return last = next
  })
}
