// What changes at once is seen to: a picture never has some of what comes at a cut without the rest. Times are kept
// to a thousandth, each by itself, and an end is a sum: what is one cut may be some thousandths apart, or lie a hair
// after the picture it was meant for. No one means what is nearer than the shortest picture is long.

import type { Film, Segment } from './document.ts'
import { isKeyed } from '../scenes/keys.js'
import { cutsIn, cutsOut } from './cuts.ts'
import { endOf } from './document.ts'

/** Nearer (s) than this two changes are one: under a sixtieth, which is the shortest a picture is seen. */
const ONE = 0.0155
/** Times that were worked out may be so far off. */
const HAIR = 1e-6
/** One who comes or goes does so this much (s) before it is time (cast.ts). */
const EARLY = 0.0005
/** The last moment (s) before a change. */
const RIGHT_BEFORE = 0.001

/** One thing that changes from one picture to the next. `leaps`: it does by what is set of it at a moment, not where it begins or ends. */
export interface Change { time: number, segment: Segment, leaps?: boolean }
/** What changes at once: when the first of it does, and the last. */
export interface Together { first: number, last: number, all: Change[] }

/** When something set at moments is at once another: where the one before is held until then, or it has no time to go there. */
function leapsOf(keys: unknown, from: number): number[] {
  if (!isKeyed(keys)) return []
  const all = keys as readonly { at: number, ease?: string }[]
  return all.flatMap(({ at }, index) => {
    const last = all[index - 1]
    return !last ? [] : last.ease === 'hold' ? [from + at] : at - last.at <= ONE ? [from + last.at, from + at] : []
  })
}

function changesIn(segment: Segment): Change[] {
  const { row, start, into = 0, values, keys } = segment
  const end = endOf(segment)
  if (row === 'her') return [...(cutsIn(segment) ? [start] : []), ...(cutsOut(segment) ? [end] : [])].map(time => ({ time, segment }))
  if (row !== 'camera' && row !== 'backdrop' && row !== 'front' && row !== 'show') return []
  const leaps = [...Object.values(values ?? {}).flatMap(each => leapsOf(each, start - into)), ...Object.values(keys ?? {}).flatMap(each => leapsOf(each, start))]
  return [...[start, end].map(time => ({ time, segment })), ...leaps.filter(time => time > start + HAIR && time < end - HAIR).map(time => ({ time, segment, leaps: true }))]
}

const known = new WeakMap<readonly Segment[], readonly Together[]>()
/** All that changes in a film, in order, by what does so at once. */
export function togetherIn({ segments }: Pick<Film, 'segments'>): readonly Together[] {
  let all = known.get(segments)
  if (!all) {
    const made: Together[] = []
    for (const change of segments.flatMap(changesIn).sort((a, b) => a.time - b.time)) {
      const last = made.at(-1)
      if (last && change.time - last.first <= ONE) {
        last.last = change.time
        last.all.push(change)
      } else made.push({ first: change.time, last: change.time, all: [change] })
    }
    known.set(segments, all = made)
  }
  return all
}

/** The time at which the picture for `time` is looked at: where only some of what changes at once has by then, when all has; or, where it is a hair too soon for it, before any. */
export function onceAt(film: Pick<Film, 'segments' | 'action'>, time: number): number {
  if (film.action) return time
  const near = togetherIn(film).findLast(({ first }) => first - EARLY <= time)
  if (!near || time >= near.last) return time
  if (time >= near.first - HAIR) return near.last
  // By themselves those who come or go are seen as they always were.
  return near.all.some(({ segment }) => segment.row !== 'show') && near.all.some(({ segment }) => segment.row === 'show') ? Math.max(0, near.first - RIGHT_BEFORE) : time
}

/** What changes together with the change at `time`: the first and the last of it. */
export function aboutCut(film: Pick<Film, 'segments'>, time: number): { first: number, last: number } {
  const { first, last } = togetherIn(film).findLast(each => each.first <= time + HAIR && each.last >= time - HAIR) ?? { first: time, last: time }
  return { first, last }
}
