// What of the picture is seen at a time: shots on the row `camera`, one after another. A shot is so near
// her face, by its kind, so that it holds for whatever figure stands wherever; it may be aimed otherwise,
// and move slowly while it lasts. Where there is none the whole picture is seen. Captions are no part of it:
// they stay where they are in the frame. A near shot goes slowly after her head as she leans, so far that she goes no
// further across the frame than she does in the whole picture.

import type { Who } from './cast.ts'
import type { Asked } from './commands.ts'
import type { Film, Move, Segment } from './document.ts'
import { nearestBy, STILL, steeredBox } from '../scenes/steer.ts'
import { AS_ANYONE, type Rises } from '../looking.ts'
import { everyone, filmOf, isOnAt, ofWhom, plainOf, sameStand, seenOf, standing, visitBy, visitsOf, wholeFilm } from './cast.ts'
import { isAimedByKeys, isMoved, largestAt, OF_AIM, shotThen, standAt } from './changing.ts'
import { endOf, FRAMINGS, LONGEST } from './document.ts'
import { between as passing, halvesOfLens, heldAt, isAround, type Lens, lensOf, nearestOf, PLAIN, seenBy, type View } from './lens.ts'
import { momentOf } from './sample.ts'
import { boundsOf, fillsOf, turnedTo, wayTurned } from './turned.ts'

export type Framing = (typeof FRAMINGS)[number]
export interface Box { x: number, y: number, width: number, height: number }
/** What of hers carries her head along. */
export const LEANS = ['bodyLean', 'bodyPitch', 'bodyLift'] as const
type Point = { x: number, y: number }
/** How far it carries her face, all the way the one way and the other. */
export type Leans = { [Name in (typeof LEANS)[number]]?: readonly [Point, Point] }
/** Her canvas's own size, where on it her face is, looking straight, and where that goes as she leans. */
export interface Drawn { size: { width: number, height: number }, face: Box | null, leans?: Leans, /** How far it rises and sinks, where that is past 1. */ readonly rises?: Rises, /** What of her canvas she takes up as she stands, in shares of it; all of it, where it is not known. */ readonly fills?: Box, /** Everyone who is in the film with her, she too; nothing where she is alone. */ readonly cast?: ReadonlyMap<Who, Drawn> }

/** How much of what is seen her face is, high and wide at most, and how far down its middle is. */
const NEAR: Record<Exclude<Framing, 'whole'>, { high: number, wide: number, down: number }> = {
  waist: { high: 0.24, wide: 0.36, down: 0.28 },
  bust: { high: 0.42, wide: 0.5, down: 0.41 },
  close: { high: 0.58, wide: 0.68, down: 0.44 },
}
/** The nearest there is, by the whole picture; and a kind that is not so much nearer is none for her. */
const NEAREST = 8
const NEARER = 1.12
/** Past her close-up by more than this there is little of her to see. */
const PAST_CLOSE = 1.6
/** How much nearer a shot comes that moves all the way in, and how far across what is seen one goes all the way aside. */
const IN = 0.5
const ASIDE = 0.4

/** Not there yet: nothing to be near to. */
const NO_ONE: Drawn = { size: { width: 1, height: 1 }, face: null }
type Stage = Pick<Film, 'frame' | 'stand'>
/**
 * The film and the figure that a shot goes by: whom it is near to, whoever's view of the film this is, and where they
 * stand as it begins. It stays there: put elsewhere before it is over, they go out of it.
 */
function whom<T extends Stage>(film: T, her: Drawn, { who, start }: { who?: string, start?: number }): [T, Drawn] {
  const there = (film: Film) => (start === undefined || !film.segments ? film : standing(film, start)) as unknown as T
  const { others } = wholeFilm(film as unknown as Film)
  if (!others) return [there(film as unknown as Film), her]
  const one = others.some(({ id }) => id === who) ? who : undefined
  return [there(filmOf(film as unknown as Film, one)), her.cast?.get(one) ?? NO_ONE]
}

/** Where she stands in the frame, in its pixels. */
export function placeOf(film: Pick<Film, 'frame' | 'stand'>, her: { width: number, height: number }): Box {
  const height = film.stand.size * film.frame.height
  const width = height * her.width / her.height
  return { x: film.stand.x * film.frame.width - width / 2, y: film.stand.y * film.frame.height - height, width, height }
}

/** Her face in the picture, in the frame's pixels, before she leans or turns it. */
export function faceIn(film: Pick<Film, 'frame' | 'stand'>, { size, face }: Drawn): Box | null {
  if (!face) return null
  const place = placeOf(film, size)
  const scale = place.height / size.height
  const box = { x: place.x + face.x * scale, y: place.y + face.y * scale, width: face.width * scale, height: face.height * scale }
  // It is as large turned as straight.
  const at = turnedTo(film, middle(box))
  return { ...box, x: at.x - box.width / 2, y: at.y - box.height / 2 }
}

/** How she leans is worked out so often (s), and once; between it goes straight. No shot goes after how she comes on screen, or off it. */
const EACH = 0.05
const leant = new WeakMap<Film, Map<number, readonly number[]>>()
function leanAt(film: Film, time: number): readonly number[] {
  film = plainOf(film)
  let known = leant.get(film)
  if (!known) leant.set(film, known = new Map())
  const at = Math.max(0, time) / EACH
  const [a, b] = [Math.floor(at), Math.floor(at) + 1].map((index) => {
    let values = known.get(index)
    if (!values) {
      const { driver } = momentOf(film, index * EACH, undefined, false)
      known.set(index, values = LEANS.map(name => driver[name] ?? 0))
    }
    return values
  })
  return a.map((value, index) => value + (b[index] - value) * (at - Math.floor(at)))
}

/** How far her face is carried at `time`, in the frame's pixels, by what she is set to. */
export function carriedAt(film: Film, time: number, { size, leans = {}, rises = AS_ANYONE }: Drawn): Point {
  const lean = leanAt(film, time)
  const scale = film.stand.size * film.frame.height / size.height
  const by = { x: 0, y: 0 }
  for (const [index, name] of LEANS.entries()) {
    const [asked, ways] = [lean[index], leans[name]]
    const value = name === 'bodyLift' ? bounded(asked, -rises.sink, rises.rise) : asked
    const way = ways?.[value < 0 ? 0 : 1]
    if (!way) continue
    by.x += Math.abs(value) * way.x * scale
    by.y += Math.abs(value) * way.y * scale
  }
  return wayTurned(film, by)
}

/** So long (s) before and after a moment is what a shot goes by when it goes after her, a sixth of it at a time. */
const AFTER = 0.9
const SLOW = [-3, -2, -1, 0, 1, 2, 3].map(at => [at / 3 * AFTER, 4 - Math.abs(at)] as const)

/** From when to when `shot` goes on: one half of a shot cut in two as that did. */
const spanOf = (shot: Segment): [number, number] => [shot.start - (shot.whole?.before ?? 0), endOf(shot) + (shot.whole?.after ?? 0)]

/** How far a shot has gone after her at `time` as she leans: slowly, and at its beginning it is there. */
function goneAfter(film: Film, shot: Segment, time: number, her: Drawn): Point {
  if (!her.face || !her.leans) return { x: 0, y: 0 }
  const by = { x: 0, y: 0 }
  for (const [at, much] of SLOW) {
    const { x, y } = carriedAt(film, bounded(time + at, ...spanOf(shot)), her)
    by.x += x * much / 16
    by.y += y * much / 16
  }
  return by
}

/** From when to when they are seen as `shot` begins, where they go somewhere then: one time after another in which they go on from where they were is one. */
function goesIn(film: Partial<Film>, { start }: Segment): { from: number, to: number } | null {
  if (!film.segments || film.action) return null
  const whole = plainOf(film as Film)
  const visit = visitBy(whole, ofWhom(whole), start)
  const all = visitsOf(whole, ofWhom(whole))
  if (!visit || !all.some(isMoved)) return null
  const goesOn = (one: Segment, next: Segment) => Math.abs(next.start - endOf(one)) < 0.002 && sameStand(standAt(one, whole.stand, endOf(one)), standAt(next, whole.stand, next.start))
  const own = [visit]
  for (let next; (next = all.find(each => goesOn(own.at(-1)!, each) && !own.includes(each)));) own.push(next)
  for (let last; (last = all.find(each => goesOn(each, own[0]) && !own.includes(each)));) own.unshift(last)
  return own.some(isMoved) ? { from: own[0].start, to: endOf(own.at(-1)!) } : null
}
/** How far their face has gone by `time` from where `film` has it; put elsewhere for another time they are seen, they are not gone after. */
function wentBy(film: Film, seen: { from: number, to: number }, time: number, her: Drawn): Point {
  const [from, to] = [faceIn(film, her)!, faceIn(standing(film, bounded(time, seen.from, seen.to - 0.001)), her)!]
  return { x: middle(to).x - middle(from).x, y: middle(to).y - middle(from).y }
}

/** `film` with them put `by` farther on, as large as they are. */
const putOn = ({ frame, stand }: Stage, by: Point): Stage => ({ frame, stand: { ...stand, x: stand.x + by.x / frame.width, y: stand.y + by.y / frame.height } })
/** `film` with them where `shot` goes after them at `time`, slowly: the same on both sides of a cut in it. As it was where they go nowhere. */
function gone(film: Film, shot: Segment, time: number, her: Drawn): Stage {
  const goes = her.face && goesIn(film, shot)
  if (!goes) return film
  const by = { x: 0, y: 0 }
  for (const [at, much] of SLOW) {
    const { x, y } = wentBy(film, goes, time + at, her)
    by.x += x * much / 16
    by.y += y * much / 16
  }
  return putOn(film, by)
}
/** The film and the figure to aim `shot` by as it is seen at `time`: it may have gone after them by then. */
export function aimedAt(film: Film, her: Drawn, shot: Segment, time: number): [Stage, Drawn] {
  const [own, theirs] = whom(film, her, shot)
  const now = gone(own, shot, time, theirs)
  return now === own ? [film, her] : [now, theirs]
}

const wholeOf = ({ frame }: Pick<Film, 'frame'>): Box => ({ x: 0, y: 0, width: frame.width, height: frame.height })
const bounded = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value))
const middle = (box: Box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 })

/** `zoom` times nearer than the whole, about `at`, and never past the picture's sides: there is nothing there. */
function boxAt({ frame }: Pick<Film, 'frame'>, zoom: number, at: { x: number, y: number }): Box {
  const [width, height] = [frame.width / zoom, frame.height / zoom]
  return { x: bounded(at.x - width / 2, 0, frame.width - width), y: bounded(at.y - height / 2, 0, frame.height - height), width, height }
}

/** How much nearer than the whole `kind` is for her where she stands. */
function nearnessOf(film: Pick<Film, 'frame' | 'stand'>, face: Box | null, kind: string): number {
  if (kind === 'whole' || !face) return 1
  const { high, wide } = NEAR[kind as keyof typeof NEAR]
  return bounded(Math.min(high * film.frame.height / face.height, wide * film.frame.width / face.width), 1, NEAREST)
}

/** The kinds that differ for her where she stands, each with how much nearer it is: one cut off at the waist has fewer. */
export function framingsOf(film: Pick<Film, 'frame' | 'stand'>, her: Drawn): Partial<Record<Framing, number>> {
  const face = faceIn(film, her)
  let last = 1
  return Object.fromEntries(FRAMINGS.flatMap(kind => {
    const near = nearnessOf(film, face, kind)
    if (kind !== 'whole' && near < last * NEARER) return []
    last = near
    return [[kind, Math.round(near * 100) / 100]]
  }))
}

type Aim = Pick<Segment, 'kind' | 'zoom' | 'x' | 'y' | 'who'> & { start?: number }

/** What a shot is of before it is moved aside, and how near. */
function plainly(film: Pick<Film, 'frame' | 'stand'>, face: Box | null, { kind, zoom: own = 1 }: Aim): { zoom: number, at: { x: number, y: number } } {
  const zoom = bounded(nearnessOf(film, face, kind) * own, 1, NEAREST)
  const whole = middle(wholeOf(film))
  if (!face) return { zoom, at: whole }
  const { x, y } = middle(face)
  // Nearer than the whole, her face stays where it is in the picture.
  if (kind === 'whole') return { zoom, at: { x: x + (whole.x - x) / zoom, y: y + (whole.y - y) / zoom } }
  return { zoom, at: { x, y: y + (0.5 - NEAR[kind as keyof typeof NEAR].down) * film.frame.height / zoom } }
}

/** What a shot is of, before it moves. */
export function aimOf(film: Pick<Film, 'frame' | 'stand'>, her: Drawn, aim: Aim): Box {
  ;[film, her] = whom(film, her, aim)
  const { zoom, at } = plainly(film, faceIn(film, her), aim)
  return boxAt(film, zoom, { x: at.x + (aim.x ?? 0) * film.frame.width / zoom, y: at.y + (aim.y ?? 0) * film.frame.height / zoom })
}

const thousandths = (value: number) => Math.round(value * 1000) / 1000

/**
 * What to set of a shot for it to be of what is `by` further across and down, in shares of what is seen, and `zoom`
 * times nearer than the whole picture. Not past the picture's sides: moved back, it comes at once.
 */
export function aimedBy(film: Pick<Film, 'frame' | 'stand'>, her: Drawn, aim: Aim, by: { x?: number, y?: number, zoom?: number }): Required<Pick<Segment, 'x' | 'y' | 'zoom'>> {
  ;[film, her] = whom(film, her, aim)
  const face = faceIn(film, her)
  const now = aimOf(film, her, aim)
  const near = nearnessOf(film, face, aim.kind)
  const zoom = thousandths(by.zoom === undefined ? aim.zoom ?? 1 : bounded(by.zoom, 1, NEAREST) / near)
  const { zoom: nearer, at } = plainly(film, face, { kind: aim.kind, zoom })
  const [width, height] = [film.frame.width / nearer, film.frame.height / nearer]
  // Nearer or farther, it is of as much aside as it was; else of what it was, moved.
  const wanted = by.zoom === undefined ? { x: middle(now).x + (by.x ?? 0) * now.width, y: middle(now).y + (by.y ?? 0) * now.height } : { x: at.x + (aim.x ?? 0) * width, y: at.y + (aim.y ?? 0) * height }
  return { ...aimAt(film, her, aim.kind, boxAt(film, nearer, wanted)), zoom }
}

/** What to set of a shot of `kind` for it to be of `box`. */
function aimAt(film: Pick<Film, 'frame' | 'stand'>, her: Drawn, kind: string, box: Box): Required<Pick<Segment, 'x' | 'y' | 'zoom'>> {
  const face = faceIn(film, her)
  const zoom = thousandths(film.frame.width / box.width / nearnessOf(film, face, kind))
  const { at } = plainly(film, face, { kind, zoom })
  const there = middle(box)
  return { zoom, x: thousandths(bounded((there.x - at.x) / box.width, -NEAREST, NEAREST)), y: thousandths(bounded((there.y - at.y) / box.height, -NEAREST, NEAREST)) }
}

const ASIDES: Partial<Record<Move, readonly [number, number]>> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }
const soft = (share: number, ease: Segment['ease']) => (ease === 'even' ? share : ease === 'crisp' ? 1 - (1 - share) ** 3 : share * share * (3 - 2 * share))
/** How much of its way `shot` has gone when `share` of it is over: one half of a shot cut in two as that went, not slowly at the cut. */
function goneBy({ ease, duration, whole }: Pick<Segment, 'ease' | 'duration' | 'whole'>, share: number): number {
  if (!whole) return soft(share, ease)
  const all = whole.before + duration + whole.after
  const [from, to] = [soft(whole.before / all, ease), soft((whole.before + duration) / all, ease)]
  return to - from < 1e-6 ? share : (soft((whole.before + share * duration) / all, ease) - from) / (to - from)
}

/** What `shot` is of when `share` of it is over, gone after her. */
function during(film: Film, her: Drawn, shot: Segment, share: number): Box {
  ;[film, her] = whom(film, her, shot)
  const time = shot.start + share * shot.duration
  const box = moved(gone(film, shot, time, her), her, shot, share)
  const zoom = film.frame.width / box.width
  if (zoom < 1.001) return box
  const by = goneAfter(film, shot, time, her)
  const at = middle(box)
  return boxAt(film, zoom, { x: at.x + by.x * (1 - 1 / zoom), y: at.y + by.y * (1 - 1 / zoom) })
}

/** Swaying to a beat she goes to and fro too fast for a shot to go after her: her face goes so far across at most, by the frame's longer side. */
const ACROSS = 0.08
/** Seen in a shot for less than this (s), a sway only comes or goes there. */
const GLIMPSE = 0.5

/** Her moves, with the sways in a near one of `shots` so much less that the farthest of them does not swing her across it; what was farther than another still is. */
export function calmed<T extends Asked>(hers: readonly T[], film: Film, her: Drawn, shots: readonly Asked[]): T[] {
  const [left, right] = her.leans?.bodyLean ?? [{ x: 0 }, { x: 0 }]
  const farthest = Math.max(...hers.map(({ kind, amount = 0 }) => (kind === 'sway' ? amount : 0)))
  const until = ({ start, duration }: Asked) => start + duration
  return hers.map((each) => {
    const swing = (Math.abs(left.x) + Math.abs(right.x)) * standing(film, each.start).stand.size * film.frame.height / her.size.height
    if (each.kind !== 'sway' || swing === 0) return each
    const seen = shots.filter(shot => Math.min(until(each), until(shot)) - Math.max(each.start, shot.start) > GLIMPSE)
    const zoom = Math.max(1, ...seen.flatMap(shot => nearestOn(shot as Segment).map(share => film.frame.width / moved(film, her, shot as Segment, share).width)))
    const most = ACROSS * Math.max(film.frame.width, film.frame.height) / (swing * zoom)
    return farthest > most ? { ...each, amount: Math.max(0.01, Math.floor((each.amount ?? 0) * most / farthest * 1000) / 1000) } : each
  })
}

/** Whether `shot` ends where one of its kind is that is not aimed aside, for one that comes there from beside: without room to begin beside, it would leave them. */
export function landsIn(film: Film, her: Drawn, shot: Segment): boolean {
  ;[film, her] = whom(film, her, shot)
  const [end, plain] = [moved(film, her, shot, 1), aimOf(film, her, { ...shot, x: undefined, y: undefined })]
  const [a, b] = [middle(end), middle(plain)]
  return Math.abs(a.x - b.x) < 0.02 * plain.width && Math.abs(a.y - b.y) < 0.02 * plain.height && end.width > 0.9 * plain.width
}

/** What it is of by its own move alone. */
const moved = (film: Pick<Film, 'frame' | 'stand'>, her: Drawn, shot: Segment, share: number): Box => movedBy(film, her, shotThen(shot, shot.start + bounded(share, 0, 1) * shot.duration), goneBy(shot, bounded(share, 0, 1)))
/** Where of `shot`, in shares of it, it may be farthest, nearest or most aside. */
const turnsOf = ({ keys, duration }: Pick<Segment, 'duration'> & { keys?: Segment['keys'] }): number[] => [...new Set([0, 1, ...OF_AIM.flatMap(name => (keys?.[name] ?? []).map(({ at }) => bounded(at / duration, 0, 1)))])]
/** Where of it, so, it is nearest. */
function nearestOn({ keys, duration }: Segment): number[] {
  const within = keys?.zoom?.filter(({ at }) => at > 0 && at < duration) ?? []
  return within.length > 0 ? [0, 1, within.reduce((one, other) => (other.value > one.value ? other : one)).at / duration] : [0, 1]
}
/** To be set of a shot that moves by itself for it to do that by moments: each may then be set. */
export function keysOfMove(film: Pick<Film, 'frame' | 'stand'>, her: Drawn, shot: Segment): Partial<Segment> {
  ;[film, her] = whom(film, her, shot)
  const [begins, ends] = [0, 1].map(gone => aimAt(film, her, shot.kind, movedBy(film, her, shot, gone)))
  const way = (name: (typeof OF_AIM)[number]) => [{ at: 0, value: begins[name], ...(shot.ease && shot.ease !== 'soft' ? { ease: shot.ease } : {}) }, { at: shot.duration, value: ends[name] }]
  return { ...begins, move: undefined, keys: { ...shot.keys, x: way('x'), y: way('y'), zoom: way('zoom') } }
}

/** The same with `gone` of its way behind it. */
function movedBy(film: Pick<Film, 'frame' | 'stand'>, her: Drawn, shot: Segment, gone: number): Box {
  ;[film, her] = whom(film, her, shot)
  const box = aimOf(film, her, shot)
  const { move, amount } = shot
  if (!move || amount === 0 || isAround(move)) return box
  const { width } = film.frame
  const from = middle(box)
  const face = faceIn(film, her)
  const about = face ? middle(face) : from
  const [x, y] = [bounded(about.x, box.x, box.x + box.width), bounded(about.y, box.y, box.y + box.height)]
  /** `zoom` times nearer than the whole, her face staying where it is in the picture. */
  const nearer = (zoom: number): Point => { const less = width / zoom / box.width; return { x: x + (from.x - x) * less, y: y + (from.y - y) * less } }
  const aside = ASIDES[move]
  if (aside) {
    // What was in the middle goes `by` across the picture; at the picture's side it comes nearer to go on.
    const by = ASIDE * amount * gone
    const zoom = Math.min(Math.max(NEAREST, width / box.width), Math.max(width / box.width, (0.5 + by) / roomBeside(film, box, aside)))
    const at = nearer(zoom)
    return boxAt(film, zoom, aside[0] ? { x: from.x + aside[0] * by * width / zoom, y: at.y } : { x: at.x, y: from.y + aside[1] * by * film.frame.height / zoom })
  }
  // Every moment as much nearer than the last.
  const zoom = Math.min(NEAREST, width / box.width * (1 + IN * amount) ** (move === 'in' ? gone : 1 - gone))
  return boxAt(film, zoom, nearer(zoom))
}

/** How far it is from the middle of `box` to the picture's side it goes to, in shares of the picture. */
function roomBeside({ frame }: Pick<Film, 'frame'>, box: Box, [x, y]: readonly [number, number]): number {
  const share = x ? middle(box).x / frame.width : middle(box).y / frame.height
  return x + y < 0 ? share : 1 - share
}

/**
 * How far a shot is aimed aside, in shares of what it is of, for what is seen of it now, `view`, to go aside by all of
 * its width and height.
 */
export function pullOf(film: Pick<Film, 'frame' | 'stand'>, her: Drawn, shot: Segment, view: Box): Point {
  const box = aimOf(film, her, shot)
  if (shot.move === 'in' || shot.move === 'out') return { x: 1, y: 1 }
  const less = view.width / box.width
  const aside = shot.move && ASIDES[shot.move]
  if (!aside || less > 0.999) return { x: less, y: less }
  // At the picture's side it comes nearer the less room there is: aimed along its way it goes less far.
  const along = 2 * roomBeside(film, box, aside) * film.frame.width / box.width
  return aside[0] ? { x: along, y: 1 } : { x: 1, y: along }
}

/** The most `shot` may be brought nearer by hand; not less than it is. */
export function nearestFor(film: Pick<Film, 'frame' | 'stand'>, her: Drawn, shot: Aim): number {
  ;[film, her] = whom(film, her, shot)
  return Math.min(NEAREST, Math.max(film.frame.width / aimOf(film, her, shot).width, PAST_CLOSE * Math.max(...Object.values(framingsOf(film, her)))))
}

/**
 * What to set of a shot for it to be `zoom` times nearer than the whole picture, what is at `on` in what is seen now,
 * `view`, staying there. `on` is in shares of it.
 */
export function zoomedOn(film: Pick<Film, 'frame' | 'stand'>, her: Drawn, shot: Segment, zoom: number, on: Point, view: Box): Required<Pick<Segment, 'x' | 'y' | 'zoom'>> {
  ;[film, her] = whom(film, her, shot)
  const box = aimOf(film, her, shot)
  // Moving in or out it is seen about her face, each place where it is in what the shot is of; else as it lies in the picture.
  const at = shot.move === 'in' || shot.move === 'out' ? on : { x: (view.x + on.x * view.width - box.x) / box.width, y: (view.y + on.y * view.height - box.y) / box.height }
  const less = film.frame.width / zoom / box.width
  return aimAt(film, her, shot.kind, boxAt(film, zoom, { x: box.x + (at.x + (0.5 - at.x) * less) * box.width, y: box.y + (at.y + (0.5 - at.y) * less) * box.height }))
}

/** What is seen `share` of the way from one to another: as fast all along as it looks, and straight there. */
function between(film: Pick<Film, 'frame'>, from: Box, to: Box, share: number): Box {
  const width = from.width * (to.width / from.width) ** share
  const gone = Math.abs(to.width - from.width) < 0.01 * from.width ? share : (from.width - width) / (from.width - to.width)
  const [a, b] = [middle(from), middle(to)]
  return boxAt(film, film.frame.width / width, { x: a.x + (b.x - a.x) * gone, y: a.y + (b.y - a.y) * gone })
}

const kept = new WeakMap<readonly Segment[], readonly Segment[]>()
/** The shots of a film, one after another. */
export function shotsOf({ segments }: Pick<Film, 'segments'>): readonly Segment[] {
  let shots = kept.get(segments)
  if (!shots) kept.set(segments, shots = segments.filter(({ row }) => row === 'camera').sort((a, b) => a.start - b.start))
  return shots
}

/** The shot at `time`: of two at once the later. Times are kept to the thousandth, so one goes on for that much; the film's end is seen by its last. */
export function shotAt(film: Pick<Film, 'segments' | 'seconds'>, time: number): Segment | null {
  const at = Math.min(time, film.seconds - 0.001)
  return shotsOf(film).findLast(shot => shot.start <= at && at < endOf(shot) + 0.002) ?? null
}

/** What sets how `shot` is aimed, at each moment that any of it is set at, made anew. */
function again(shot: Segment, made: (then: Segment) => Required<Pick<Segment, 'x' | 'y' | 'zoom'>>): Segment['keys'] {
  const all = [...new Set(OF_AIM.flatMap(name => shot.keys?.[name] ?? []).map(({ at }) => at))].sort((one, other) => one - other)
  const each = all.map(at => ({ at, to: made(shotThen(shot, shot.start + at)) }))
  // Each goes on from there as it did.
  return Object.fromEntries(OF_AIM.map(name => [name, each.map(({ at, to }) => {
    const ease = shot.keys?.[name]?.findLast(each => each.at <= at)?.ease ?? (shot.keys?.[name] ? undefined : shot.keys?.zoom?.findLast(each => each.at <= at)?.ease)
    return { at, value: to[name], ...(ease ? { ease } : {}) }
  })]))
}

/** What to set of the halves of a shot cut in two, `share` of it over: what was seen there still is, and both go on as the one they were. */
export function halvesOf(film: Stage & Partial<Pick<Film, 'segments'>>, her: Drawn, shot: Segment, share: number): [Partial<Segment>, Partial<Segment>] {
  const halves = aimedHalves(film, her, shot, share)
  const left = thousandths(comingOf(shot) - share * shot.duration)
  if (shot.kind === 'whole' && !isAimedByKeys(shot) && !shot.zoom && !shot.move && !shot.turn && left <= 0) return halves
  const { before = 0, after = 0 } = shot.whole ?? {}
  const long = (seconds: number) => Math.min(LONGEST, thousandths(seconds))
  return [
    { ...halves[0], whole: { ...shot.whole, before, after: long(after + (1 - share) * shot.duration) } },
    // Cut while it comes over, the rest of that is the second's.
    { ...halves[1], whole: { before: long(before + share * shot.duration), after, ...(left > 0 ? { coming: left } : {}) } },
  ]
}
/** How each half is aimed, how far it moves and how it leans. */
function aimedHalves(film: Stage & Partial<Pick<Film, 'segments'>>, her: Drawn, shot: Segment, share: number): [Partial<Segment>, Partial<Segment>] {
  const [then] = whom(film, her, { ...shot, start: shot.start + share * shot.duration })
  ;[film, her] = whom(film, her, shot)
  const { move, amount } = shot
  // Whom it is of may stand elsewhere as the second begins: that one is aimed by where they are then.
  const elsewhere = then.stand !== film.stand
  const goes = her.face && goesIn(film, shot)
  /** Where the shot has gone after them by then: the second begins from there. */
  const there = goes ? putOn(film, wentBy(film as Film, goes, shot.start + share * shot.duration, her)) : film
  /** And where nothing holds it within the picture, for how it is of them to be known where it is held. */
  const inside = () => { const [at, to] = [middle(faceIn(there, her)!), middle(wholeOf(film))]; return putOn(there, { x: to.x - at.x, y: to.y - at.y }) }
  const aimed = (box: Box) => aimAt(elsewhere ? then : film, her, shot.kind, box)
  // One that goes after them is of the same of them all along, and as near, however large they are by then.
  const still = (): Partial<Segment> => {
    if (!elsewhere) return {}
    if (!goes) return isAimedByKeys(shot) ? { ...aimed(aimOf(film, her, shot)), keys: { ...shot.keys, ...again(shot, each => aimed(aimOf(film, her, each))) } } : aimed(aimOf(film, her, shot))
    const [was, is] = [film, then].map(film => nearnessOf(film, faceIn(film, her), shot.kind))
    const as = (zoom = 1) => thousandths(bounded(zoom * was / is, 0.1, 8))
    return was === is ? {} : { zoom: as(shot.zoom), ...(shot.keys?.zoom ? { keys: { ...shot.keys, zoom: shot.keys.zoom.map(each => ({ ...each, value: as(each.value) })) } } : {}) }
  }
  const gone = goneBy(shot, share)
  /** How either half is aimed where it goes after them, `as` large as they are then. */
  const aimedIn = (as: Stage): Partial<Segment> => {
    const own = inside()
    const box = movedBy(own, her, shot, gone)
    return { ...aimAt(own, her, shot.kind, box), zoom: thousandths(film.frame.width / box.width / nearnessOf(as, faceIn(as, her), shot.kind)) }
  }
  const fine = (value: number) => Math.round(value * 1e5) / 1e5
  const lens = halvesOfLens(shot, gone, fine)
  if (!move || amount === 0 || isAround(move)) return [lens[0], { ...still(), ...lens[1], fadeIn: undefined }]
  const now = movedBy(there, her, shot, gone)
  if (ASIDES[move]) {
    // The second goes from where it is then to where it went.
    const end = movedBy(there, her, shot, 1)
    const left = ASIDES[move]![0] ? Math.abs(middle(end).x - middle(now).x) / end.width : Math.abs(middle(end).y - middle(now).y) / end.height
    return [{ ...lens[0], amount: fine(amount * gone) }, { ...lens[1], ...aimed(now), amount: fine(Math.min(1, left / ASIDE)), fadeIn: undefined }]
  }
  const far = (part: number) => fine(((1 + IN * amount) ** part - 1) / IN)
  return [{ ...lens[0], ...(move === 'out' ? (goes ? aimedIn(film) : aimAt(film, her, shot.kind, now)) : {}), amount: far(gone) }, { ...lens[1], ...(move === 'in' ? (goes ? aimedIn(then) : aimed(now)) : still()), amount: far(1 - gone), fadeIn: undefined }]
}

/** How long a shot takes to come over from what was seen before: 0 for a cut. One cut in two while it does so still takes as long. */
export const comingOf = ({ start, duration, fadeIn, whole }: Segment) => (start < 0.001 ? 0 : Math.min(fadeIn || whole?.coming || 0, duration + (whole?.after ?? 0)))
/** The same where it stands: one half goes on coming over only right after the other, which is not there yet. */
export const comesIn = (film: Pick<Film, 'segments'>, shot: Segment): number => (isRest(shot) && !cameFrom(film, shot) ? 0 : comingOf(shot))
const isRest = ({ fadeIn, whole }: Segment) => !fadeIn && whole?.coming !== undefined
/** The other half, where `shot` goes on coming over as that does. */
function cameFrom(film: Pick<Film, 'segments'>, shot: Segment): Segment | null {
  if (!isRest(shot)) return null
  let known = others.get(film.segments)
  if (!known) others.set(film.segments, known = new Map())
  let last = known.get(shot)
  if (last === undefined) {
    last = lastBefore(film, shot) ?? null
    if (last && !isUnder(film, last, shot)) last = null
    known.set(shot, last)
  }
  return last
}
const others = new WeakMap<readonly Segment[], Map<Segment, Segment | null>>()
/** Whether `last`, one half of a shot, is still coming over as `shot` begins. */
const isUnder = (film: Pick<Film, 'segments'>, last: Segment, shot: Segment) => Boolean(last.whole?.after) && comeAt(film, last, shot.start) < 1
/** How much of the time in which `shot`, or the shot it is a half of, comes over is over at `time`. */
function comeAt(film: Pick<Film, 'segments'>, shot: Segment, time: number): number {
  const [coming, since] = [comesIn(film, shot), time - shot.start]
  if (since >= coming) return 1
  const last = cameFrom(film, shot)
  const from = last ? comeAt(film, last, shot.start) : 0
  return from + (1 - from) * since / coming
}
/** The half that begins to come over, where `shot` is a later one; else itself. */
function firstOf(film: Pick<Film, 'segments'>, shot: Segment): Segment {
  const last = cameFrom(film, shot)
  return last ? firstOf(film, last) : shot
}

/** The shot that `shot` comes after, where there is no gap between. */
const lastBefore = (film: Pick<Film, 'segments'>, shot: Segment) => shotsOf(film).findLast(each => each !== shot && each.start < shot.start && endOf(each) >= shot.start - 0.002)

/** What is seen right before `shot`, or the shot it is a half of. */
function beforeIt(film: Film, her: Drawn, shot: Segment, seen = during): Box {
  shot = firstOf(film, shot)
  const last = lastBefore(film, shot)
  if (!last) return wholeOf(film)
  const end = seen(film, her, last, (shot.start - last.start) / last.duration)
  // Of one that was cut in two and is not there yet, its other half gone, it is what that had come to.
  return isUnder(film, last, shot) ? between(film, beforeIt(film, her, last, seen), end, soft(comeAt(film, last, shot.start), last.ease)) : end
}

/** How much of `who` the shot at `time` leaves, 0 to 1: of one alone it has no others while that one is there, and they go, or come, as it comes over. */
export function leftIn(film: Film, who: Who, time: number): number {
  film = wholeFilm(film)
  if (!film.others || film.action) return 1
  const has = (shot: Segment | null | undefined, time: number) => (shot?.alone && shot.kind !== 'whole' && ofIn(film, shot) !== who && isOnAt(film, ofIn(film, shot), time) ? 0 : 1)
  const left = (shot: Segment | null | undefined, time: number): number => {
    const now = has(shot, time)
    if (!shot || time - shot.start >= comesIn(film, shot)) return now
    // As it was when that one ended: whom it is of may go right then.
    const first = firstOf(film, shot)
    const last = lastBefore(film, first)
    const was = last && isUnder(film, last, first) ? left(last, first.start) : has(last, first.start - 0.002)
    return was + (now - was) * soft(comeAt(film, shot, time), shot.ease)
  }
  return left(shotAt(film, time), time)
}
/** How much of `who` is seen at `time`, 0 to 1: they are there, and the shot has them. */
export const shownIn = (film: Film, who: Who, time: number): number => seenOf(film, who, time) * leftIn(film, who, time)

/** Whom of `film` a shot is of: where that one is there no more, the first. */
const ofIn = (film: Film, { who }: Pick<Segment, 'who'>): Who => (everyone(film).includes(who) ? who : undefined)

/** Less than so much of one's width in the picture is one cut off, and less than this of what is seen is nothing of them. */
const ENTIRE = 0.85
const HARDLY = 0.01
/** Whether `shot`, near one of them, has another in it who is not there whole: half a face or a shoulder at its side. */
export function cutsOthers(film: Film, her: Drawn, shot: Segment): boolean {
  film = wholeFilm(film)
  if (!film.others || shot.kind === 'whole') return false
  const of = ofIn(film, shot)
  const at = (share: number) => shot.start + 0.01 + share * (shot.duration - 0.02)
  const [own] = whom(film, her, shot)
  const goes = goesIn(own, shot)
  const shares = isAimedByKeys(shot) ? [...turnsOf(shot).slice(0, 60), 0.25, 0.5, 0.75] : goes ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1]
  // Without whom it is of there would be nobody.
  if (shares.some(share => !isOnAt(film, of, at(share)))) return false
  return shares.some(share => {
    const time = at(share)
    const box = goes ? during(film, her, shot, share) : moved(film, her, shot, share)
    return everyone(film).some(who => {
      const one = her.cast?.get(who)
      if (who === of || !one || seenOf(film, who, time) === 0) return false
      const theirs = standing(filmOf(film, who), time)
      const fills = fillsOf(theirs, one, placeOf(theirs, one.size))
      const [left, right, top] = [Math.max(0, fills.x), Math.min(film.frame.width, fills.x + fills.width), Math.max(0, fills.y)]
      const across = Math.min(right, box.x + box.width) - Math.max(left, box.x)
      if (across < HARDLY * box.width || top > box.y + box.height) return false
      return across < ENTIRE * (right - left) || top < box.y - HARDLY * box.height
    })
  })
}

/** What the shot at `time` does with the picture; as it comes over from the one before, from what that did at its end. */
function lensAt(film: Film, time: number): Lens {
  const shot = shotAt(film, time)
  return shot ? lensIn(film, shot, time) : PLAIN
}
function lensIn(film: Film, shot: Segment, time: number): Lens {
  const share = bounded((time - shot.start) / shot.duration, 0, 1)
  const now = lensOf(shotThen(shot, time), goneBy(shot, share))
  if (time - shot.start >= comesIn(film, shot)) return now
  const { start } = firstOf(film, shot)
  const last = lastBefore(film, firstOf(film, shot))
  const was = !last ? PLAIN : isUnder(film, last, firstOf(film, shot)) ? lensIn(film, last, start) : lensOf(shotThen(last, start), goneBy(last, bounded((start - last.start) / last.duration, 0, 1)))
  return passing(was, now, soft(comeAt(film, shot, time), shot.ease))
}

/** What of the picture is seen at `time`, in the frame's pixels: as its shot has it and holds it, and where a scene takes it from there (../scenes/steer.ts). */
export function viewAt(film: Film, time: number, her: Drawn | null): View {
  const lens = her ? lensAt(film, time) : PLAIN
  const [going, held] = lens.hand > 0 || lens.beat > 0 ? heldAt(film, time, lens) : [STILL, lens]
  return seenBy(film.frame, steeredBox(film, time, boxOf(film, time, her), going), held)
}

/** What the shot at `time` shows, held still. Without her there is nothing to be near to. */
export const shotViewAt = (film: Film, time: number, her: Drawn | null): View => seenBy(film.frame, boxOf(film, time, her), her ? lensAt(film, time) : PLAIN)

/** What it is of. */
function boxOf(film: Film, time: number, her: Drawn | null): Box {
  const shot = her && shotAt(film, time)
  if (!shot) return wholeOf(film)
  const now = during(film, her, shot, bounded((time - shot.start) / shot.duration, 0, 1))
  return time - shot.start < comesIn(film, shot) ? between(film, beforeIt(film, her, shot), now, soft(comeAt(film, shot, time), shot.ease)) : now
}

/** She may lean and move so far out of her place, in shares of it. */
const BEYOND = 0.2

/** How near the picture is at most in the shot at `time` while she is in it: she is drawn as large as that needs, once for all of it. */
export function nearestIn(film: Film, time: number, her: Drawn): number {
  const shot = shotAt(film, time)
  if (!shot) return nearestBy(film, Math.min(time, film.seconds - 0.001), time + 0.001)
  // Going after her moves it, and makes it no nearer.
  const seen = [...nearestOn(shot).map(share => moved(film, her, shot, share)), ...(comesIn(film, shot) > 0 ? [beforeIt(film, her, shot, moved)] : [])]
  const there = standing(film, time)
  const place = boundsOf(there, placeOf(there, her.size))
  const goes = isAimedByKeys(shot) || goesIn(film, shot) || isMoved(visitBy(film, ofWhom(film), time) ?? {})
  const [aside, over] = [place.width * BEYOND, place.height * BEYOND]
  // Going somewhere in it, they may come into any of them.
  const hers = seen.filter(box => goes || (box.x < place.x + place.width + aside && box.x + box.width > place.x - aside && box.y < place.y + place.height + over && box.y + box.height > place.y - over))
  // Held by hand or leaning it is a little nearer yet; and while it comes over, as much as the one before was.
  const seenBefore: Segment[] = []
  for (let one = firstOf(film, shot), last; comesIn(film, one) > 0 && (last = lastBefore(film, one)); one = firstOf(film, last)) {
    seenBefore.push(last)
    if (!isUnder(film, last, one)) break
  }
  const near = film.frame.width / Math.min(film.frame.width, ...hers.map(({ width }) => width))
  const lens = Math.max(nearestOf(shot, film.frame, near), ...seenBefore.map(last => nearestOf(last, film.frame, near)))
  return Math.min(NEAREST, near * lens * nearestBy(film, shot.start, endOf(shot)))
}

/** How high (px) she is drawn at `time` for a frame `height` pixels high. */
export const highAt = (film: Film, time: number, her: Drawn, height: number) => sizeIn(film, time, shotAt(film, time)) * height * nearestIn(film, time, her)
/** How large they are at `time`; growing or shrinking, the most of it in `shot`: they are drawn once for all of it. */
function sizeIn(film: Film, time: number, shot: Segment | null): number {
  const visit = film.action ? undefined : visitBy(film, ofWhom(film), time)
  return visit && isMoved(visit) ? largestAt(visit, plainOf(film).stand, shot?.start ?? 0, shot ? endOf(shot) : film.seconds) : standing(film, time).stand.size
}

/** How many times larger than she was drawn she is seen in `shot`, exported: well over 1 she is soft. */
export function enlarged(film: Film, shot: Segment, her: Drawn): number {
  ;[film, her] = whom(film, her, shot)
  return sizeIn(film, shot.start, shot) * film.frame.height / her.size.height * film.frame.width / Math.min(...nearestOn(shot).map(share => moved(film, her, shot, share).width))
}
/** From here on it is seen. */
export const SOFT = 1.6
