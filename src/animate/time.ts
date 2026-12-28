// Time put into a film, and time taken out of it: what comes after goes with it. What is seen all along goes on through
// it; a sound, and what was recorded of a face, is cut there, and goes on after it where it was.

import type { SceneValues } from '../scenes/params.ts'
import type { Film, Row, Segment } from './document.ts'
import { keyedAt, isKeyed } from '../scenes/keys.js'
import { endOf, idsOf, intoAfter, laneOf, mayCut, newId, SHORTEST } from './document.ts'

const tidy = (time: number) => Math.round(time * 1000) / 1000
/** So near (s) two only touch. */
const TOUCH = 0.002
/** There is always one of these where one follows on another: time put in between is of the one before. */
const FOLLOW: readonly Row[] = ['camera', 'show', 'backdrop']
/** These cannot be longer than they are, or shorter in the middle. */
const isCutThere = ({ row, kind }: Segment) => row === 'sound' || row === 'mouth' || kind === 'recorded'
/** A nod or a blink is as long as it is; what is held can be held longer. */
const isHeld = (segment: Segment) => segment.row !== 'her' || mayCut(segment) || segment.kind === 'open' || segment.part === 'light'

/** What is set of a scene from `at` of its own time on is set `by` later. */
const keysLater = (values: SceneValues | undefined, at: number, by: number): Pick<Segment, 'values'> => (values && Object.values(values).some(isKeyed)
  ? { values: Object.fromEntries(Object.entries(values).map(([name, value]) => [name, isKeyed(value) ? value.map(key => (key.at < at - TOUCH ? key : { ...key, at: tidy(key.at + by) })) : value])) }
  : {})

/** And without the time `from` to `to` of its own: it is at once what it had come to by then. */
function keysWithout(values: SceneValues | undefined, from: number, to: number): Pick<Segment, 'values'> {
  if (!values || !Object.values(values).some(isKeyed)) return {}
  return { values: Object.fromEntries(Object.entries(values).map(([name, keys]) => {
    if (!isKeyed(keys)) return [name, keys]
    const [before, after] = [keys.filter(({ at }) => at < from - 0.0005), keys.filter(({ at }) => at > to + 0.0005).map(key => ({ ...key, at: tidy(key.at - (to - from)) }))]
    // Nothing is set in it, nor on the way over it.
    if (before.length + after.length === keys.length && (before.length === 0 || after.length === 0)) return [name, [...before, ...after]]
    const ease = keys.findLast(({ at }) => at <= to)?.ease
    const left = before.length > 0 ? [{ at: tidy(from), value: keyedAt(keys, from), ease: 'hold' as const }] : []
    return [name, [...before, ...left, { at: tidy(from + (left.length > 0 ? 0.001 : 0)), value: keyedAt(keys, to), ...(ease ? { ease } : {}) }, ...after.filter(({ at }) => at > from + 0.001)]]
  })) }
}

/** Later, or earlier, by so much: a caption's line is known again where that is then. */
const later = (segment: Segment, by: number): Segment => ({ ...segment, start: tidy(segment.start + by), ...(segment.of ? { of: { ...segment.of, start: tidy(segment.of.start + by) } } : {}) })

/** The half of `segment` from `at` on, as one of its own: it does not come there, it goes on. */
const rest = (film: Pick<Film, 'media'>, segment: Segment, at: number, id: string): Segment => {
  const { fadeIn: _, enter: __, peak: ___, ...half } = segment
  return { ...half, id, start: at, duration: tidy(endOf(segment) - at), ...intoAfter(segment, at - segment.start, film) }
}

/** `film` with `by` seconds put in at `at`. */
export function withTime(film: Film, at: number, by: number): Film {
  const used = idsOf(film)
  const name = () => {
    const id = newId({ segments: [] }, used)
    used.add(id)
    return id
  }
  /** On these lanes one begins there. */
  const begun = new Set(film.segments.filter(({ row, start }) => FOLLOW.includes(row) && Math.abs(start - at) <= TOUCH).map(laneOf))
  const [first, last] = [at <= TOUCH, at >= film.seconds - TOUCH]
  const longer = (segment: Segment): Segment => ({ ...segment, duration: tidy(segment.duration + by), ...(segment.peak !== undefined && segment.start + segment.peak > at ? { peak: tidy(segment.peak + by) } : {}), ...keysLater(segment.values, at - segment.start + (segment.into ?? 0), by) })
  const segments = film.segments.flatMap((segment): Segment[] => {
    const follows = FOLLOW.includes(segment.row)
    if (segment.start >= at - TOUCH) return [follows && first && segment.start <= TOUCH ? longer(segment) : later(segment, by)]
    if (endOf(segment) <= at + TOUCH) return [follows && Math.abs(endOf(segment) - at) <= TOUCH && (last || begun.has(laneOf(segment))) ? { ...segment, duration: tidy(segment.duration + by) } : segment]
    if (!isCutThere(segment)) return [isHeld(segment) ? longer(segment) : segment]
    const [before, after] = [at - segment.start, endOf(segment) - at]
    if (after < SHORTEST) return [{ ...segment, duration: tidy(before) }]
    if (before < SHORTEST) return [later(segment, by)]
    const { fadeOut: _, ...half } = segment
    return [{ ...half, duration: tidy(before), ...(segment.peak !== undefined ? { peak: Math.min(segment.peak, tidy(before)) } : {}) }, later(rest(film, segment, at, name()), by)]
  })
  return { ...film, seconds: tidy(film.seconds + by), segments }
}

/** `film` without what is from `from` to `to`. */
export function withoutTime(film: Film, from: number, to: number): Film {
  const by = to - from
  const used = idsOf(film)
  const name = () => {
    const id = newId({ segments: [] }, used)
    used.add(id)
    return id
  }
  const segments = film.segments.flatMap((segment): Segment[] => {
    const [start, end] = [segment.start, endOf(segment)]
    if (start >= to - TOUCH) return [later(segment, -by)]
    if (end <= from + TOUCH) return [segment]
    const [before, after] = [from - start, end - to]
    const isCut = isCutThere(segment)
    if (before >= SHORTEST && after >= SHORTEST && !isCut) {
      const { peak } = segment
      return [{ ...segment, duration: tidy(segment.duration - by), ...(peak === undefined ? {} : { peak: tidy(peak <= before ? peak : Math.max(before, peak - by)) }), ...keysWithout(segment.values, before + (segment.into ?? 0), before + by + (segment.into ?? 0)) }]
    }
    return [
      ...(before >= SHORTEST ? [{ ...segment, duration: tidy(before), ...(segment.peak !== undefined ? { peak: Math.min(segment.peak, tidy(before)) } : {}) }] : []),
      ...(after >= SHORTEST ? [later(rest(film, segment, to, before >= SHORTEST ? name() : segment.id), -by)] : []),
    ]
  })
  // What was too short to be left is no hole: the one before it goes on.
  const filled = segments.map(segment => {
    // Nor is it one at the film's beginning.
    if (from < SHORTEST && FOLLOW.includes(segment.row) && segment.start > 0 && segment.start < SHORTEST) return { ...segment, start: 0, duration: tidy(endOf(segment)) }
    if (!FOLLOW.includes(segment.row) || endOf(segment) < from - SHORTEST || endOf(segment) >= from + SHORTEST) return segment
    const next = segments.find(other => other !== segment && laneOf(other) === laneOf(segment) && other.start > endOf(segment) && other.start <= from + SHORTEST)
    return next ? { ...segment, duration: tidy(next.start - segment.start) } : segment
  })
  return { ...film, seconds: tidy(film.seconds - by), segments: filled }
}
