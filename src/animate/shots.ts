// The first draft of the shots, and putting them among those there are. Another shot comes where a phrase
// begins, on the bar where there is music, and stays for some time; louder is nearer; while a hand is up it is
// seen. Two that are nearly as near pass into each other: cut from one to the other it would look like a mistake.

import type { Asked, Step } from './commands.ts'
import type { Phrase } from './draft.ts'
import type { Film, Segment } from './document.ts'
import type { Framing } from './camera.ts'
import type { Pulse } from './pulse.ts'
import { shotsOf } from './camera.ts'
import { wholeFilm } from './cast.ts'
import { done } from './commands.ts'
import { endOf, FRAMINGS, SHORTEST } from './document.ts'
import { levelAt, nearest } from './pulse.ts'
import { roomFor } from './room.ts'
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

export function draftShots(phrases: readonly Phrase[], { seconds, seed, lively, framings, wide, hands, pulse = null }: {
  seconds: number
  seed: number
  lively: number
  /** The kinds there are for her, and how near each is. */
  framings: Partial<Record<Framing, number>>
  /** The frame is so wide that a hand beside her is in it from her waist up. */
  wide: boolean
  /** When a hand is up. */
  hands: readonly { start: number, end: number }[]
  /** The music's beats: another shot comes with a bar, where one begins near. */
  pulse?: Pulse | null
}): Asked[] {
  const near = FRAMINGS.filter(kind => framings[kind] !== undefined)
  if (phrases.length === 0 || near.length < 2) return []
  const chance = chances(seed + 101)
  const between = (least: number, most: number) => least + (most - least) * chance()
  const starts = [0]
  let lasts = between(...LASTS)
  const bars = pulse?.bars.map(({ start }) => start) ?? []
  const reach = pulse ? Math.min(1.2, pulse.bar * pulse.each / 2) : 0
  for (const { start } of phrases.slice(1)) {
    const at = nearest(bars, start, reach) ?? Math.max(0, start - BEFORE)
    if (at - starts.at(-1)! < lasts / (0.7 + 0.3 * lively) || seconds - at < LAST) continue
    starts.push(at)
    lasts = between(...LASTS)
  }
  const louds = phrases.map(({ loud }) => loud)
  const [quietest, loudest] = [Math.min(...louds), Math.max(...louds)]
  const strongIn = (from: number, to: number) => {
    const said = phrases.filter(({ start, end }) => start < to && end > from)
    const voice = said.length === 0 || loudest - quietest < 2 ? 0.5 : (Math.max(...said.map(({ loud }) => loud)) - quietest) / (loudest - quietest)
    return pulse ? (voice + levelAt(pulse, from) / 2) / 2 : voice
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
export function shotHere(film: Pick<Film, 'segments' | 'seconds'>, kind: Framing, time: number, /** Of whom it is. */ who?: string): Step[] {
  const shots = shotsOf(film)
  const now = Math.max(0, Math.min(time, film.seconds - 0.5))
  const there = shots.findLast(shot => shot.start <= now + 0.05 && endOf(shot) > now + 0.05)
  // Of the whole there is one.
  if (there?.kind === kind && (kind === 'whole' || there.who === who)) return []
  // At its beginning it is that shot that is meant.
  if (there && now - there.start < 0.1) return [{ do: 'change', id: there.id, set: { kind, zoom: undefined, x: undefined, y: undefined, who } }]
  const next = shots.find(({ start }) => start > now + 0.05)
  const end = there ? endOf(there) : next?.start ?? film.seconds
  return [
    ...(there ? [{ do: 'change' as const, id: there.id, set: { duration: now - there.start }, beside: true as const }] : []),
    { do: 'add', segment: { row: 'camera', kind, ...(who === undefined ? {} : { who }), start: now, duration: Math.max(SHORTEST, Math.min(end, next?.start ?? end) - now) } },
  ]
}

/** So short (s) is no hole, but what is left of rounding. */
const HAIR = 0.0015
/** What is left empty where one was moved from a side of the film, shorter than this, is not meant. */
const SLIP = 1

/**
 * What becomes of the other shots once `was` is `now`, or is gone: they make room, and where there was a shot there is
 * still one. They stay whose they were.
 */
function besideShot(film: Pick<Film, 'segments'>, was: Segment, now: Segment | null): Step[] {
  const all = shotsOf(film)
  const others = all.filter(({ id }) => id !== was.id).map(shot => ({ shot, start: shot.start, end: endOf(shot) }))
  const own = now && { start: now.start, end: endOf(now) }
  if (own) for (const other of others) {
    if (other.start >= own.end - HAIR || other.end <= own.start + HAIR) continue
    if (own.start - other.start >= Math.max(SHORTEST, other.end - own.end)) other.end = own.start
    else other.start = own.end
  }
  const left = others.filter(({ start, end }) => end - start >= SHORTEST)
  // Where one was, and none is now.
  const holes: [number, number][] = all.map(shot => [shot.start, endOf(shot)])
  for (const { start, end } of [...left, ...(own ? [own] : [])]) {
    for (const hole of holes.splice(0)) {
      if (start > hole[0]) holes.push([hole[0], Math.min(hole[1], start)])
      if (end < hole[1]) holes.push([Math.max(hole[0], end), hole[1]])
      if (start <= hole[0] && end >= hole[1]) continue
    }
  }
  const joined: [number, number][] = []
  for (const [from, to] of holes.filter(([from, to]) => to - from > 0.0005).sort((a, b) => a[0] - b[0])) {
    const last = joined.at(-1)
    if (last && from <= last[1] + HAIR) last[1] = Math.max(last[1], to)
    else joined.push([from, to])
  }
  const moved = own && Math.abs(own.start - was.start) > HAIR && Math.abs(own.end - endOf(was)) > HAIR
  for (const [from, to] of joined) {
    const before = left.find(({ end }) => Math.abs(end - from) < HAIR)
    const after = left.find(({ start }) => Math.abs(start - to) < HAIR)
    if (before) before.end = to
    else if (after) after.start = from
    else if (own && moved && to - from < SLIP) Object.assign(own, Math.abs(own.end - from) < HAIR ? { end: to } : Math.abs(own.start - to) < HAIR ? { start: from } : {})
  }
  const set = (shot: Segment, { start, end }: { start: number, end: number }): Step[] => (Math.abs(shot.start - start) < 0.0005 && Math.abs(endOf(shot) - end) < 0.0005 ? [] : [{ do: 'change', id: shot.id, set: { start, duration: end - start }, beside: true }])
  return [
    ...others.flatMap((other): Step[] => (left.includes(other) ? set(other.shot, other) : [{ do: 'remove', id: other.shot.id }])),
    ...(now && own ? set(now, own) : []),
  ]
}

/** What must become of the others once `was` stands as `now`, or is gone. */
export const around = (film: Pick<Film, 'segments' | 'media'>, was: Segment, now: Segment | null, taken?: Iterable<string>, asked?: boolean): Step[] => (was.row === 'camera' ? besideShot(film, was, now) : now ? roomFor(film, now, taken, asked) : [])

const alone = (film: Pick<Film, 'segments'>, ids: ReadonlySet<string>) => film.segments.filter(({ id }) => ids.has(id))

/** What it takes to move `ids` together, `by` seconds: they keep as they lie to each other, and what they come over gives way. */
export function shifted(film: Film, ids: ReadonlySet<string>, by: number): Step[] {
  const all = alone(film, ids)
  const steps: Step[] = all.map(({ id, start }) => ({ do: 'change', id, set: { start: start + by } }))
  if (all.length === 1) return [...steps, ...around(film, all[0], { ...all[0], start: all[0].start + by })]
  let now = done(film, steps, 'hand')
  const shots = all.filter(({ row }) => row === 'camera').length
  // All these are done as one, in which no name is given twice: not that of one that has gone since either.
  const used = new Set(wholeFilm(film).segments.map(({ id }) => id))
  for (const { id, row, part } of all) {
    if ((row === 'her' && part !== 'performance') || row === 'mouth' || row === 'caption') continue
    if (row === 'camera' && shots === 1) {
      // As when it is moved by itself.
      const was = film.segments.find(segment => segment.id === id)!
      const more = around(film, was, { ...was, start: was.start + by })
      now = done(now, more, 'hand')
      steps.push(...more)
      continue
    }
    const own = now.segments.find(segment => segment.id === id)!
    const more = roomFor({ media: now.media, segments: now.segments.filter(segment => !ids.has(segment.id)) }, own, used).map((step): Step => (row === 'camera' && step.do === 'change' ? { ...step, beside: true } : step))
    if (more.length === 0) continue
    now = done(now, more, 'hand')
    for (const { id } of now.segments) used.add(id)
    steps.push(...more)
  }
  return steps
}

/** What it takes to take `ids` out: where there was a shot there is still one. */
export function without(film: Film, ids: ReadonlySet<string>): Step[] {
  const all = alone(film, ids)
  const steps: Step[] = all.filter(({ row }) => row !== 'camera').map(({ id }) => ({ do: 'remove', id }))
  let now = film
  for (const { id } of all.filter(({ row }) => row === 'camera')) {
    const more: Step[] = [{ do: 'remove', id }, ...around(now, now.segments.find(segment => segment.id === id)!, null)]
    now = done(now, more, 'hand')
    steps.push(...more)
  }
  return steps
}
