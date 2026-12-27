// Where scenes take the camera, on top of its shots (`camera` in guide.md). Told beforehand (told.ts).

import type { Film, Scene, Segment } from '../animate/document.ts'
import type { Box } from './room.ts'
import type { Going } from '../animate/lens.ts'
import { endOf } from '../animate/document.ts'
import { Told, toldAt } from './told.ts'

/** What is told each time: aside, down, how much nearer. */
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

const ways = new Told<Way>()
export const steer = (segment: Segment, scene: Scene, way: Way): void => ways.put(segment, scene, way)
/** Another number once a way is another. */
export const steered = (): number => ways.turns
/** Forgets them all. */
export const unsteered = (): void => ways.clear()

/** Those that take the camera nowhere: of a film looked at without its camera. */
const still = new WeakSet<Segment>()

/** `film` with the segments of its scenes its own, so that no other film's ways are theirs; `moves`: whether they take the camera anywhere. */
export function apart(film: Film, moves = true): Film {
  return { ...film, segments: film.segments.map(segment => {
    if (segment.kind !== 'code') return segment
    const one = { ...segment }
    if (!moves) still.add(one)
    return one
  }) }
}

/** A camera that goes nowhere by itself. */
export const STILL: Going = { x: 0, y: 0, zoom: 1, aside: 0, down: 0 }

const wayIn = (film: Pick<Film, 'scenes'>, segment: Segment): Way | undefined => (still.has(segment) ? undefined : ways.of(film, segment))

/** How much nearer it goes, with what it needs to go aside. */
const nearOf = (way: Way | undefined) => (way ? way.nearest * (1 + 2 * Math.max(way.aside, way.down)) : 1)

/** How much nearer than its shots the camera goes at most between `from` and `to`. */
export function nearestBy(film: Pick<Film, 'scenes' | 'segments'>, from: number, to: number): number {
  if (!ways.any) return 1
  const all = film.segments.flatMap(segment => (segment.start < to && endOf(segment) > from && wayIn(film, segment) ? [{ from: Math.max(from, segment.start), to: endOf(segment), near: nearOf(wayIn(film, segment)) }] : []))
  // Several count together only while they are on together: there are the most of them as one of them begins.
  return Math.max(1, ...all.map(({ from: at }) => all.reduce((most, one) => (one.from <= at && one.to > at ? most * one.near : most), 1)))
}

/** What is seen at `time` where the shots show `box`, `held` as they say: never past the picture's sides, for which it comes as much nearer as it needs, the same all along. */
export function steeredBox(film: Pick<Film, 'scenes' | 'segments' | 'frame' | 'seconds'>, time: number, box: Box, held: Going = STILL): Box {
  if (!ways.any && held === STILL) return box
  let { x, y, zoom, aside, down } = held
  if (ways.any) for (const segment of film.segments) {
    if (time < segment.start || time >= endOf(segment) + (endOf(segment) >= film.seconds ? 1 : 0)) continue
    const way = wayIn(film, segment)
    if (!way) continue
    const told = toldAt(way.told, TOLD, time - segment.start)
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
