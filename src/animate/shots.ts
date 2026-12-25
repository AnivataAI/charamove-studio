// The first draft of the shots, and putting them among those there are. Another shot comes where a phrase
// begins, and stays for some time; louder is nearer; while a hand is up it is seen. Two that are nearly as
// near pass into each other: cut from one to the other it would look like a mistake.

import type { Asked, Step } from './commands.ts'
import type { Phrase } from './draft.ts'
import type { Film, Segment } from './document.ts'
import type { Framing } from './camera.ts'
import { shotsOf } from './camera.ts'
import { endOf, FRAMINGS, SHORTEST } from './document.ts'
import { chances } from './sample.ts'

/** A shot lasts so long (s) at least, before another may come: from, to; and there is so much left for the last. */
const LASTS = [3.5, 6.5] as const
const LAST = 2.5
/** It comes so long before the phrase, with her head (draft.ts). */
const BEFORE = 0.15
/** One less than so much nearer or farther is passed into, over so long (s). */
const CUTS = 1.5
export const GLIDE = 0.9
/** What is left of a shot shorter than this is no shot. */
const TOO_SHORT = 1

export function draftShots(phrases: readonly Phrase[], { seconds, seed, lively, framings, wide, hands }: {
  seconds: number
  seed: number
  lively: number
  /** The kinds there are for her, and how near each is. */
  framings: Partial<Record<Framing, number>>
  /** The frame is so wide that a hand beside her is in it from her waist up. */
  wide: boolean
  /** When a hand is up. */
  hands: readonly { start: number, end: number }[]
}): Asked[] {
  const near = FRAMINGS.filter(kind => framings[kind] !== undefined)
  if (phrases.length === 0 || near.length < 2) return []
  const chance = chances(seed + 101)
  const between = (least: number, most: number) => least + (most - least) * chance()
  const starts = [0]
  let lasts = between(...LASTS)
  for (const { start } of phrases.slice(1)) {
    const at = Math.max(0, start - BEFORE)
    if (at - starts.at(-1)! < lasts / (0.7 + 0.3 * lively) || seconds - at < LAST) continue
    starts.push(at)
    lasts = between(...LASTS)
  }
  const louds = phrases.map(({ loud }) => loud)
  const [quietest, loudest] = [Math.min(...louds), Math.max(...louds)]
  const strongIn = (from: number, to: number) => {
    const said = phrases.filter(({ start, end }) => start < to && end > from)
    return said.length === 0 || loudest - quietest < 2 ? 0.5 : (Math.max(...said.map(({ loud }) => loud)) - quietest) / (loudest - quietest)
  }
  const middles = near.filter(kind => kind === 'waist' || kind === 'bust')
  const shots: (Asked & { hand: boolean })[] = []
  const endAt = (index: number) => starts[index + 1] ?? seconds
  const handIn = (index: number) => index < starts.length && hands.some(hand => hand.start < endAt(index) - 0.3 && hand.end > starts[index] + 0.3)
  const withHand: Framing = wide && middles.includes('waist') ? 'waist' : 'whole'
  for (const [index, start] of starts.entries()) {
    const end = endAt(index)
    const hand = handIn(index)
    const last = shots.at(-1)
    const wanted: Framing[] = hand ? [withHand]
      : index === 0 || (index === starts.length - 1 && starts.length > 2) ? ['whole', ...middles]
        : strongIn(start, end) > 0.7 ? ['close', ...middles.toReversed(), 'whole']
          : [...(chance() < 0.5 ? middles : middles.toReversed()), ...(chance() < 0.5 ? ['whole', 'close'] as const : ['close', 'whole'] as const)]
    const others = wanted.filter(kind => near.includes(kind) && kind !== last?.kind)
    // Where a hand comes next it is known what that is to be.
    const kind = others.find(kind => hand || !handIn(index + 1) || kind !== withHand) ?? others[0]
    if (!kind) {
      // As it is already: it only stays longer.
      last!.duration = end - last!.start
      last!.hand = true
      continue
    }
    shots.push({ row: 'camera', kind, start, duration: end - start, hand })
  }
  return shots.map(({ hand, ...shot }, index) => {
    const before = shots[index - 1]
    const apart = before && framings[before.kind as Framing]! / framings[shot.kind as Framing]!
    const passes = before && Math.max(apart, 1 / apart) < CUTS ? { fadeIn: Math.min(GLIDE, shot.duration / 2) } : {}
    // Slowly nearer, now and then; at the end away from her. A hand is seen in a picture that stands still, and so is
    // one who is there from head to foot: her feet would be cut off.
    const stands = hand || (shot.kind === 'whole' && near.includes('waist'))
    const moves = shot.duration > 3 && !stands && (index === shots.length - 1 && index > 0 ? 'out' : chance() < (shot.kind === 'close' ? 0.3 : 0.6) ? 'in' : null)
    const far = Math.round(between(0.2, 0.34) * (shot.kind === 'close' ? 0.5 : 1) * Math.min(1, shot.duration / 6) * (0.5 + 0.5 * lively) * 100) / 100
    return { ...shot, ...passes, ...(moves ? { move: moves, amount: far } : {}) }
  })
}

/**
 * Those of `fresh` that go in where the ones made by themselves go, which begin from `from` until `to`: cut to what
 * the others leave. What would be left too short goes to the one beside it.
 */
export function shotsAmong(fresh: readonly Asked[], there: Pick<Film, 'segments'>, from = 0, to = Infinity): Asked[] {
  const shots = shotsOf(there)
  const goes = (shot: Segment) => !shot.locked && shot.source === 'auto' && shot.start >= from && shot.start < to
  const until = Math.max(to, ...shots.filter(goes).map(endOf))
  const stay = shots.filter(shot => !goes(shot)).map(shot => [shot.start, endOf(shot)] as const)
  const rooms: [number, number][] = []
  let at = from
  for (const [start, end] of [...stay, [until, until] as const]) {
    if (end <= at) continue
    if (Math.min(start, until) - at > SHORTEST) rooms.push([at, Math.min(start, until)])
    at = Math.max(at, end)
  }
  return rooms.flatMap(([begin, end]) => {
    const found: Asked[] = []
    for (const shot of fresh) {
      const [start, stop] = [Math.max(begin, shot.start), Math.min(end, shot.start + shot.duration)]
      if (stop - start <= SHORTEST) continue
      const last = found.at(-1)
      const cut = stop - start < Math.min(TOO_SHORT, shot.duration - 0.001)
      if (last && cut) last.duration = stop - last.start
      else if (last && last.duration < TOO_SHORT) Object.assign(last, { ...shot, start: last.start, duration: stop - last.start, fadeIn: undefined })
      else found.push({ ...shot, start, duration: stop - start, ...(shot.fadeIn && start > shot.start + 0.001 ? { fadeIn: undefined } : {}) })
    }
    return found
  })
}

/** Has the picture be `kind` from `time` on: until the shot there now ends, or the next begins. The one there ends for it. */
export function shotHere(film: Pick<Film, 'segments' | 'seconds'>, kind: Framing, time: number): Step[] {
  const shots = shotsOf(film)
  const now = Math.max(0, Math.min(time, film.seconds - 0.5))
  const there = shots.findLast(shot => shot.start <= now + 0.05 && endOf(shot) > now + 0.05)
  // At its beginning it is that shot that is meant.
  if (there && now - there.start < 0.1) return [{ do: 'change', id: there.id, set: { kind, zoom: undefined, x: undefined, y: undefined } }]
  const next = shots.find(({ start }) => start > now + 0.05)
  const end = there ? endOf(there) : next?.start ?? film.seconds
  return [
    ...(there ? [{ do: 'change' as const, id: there.id, set: { duration: now - there.start, locked: there.locked ?? false } }] : []),
    { do: 'add', segment: { row: 'camera', kind, start: now, duration: Math.max(SHORTEST, Math.min(end, next?.start ?? end) - now) } },
  ]
}

const touches = (a: number, b: number) => Math.abs(a - b) < 0.02

/** What becomes of the shots beside `was` once it is `now`: where two met they still do. */
export function besideShot(film: Pick<Film, 'segments'>, was: Segment, now: Segment | null): Step[] {
  if (was.row !== 'camera') return []
  const others = shotsOf(film).filter(({ id }) => id !== was.id)
  const before = others.findLast(shot => shot.start < was.start && touches(endOf(shot), was.start))
  const after = others.find(shot => touches(shot.start, endOf(was)))
  const steps: Step[] = []
  const set = (shot: Segment, start: number, end: number) => {
    if (end - start >= SHORTEST) steps.push({ do: 'change', id: shot.id, set: { start, duration: end - start, locked: shot.locked ?? false } })
  }
  if (!now) {
    // Taken away, the one before it goes on.
    if (before) set(before, before.start, endOf(was))
    else if (after) set(after, was.start, endOf(after))
    return steps
  }
  // Only by an end: moved whole, it leaves its place.
  const [start, end] = [touches(was.start, now.start), touches(endOf(was), endOf(now))]
  if (start && !end && after && endOf(now) < after.start) set(after, endOf(now), endOf(after))
  if (end && !start && before && now.start > endOf(before)) set(before, before.start, now.start)
  return steps
}
