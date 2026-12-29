// The two sides of a cut under a transition: where the cut is, and at what time each side is looked at. She moves on
// through both; what she stands before and how she is seen stays, on the side that is not on, as it was next to the cut.

import type { Film, Segment } from './document.ts'
import { isByFigures } from './document.ts'
import { drawsNothing, usesOf, type Use } from '../scenes/uses.ts'
import { aboutCut } from './atOnce.ts'
import { fillsAt } from './changing.ts'
import { endOf } from './document.ts'
import { wholeFilm } from './cast.ts'

/** The last moment (s) before a cut: times are kept to a thousandth. */
const RIGHT_BEFORE = 0.001
/** Nearer (s) than this they are one: where one ends is worked out, and may be a hair off where the next begins. */
const SAME = 0.0005

/** What `segment` works on, of all that is seen; nothing when it only draws. */
export function worksOn(film: Pick<Film, 'scenes'>, segment: Segment): readonly Use[] {
  const scene = segment.kind === 'code' && segment.row === 'front' ? film.scenes?.[segment.scene!] : undefined
  return scene ? usesOf(scene.code) : []
}

export type Side = 'before' | 'after'
/** Whether it shows what is before and after a cut: that is seen for as long as it is there. */
export const joins = (film: Pick<Film, 'scenes'>, segment: Segment) => worksOn(film, segment).some(use => use === 'before' || use === 'after')
const [ANEW, ABOUT, JOINS, LOOKS] = [0, 1, 2, 3]
/** The id of the one figure `segment` is for alone; what goes over a cut is of the whole picture. */
export const onlyOf = (film: Pick<Film, 'scenes'>, segment: Segment): string | undefined => (segment.row === 'front' && segment.only !== 'all' && !joins(film, segment) ? segment.only : undefined)
/** Whether `segment` is seen on the one figure it is for: with the picture alone to go by it cannot tell them from the rest. */
export function isOnThem(film: Pick<Film, 'scenes'>, segment: Segment): boolean {
  const uses = worksOn(film, segment)
  return onlyOf(film, segment) !== undefined && segment.mask !== 'around' && uses.length > 0 && uses.every(use => use === 'picture')
}
/** By what `segment` is masked; by a picture, it may be seen on one figure alone besides. */
export const maskFor = (film: Pick<Film, 'scenes'>, segment: Segment): string | undefined => segment.mask ?? (isOnThem(film, segment) ? 'figures' : undefined)
/** What puts the picture together anew from what stands behind them and them, what is about them, what goes over a cut, and the others. */
function rankOf(film: Pick<Film, 'scenes'>, segment: Segment): number {
  const uses = worksOn(film, segment)
  // What is masked by the figures goes by where they are then: over a cut each side has its own.
  return joins(film, segment) ? JOINS : uses.includes('behind') ? ANEW : uses.includes('people') || uses.includes('each') || uses.includes('parts') || onlyOf(film, segment) !== undefined || (segment.row === 'front' && isByFigures(segment.mask)) ? ABOUT : LOOKS
}
/** Whether two of one layer lie by when they begin. */
export const alikeIn = (film: Pick<Film, 'scenes'>, a: Segment, b: Segment): boolean => rankOf(film, a) === rankOf(film, b)
/**
 * How two of a row lie, the lower first: by their layers; of one layer by what they do, then by when they begin. So where
 * no layer is said none does away with another: what goes over a cut makes one of its two sides, and a look is on what
 * comes of it.
 */
export const lies = (film: Pick<Film, 'scenes'>, a: Segment, b: Segment): number => (a.layer ?? 0) - (b.layer ?? 0) || rankOf(film, a) - rankOf(film, b) || a.start - b.start
const laidAt = (film: Pick<Film, 'scenes' | 'segments'>, row: Segment['row'], time: number): Segment[] =>
  film.segments.filter(segment => segment.row === row && time >= segment.start && time < endOf(segment)).sort((a, b) => lies(film, a, b))
/** What stands behind everyone at `time`, the lowest first. */
export const behindAt = (film: Pick<Film, 'scenes' | 'segments'>, time: number): Segment[] => laidAt(film, 'backdrop', time)
/** And what is before them. */
export const frontAt = (film: Pick<Film, 'scenes' | 'segments'>, time: number): Segment[] => laidAt(film, 'front', time)
/** What a side of the cut that `over` goes over, looked at at `at`, has on it by itself: what lies under `over`, but no other that goes over a cut. */
export const onSide = (film: Film, { over, at }: Pick<Of, 'over' | 'at'>): Segment[] => frontAt(film, at).filter(segment => !joins(film, segment) && lies(film, segment, over) < 0)

/** The scenes on that side, but for those that draw nothing; pictures and videos there are drawn by themselves (compose.ts). */
export const drawnOn = (film: Film, of: Pick<Of, 'over' | 'at'>): Segment[] => onSide(film, of).filter(({ kind, scene }) => kind === 'code' && !drawsNothing(film.scenes?.[scene!]?.code ?? ''))

/** A side of the cut that `over` goes over, looked at at `at`. */
export interface Of { over: Segment, side: Side, at: number }
/** The sides that `segment` works on at `time`. */
export function sidesFor(film: Film, segment: Segment, time: number): Of[] {
  const uses = worksOn(film, segment)
  const at = joins(film, segment) ? sidesOf(film, segment, time) : null
  return at ? (['before', 'after'] as const).filter(side => uses.includes(side)).map(side => ({ over: segment, side, at: at[side] })) : []
}

/** When what is seen changes, the time next to `time` of those `among` allows; null where there is none. */
function cutBy(film: Film, time: number, among: (at: number) => boolean): number | null {
  const all: number[] = []
  for (const segment of wholeFilm(film).segments) {
    const { row, start, duration, place } = segment
    if (row !== 'camera' && row !== 'backdrop' && row !== 'show') continue
    // A small picture that comes or goes makes no other picture of it.
    if (place && !fillsAt(film, segment, start) && !fillsAt(film, segment, start + duration)) continue
    // A shot goes on until the next: only where one begins is another picture.
    for (const at of row === 'camera' ? [start] : [start, start + duration]) if (among(at)) all.push(at)
  }
  const best = all.reduce<number | null>((best, at) => (best === null || Math.abs(at - time) < Math.abs(best - time) ? at : best), null)
  return best === null ? null : Math.max(...all.filter(at => Math.abs(at - best) < SAME))
}
/** The change under `segment` next to its middle, or null where there is none. */
export const cutUnder = (film: Film, segment: Segment): number | null => cutBy(film, segment.start + segment.duration / 2, at => at > segment.start + 0.01 && at < endOf(segment) - 0.01)
/** The change within `within` seconds of `time`, not where the film begins or ends. */
export const cutNear = (film: Film, time: number, within: number): number | null => cutBy(film, time, at => at > 0.01 && at < film.seconds - 0.01 && Math.abs(at - time) <= within)
/** The cut `segment` goes over; its middle where nothing changes under it. */
export const cutOf = (film: Film, segment: Segment): number => cutUnder(film, segment) ?? segment.start + segment.duration / 2

/** When each side is looked at while it is `time`. */
export const sidesOf = (film: Film, segment: Segment, time: number): { before: number, after: number } => {
  // All that changes there is of the same cut: neither side has some of the other's.
  const { first, last } = aboutCut(wholeFilm(film), cutOf(film, segment))
  return { before: Math.max(0, Math.min(time, first - RIGHT_BEFORE)), after: Math.max(time, last) }
}

/** The other times the film is looked at to be drawn as it is at `time`. */
export function alsoAt(film: Film, time: number): number[] {
  const also = new Set<number>()
  for (const segment of film.segments) {
    if (segment.row !== 'front' || time < segment.start || time >= endOf(segment)) continue
    for (const { at } of sidesFor(film, segment, time)) also.add(at)
  }
  also.delete(time)
  return [...also]
}

/** When of `segment` is seen while it is `time`: then, or at its end that is nearest where only a side of a cut shows it; null when it is not. */
export function seenAt(segment: Segment, time: number, also: readonly number[]): number | null {
  if (time >= segment.start && time < endOf(segment)) return time
  if (!also.some(at => at >= segment.start && at < endOf(segment))) return null
  return time < segment.start ? segment.start : endOf(segment) - RIGHT_BEFORE
}
