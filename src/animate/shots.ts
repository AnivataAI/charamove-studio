// The first draft of the shots, and putting them among those there are. Another shot comes where a phrase
// begins, on the bar where there is music, and stays for some time; louder is nearer; while a hand is up it is
// seen. Of a song it goes by the parts: each begins with another shot, a chorus with all of them, and there they change
// sooner than in a quiet part. Two that are nearly as near pass into each other: cut from one to the other it would look like a mistake. Each
// moves in its own way, no two in turn alike: quiet ones slowly, around her or up to her face, loud ones with the beat.

import type { Asked, Step } from './commands.ts'
import type { Phrase } from './draft.ts'
import type { Film, Segment } from './document.ts'
import type { Framing } from './camera.ts'
import type { Pulse } from './pulse.ts'
import { shotsOf } from './camera.ts'
import { wholeFilm } from './cast.ts'
import { done } from './commands.ts'
import { endOf, FRAMINGS, idsOf, SHORTEST } from './document.ts'
import { changesAfter } from './changing.ts'
import { nearest } from './pulse.ts'
import { roomFor } from './room.ts'
import { partAt, songParts } from './songParts.ts'
import { chances } from './sample.ts'

/** A shot lasts so long (s) at least, before another may come: from, to; so much of it where it is loud; and there is so much left for the last. */
const LASTS = [2.2, 3.7] as const
const LOUD = 0.65
/** With music shots stay so many times as long in its quiet parts, its usual and its loud ones. */
const PACE = [1.5, 1, 0.6] as const
/** How much what is seen goes by the part of the song, and not by the voice. */
const BY_PART = 0.7
/** A part's first shot takes the place of one that begins so near (s) to it. */
const BESIDE = 1.6
const LAST = 1.9
/** With music, another comes with a bar after so long (s) at most, though no phrase begins there. */
const STAYS = 3.8
/** It comes so long before the phrase, with her head (draft.ts). */
const BEFORE = 0.15
/** One less than so much nearer or farther is passed into, over so long (s). */
const CUTS = 1.5
export const GLIDE = 0.9
/** What is left of a shot shorter than this is no shot. */
const TOO_SHORT = 1

export function draftShots(phrases: readonly Phrase[], { seconds, seed, lively, framings, wide, hands, pulse = null, lands = () => false }: {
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
  /** Whether one that comes from beside ends where it is to. */
  lands?: (shot: Asked) => boolean
}): Asked[] {
  const near = FRAMINGS.filter(kind => framings[kind] !== undefined)
  if (phrases.length === 0 || near.length < 2) return []
  const chance = chances(seed + 101)
  const between = (least: number, most: number) => least + (most - least) * chance()
  const louds = phrases.map(({ loud }) => loud)
  const [quietest, loudest] = [Math.min(...louds), Math.max(...louds)]
  const parts = songParts(pulse, seconds)
  /** A part that is louder than the last one: a chorus, mostly. */
  const opens = (at: number) => parts.some(({ start, loud }, index) => index > 0 && loud === 2 && parts[index - 1].loud < 2 && Math.abs(start - at) < 0.01)
  const paceAt = (at: number) => (pulse ? PACE[partAt(parts, at).loud as 0 | 1 | 2] : 1)
  const strongIn = (from: number, to: number) => {
    const said = phrases.filter(({ start, end }) => start < to && end > from)
    const voice = said.length === 0 || loudest - quietest < 2 ? 0.5 : (Math.max(...said.map(({ loud }) => loud)) - quietest) / (loudest - quietest)
    return pulse ? (1 - BY_PART) * voice + BY_PART * partAt(parts, from).loud / 2 : voice
  }
  const starts = [0]
  let lasts = between(...LASTS)
  const bars = pulse?.bars.map(({ start }) => start) ?? []
  const reach = pulse ? Math.min(1.2, pulse.bar * pulse.each / 2) : 0
  const pace = 0.7 + 0.3 * lively
  const begin = (at: number) => {
    starts.push(at)
    lasts = between(...LASTS) * (pulse ? paceAt(at) : strongIn(at, at + LAST) > 0.6 ? LOUD : 1)
  }
  /** Where nothing is said for long the music goes on, and so do the shots, up to `until`. */
  const fill = (until: number) => {
    for (const bar of bars) if (bar - starts.at(-1)! > Math.max(STAYS * paceAt(starts.at(-1)!), lasts) / pace && until - bar > LAST && seconds - bar > LAST) begin(bar)
  }
  for (const { start } of phrases) {
    const at = nearest(bars, start, reach) ?? Math.max(0, start - BEFORE)
    fill(at)
    if (at - starts.at(-1)! < Math.max(LAST, lasts / pace) || seconds - at < LAST) continue
    begin(at)
  }
  fill(seconds)
  for (const { start: at } of parts.slice(1)) {
    if (seconds - at < LAST || at < LAST) continue
    for (let index = starts.length - 1; index > 0; index -= 1) if (Math.abs(starts[index] - at) < BESIDE) starts.splice(index, 1)
    starts.push(at)
    starts.sort((a, b) => a - b)
  }
  const middles = near.filter(kind => kind === 'waist' || kind === 'bust')
  const shots: (Asked & { up: boolean })[] = []
  const endAt = (index: number) => starts[index + 1] ?? seconds
  const handIn = (index: number) => index < starts.length && hands.some(hand => hand.start < endAt(index) - 0.3 && hand.end > starts[index] + 0.3)
  const withHand: Framing = wide && middles.includes('waist') ? 'waist' : 'whole'
  for (const [index, start] of starts.entries()) {
    const end = endAt(index)
    const hand = handIn(index)
    const last = shots.at(-1)
    const wanted: Framing[] = opens(start) ? ['whole', ...middles] : hand ? [withHand]
      : index === 0 || (index === starts.length - 1 && starts.length > 2) ? ['whole', ...middles]
        : strongIn(start, end) > 0.7 ? ['close', ...middles.toReversed(), 'whole']
          : chance() < 0.75 ? [...(chance() < 0.5 ? middles : middles.toReversed()), 'close', 'whole'] : ['whole', 'close', ...middles]
    // One it was only just comes last, and the whole the least: it is the same picture each time.
    const lately = shots.at(-2)?.kind
    const others = wanted.filter(kind => near.includes(kind) && kind !== last?.kind).sort((a, b) => (opens(start) ? 0 : Number(a === lately) - Number(b === lately)))
    // Where a hand comes next, or a chorus opens, it is known what that is to be.
    const next = index + 1 < starts.length && opens(starts[index + 1]) ? 'whole' : handIn(index + 1) ? withHand : undefined
    const kind = others.find(kind => hand || opens(start) || kind !== next) ?? others[0]
    if (!kind) {
      // As it is already: it only stays longer.
      last!.duration = end - last!.start
      last!.up = true
      continue
    }
    shots.push({ row: 'camera', kind, start, duration: end - start, up: hand })
  }
  const ways = waysFor(seed, lively)
  // Loud is what is louder than the rest of it; where all is alike, every other one is taken for that, or they would all move alike.
  const strong = shots.map(({ start, duration }) => strongIn(start, start + duration))
  const [least, most] = [Math.min(...strong), Math.max(...strong)]
  const loud = (index: number) => strong[index] > 0.45 && (most - least < 0.12 ? index % 2 === 1 : strong[index] > least + (most - least) * 0.55)
  return shots.map(({ up, ...shot }, index) => {
    const before = shots[index - 1]
    const apart = before && framings[before.kind as Framing]! / framings[shot.kind as Framing]!
    const passes = before && Math.max(apart, 1 / apart) < CUTS ? { fadeIn: Math.min(GLIDE, shot.duration / 2) } : {}
    return { ...shot, ...passes, ...ways({ lands: move => lands({ ...shot, ...move }), kind: shot.kind as Framing, duration: shot.duration, up, loud: loud(index), beats: pulse !== null, whole: shot.kind === 'whole' && near.includes('waist'), left: index === 0 ? Infinity : shots.length - 1 - index }) }
  })
}

type Move = Pick<Segment, 'move' | 'x' | 'y' | 'roll' | 'turn' | 'hand' | 'beat' | 'ease'> & { amount?: number }
/** How far away what stands behind is, in every shot. */
export const DEPTH = 0.5
/** Shorter ones than this (s) do not go anywhere: there is no time to see it. */
const GOES = 1.8
/** All the way aside, a shot goes over so much of what it sees (camera.ts). */
const ASIDE = 0.4

/** Gives each shot after another how it moves: another way than the two before it. */
function waysFor(seed: number, lively: number) {
  const chance = chances(seed + 211)
  const lately: string[] = []
  const most = 0.5 + 0.5 * lively
  const far = (least: number, up: number) => Math.round(Math.min(1, (least + (up - least) * chance()) * most) * 100) / 100
  const side = () => (chance() < 0.5 ? -1 : 1)
  return ({ lands, kind, duration, up, loud, beats, whole, left }: { lands: (move: Move) => boolean, kind: Framing, duration: number, up: boolean, loud: boolean, beats: boolean, /** She is there from head to foot. */ whole: boolean, /** So many come after it. */ left: number }): Move & { depth: number } => {
    const near = kind === 'close' ? 0.6 : 1
    const beat = beats && loud && lively > 0.4 ? { beat: far(0.5, 0.9) } : {}
    const goes = duration > GOES
    const all: Record<string, () => Move> = {
      // From her whole it goes in past her feet, and out until they are there.
      in: () => ({ move: 'in', amount: far(0.4, 0.75) * near, ...(loud ? { ease: 'crisp' } : {}), ...beat }),
      out: () => ({ move: 'out', amount: far(0.45, 0.8) * near, ...beat }),
      around: () => ({ move: side() < 0 ? 'around-left' : 'around-right', amount: far(0.6, 1), ...(whole ? {} : beat) }),
      // Up to her face from under it, or to it from beside: it ends where such a shot is by itself.
      up: () => { const amount = far(0.35, 0.6) * (kind === 'waist' ? 0.7 : near); return { move: 'up', amount, y: thousandths(ASIDE * amount) } },
      aside: () => { const [amount, way] = [far(0.35, 0.6) * near, side()]; return { move: way < 0 ? 'left' : 'right', amount, x: thousandths(-way * ASIDE * amount) } },
      // It leans, and comes upright or goes over to the other side.
      lean: () => { const roll = side() * Math.round((2 + 3 * chance()) * most * 10) / 10; return { roll, turn: Math.round(-roll * (chance() < 0.5 ? 1 : 1.8) * 10) / 10, ...beat } },
      hand: () => ({ hand: far(0.5, 0.9) }),
      beat: () => beat,
      still: () => ({}),
    }
    const there = left === 0 && !up ? ['out']
      : whole ? (up ? ['around', 'still'] : ['out', 'in', 'around'])
        : up ? ['around', 'hand', 'still']
          : !goes ? ['beat' in beat ? 'beat' : 'hand', 'hand', 'still']
            : loud ? ['in', 'lean', 'beat' in beat ? 'beat' : 'hand', 'out', 'around']
              : ['in', 'around', 'up', 'aside', 'hand', 'out']
    // It ends going away from her: right before that it does not.
    const wanted = left === 1 ? there.filter(way => way !== 'out') : there
    // By chance among those it was not lately.
    const free = wanted.filter(way => !lately.includes(way))
    let way = free[Math.floor(chance() * free.length)] ?? wanted.find(way => way !== lately.at(-1)) ?? wanted[0]
    let move = all[way]()
    while ((way === 'up' || way === 'aside') && !lands(move)) {
      free.splice(free.indexOf(way), 1)
      way = free[Math.floor(chance() * free.length)] ?? 'still'
      move = all[way]()
    }
    lately.push(way)
    if (lately.length > 2) lately.shift()
    return { depth: DEPTH, ...move }
  }
}
const thousandths = (value: number) => Math.round(value * 1000) / 1000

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
      else if (last && last.duration < TOO_SHORT) found[found.length - 1] = { ...shot, start: last.start, duration: stop - last.start, fadeIn: undefined }
      else found.push({ ...shot, start, duration: stop - start, ...(shot.fadeIn && start > shot.start + 0.001 ? { fadeIn: undefined } : {}) })
    }
    return found
  })
}

/** Has the picture be `kind` from `time` on: until the shot there now ends, or the next begins. The one there ends for it. */
export function shotHere(film: Pick<Film, 'segments' | 'seconds'>, kind: Framing, time: number, /** Of whom it is. */ who?: string, /** Whether such a shot would have another only in part. */ cutsOthers: (shot: Asked) => boolean = () => false): Step[] {
  const shots = shotsOf(film)
  const now = Math.max(0, Math.min(time, film.seconds - 0.5))
  const there = shots.findLast(shot => shot.start <= now + 0.05 && endOf(shot) > now + 0.05)
  // Of the whole there is one.
  if (there?.kind === kind && (kind === 'whole' || there.who === who)) return []
  const alone = (shot: Asked): { alone?: true } => (cutsOthers(shot) ? { alone: true } : {})
  // At its beginning it is that shot that is meant.
  if (there && now - there.start < 0.1) {
    const set = { kind, zoom: undefined, x: undefined, y: undefined, who, ...(there.keys ? { keys: { x: [], y: [], zoom: [] } } : {}) }
    return [{ do: 'change', id: there.id, set: { ...set, alone: undefined, ...alone({ ...there, ...set, keys: undefined }) } }]
  }
  const next = shots.find(({ start }) => start > now + 0.05)
  const end = there ? endOf(there) : next?.start ?? film.seconds
  const shot: Asked = { row: 'camera', kind, ...(who === undefined ? {} : { who }), start: now, duration: Math.max(SHORTEST, Math.min(end, next?.start ?? end) - now), depth: there?.depth ?? (shots.length > 0 ? shots[0].depth : DEPTH) }
  return [
    ...(there ? [{ do: 'change' as const, id: there.id, set: { duration: now - there.start }, beside: true as const }] : []),
    { do: 'add', segment: { ...shot, ...alone(shot) } },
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
  const set = (shot: Segment, { start, end }: { start: number, end: number }): Step[] => (Math.abs(shot.start - start) < 0.0005 && Math.abs(endOf(shot) - end) < 0.0005 ? [] : [{ do: 'change', id: shot.id, set: { start, duration: end - start, ...(shot.keys && Math.abs(shot.start - start) >= 0.0005 ? { keys: changesAfter(shot.keys, start - shot.start) } : {}) }, beside: true }])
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
  const used = idsOf(wholeFilm(film))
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
