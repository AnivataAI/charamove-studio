// What of a segment is another as it goes on: where a picture lies or a figure stands, how much of it there is, how loud a sound is. Each is
// one number all along, or is set at some moments and passes from each to the next, as what is set of a scene does
// (../scenes/keys.js). A moment is counted from where the segment begins: moved, it takes them with it.

import type { KeyEase } from '../scenes/keys.js'
import type { Film, Segment } from './document.ts'
import { EASES, keyedAt } from '../scenes/keys.js'

/** Where a picture lies when it does not fill the frame: its middle, across and down in shares of the frame; its height in heights of the frame; and how many degrees it is turned clockwise. */
export interface Placed { x: number, y: number, size: number, angle?: number, /** Seen as in a mirror. */ flip?: boolean }
export interface Moment { at: number, value: number, ease?: KeyEase }

/** Between which each lies, and what it is where nothing says it. */
export const CHANGING = {
  x: { least: -5, most: 5, usual: 0.5 },
  y: { least: -5, most: 5, usual: 0.5 },
  size: { least: 0.01, most: 20, usual: 1 },
  angle: { least: -3600, most: 3600, usual: 0 },
  opacity: { least: 0, most: 1, usual: 1 },
  gain: { least: 0, most: 2, usual: 1 },
  dim: { least: 0, most: 1, usual: 0 },
  zoom: { least: 0.1, most: 8, usual: 1 },
  roll: { least: -20, most: 20, usual: 0 },
} as const
export type Changing = keyof typeof CHANGING
export type Changes = Partial<Record<Changing, readonly Moment[]>>

const OF_PLACE = ['x', 'y', 'size', 'angle'] as const
/** What of a shot: aimed so far aside, so much nearer than its kind, leaning so far. */
export const OF_AIM = ['x', 'y', 'zoom'] as const
const OF_SHOT = [...OF_AIM, 'roll'] as const
/** A shot is aimed so far aside at most, in what is seen of it. */
const ASIDE = [-8, 8] as const
const isOfPlace = (name: Changing): name is (typeof OF_PLACE)[number] => OF_PLACE.includes(name as never)
/** What says where `segment` is: a figure stands, by their middle and foot; a picture lies, by its middle. */
const whereOf = ({ row }: Pick<Segment, 'row'>, name: Changing) => (row === 'camera' || !isOfPlace(name) ? null : row === 'show' ? 'stand' : 'place')
/** So large, in heights of the frame, a figure may be. */
export const FIGURE_SIZES = [0.05, 5] as const
/** Between which `name` of it lies. */
const rangeOf = ({ row }: Pick<Segment, 'row'>, name: Changing): readonly [number, number] => (row === 'show' && name === 'size' ? FIGURE_SIZES : row === 'camera' && isOfPlace(name) ? ASIDE : [CHANGING[name].least, CHANGING[name].most])
/** The most moments one is set at. */
export const MOST_MOMENTS = 500
const APART = 0.001
const tidy = (value: number) => Math.round(value * 1000) / 1000

/** What of `segment` may change. */
export function changesOf({ row, place }: Pick<Segment, 'row' | 'place'>): readonly Changing[] {
  if (row === 'sound') return ['gain']
  if (row === 'camera') return OF_SHOT
  if (row === 'show') return [...OF_PLACE, 'opacity', 'dim']
  if (row !== 'backdrop' && row !== 'front') return []
  return place ? [...OF_PLACE, 'opacity', 'dim'] : ['opacity', 'dim']
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const isIn = (value: unknown, name: Changing): value is number => isNumber(value) && value >= CHANGING[name].least && value <= CHANGING[name].most

/** What is wrong with where a picture lies, or null. */
export function wrongPlace(place: unknown): string | null {
  const { x, y, size, angle = 0, flip = false } = (typeof place === 'object' && place !== null ? place : {}) as Partial<Placed>
  return isIn(x, 'x') && isIn(y, 'y') && isIn(size, 'size') && isIn(angle, 'angle') && typeof flip === 'boolean' ? null
    : `place must be x and y ${CHANGING.x.least} to ${CHANGING.x.most}, size ${CHANGING.size.least} to ${CHANGING.size.most}, and angle ${CHANGING.angle.least} to ${CHANGING.angle.most} degrees, flip true or false`
}

/** What is wrong with what changes of `segment`, or null. */
export function wrongChanges(segment: Segment): string | null {
  const { keys } = segment
  if (keys === undefined) return null
  if (typeof keys !== 'object' || keys === null || Array.isArray(keys)) return 'keys must be an object: lists of moments, by what they are of'
  const may = changesOf(segment)
  for (const [name, moments] of Object.entries(keys) as [Changing, readonly unknown[]][]) {
    // Each would have it somewhere else.
    if (segment.row === 'camera' && (name === 'roll' ? segment.turn : segment.move && !segment.move.startsWith('around'))) return `keys, ${name}: with them a shot has no ${name === 'roll' ? 'turn' : 'move'} of its own (only around-left and around-right go with them); take that away`
    if (!may.includes(name)) return `keys, ${String(name).slice(0, 40)}: ${may.length > 0 ? `what changes here is ${may.join(', ')}${segment.place || (segment.row !== 'backdrop' && segment.row !== 'front') ? '' : '; with place also x, y, size and angle'}` : 'nothing changes so on this row'}`
    if (!Array.isArray(moments) || moments.length === 0 || moments.length > MOST_MOMENTS) return `keys, ${name}: a list of 1 to ${MOST_MOMENTS} moments, { at, value, ease }`
    let last = -Infinity
    for (const moment of moments) {
      const { at, value, ease } = (moment ?? {}) as Partial<Moment>
      if (!isNumber(at) || Math.abs(at) > 1e5) return `keys, ${name}: at is in seconds from where the segment begins`
      if (at < last + APART * 0.9) return `keys, ${name}: its moments go in the order of at, no two at once`
      const [least, most] = rangeOf(segment, name)
      if (!isNumber(value) || value < least || value > most) return `keys, ${name}: value must be ${least} to ${most}`
      if (ease !== undefined && !EASES.includes(ease)) return `keys, ${name}: ease is one of ${EASES.join(', ')}: how it goes on from there to the next`
      last = at
    }
  }
  return null
}

/** What of `keys` is not of where it lies. */
export const notOfPlace = (keys: Changes = {}): Changes => Object.fromEntries(Object.entries(keys).filter(([name]) => !isOfPlace(name as Changing)))

/** `keys` with times in thousandths, in their order, and none that is taken away (null, or an empty list). */
export function tidyChanges(keys: Changes): Changes | undefined {
  const all = Object.entries(keys).flatMap(([name, moments]) => {
    if (moments === null || moments === undefined || (Array.isArray(moments) && moments.length === 0)) return []
    const sound = Array.isArray(moments) && moments.every(each => isNumber((each as Moment | null)?.at))
    return [[name, sound ? moments.map(each => ({ ...each, at: tidy(each.at) })).sort((one, other) => one.at - other.at) : moments]]
  })
  return all.length > 0 ? Object.fromEntries(all) : undefined
}

/** `keys` as they are of a segment that begins `by` seconds later. */
export const changesAfter = (keys: Changes, by: number): Changes =>
  Object.fromEntries(Object.entries(keys).map(([name, moments]) => [name, moments.map(each => ({ ...each, at: tidy(each.at - by) }))]))

/** What it is where it does not change. */
const steady = (segment: Asked, name: Changing): number => {
  const where = whereOf(segment, name)
  return (where ? segment[where]?.[name as (typeof OF_PLACE)[number]] : segment[name as 'opacity']) ?? usualOf(segment, name)
}
/** What `name` of it is where nothing says it. */
export const usualOf = ({ row }: Pick<Segment, 'row'>, name: Changing): number => (row === 'camera' && isOfPlace(name) ? 0 : CHANGING[name].usual)

type Asked = Pick<Segment, 'row' | 'start' | 'keys' | 'place' | 'stand' | 'opacity' | 'dim' | 'gain' | 'x' | 'y' | 'zoom' | 'roll'>
/** What `name` of `segment` is at `time` of the film. */
export function valueAt(segment: Asked, name: Changing, time: number): number {
  const moments = segment.keys?.[name]
  if (!moments) return steady(segment, name)
  // Every moment as much nearer than the last.
  const at = intoIt(segment, time)
  if (name === 'zoom') return zoomIn(moments, at)
  return segment.row === 'camera' && name !== 'roll' ? asideAt(segment, name as 'x' | 'y', moments, at) : keyedAt<number>(moments, at)
}
/** How far into it `time` is: at a moment it is that one, whatever the sum was rounded to. */
const intoIt = ({ start }: Pick<Segment, 'start'>, time: number) => Math.round((time - start) * 1e6) / 1e6
const zoomIn = (moments: readonly Moment[], at: number) => Math.exp(keyedAt<number>(moments, at, value => Math.log(value as number)))
/** How far a shot is aimed aside `at` seconds into it, in what is seen then: straight there across the picture, as it comes nearer or goes back. */
function asideAt(shot: Asked, name: 'x' | 'y', moments: readonly Moment[], at: number): number {
  const next = moments.findIndex(each => each.at > at)
  if (next <= 0) return moments.at(next < 0 ? -1 : 0)!.value
  const [from, to] = [moments[next - 1], moments[next]]
  const zooms = shot.keys!.zoom
  const wide = (at: number) => 1 / (zooms ? zoomIn(zooms, at) : steady(shot, 'zoom'))
  const [was, now, then] = [wide(from.at), wide(at), wide(to.at)]
  const index = zooms?.findIndex(each => each.at === from.at) ?? -1
  const together = index >= 0 && zooms![index + 1]?.at === to.at && (zooms![index].ease ?? 'soft') === (from.ease ?? 'soft') && Math.abs(then - was) > 0.01 * was
  const gone = together ? (was - now) / (was - then) : keyedAt<number>([{ ...from, value: 0 }, { ...to, value: 1 }], at)
  return (from.value * was + (to.value * then - from.value * was) * gone) / now
}
/** `shot` as it is aimed and leans at `time`. */
export function shotThen(shot: Segment, time: number): Segment {
  if (!shot.keys) return shot
  return { ...shot, ...Object.fromEntries(OF_SHOT.flatMap(name => (shot.keys![name] ? [[name, valueAt(shot, name, time)]] : []))) }
}
/** What to change of `shot` for it to be aimed so at `time`; of what is aimed at moments all is, or the others would go elsewhere at every one. */
export function aimSet(shot: Segment, values: Partial<Record<(typeof OF_AIM)[number], number>>, time: number, within: number): Partial<Segment> {
  const known = OF_AIM.map(name => shot.keys?.[name]).find(moments => moments)
  if (!known) return setTo(shot, values, time, within)
  const keys = Object.fromEntries(OF_AIM.map(name => [name, shot.keys![name] ?? known.map(each => ({ ...each, value: steady(shot, name) }))]))
  return setTo({ ...shot, keys: { ...shot.keys, ...keys } }, { ...Object.fromEntries(OF_AIM.map(name => [name, valueAt({ ...shot, keys }, name, time)])), ...values }, time, within)
}
/** Whether what a shot is of is set at moments. */
export const isAimedByKeys = ({ keys }: Pick<Segment, 'keys'>): boolean => keys !== undefined && OF_AIM.some(name => keys[name])
export const opacityAt = (segment: Asked, time: number): number => valueAt(segment, 'opacity', time)
/** How dark it is made at `time`. */
export const dimAt = (segment: Asked, time: number): number => valueAt(segment, 'dim', time)
export const gainAt = (segment: Asked, time: number): number => valueAt(segment, 'gain', time)
/** Where it lies at `time`; null where it fills the frame. */
export const placeAt = (segment: Asked, time: number): Placed | null =>
  segment.place ? { ...segment.place, ...Object.fromEntries(OF_PLACE.map(name => [name, valueAt(segment, name, time)])) } : null

/** Whether where one is, or how large or turned, changes while `segment` goes on. */
export const isMoved = ({ keys }: Pick<Segment, 'keys'>): boolean => keys !== undefined && OF_PLACE.some(name => keys[name])
/** Where one seen by `visit` stands at `time`; before and after it, as it begins and ends. `stand`: where they do when it does not say. */
export function standAt(visit: Segment, stand: Film['stand'], time: number): Film['stand'] {
  const own = visit.stand ?? stand
  if (!isMoved(visit)) return own
  const at = Math.max(visit.start, Math.min(visit.start + visit.duration, time))
  return { ...own, ...Object.fromEntries(OF_PLACE.flatMap(name => (visit.keys![name] ? [[name, valueAt(visit, name, at)]] : []))) }
}
/** The largest they are of it from `from` to `to`. */
export function largestAt(visit: Segment, stand: Film['stand'], from: number, to: number): number {
  const [begins, ends] = [Math.max(from, visit.start), Math.min(to, visit.start + visit.duration)]
  const set = (visit.keys?.size ?? []).filter(({ at }) => visit.start + at > begins && visit.start + at < ends).map(({ value }) => value)
  return Math.max(standAt(visit, stand, begins).size, standAt(visit, stand, ends).size, ...set)
}

/** Where `time` of the film is in what changes of `segment`, as far as that goes. */
export const momentOf = ({ start, duration }: Pick<Segment, 'start' | 'duration'>, time: number): number => tidy(Math.max(0, Math.min(duration, time - start)))
/** Which of them is `at` that moment, or so near (`within`, s) that no other frame is between. */
const nearest = (moments: readonly Moment[], at: number, within: number) => moments.findIndex(each => Math.abs(each.at - at) < within)

/** How `name` stands at `time`: `on` a moment it is set at, or only one of those that change; `last`: nothing follows. */
export function setOf(segment: Segment, name: Changing, time: number, within: number): { any: boolean, on: boolean, last: boolean, ease: KeyEase } {
  const moments = segment.keys?.[name]
  const index = moments ? nearest(moments, momentOf(segment, time), within) : -1
  return { any: moments !== undefined, on: index >= 0, last: moments !== undefined && index === moments.length - 1, ease: moments?.[index]?.ease ?? 'soft' }
}

/** What to change of `segment` for these to be so at `time`: at that moment where they change, else all along. */
export function setTo(segment: Segment, values: Partial<Record<Changing, number>>, time: number, within: number): Partial<Segment> {
  const change: { place?: Placed, stand?: Placed, keys?: Changes } & Partial<Record<Changing, number>> = {}
  for (const [name, asked] of Object.entries(values) as [Changing, number][]) {
    const value = bounded(segment, name, asked)
    const moments = segment.keys?.[name]
    const where = whereOf(segment, name)
    if (moments) change.keys = { ...change.keys, [name]: withMoment(moments, momentOf(segment, time), value, within) }
    else if (where) change[where] = { ...(change[where] ?? segment[where]!), [name]: value }
    else change[name] = value
  }
  return change
}
function bounded(segment: Segment, name: Changing, value: number): number {
  const [least, most] = rangeOf(segment, name)
  return Math.round(Math.max(least, Math.min(most, value)) * 10000) / 10000
}

function withMoment(moments: readonly Moment[], at: number, value: number, within: number): Moment[] {
  const near = nearest(moments, at, within)
  if (near >= 0) return moments.map((each, index) => (index === near ? { ...each, value } : each))
  const ease = moments.findLast(each => each.at < at)?.ease
  return [...moments, { at, value, ...(ease ? { ease } : {}) }].sort((one, other) => one.at - other.at)
}

/** Sets `names` at `time` as they are then, or no more where all of them are; the last moment gone, it is that all along. */
export function turnedAt(segment: Segment, names: readonly Changing[], time: number, within: number): Partial<Segment> {
  const at = momentOf(segment, time)
  const off = names.every(name => setOf(segment, name, time, within).on)
  let change: Partial<Segment> = {}
  const keys: Record<string, readonly Moment[] | null> = {}
  for (const name of names) {
    const where = whereOf(segment, name)
    const moments = segment.keys?.[name] ?? []
    const value = bounded(segment, name, valueAt(segment, name, segment.start + at))
    if (!off) {
      keys[name] = withMoment(moments, at, value, within)
      continue
    }
    const left = moments.filter((_, index) => index !== nearest(moments, at, within))
    keys[name] = left.length > 0 ? left : null
    if (left.length === 0) change = { ...change, ...(where ? { [where]: { ...(change[where] ?? segment[where]!), [name]: value } } : { [name]: value }) }
  }
  return { ...change, keys: keys as Changes }
}

/** How it goes on from the moment at `time`. */
export function easedAt(segment: Segment, name: Changing, time: number, ease: KeyEase, within: number): Partial<Segment> {
  const moments = segment.keys![name]!
  const near = nearest(moments, momentOf(segment, time), within)
  return { keys: { [name]: moments.map((each, index) => (index === near ? { ...each, ease } : each)) } }
}

/** All that is set at `from` set at `to`; what was there gives way to it. */
export function movedChanges(keys: Changes, from: number, to: number): Changes {
  return Object.fromEntries(Object.entries(keys).flatMap(([name, moments]) => {
    const held = moments.find(({ at }) => Math.abs(at - from) < APART)
    return held ? [[name, [...moments.filter(each => each !== held && Math.abs(each.at - to) >= APART), { ...held, at: tidy(to) }].sort((one, other) => one.at - other.at)]] : []
  }))
}

type Size = { width: number, height: number }
/** Of a text, how many of its pixels its place's size is: it is how large its letters are, not all of it. */
type Natural = Size & { unit?: number }
/** How large, across and down, one of `size` lies in the frame's pixels. */
export const largeAs = ({ size: high }: Placed, { width, height, unit = height }: Natural, frame: Size): Size => ({ width: high * frame.height * width / unit, height: high * frame.height * height / unit })
/** How large it is to fill the frame, or (`whole`) to be seen whole in it, in heights of the frame. */
export const sizeTo = (size: Size, frame: Size, whole = false): number =>
  Math[whole ? 'min' : 'max'](1, frame.width / frame.height * size.height / size.width)

/** Where one lies to begin with where nothing says it: in the middle, all of it seen. */
export function firstPlace(film: Pick<Film, 'media' | 'frame'>, media: string | undefined): Placed {
  const { width, height } = film.media[media!] ?? {}
  return { x: 0.5, y: 0.5, size: tidy(width && height ? 0.6 * sizeTo({ width, height }, film.frame, true) : 0.6) }
}

/** Where `point` of the frame, in its pixels, is of one that lies at `place`, from its middle and as it lies straight. */
export function within(place: Placed, frame: Size, point: { x: number, y: number }): { x: number, y: number } {
  const [x, y, by] = [point.x - place.x * frame.width, point.y - place.y * frame.height, -(place.angle ?? 0) * Math.PI / 180]
  return { x: x * Math.cos(by) - y * Math.sin(by), y: x * Math.sin(by) + y * Math.cos(by) }
}
/** Whether `point` of the frame is on it. */
export function isOver(place: Placed, size: Natural, frame: Size, point: { x: number, y: number }): boolean {
  const { width, height } = largeAs(place, size, frame)
  const at = within(place, frame, point)
  return Math.abs(at.x) <= width / 2 + 0.5 && Math.abs(at.y) <= height / 2 + 0.5
}
/** Whether `segment` covers all of the frame at `time`. */
export function fillsAt(film: Pick<Film, 'media' | 'frame'>, segment: Segment, time: number): boolean {
  const place = placeAt(segment, time)
  if (!place) return true
  // The ground is seen between letters.
  if (segment.kind === 'text') return false
  const { width, height } = film.media[segment.media!] ?? {}
  if (!width || !height) return false
  const { frame } = film
  return [[0, 0], [1, 0], [0, 1], [1, 1]].every(([x, y]) => isOver(place, { width, height }, frame, { x: x * frame.width, y: y * frame.height }))
}
