// Where a place that is set of a scene is seen in the film at a moment, and what to set for one that is seen there.

import type { Film, Segment } from '../animate/document.ts'
import type { Shown } from '../animate/compose.ts'
import type { Faces, Place, PlaceOn, Shot } from './places.js'
import type { SceneValues } from './params.ts'
import type { Box } from './room.ts'
import { viewAt } from '../animate/camera.ts'
import { onPicture, onScreen, turned, type View } from '../animate/lens.ts'
import { figuresAt } from './figures.ts'
import { isKeyed } from './keys.js'
import { isPlace, placeOn } from './places.js'

/** What stands behind is seen by. */
export const behindIn = (view: View): View => (view.behind ? { ...view.behind, roll: view.roll } : view)

/** How what is filmed is seen by one before the camera. */
export function shotOf(view: View, { width, height }: Film['frame']): Shot {
  const by = width / view.width
  const roll = (view.roll ?? 0) * Math.PI / 180
  const gone = turned({ x: (view.x + view.width / 2) * by, y: (view.y + view.height / 2) * by }, view.roll ?? 0)
  return { x: width / 2 - gone.x, y: height / 2 - gone.y, cos: Math.cos(roll), sin: Math.sin(roll), by }
}

/** Whom some of `values` go with. */
export function withIn(values: SceneValues = {}): ReadonlySet<string> {
  const all = Object.values(values).flatMap(value => (isKeyed(value) ? value.map(({ value }) => value) : [value]))
  return new Set(all.flatMap(value => (isPlace(value) && value.with !== undefined ? [value.with] : [])))
}

export interface Ground { front: boolean, frame: Film['frame'], view: View, shot: Shot | null, faces: Faces }
/** What the places of the scene on `segment` go by at `time`; `run`: posed as they are then. */
export function groundAt(film: Film, segment: Segment, time: number, run: Shown | null): Ground {
  const view = viewAt(film, time, run)
  const front = segment.row !== 'backdrop'
  const faces = run ? Object.fromEntries(figuresAt(film, run, time, view, front).map(({ id, face }) => [id, face])) : {}
  return { front, frame: film.frame, view: front ? view : behindIn(view), shot: front ? shotOf(view, film.frame) : null, faces }
}

/** Where `value` is seen, in the frame; null where whom it goes with is not there. */
export function seenAt(value: Place, { front, frame, view, shot, faces }: Ground): PlaceOn | null {
  const on = placeOn(value, frame, shot, faces)
  if (!on || front) return on
  const { width, height, scale } = on
  const by = frame.width / view.width
  const { x, y } = onScreen(view, { x: on.x, y: on.y, width: width ?? 0, height: height ?? 0 }, frame)
  return { x, y, ...(width === undefined ? {} : { width: width * by, height: height! * by }), scale: scale * by }
}

const fine = (value: number) => Math.round(value * 10000) / 10000
/** What to set for a place that is seen at `on` of the frame, a point's or an area's box; `whom` it goes with: null where they are not there. */
export function placeFor(on: Omit<PlaceOn, 'scale'>, { front, frame, view, faces }: Ground, whom?: string): Place | null {
  const { width, height } = on
  const middle = { x: on.x + (width ?? 0) / 2, y: on.y + (height ?? 0) / 2 }
  /** In the picture, or for one that stands before the camera and goes with a face in the frame. */
  const face = whom === undefined ? null : faces[whom] ?? null
  if (whom !== undefined && !face) return null
  const at = face && front ? middle : onPicture(view, { x: middle.x / frame.width, y: middle.y / frame.height })
  const by = face && front ? 1 : view.width / frame.width
  const [wide, high] = face ? [face.height, face.height] : [frame.width, frame.height]
  const from = face ? { x: face.x + face.width / 2, y: face.y + face.height / 2 } : { x: 0, y: 0 }
  const size: Pick<Box, 'width' | 'height'> = { width: (width ?? 0) * by / wide, height: (height ?? 0) * by / high }
  return {
    x: fine((at.x - from.x) / wide - size.width / 2), y: fine((at.y - from.y) / high - size.height / 2),
    ...(width === undefined ? {} : { width: Math.max(0.001, fine(size.width)), height: Math.max(0.001, fine(size.height)) }), ...(whom === undefined ? {} : { with: whom }),
  }
}
