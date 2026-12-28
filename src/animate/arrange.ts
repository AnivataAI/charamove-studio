// Segments put into the film once more, together: they lie to each other as those they were taken of.

import type { Asked, Step } from './commands.ts'
import type { Film, Segment } from './document.ts'
import type { Who } from './cast.ts'
import { wholeFilm } from './cast.ts'
import { done } from './commands.ts'
import { endOf, idsOf, newId, SHORTEST } from './document.ts'
import { roomFor } from './room.ts'

/** Rows of which each figure has their own. */
const isHers = ({ row }: Pick<Segment, 'row'>) => row === 'her' || row === 'mouth'

/** From when to when they go, all together. */
export const spanOf = (segments: readonly Segment[]): { from: number, to: number } => ({ from: Math.min(...segments.map(({ start }) => start)), to: Math.max(...segments.map(endOf)) })

/** Of whom they are, where what they move is of one figure alone. */
export function ownerOf(segments: readonly Segment[]): { who: Who } | null {
  const all = new Set(segments.filter(isHers).map(({ who }) => who))
  return all.size === 1 ? { who: [...all][0] } : null
}

/**
 * What it takes to have `segments` in `film` once more, the first of them at `at`: what they come over gives way, and goes
 * on after them where they come into its middle. `to`: whom what moves a figure is for now. What would begin after the
 * film's end is left out: `left` says how many. `ids`: what the new ones are called.
 */
export function copied(film: Film, segments: readonly Segment[], at: number, to?: { who: Who }, /** Ids that are given already. */ taken: Iterable<string> = []): { steps: Step[], ids: string[], left: number } {
  const whole = wholeFilm(film)
  const by = at - spanOf(segments).from
  const used = new Set([...idsOf(whole), ...taken])
  const name = () => {
    const id = newId({ segments: [] }, used)
    used.add(id)
    return id
  }
  const there = segments.filter(({ start }) => start + by >= 0 && start + by <= whole.seconds - SHORTEST)
  const put = there.map(({ id: _, source: __, locked: ___, of: ____, ...segment }): Asked & { id: string } => ({ ...segment, ...(to && isHers(segment) ? { who: to.who } : {}), id: name(), start: segment.start + by }))
  const steps = put.map((segment): Step => ({ do: 'add', segment }))
  const ids = put.map(({ id }) => id)
  let now = done(whole, steps, 'hand')
  const own = new Set(ids)
  for (const id of ids) {
    const others = { media: now.media, segments: now.segments.filter(segment => !own.has(segment.id)) }
    const segment = now.segments.find(segment => segment.id === id)!
    const more = roomFor(others, segment, used, false, true).map((step): Step => (segment.row === 'camera' && step.do === 'change' ? { ...step, beside: true } : step))
    if (more.length === 0) continue
    now = done(now, more, 'hand')
    for (const { id } of now.segments) used.add(id)
    steps.push(...more)
  }
  return { steps, ids, left: segments.length - put.length }
}

/** Those of `segments` that need nothing of the film they are of, for another: a move, a shot, words. */
export const alone = (segments: readonly Segment[]): Segment[] => segments
  .filter(({ row, media, scene, recording }) => (isHers({ row }) || row === 'camera' || row === 'caption') && media === undefined && scene === undefined && recording === undefined)
  .map(({ who: _, ...segment }) => segment)
