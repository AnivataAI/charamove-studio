// Making room on the rows where only one thing can be at a time: the mouth, what was recorded, each kind of sound, and,
// where it is asked for, what stands behind her. What comes over a neighbour cuts it short; what it covers whole goes.

import type { Step } from './commands.ts'
import type { Film, Segment } from './document.ts'
import { wholeFilm } from './cast.ts'
import { endOf, idsOf, intoAfter, isArranged, laneOf, newId, SHORTEST } from './document.ts'

/** What must become of the others for `segment` to stand where it does; a new one is named as none of `taken` is. `asked`: backdrops of its layer make room too. `within`: what it is put in the middle of goes on after it. */
export function roomFor(film: Pick<Film, 'segments' | 'media' | 'captions'>, segment: Segment, taken: Iterable<string> = [], asked = false, within = false): Step[] {
  if (segment.row === 'her' && segment.part !== 'performance') return []
  // Those before everyone lie over each other, and those behind them; and sounds go on at once.
  if (segment.row === 'front' || segment.kind === 'effect' || (segment.row === 'backdrop' && !asked)) return []
  if (goesBeside(film, segment)) return []
  const lane = laneOf(segment)
  const steps: Step[] = []
  const least = STANDS[segment.row] === undefined ? HAIR : TOUCH
  // `film` may be one figure's view of it: what the others do has names as well.
  const used = new Set([segment.id, ...taken, ...idsOf(wholeFilm(film as Film))])
  for (const other of film.segments) {
    if (other.id === segment.id || laneOf(other) !== lane || goesBeside(film, other) || other.start >= endOf(segment) - least || endOf(other) <= segment.start + least) continue
    const before = segment.start - other.start
    const after = endOf(other) - endOf(segment)
    if ((segment.part === 'performance' || (within && STANDS[segment.row] === undefined)) && before >= SHORTEST && after >= SHORTEST) {
      // What is done over in the middle of a performance leaves what was before it and what comes after.
      const as = newId(film, used)
      used.add(as)
      steps.push({ do: 'split', id: other.id, at: segment.start, as }, { do: 'change', id: as, set: { start: endOf(segment), duration: after, ...intoAfter(other, endOf(segment) - other.start, film), ...kept(other) } }, { do: 'change', id: other.id, set: kept(other) })
    } else if (before >= SHORTEST && before >= after) {
      steps.push({ do: 'change', id: other.id, set: { duration: before, ...kept(other) } })
    } else if (after >= SHORTEST) {
      steps.push({ do: 'change', id: other.id, set: { start: endOf(segment), duration: after, ...intoAfter(other, endOf(segment) - other.start, film), ...kept(other) } })
    } else {
      steps.push({ do: 'remove', id: other.id })
    }
  }
  return steps
}

/** Captions whose phrases have places of their own are seen beside others. */
const goesBeside = (film: Pick<Film, 'captions'>, segment: Segment) => segment.row === 'caption' && isArranged(film, segment)

/** Cut short by another, a segment is no more its maker's choice than it was: its lock stays as it is. */
const kept = ({ locked }: Segment) => ({ locked: locked ?? false })

/** On these rows none gives way to one that is dragged over it: what is said there would be lost. How much (s) of one is left at least when its neighbour is made longer. */
const STANDS: Partial<Record<Segment['row'], number>> = { mouth: SHORTEST, caption: 0.3 }
/** So near (s) two only touch. */
const HAIR = 0.0005

/** Two of these that lie on each other by no more than this (s) only touch: times are kept to a thousandth, each on its own. */
const TOUCH = 0.002

type Span = [number, number]
/** `spans` with those in one that touch, or lie on each other by more than `least`, in order. */
function joined(spans: Span[], least: number): Span[] {
  const found: Span[] = []
  for (const [from, to] of spans.sort((a, b) => a[0] - b[0])) {
    const last = found.at(-1)
    if (last && from < last[1] - least) last[1] = Math.max(last[1], to)
    else found.push([from, to])
  }
  return found
}

/** By how much (s) `ids` cannot be moved together, from and to, in order: one of them would lie on one that stands. */
export function barred(film: Pick<Film, 'segments' | 'captions'>, ids: ReadonlySet<string>): readonly [number, number][] {
  const all: Span[] = []
  /** Between where one is moved over the other. */
  const between = (own: Span, other: Span) => {
    const [from, to] = [other[0] - own[1], other[1] - own[0]]
    // Two that only touch are kept from each other from where they are now.
    all.push([from < 0 && from >= -TOUCH ? 0 : from, to > 0 && to <= TOUCH ? 0 : to])
  }
  for (const row of Object.keys(STANDS)) {
    const [own, others]: [Span[], Span[]] = [[], []]
    for (const segment of film.segments) if (segment.row === row && !goesBeside(film, segment)) (ids.has(segment.id) ? own : others).push([segment.start, endOf(segment)])
    if (own.length === 0) continue
    // Two that lie on each other already are not kept apart.
    const on = (a: Span, b: Span) => a[0] < b[1] - TOUCH && b[0] < a[1] - TOUCH
    own.sort((a, b) => a[0] - b[0])
    /** Until when the first ones of them go on. */
    const ends: number[] = []
    for (const [, to] of own) ends.push(Math.max(to, ends.at(-1) ?? 0))
    const free: Span[] = []
    for (const other of others) {
      let [begun, last] = [0, own.length]
      while (begun < last) {
        const middle = (begun + last) >> 1
        if (own[middle][0] < other[1] - TOUCH) begun = middle + 1
        else last = middle
      }
      if (begun === 0 || ends[begun - 1] <= other[0] + TOUCH) free.push(other)
      else for (const each of own) if (!on(each, other)) between(each, other)
    }
    // Many in a row are as one: what nothing fits between.
    const rows = (spans: Span[]) => joined(spans.map(([from, to]): Span => [from, to]), -HAIR)
    for (const each of rows(own)) for (const other of rows(free)) between(each, other)
  }
  return joined(all, HAIR)
}

/** How far `ids` go when they are moved `by` seconds: as near to it as there is room for them. */
export function shiftOf({ segments, seconds }: Pick<Film, 'segments' | 'seconds'>, ids: ReadonlySet<string>, bars: readonly [number, number][], by: number): number {
  const starts = segments.filter(({ id }) => ids.has(id)).map(({ start }) => start)
  const [least, most] = [0 - Math.min(...starts), Math.max(0, seconds - SHORTEST - Math.max(...starts))]
  const wanted = Math.max(least, Math.min(most, by))
  const bar = bars.find(([from, to]) => wanted > from + HAIR && wanted < to - HAIR)
  if (!bar) return wanted
  return bar.filter(edge => edge >= least && edge <= most).sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))[0] ?? 0
}

/** Between when `segment` can be made to begin and to end: its neighbours get shorter for it, and are not covered. */
export function reachOf(film: Pick<Film, 'segments' | 'captions'>, segment: Segment): [number, number] {
  const least = STANDS[segment.row]
  if (least === undefined || goesBeside(film, segment)) return [0, Infinity]
  const others = film.segments.filter(other => other.row === segment.row && other.id !== segment.id && !goesBeside(film, other))
  const left = ({ duration }: Segment) => Math.min(least + 0.001, duration)
  return [
    Math.max(0, ...others.filter(({ start }) => start < segment.start).map(other => other.start + left(other))),
    Math.min(Infinity, ...others.filter(other => endOf(other) > endOf(segment)).map(other => endOf(other) - left(other))),
  ]
}

/** `change` of when `was` is, as it can be among the others. */
export function fitted<T extends Partial<Segment>>(film: Pick<Film, 'segments' | 'seconds'>, was: Segment, change: T): T {
  if (STANDS[was.row] === undefined) return change
  const ids = new Set([was.id])
  const start = change.start === undefined ? was.start : was.start + shiftOf(film, ids, barred(film, ids), change.start - was.start)
  return { ...change, ...(change.start === undefined ? {} : { start }), ...(change.duration === undefined ? {} : { duration: Math.max(SHORTEST, Math.min(change.duration, reachOf(film, { ...was, start })[1] - start)) }) }
}

/** Where a moved time may catch: the nearest of `marks` within `reach` of `at`, or null. */
export function caught(at: number, marks: readonly number[], reach: number): number | null {
  let best: number | null = null
  for (const mark of marks) if (Math.abs(mark - at) <= reach && (best === null || Math.abs(mark - at) < Math.abs(best - at))) best = mark
  return best
}
