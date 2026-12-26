// Where scenes take the camera, on top of its shots. A scene that says so gives its way once for all the time it is on
// (`camera` in guide.md), so that what is seen at a moment is known without asking it: the same on the page and in a
// file. Until it was read there is none.

import type { Film, Scene, Segment } from '../animate/document.ts'
import type { Box } from './room.ts'
import { endOf } from '../animate/document.ts'
import { codeOf } from './code.ts'

/** So many times a second its way is told, between it goes straight; and what is told each time: aside, down, how much nearer. */
export const STEERS = 60
export const TOLD = 3
/** The farthest it goes: aside in shares of what is seen, and nearer or farther by so many times. */
const ASIDE = 0.3
const [FAR, NEAR] = [0.5, 3]
/** It comes and goes over so long (s), where the film neither begins nor ends. */
const EASE = 0.4

export interface Way { told: Float32Array, /** How far aside, and how much nearer it goes at most. */ aside: number, down: number, nearest: number, farthest: number }

const bounded = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value))
const soft = (share: number) => share * share * (3 - 2 * share)

/** What a room told, taken for no more than numbers. */
export function wayOf(told: unknown): Way | null {
  if (!(told instanceof Float32Array) || told.length < TOLD || told.length % TOLD !== 0) return null
  const way: Way = { told: new Float32Array(told.length), aside: 0, down: 0, nearest: 1, farthest: 1 }
  for (let at = 0; at < told.length; at += TOLD) {
    const [x, y, zoom] = [told[at], told[at + 1], told[at + 2]].map((value, index) => (Number.isFinite(value) ? value : index === 2 ? 1 : 0))
    way.told.set([bounded(x, -ASIDE, ASIDE), bounded(y, -ASIDE, ASIDE), bounded(zoom, FAR, NEAR)], at)
    way.aside = Math.max(way.aside, Math.abs(way.told[at]))
    way.down = Math.max(way.down, Math.abs(way.told[at + 1]))
    way.nearest = Math.max(way.nearest, way.told[at + 2])
    way.farthest = Math.min(way.farthest, way.told[at + 2])
  }
  return way
}

/** The ways there are, by the segment as it is and the code of its scene; and the last of each by its name, for while it is read again for how it is set now. */
let own = new WeakMap<Segment, Map<string, Way>>()
const last = new Map<string, Way>()
const MOST = 200
/** So many codes are remembered of one segment. */
const TRIED = 4
/** Those that take the camera nowhere: of a film looked at without its camera. */
const still = new WeakSet<Segment>()
const keyOf = ({ id }: Segment, scene: Scene) => `${id} ${codeOf(scene)}`

let turns = 0
/** Another number once a way is another. */
export const steered = (): number => turns

export function steer(segment: Segment, scene: Scene, way: Way): void {
  const ways = own.get(segment) ?? new Map<string, Way>()
  const code = codeOf(scene)
  const had = ways.get(code)
  if (had && (had === way || (had.told.length === way.told.length && had.told.every((value, index) => value === way.told[index])))) return
  own.set(segment, ways)
  turns += 1
  for (const [all, key, most] of [[ways, code, TRIED], [last, keyOf(segment, scene), MOST]] as const) {
    all.delete(key)
    all.set(key, way)
    if (all.size > most) all.delete(all.keys().next().value!)
  }
}

/** `film` with the segments of its scenes its own, so that no other film's ways are theirs; `moves`: whether they take the camera anywhere. */
export function apart(film: Film, moves = true): Film {
  return { ...film, segments: film.segments.map(segment => {
    if (segment.kind !== 'code') return segment
    const one = { ...segment }
    if (!moves) still.add(one)
    return one
  }) }
}

/** Forgets them all. */
export function unsteered(): void {
  own = new WeakMap()
  last.clear()
  turns += 1
}

function wayIn(film: Pick<Film, 'scenes'>, segment: Segment): Way | undefined {
  const scene = segment.kind === 'code' && last.size > 0 && !still.has(segment) ? film.scenes?.[segment.scene!] : undefined
  return scene && (own.get(segment)?.get(codeOf(scene)) ?? last.get(keyOf(segment, scene)))
}

/** How much nearer it goes, with what it needs to go aside. */
const nearOf = (way: Way | undefined) => (way ? way.nearest * (1 + 2 * Math.max(way.aside, way.down)) : 1)

/** How much nearer than its shots the camera goes at most between `from` and `to`. */
export function nearestBy(film: Pick<Film, 'scenes' | 'segments'>, from: number, to: number): number {
  if (last.size === 0) return 1
  const all = film.segments.flatMap(segment => (segment.start < to && endOf(segment) > from && wayIn(film, segment) ? [{ from: Math.max(from, segment.start), to: endOf(segment), near: nearOf(wayIn(film, segment)) }] : []))
  // Several count together only while they are on together: there are the most of them as one of them begins.
  return Math.max(1, ...all.map(({ from: at }) => all.reduce((most, one) => (one.from <= at && one.to > at ? most * one.near : most), 1)))
}

/** What is seen at `time` where the shots show `box`: never past the picture's sides, for which it comes as much nearer as it needs, the same all along. */
export function steeredBox(film: Pick<Film, 'scenes' | 'segments' | 'frame' | 'seconds'>, time: number, box: Box): Box {
  if (last.size === 0) return box
  let [x, y, zoom, aside, down] = [0, 0, 1, 0, 0]
  for (const segment of film.segments) {
    if (time < segment.start || time >= endOf(segment) + (endOf(segment) >= film.seconds ? 1 : 0)) continue
    const way = wayIn(film, segment)
    if (!way) continue
    const at = bounded((time - segment.start) * STEERS, 0, way.told.length / TOLD - 1)
    const [a, b] = [Math.floor(at), Math.min(way.told.length / TOLD - 1, Math.floor(at) + 1)]
    const told = [0, 1, 2].map(index => way.told[a * TOLD + index] + (way.told[b * TOLD + index] - way.told[a * TOLD + index]) * (at - a))
    const share = soft(bounded(Math.min(segment.start < 0.001 ? 1 : (time - segment.start) / EASE, endOf(segment) >= film.seconds - 0.001 ? 1 : (endOf(segment) - time) / EASE), 0, 1))
    x += told[0] * share
    y += told[1] * share
    zoom *= told[2] ** share
    aside += way.aside * share
    down += way.down * share
  }
  if (x === 0 && y === 0 && zoom === 1 && aside === 0 && down === 0) return box
  const { width, height } = film.frame
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  // As near as it needs to be to go all its way and see nothing beside the picture; at the picture's very side it is kept in it.
  const least = 1 + 2 * Math.max(aside, down)
  const free = Math.min(1, Math.max(1 / least, Math.min(Math.min(middle.x, width - middle.x) / box.width / (0.5 + aside), Math.min(middle.y, height - middle.y) / box.height / (0.5 + down))))
  const wide = Math.min(width, box.width * free / zoom)
  const high = wide * height / width
  return { x: bounded(middle.x + x * wide - wide / 2, 0, width - wide), y: bounded(middle.y + y * high - high / 2, 0, height - high), width: wide, height: high }
}
