// Time put into a film, and time taken out of it: what comes after goes with it. What is seen all along goes on through
// it; a sound, and what was recorded of a face, is cut there, and goes on after it where it was.

import type { Film, Row, Segment } from './document.ts'
import type { Changing } from './changing.ts'
import { keyedAt, isKeyed } from '../scenes/keys.js'
import { MOST_KEYS } from '../scenes/params.ts'
import { MOST_MOMENTS, valueAt } from './changing.ts'
import { endOf, idsOf, intoAfter, laneOf, mayCut, newId, SHORTEST } from './document.ts'

const tidy = (time: number) => Math.round(time * 1000) / 1000
/** So near (s) two only touch. */
const TOUCH = 0.002
/** So far (s) two moments of a scene that is set are kept from each other, each of them being rounded. */
const APART = 0.002
/** There is always one of these where one follows on another: time put in between is of the one before. */
const FOLLOW: readonly Row[] = ['camera', 'show', 'backdrop']
/** These cannot be longer than they are, or shorter in the middle. */
const isCutThere = ({ row, kind }: Segment) => row === 'sound' || row === 'mouth' || kind === 'recorded'
/** A nod or a blink is as long as it is; what is held can be held longer. */
const isHeld = (segment: Segment) => segment.row !== 'her' || mayCut(segment) || segment.kind === 'open' || segment.part === 'light' || segment.part === 'toggle'

/** What is set at moments: of a scene, counted from where it is into, or where one is and how much of it there is, from where it begins. */
type Set = Segment['values'] | Segment['keys']
type Keys = Extract<NonNullable<Segment['values']>[string], readonly { at: number }[]>
/** What `name`, set at `keys`, is by `at` of that time. */
type Known = (name: string, keys: Keys, at: number) => Keys[number]['value']
const setOf = (segment: Segment): { of: 'values' | 'keys', values: Set, into: number, known: Known, most: number }[] => [
  { of: 'values', values: segment.values, into: segment.into ?? 0, known: (_, keys, at) => keyedAt(keys, at), most: MOST_KEYS },
  { of: 'keys', values: segment.keys, into: 0, known: (name, _, at) => valueAt(segment, name as Changing, segment.start + at), most: MOST_MOMENTS },
]
const asSet = (all: readonly [string, Set][]): Pick<Segment, 'values' | 'keys'> => Object.fromEntries(all.filter(([, values]) => values && Object.values(values).some(isKeyed)))

/** What is set of `segment` from `at` of its time on is set `by` later. */
const keysLater = (segment: Segment, at: number, by: number) => asSet(setOf(segment).map(({ of, values, into, known, most }) => [of, setLater(values, at + into, by, known, most)]))
const setLater = (values: Set, at: number, by: number, known: Known, most: number): Set => (values && Object.fromEntries(Object.entries(values).map(([name, keys]) => {
  if (!isKeyed(keys)) return [name, keys]
  // And what the sum was rounded to.
  const near = APART + 0.0005
  const [before, after] = [keys.filter(key => key.at < at - near), keys.filter(key => key.at > at + near).map(key => ({ ...key, at: tidy(key.at + by) }))]
  // Of two there, where time was taken out, it was the first and goes on from the last.
  const those = keys.filter(key => Math.abs(key.at - at) <= near)
  const [here, last] = [those[0], those.at(-1)]
  // Nothing is on its way there, or no more can be set.
  if (!here && (before.length === 0 || after.length === 0) || keys.length > most - 2) return [name, [...before, ...those.map(key => ({ ...key, at: tidy(key.at + by) })), ...after]]
  // On its way there it stays, for as long as was put in, what it has come to; what was before is as it was.
  const from = tidy(Math.max(0, at))
  const { value, ease }: Pick<Keys[number], 'value' | 'ease'> = here ?? { value: known(name, keys, at), ease: before.at(-1)!.ease }
  if (after.length === 0 && here === last) return [name, [...before, { at: here!.at, value }]]
  return [name, [...before, { at: here?.at ?? from, value, ease: 'hold' }, { ...(last ?? { value, ...(ease ? { ease } : {}) }), at: tidy((here?.at ?? from) + by) }, ...after]]
})) as Set)

/** And without the time `from` to `to` of its own: it is at once what it had come to by then. */
const keysWithout = (segment: Segment, from: number, to: number) => asSet(setOf(segment).map(({ of, values, into, known, most }) => [of, setWithout(values, from + into, to + into, known, most)]))
function setWithout(values: Set, from: number, to: number, known: Known, most: number): Set {
  // How far aside a shot is goes by how near it is: where that leaps, both do.
  const moves = values !== undefined && 'zoom' in values
  return values && Object.fromEntries(Object.entries(values).map(([name, keys]) => {
    if (!isKeyed(keys)) return [name, keys]
    const cut = tidy(from)
    const [before, after] = [keys.filter(({ at }) => at < cut - APART), keys.filter(({ at }) => at > to + 0.0005).map(key => ({ ...key, at: tidy(key.at - (to - from)) }))]
    // Nothing is set in it, nor on the way over it.
    if (before.length + after.length === keys.length && (before.length === 0 || after.length === 0)) return [name, [...before, ...after]]
    // Those that come so soon after that they would be one with what it is by then: it is what the last of them is.
    const soon = after.findLast(({ at }) => at <= cut + 2 * APART)
    const ease = (soon ?? keys.findLast(({ at }) => at <= to))?.ease
    const [was, now] = [known(name, keys, from), soon?.value ?? known(name, keys, to)]
    const left = cut > 0 && (was !== now || moves) ? [{ at: cut, value: was, ease: 'hold' as const }] : []
    const made = [...before, ...left, { at: tidy(cut + (left.length > 0 ? APART : 0)), value: now, ...(ease ? { ease } : {}) }, ...after.filter(({ at }) => at > cut + 2 * APART)]
    // As many as there may be: of those that lie closest to the one before, one is hardly missed.
    while (made.length > most) {
      const gaps = made.map(({ at }, index) => (index === 0 || Math.abs(at - cut) <= APART ? Infinity : at - made[index - 1].at))
      made.splice(gaps.indexOf(Math.min(...gaps)), 1)
    }
    return [name, made]
  })) as Set
}

/** Later, or earlier, by so much: a caption's line is known again where that is then. */
const later = (segment: Segment, by: number): Segment => ({ ...segment, start: tidy(segment.start + by), ...(segment.of ? { of: { ...segment.of, start: tidy(segment.of.start + by) } } : {}) })

/** The half of `segment` from `at` on, as one of its own: it does not come there, it goes on. */
const rest = (film: Pick<Film, 'media'>, segment: Segment, at: number, id: string): Segment => {
  const { fadeIn: _, enter: __, peak: ___, ...half } = segment
  const from = intoAfter(segment, at - segment.start, film)
  if (from.into !== undefined) from.into = tidy(from.into)
  return { ...half, id, start: at, duration: tidy(endOf(segment) - at), ...from }
}

/** `film` with `by` seconds put in at `at`. `taken`: ids that are given already. */
export function withTime(film: Film, at: number, by: number, taken: Iterable<string> = []): Film {
  const used = new Set([...idsOf(film), ...taken])
  const name = () => {
    const id = newId({ segments: [] }, used)
    used.add(id)
    return id
  }
  /** On these lanes one begins there. */
  const begun = new Set(film.segments.filter(({ row, start }) => FOLLOW.includes(row) && Math.abs(start - at) <= TOUCH).map(laneOf))
  const [first, last] = [at <= TOUCH, at >= film.seconds - TOUCH]
  const longer = (segment: Segment): Segment => ({ ...segment, duration: tidy(segment.duration + by), ...(segment.peak !== undefined && segment.start + segment.peak > at ? { peak: tidy(segment.peak + by) } : {}), ...keysLater(segment, at - segment.start, by) })
  const segments = film.segments.flatMap((segment): Segment[] => {
    const follows = FOLLOW.includes(segment.row)
    if (segment.start >= at - TOUCH) return [follows && first && segment.start <= TOUCH ? longer(segment) : later(segment, by)]
    if (endOf(segment) <= at + TOUCH) return [follows && Math.abs(endOf(segment) - at) <= TOUCH && (last || begun.has(laneOf(segment))) ? { ...segment, duration: tidy(segment.duration + by) } : segment]
    if (!isCutThere(segment)) return [isHeld(segment) ? longer(segment) : segment]
    const [before, after] = [at - segment.start, endOf(segment) - at]
    // One too short to be two is where most of it is.
    if (before < SHORTEST && after < SHORTEST) return [before < after ? later(segment, by) : segment]
    if (after < SHORTEST) return [{ ...segment, duration: tidy(before) }]
    if (before < SHORTEST) return [later(segment, by)]
    const { fadeOut: _, ...half } = segment
    return [{ ...half, duration: tidy(before), ...(segment.peak !== undefined ? { peak: Math.min(segment.peak, tidy(before)) } : {}) }, later(rest(film, segment, at, name()), by)]
  })
  return { ...film, seconds: tidy(film.seconds + by), segments }
}

/** `film` without what is from `from` to `to`. */
export function withoutTime(film: Film, from: number, to: number, taken: Iterable<string> = []): Film {
  const by = to - from
  const used = new Set([...idsOf(film), ...taken])
  const name = () => {
    const id = newId({ segments: [] }, used)
    used.add(id)
    return id
  }
  const segments = film.segments.flatMap((segment): Segment[] => {
    const [start, end] = [segment.start, endOf(segment)]
    if (start >= to - TOUCH) {
      if (start >= to) return [later(segment, -by)]
      const duration = Math.max(SHORTEST, tidy(end - to))
      return [{ ...later(segment, -by), start: tidy(from), duration, ...(segment.peak === undefined ? {} : { peak: Math.min(segment.peak, duration) }) }]
    }
    if (end <= from + TOUCH) return [segment]
    const [before, after] = [from - start, end - to]
    const isCut = isCutThere(segment)
    if (before >= SHORTEST && after >= SHORTEST && !isCut) {
      const { peak } = segment
      return [{ ...segment, duration: tidy(segment.duration - by), ...(peak === undefined ? {} : { peak: tidy(peak <= before ? peak : Math.max(before, peak - by)) }), ...keysWithout(segment, before, before + by) }]
    }
    // What goes on after it does not fade out before.
    const { fadeOut: _, ...going } = segment
    return [
      ...(before >= SHORTEST ? [{ ...(after >= SHORTEST ? going : segment), duration: tidy(before), ...(segment.peak !== undefined ? { peak: Math.min(segment.peak, tidy(before)) } : {}) }] : []),
      ...(after >= SHORTEST ? [later(rest(film, segment, to, before >= SHORTEST ? name() : segment.id), -by)] : []),
    ]
  })
  return { ...film, seconds: tidy(film.seconds - by), segments: whole(film, segments, from, to) }
}

/** `segments`, what is left of `film` without `from` to `to`, with no hole there where there was none: what was too short to be left is of the one beside it. */
function whole(film: Film, segments: Segment[], from: number, to: number): Segment[] {
  const made = new Map(segments.map(segment => [segment.id, segment]))
  for (const [lane, were] of Map.groupBy(film.segments.filter(({ row }) => FOLLOW.includes(row)), laneOf)) {
    const left = were.findLast(segment => segment.start < from && endOf(segment) >= from - TOUCH)
    const right = were.findLast(segment => segment.start <= to + TOUCH && endOf(segment) > to)
    if (!left && from > 0) continue
    const now = [...made.values()].filter(segment => laneOf(segment) === lane).sort((a, b) => a.start - b.start)
    if (now.some(segment => segment.start < from - TOUCH && endOf(segment) > from + TOUCH)) continue
    const begun = left?.start ?? 0
    const until = tidy(from + (right ? endOf(right) - to : 0))
    // Of those that lie over each other, the one that goes on longest.
    const before = now.filter(segment => segment.start < from - TOUCH && endOf(segment) >= begun - TOUCH).reduce<Segment | undefined>((one, other) => (one && endOf(one) >= endOf(other) ? one : other), undefined)
    const after = now.find(segment => segment.start >= from - TOUCH && segment.start <= until + TOUCH)
    const ends = after ? after.start : until
    if (before && endOf(before) < ends) made.set(before.id, { ...before, duration: tidy(ends - before.start) })
    else if (!before && after && after.start > begun) made.set(after.id, { ...after, start: begun, duration: tidy(endOf(after) - begun) })
  }
  return segments.map(segment => made.get(segment.id)!)
}
