// What is drawn behind everyone and before them, as layers: which lies on which row of the timeline, and what it takes to
// have one lie elsewhere. A film that says nothing of it is as it always was: the one that begins later lies over the other.

import type { Step } from './commands.ts'
import type { Film, Segment } from './document.ts'
import { drawsNothing } from '../scenes/uses.ts'
import { endOf, MOST_LAYERS } from './document.ts'
import { alikeIn, lies, worksOn } from './sides.ts'

type Laid = 'backdrop' | 'front'
type Of = Pick<Film, 'scenes' | 'segments'>
type Span = Pick<Segment, 'start' | 'duration'>

/** Nearer (s) than this two only touch. */
const TOUCH = 0.002
const shared = (a: Span, b: Span) => Math.min(endOf(a as Segment), endOf(b as Segment)) - Math.max(a.start, b.start)
/** Whether one goes over into the other: they are there together only while that takes. */
function passes(a: Segment, b: Segment): boolean {
  const [first, next] = a.start <= b.start ? [a, b] : [b, a]
  return endOf(first) <= endOf(next) && shared(a, b) <= Math.max(next.fadeIn ?? 0, first.fadeOut ?? 0) + TOUCH
}
/** Whether both have room on one row. */
const beside = (a: Segment, b: Segment) => shared(a, b) <= TOUCH || passes(a, b)

/** The rows of what is on `row`, the lowest first: those of one lie beside each other, and what lies over another is on a higher one. */
export function lanesOf(film: Of, row: Laid): Segment[][] {
  const lanes: Segment[][] = []
  const at = new Map<Segment, number>()
  let [layer, from] = [0, 0]
  for (const segment of film.segments.filter(segment => segment.row === row).sort((a, b) => lies(film, a, b))) {
    if ((segment.layer ?? 0) !== layer) [layer, from] = [segment.layer ?? 0, lanes.length]
    let lane = from
    for (const [other, on] of at) if (on >= from && shared(segment, other) > TOUCH) lane = Math.max(lane, passes(segment, other) ? on : on + 1)
    at.set(segment, lane)
    ;(lanes[lane] ??= []).push(segment)
  }
  return lanes
}

/** The layer for `segment`, a new one or one from another row, to lie over what is there on its row; nothing where that is as usual. What works on the picture lies by what it does, as within a layer; what makes it anew from what is behind them would do away with the others, and lies under them. */
export function layerOver(film: Of, segment: Pick<Segment, 'row' | 'kind' | 'start' | 'duration'> & Partial<Segment>): { layer?: number } {
  const seen = (each: Partial<Segment>) => each.kind !== 'code' || !drawsNothing(film.scenes?.[each.scene!]?.code ?? '')
  if (!seen(segment) || worksOn(film, segment as Segment).includes('behind')) return {}
  const there = film.segments.filter(other => other.row === segment.row && other.id !== segment.id && seen(other) && shared(other, segment) > TOUCH)
  const highest = Math.max(0, ...there.map(({ layer = 0 }) => layer))
  const at = (id?: string) => { const index = film.segments.findIndex(other => other.id === id); return index < 0 ? Infinity : index }
  // One that begins later, or as soon and is after it in the film, would be over it.
  const under = there.some(other => (other.layer ?? 0) === highest && alikeIn(film, other, segment as Segment) && (other.start - segment.start || at(other.id) - at(segment.id)) > 0)
  const layer = Math.min(MOST_LAYERS, highest + (under ? 1 : 0))
  return layer > 0 ? { layer } : {}
}

/** Where one is taken: onto a row there is, or between two, over (`above`) or under that one. */
export interface Onto { row: Laid, lane: number, how: 'on' | 'above' | 'below' }

/** The rows `segment` can lie on: a picture only behind everyone, and there nothing that works on the picture or draws none. */
export function rowsFor(film: Pick<Film, 'scenes'>, segment: Segment): Laid[] {
  if (segment.kind !== 'code') return ['backdrop']
  const bound = worksOn(film, { ...segment, row: 'front' }).length > 0 || drawsNothing(film.scenes?.[segment.scene!]?.code ?? '')
  return bound ? ['front'] : ['front', 'backdrop']
}

/** Whether `segment` as it is now, has room on that row. */
export const fitsOn = (film: Of, segment: Segment, row: Laid, lane: number): boolean => (lanesOf(film, row)[lane] ?? []).every(other => other.id === segment.id || beside(other, segment))

/** A row of the timeline with what is drawn in layers, and where it is. */
export interface Lane { row: Laid, lane: number, top: number, high: number }

/** Where `segment`, as it is now, would lie, let go at `y` among `lanes`: on a row where there is room for it, else over or under that; nothing on its own. `by`: how far that is from its own. */
export function ontoAt(film: Of, segment: Segment, lanes: readonly Lane[], y: number): (Onto & { by: number }) | undefined {
  const own = lanes.find(({ row, lane }) => lanesOf(film, row)[lane]?.some(({ id }) => id === segment.id))
  // It may be taken out by another while it is dragged.
  if (!own) return undefined
  const allowed = rowsFor(film, segment)
  // Before everyone there may be none yet: that is above all that stands behind them.
  if (y < lanes[0].top && lanes[0].row === 'backdrop' && allowed.includes('front')) return { row: 'front', lane: 0, how: 'on', by: lanes[0].top - own.top - own.high / 2 }
  const among = lanes.filter(({ row }) => allowed.includes(row))
  const at = among.find(({ top, high }) => y < top + high) ?? among.at(-1)
  if (!at) return undefined
  const { row, lane } = at
  const share = Math.max(0, Math.min(1, (y - at.top) / at.high))
  const middle = share > 0.25 && share < 0.75
  const empty = !film.segments.some(other => other.row === row)
  if (at === own && (middle || lanesOf(film, row)[lane].length <= 1)) return undefined
  if (at !== own && (empty || (middle && fitsOn(film, segment, row, lane)))) return { row, lane, how: 'on', by: at.top - own.top }
  const how = share < 0.5 ? 'above' : 'below'
  return { row, lane, how, by: at.top - own.top + (how === 'above' ? -at.high : at.high) / 2 }
}

/** What it takes to have `segment`, as it is now, lie there; nothing where it does. */
export function laidOnto(film: Of, segment: Segment, { row, lane, how }: Onto): Step[] {
  const were = film.segments.find(({ id }) => id === segment.id)!
  const lanes = lanesOf(film, row).map(on => on.filter(({ id }) => id !== segment.id))
  if (how === 'on' && lanes[lane]) lanes[lane].push(segment)
  else lanes.splice(how === 'above' ? lane + 1 : lane, 0, [segment])
  const layers = new Map(lanes.filter(on => on.length > 0).flatMap((on, layer) => on.map(({ id }) => [id, layer] as const)))
  if (layers.get(segment.id)! > MOST_LAYERS) return []
  const same = were.row === row && lanesOf(film, row).filter(on => on.length > 0).every((on, layer) => on.every(({ id }) => layers.get(id) === layer))
  if (same) return []
  return film.segments.flatMap((each): Step[] => {
    const layer = layers.get(each.id)
    if (each.id === segment.id) return [{ do: 'change', id: each.id, set: { row, layer } }]
    // The others stay whose they were.
    return layer === undefined || layer === (each.layer ?? 0) ? [] : [{ do: 'change', id: each.id, set: { layer }, beside: true }]
  })
}
