// What of a backdrop stands before the figures though it is behind them: the desk they sit at, a railing. All of it, where
// one of the film's pictures is light, or within outlines. They are not seen there, and the backdrop is as it was: so it
// goes with every shot, wherever it lies, and for whatever works on them alone.

import type { Film, Segment } from './document.ts'
import type { Placed } from './changing.ts'
import { largeAs, within } from './changing.ts'

type Point = readonly [number, number]
type Size = { width: number, height: number }
/** Across and down in shares of the backdrop itself, from its left and top; closed by itself. */
export type Outline = readonly Point[]
/** `all`, the id of a picture, or outlines. */
export type Covers = string | readonly Outline[]

/** How many outlines there are at most, and how many points one has. */
export const [MOST_OUTLINES, LEAST_POINTS, MOST_POINTS] = [50, 3, 500]

const isShare = (value: unknown) => typeof value === 'number' && value >= 0 && value <= 1
const isOutline = (value: unknown) => Array.isArray(value) && value.length >= LEAST_POINTS && value.length <= MOST_POINTS && value.every(point => Array.isArray(point) && point.length === 2 && point.every(isShare))

/** What is wrong with what `segment` covers, or null. */
export function wrongCovers({ row, kind, covers }: Pick<Segment, 'row' | 'kind' | 'covers'>, media: Film['media']): string | null {
  if (covers === undefined) return null
  if (row !== 'backdrop' || kind === 'text') return 'covers is for a picture, a video or a scene on the row backdrop: what is on the row front is before the figures as it is'
  if (typeof covers === 'string') return covers === 'all' || (Object.hasOwn(media, covers) && media[covers].kind === 'picture') ? null : 'covers must be all, none, a picture of the film’s by its id in media, or outlines'
  return Array.isArray(covers) && covers.length > 0 && covers.length <= MOST_OUTLINES && covers.every(isOutline) ? null
    : `covers, as outlines: 1 to ${MOST_OUTLINES}, each of ${LEAST_POINTS} to ${MOST_POINTS} points [x, y], 0 to 1 in shares of the backdrop’s own width and height`
}

const fine = (value: number) => Math.round(value * 10000) / 10000
/** `covers` as it is kept; undefined for none. */
export function tidyCovers(covers: Covers): Covers | undefined {
  if (covers === 'none' || covers.length === 0) return undefined
  const sound = Array.isArray(covers) && covers.every(isOutline)
  return sound ? (covers as readonly Outline[]).map(outline => outline.map(([x, y]) => [fine(x), fine(y)] as const)) : covers
}

/** Which way round `outline` goes, by its sign. */
const around = (outline: Outline) => outline.reduce((sum, [x, y], index) => { const [toX, toY] = outline[(index + 1) % outline.length]; return sum + x * toY - toX * y }, 0)
/** Goes along the outlines in `context` where the backdrop is drawn, all of them one way round: where two lie over each other is within both. */
export function along(context: Pick<OffscreenCanvasRenderingContext2D, 'beginPath' | 'moveTo' | 'lineTo' | 'closePath'>, outlines: readonly Outline[], x: number, y: number, width: number, height: number): void {
  context.beginPath()
  for (const outline of outlines) {
    for (const [index, [across, down]] of (around(outline) < 0 ? [...outline].reverse() : outline).entries()) context[index === 0 ? 'moveTo' : 'lineTo'](x + across * width, y + down * height)
    context.closePath()
  }
}

/** Where a backdrop so large is drawn, from its middle and as it lies straight; `middle` in the frame's pixels. */
function drawnAt(size: Size, place: Placed | null, frame: Size): Size & { middle: { x: number, y: number } } {
  if (place) return { ...largeAs(place, size, frame), middle: { x: place.x * frame.width, y: place.y * frame.height } }
  const scale = Math.max(frame.width / size.width, frame.height / size.height)
  return { width: size.width * scale, height: size.height * scale, middle: { x: frame.width / 2, y: frame.height / 2 } }
}
const WHOLE: Placed = { x: 0.5, y: 0.5, size: 1 }
/** Where `point` of the frame, in its pixels, is of the backdrop, in shares of that. */
export function shareAt(size: Size, place: Placed | null, frame: Size, point: { x: number, y: number }): [number, number] {
  const { width, height } = drawnAt(size, place, frame)
  const at = within(place ?? WHOLE, frame, point)
  return [(place?.flip ? -at.x : at.x) / width + 0.5, at.y / height + 0.5]
}
/** And where such a share of it is in the frame. */
export function pointAt(size: Size, place: Placed | null, frame: Size, [across, down]: Point): { x: number, y: number } {
  const { width, height, middle } = drawnAt(size, place, frame)
  const [x, y, by] = [(across - 0.5) * width * (place?.flip ? -1 : 1), (down - 0.5) * height, (place?.angle ?? 0) * Math.PI / 180]
  return { x: middle.x + x * Math.cos(by) - y * Math.sin(by), y: middle.y + x * Math.sin(by) + y * Math.cos(by) }
}

/** `points` without those that say nothing new: none left out is farther than `by` from the line. */
export function simpler(points: readonly Point[], by: number): Point[] {
  if (points.length < 3) return [...points]
  const [from, to] = [points[0], points.at(-1)!]
  const long = Math.hypot(to[0] - from[0], to[1] - from[1])
  let [far, most] = [0, 0]
  for (let index = 1; index < points.length - 1; index++) {
    const [x, y] = points[index]
    const off = long === 0 ? Math.hypot(x - from[0], y - from[1]) : Math.abs((to[0] - from[0]) * (from[1] - y) - (from[0] - x) * (to[1] - from[1])) / long
    if (off > most) [far, most] = [index, off]
  }
  return most <= by ? [from, to] : [...simpler(points.slice(0, far + 1), by).slice(0, -1), ...simpler(points.slice(far), by)]
}
