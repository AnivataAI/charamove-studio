// One who does not stand straight, or is seen as in a mirror: turned about the middle of their picture, mirrored first.

import type { Box, Drawn } from './camera.ts'
import type { Film } from './document.ts'

type Stood = Pick<Film, 'frame' | 'stand'>
type Point = { x: number, y: number }

/** What is turned about, in the frame's pixels: the middle of their picture. */
export const aboutOf = ({ frame, stand }: Stood): Point => ({ x: stand.x * frame.width, y: (stand.y - stand.size / 2) * frame.height })
export const isTurned = ({ stand }: Pick<Film, 'stand'>): boolean => Boolean(stand.angle || stand.flip)

/** A way, in the frame's pixels, as they go it standing straight, as they go it as they stand. */
export function wayTurned({ stand: { angle = 0, flip } }: Pick<Film, 'stand'>, { x, y }: Point): Point {
  if (!angle && !flip) return { x, y }
  const [across, by] = [flip ? -x : x, angle * Math.PI / 180]
  return { x: across * Math.cos(by) - y * Math.sin(by), y: across * Math.sin(by) + y * Math.cos(by) }
}
/** Where `point` of them, standing straight, is as they stand. */
export function turnedTo(film: Stood, point: Point): Point {
  if (!isTurned(film)) return point
  const about = aboutOf(film)
  const by = wayTurned(film, { x: point.x - about.x, y: point.y - about.y })
  return { x: about.x + by.x, y: about.y + by.y }
}
/** And back: what of them, standing straight, is at `point` as they stand; `about`: where the middle of their picture is, when that is on its way. */
export function turnedBack(film: Stood, point: Point, about = aboutOf(film)): Point {
  if (!isTurned(film)) return point
  const { angle = 0, flip } = film.stand
  const { x, y } = wayTurned({ stand: { ...film.stand, angle: -angle, flip: false } }, { x: point.x - about.x, y: point.y - about.y })
  return { x: about.x + (flip ? -x : x), y: about.y + y }
}
/** What holds `box` of them as they stand. */
export function boundsOf(film: Stood, box: Box): Box {
  if (!isTurned(film)) return box
  const all = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => turnedTo(film, { x: box.x + x * box.width, y: box.y + y * box.height }))
  const [left, top] = [Math.min(...all.map(({ x }) => x)), Math.min(...all.map(({ y }) => y))]
  return { x: left, y: top, width: Math.max(...all.map(({ x }) => x)) - left, height: Math.max(...all.map(({ y }) => y)) - top }
}
/** What of the frame they take up, their picture being at `place`. */
export function fillsOf(film: Stood, { fills }: Pick<Drawn, 'fills'>, place: Box): Box {
  const { x, y, width, height } = fills ?? { x: 0, y: 0, width: 1, height: 1 }
  return boundsOf(film, { x: place.x + x * place.width, y: place.y + y * place.height, width: width * place.width, height: height * place.height })
}
