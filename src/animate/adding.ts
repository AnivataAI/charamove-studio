// What a move is when it is put on the timeline and nothing more is said of it: how long and how far.

import type { Asked, Step } from './commands.ts'
import type { Film, Part, Segment } from './document.ts'
import { CAPTION_FADE } from './captions.ts'
import { comingOf } from './camera.ts'
import { cutsIn } from './cuts.ts'
import { axesOf, BREATH, endOf, inBreaths, isTune, laneOf, LONGEST, LONGEST_ACTION, mayJoin, SHORTEST, wrongAction } from './document.ts'
import { lineAt } from './lines.ts'
import { LIVING, SIGNS, STILL } from '../looks.ts'
import { ACTS, actOf, hasWay } from '../livliv/acts.ts'
import { ONCE, secondsOf } from '../moves.ts'
import { ARM_TIME, FADES, peakOf } from './sample.ts'

const USUAL: Record<Part, { duration: number, amount: number }> = {
  performance: { duration: 10, amount: 1 },
  head: { duration: 1.6, amount: 0.5 },
  body: { duration: 2.4, amount: 0.5 },
  face: { duration: 2.4, amount: 0.8 },
  gaze: { duration: 1.2, amount: 0.8 },
  motion: { duration: 3, amount: 1 },
  gesture: { duration: 2.4, amount: 1 },
  light: { duration: 4, amount: 1 },
  toggle: { duration: 4, amount: 1 },
}
const OWN: Record<string, Partial<Asked>> = {
  nod: { duration: 0.7, amount: 0.45 },
  shake: { duration: 1.1, amount: 0.4, repeat: 2 },
  sway: { duration: 4, amount: 0.4, repeat: 2 },
  // All the player gives it is little.
  rise: { amount: 1 },
  sink: { amount: 1 },
  blink: { duration: 0.2 },
  shut: { duration: 1.2, amount: 1 },
  open: { duration: 3, amount: 1 },
  'wink-left': { duration: 0.6, amount: 1 },
  'wink-right': { duration: 0.6, amount: 1 },
  'brow-left': { duration: 1.4, amount: 0.8 },
  'brow-right': { duration: 1.4, amount: 0.8 },
}

for (const kind of ONCE) OWN[kind] = { duration: Math.round(secondsOf({ kind, count: 1, tempo: 1 }) * 100) / 100, amount: 1, ...(kind === 'beat' ? { side: 'R' as const } : {}) }
/** Those of LivLiv's own by themselves: there are none of them for any other. */
const ACTED: Record<string, Partial<Asked>> = Object.fromEntries(ACTS.map(kind => [kind, { duration: actOf(kind).seconds, amount: 1, ...(hasWay(kind) ? { side: 'R' as const } : {}) }]))
for (const look of LIVING) OWN[look] = { duration: 5, amount: 1 }
for (const look of [...STILL, ...SIGNS]) OWN[look] = { duration: 3, amount: 1 }

export function usual(part: Part, kind: string, start: number): Asked {
  return { row: 'her', part, kind, start, ...USUAL[part], ...OWN[kind], ...ACTED[kind] }
}

/** The same of every part, and of the kinds that are otherwise, in seconds and shares; and how long each takes to come and to go. */
export const usuals = (acts = false) => ({
  ...Object.fromEntries((Object.keys(USUAL) as Part[]).filter(part => part !== 'performance').map(part => [part, { ...USUAL[part], ...(part === 'light' || part === 'toggle' ? {} : { fadeIn: FADES[part][0], fadeOut: FADES[part][1] }) }])),
  ...OWN,
  ...(acts ? ACTED : {}),
})

/** When a segment is best looked at: a drawn arm is up later than it is asked for, and a caption or a shot is there once it has come. */
export function seenAt(segment: Segment): number {
  if (segment.row === 'caption') return segment.start + Math.min((segment.fadeIn ?? CAPTION_FADE) + 0.02, segment.duration / 2)
  if (segment.row === 'camera') return segment.start + Math.min(comingOf(segment), segment.duration - SHORTEST / 2)
  // What passes before everyone is there about its middle, a transition above all.
  if (segment.row === 'front') return segment.start + Math.min(1.5, segment.duration / 2)
  if (segment.row === 'show') return segment.start + Math.min(segment.fadeIn ?? 0, segment.duration / 2)
  return segment.part === 'gesture' && !cutsIn(segment) ? segment.start + Math.min(ARM_TIME + 0.1, segment.duration / 2) : peakOf(segment)
}

/** Where to go from `time` for `segment` to be seen; null: it is seen there. Just begun, there is nothing of it yet. */
export function toSee(segment: Segment, time: number): number | null {
  // A sound is heard, and a backdrop there, from where it begins.
  const best = segment.row === 'sound' || segment.row === 'backdrop' ? segment.start : seenAt(segment)
  return time >= Math.min(best, segment.start + 0.1) && time < endOf(segment) ? null : best
}

/** Whether the two are of one thing, of which the one that begins later is seen. */
const over = (a: Segment, b: Segment) => laneOf(a) === laneOf(b) || (a.part === 'gesture' && b.part === 'gesture' && (!a.side || !b.side || a.side === 'both' || b.side === 'both'))

/** Whether `asked`, put in at `time`, goes on together with what is there of its part: it goes another way than all of that. */
export function joins(film: Pick<Film, 'segments'>, asked: Asked, time: number): boolean {
  if (!mayJoin(asked as Segment)) return false
  const there = film.segments.filter(other => other.row === 'her' && other.part === asked.part && other.who === asked.who && mayJoin(other) && other.start <= time && (endOf(other) > time || (other.then === 'hold' && !film.segments.some(next => laneOf(next) === laneOf(other) && next.start > other.start && next.start <= time))))
  return there.length > 0 && there.every(other => axesOf(other.kind).every(way => !axesOf(asked.kind!).includes(way)))
}

/** What is left where one is put at least, seconds: less is no room for it. */
const ROOM = 0.3
/** Whether it was put there by someone: what is made by itself may be gone over. */
const own = ({ source, locked }: Segment) => source !== 'auto' || locked === true

/** What of a film says where one more goes. */
type Room = Pick<Film, 'segments' | 'seconds' | 'action'> & Partial<Pick<Film, 'frame'>>

/** How long `film` is made for something to end in it at `until`: as long as it is, where what is heard, or a line, says that. */
export function lengthFor(film: Room, until: number): number {
  const { action, seconds, segments, frame } = film
  if (until <= seconds + 0.0005 || action?.lines || segments.some(isTune)) return seconds
  if (action?.loop) {
    const long = Math.max(seconds, inBreaths(Math.ceil(until / BREATH - 0.001) * BREATH))
    // It is whole pictures too, or stays as it is.
    return frame && wrongAction({ action, seconds: long, frame }) ? seconds : long
  }
  return Math.max(seconds, Math.min(action ? LONGEST_ACTION : LONGEST, Math.ceil(until * 10 - 0.001) / 10))
}

/** The first time from `start` on at which none of `others` that someone put there goes on or begins within `clear`. */
function afterOwn(others: readonly Segment[], start: number, clear: number): number {
  let at = start
  for (const other of others.filter(own).sort((a, b) => a.start - b.start)) if (other.start < at + clear && endOf(other) > at + 0.0005) at = endOf(other)
  return at
}

/**
 * Where `asked` begins so that it is at its fullest at `time`, and when it then is: later than `time` where there
 * is no room for it to come before. It does not begin before another of its kind that begins by then, which
 * would hide it; after one that someone put there it begins when that is over, and the film gets longer for it:
 * `seconds`. In dialogue it is in the line that `time` belongs to, and ends with it: `duration`.
 * With `begins` it is at `time` that it begins, unless the end is too near for it to be seen.
 */
export function addedAt(film: Room, asked: Asked, time: number, begins = false): { start: number, seen: number, duration: number, seconds: number } {
  const line = film.action?.lines && lineAt(film, time)
  const [from, ends] = line ? [line.start, endOf(line)] : [0, film.seconds]
  const now = Math.max(from, Math.min(time, ends - SHORTEST))
  const one = { amount: 1, ...asked, id: '', source: 'hand', start: 0 } as Segment
  const lead = seenAt(one)
  // An arm is lowered before the next gesture raises it.
  const clear = asked.part === 'gesture' ? lead + ARM_TIME : lead
  let start = Math.max(from, begins ? Math.min(now, ends - SHORTEST - lead) : now - lead)
  const others = film.segments.filter(other => other.row === 'her' && over(one, other)).sort((a, b) => a.start - b.start)
  let after = afterOwn(others, start, clear)
  if (after > start) {
    // Nor before one made by itself that begins right after, and would hide it.
    for (let was = NaN; was !== after;) {
      was = after
      for (const other of others) if (!own(other) && other.start > after && other.start < after + clear) after = other.start
      after = afterOwn(others, after, clear)
    }
  }
  const seconds = after > start ? lengthFor(film, after + asked.duration) : film.seconds
  if (after > start && after + ROOM <= (line ? ends : seconds)) return { start: after, seen: Math.min(line ? ends : seconds, after + lead), duration: line ? Math.min(asked.duration, ends - after) : asked.duration, seconds }
  for (const other of others) {
    if (other.start <= now || other.start < start + clear) start = Math.max(start, other.start)
  }
  const duration = line ? Math.min(asked.duration, Math.max(ROOM, ends - start)) : asked.duration
  return { start, seen: Math.min(ends, start + lead), duration, seconds: film.seconds }
}

/**
 * What `action`, one of the user's own, is in `film` from `time` on, or once what someone put there is over; and how
 * long the film then is. Once through, and nothing is held when it is over. What her mouth does there already stays;
 * `steps`: what becomes of the others.
 */
export function actionAt(film: Room, action: Film, time: number): { segments: Asked[], start: number, seconds: number, steps: Step[] } {
  const those = action.segments.filter(({ start }) => start < action.seconds - SHORTEST)
  const alike = film.segments.filter(other => other.row === 'her' && those.some(each => each.row === 'her' && over(each, other)))
  const after = afterOwn(alike, time, SHORTEST)
  const begun = after + ROOM <= lengthFor(film, after + action.seconds) ? after : time
  const seconds = lengthFor(film, begun + action.seconds)
  const start = Math.max(0, Math.min(begun, seconds - ROOM))
  const speaks = film.segments.some(other => other.row === 'mouth' && other.start < start + action.seconds && endOf(other) > start)
  const segments = those.filter(({ row, start: at }) => (row === 'her' || !speaks) && start + at < seconds - SHORTEST).map((segment): Asked => {
    const { id: _, source: __, locked: ___, then, mouth, ...rest } = segment
    // One that is held goes on until the next of its kind, or the end.
    const next = Math.min(action.seconds, ...those.filter(other => laneOf(other) === laneOf(segment) && other.start > segment.start).map(({ start }) => start))
    const end = Math.min(action.seconds, then === 'hold' ? Math.max(next, endOf(segment)) : endOf(segment))
    const duration = Math.max(SHORTEST, Math.min(end, seconds - start) - segment.start)
    return { ...rest, ...(mouth === undefined || speaks ? {} : { mouth }), start: start + segment.start, duration, ...(rest.peak === undefined ? {} : { peak: Math.min(rest.peak, duration) }) }
  })
  // What is made by itself and would begin in the midst of it gives way.
  const until = Math.min(seconds, start + action.seconds)
  const steps = alike.filter(other => !own(other) && other.start >= start && other.start < until).map((other): Step => (endOf(other) - until < ROOM
    ? { do: 'remove', id: other.id }
    : { do: 'change', id: other.id, set: { start: until, duration: endOf(other) - until }, beside: true }))
  return { segments, start, seconds, steps }
}
