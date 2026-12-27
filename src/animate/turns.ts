// Where several are there, the near shots of the first draft are not all of the first: whoever sings then is seen,
// and those who sing together in turn. From one to another it is cut: to go over between them would be to pan past both.

import type { Asked } from './commands.ts'
import type { Framing } from './camera.ts'
import type { Who } from './cast.ts'

export interface Seen {
  who: Who
  /** The kinds of shots there are for them. */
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

export function inTurns(shots: readonly Asked[], cast: readonly Seen[]): Asked[] {
  if (cast.length < 2) return [...shots]
  const seen = new Map<Who, number>()
  let last: Asked | undefined
  return shots.map(shot => {
    const before = last
    if (shot.kind === 'whole') return last = shot
    const [from, to] = [shot.start, shot.start + shot.duration]
    const here = cast.filter(({ framings, there }) => framings[shot.kind as Framing] !== undefined && there(from, to))
    const most = Math.max(0, ...here.map(({ sings }) => sings(from, to)))
    const those = here.filter(({ sings }) => sings(from, to) >= most * TOGETHER)
    // Whoever was seen the least so far; of two seen as long, not the one it was just of.
    const justSeen = (who: Who) => before !== undefined && before.kind !== 'whole' && before.who === who
    const [one] = those.sort((a, b) => (seen.get(a.who) ?? 0) - (seen.get(b.who) ?? 0) || Number(justSeen(a.who)) - Number(justSeen(b.who)))
    if (!one) return last = shot
    seen.set(one.who, (seen.get(one.who) ?? 0) + shot.duration)
    let next: Asked = { ...shot, who: one.who }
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
