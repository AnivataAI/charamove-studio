// The points her head, body and face move about (docs/format.md §5.4 `anchors`), as an import found them, put right
// by hand. Only those that show in how she moves.

import type { Playback } from './edits.ts'
import type { Point } from './skeleton.ts'

/** Down her middle: what the body leans about, the neck's foot, what the head tilts about. */
export const SPINE = ['bodyPivot', 'neckBottom', 'neckPivot'] as const
/** On her face: the irises, the lines her lids close to (held by their outer ends), and the middle of her mouth. */
export const FACE_POINTS = ['irisL', 'irisR', 'lidL', 'lidR', 'mouth'] as const
export type Anchor = (typeof SPINE)[number] | (typeof FACE_POINTS)[number]
/** Those that are a height alone. */
export const HEIGHTS: readonly Anchor[] = ['neckBottom', 'lidL', 'lidR']
export type Anchors = Partial<Record<Anchor, Point>>

interface Box { x0: number, y0: number, x1: number, y1: number }
interface Found {
  neckPivot?: { x: number, y: number }
  bodyPivot?: { x: number, y: number }
  neckBottom?: number
  mouth?: Box & { cx: number, cy: number }
  eyeL?: Box & { icx: number, icy: number, closeY: number }
  eyeR?: Box & { icx: number, icy: number, closeY: number }
}
const foundIn = (playback: Playback) => (playback as { anchors?: Found }).anchors ?? {}

export function anchorsOf(playback: Playback, put: Anchors = {}): Anchors {
  const { neckPivot, bodyPivot, neckBottom, mouth, eyeL, eyeR } = foundIn(playback)
  const all: Anchors = {
    ...(bodyPivot && { bodyPivot: [bodyPivot.x, bodyPivot.y] }),
    ...(neckPivot && { neckPivot: [neckPivot.x, neckPivot.y] }),
    ...(neckPivot && neckBottom !== undefined && { neckBottom: [neckPivot.x, neckBottom] }),
    ...(eyeL && { irisL: [eyeL.icx, eyeL.icy], lidL: [eyeL.x0, eyeL.closeY] }),
    ...(eyeR && { irisR: [eyeR.icx, eyeR.icy], lidR: [eyeR.x1, eyeR.closeY] }),
    ...(mouth && { mouth: [mouth.cx, mouth.cy] }),
    ...put,
  }
  // Kept as a height alone: over what it goes with.
  if (all.lidL && eyeL) all.lidL = [eyeL.x0, all.lidL[1]]
  if (all.lidR && eyeR) all.lidR = [eyeR.x1, all.lidR[1]]
  if (all.neckBottom && all.neckPivot) all.neckBottom = [all.neckPivot[0], all.neckBottom[1]]
  return all
}

const within = (value: number, from: number, to: number) => Math.min(to, Math.max(from, value))

/** Where `anchor` can be put when `to` is asked: an eye's within its eye, a height straight up and down. */
export function anchorAt(playback: Playback, now: Anchors, anchor: Anchor, [x, y]: Point): Point {
  const found = foundIn(playback)
  const eye = anchor.endsWith('L') ? found.eyeL : anchor.endsWith('R') ? found.eyeR : undefined
  if (eye && anchor.startsWith('iris')) return [within(x, eye.x0, eye.x1), within(y, eye.y0, eye.y1)]
  if (eye) return [now[anchor]![0], within(y, eye.y0, eye.y1)]
  if (anchor === 'neckBottom') return [now.neckBottom![0], y]
  return [x, y]
}

/** The lines her lids close to, across each eye. */
export function lidLines(playback: Playback, now: Anchors): [Point, Point][] {
  const { eyeL, eyeR } = foundIn(playback)
  return ([[eyeL, now.lidL], [eyeR, now.lidR]] as const).flatMap(([eye, lid]) => (eye && lid ? [[[eye.x0, lid[1]], [eye.x1, lid[1]]] as [Point, Point]] : []))
}

export function withAnchors(playback: Playback, put: Anchors): Playback {
  const anchors = { ...foundIn(playback) }
  const eye = (found: NonNullable<Found['eyeL']>, iris: Point | undefined, lid: Point | undefined) => ({ ...found, ...(iris && { icx: iris[0], icy: iris[1] }), ...(lid && { closeY: lid[1] }) })
  if (put.neckPivot) anchors.neckPivot = { x: put.neckPivot[0], y: put.neckPivot[1] }
  if (put.bodyPivot) anchors.bodyPivot = { x: put.bodyPivot[0], y: put.bodyPivot[1] }
  if (put.neckBottom) anchors.neckBottom = put.neckBottom[1]
  if (anchors.eyeL) anchors.eyeL = eye(anchors.eyeL, put.irisL, put.lidL)
  if (anchors.eyeR) anchors.eyeR = eye(anchors.eyeR, put.irisR, put.lidR)
  if (anchors.mouth && put.mouth) {
    const { cx, cy, x0, x1, y0, y1 } = anchors.mouth
    const [dx, dy] = [put.mouth[0] - cx, put.mouth[1] - cy]
    anchors.mouth = { cx: cx + dx, cy: cy + dy, x0: x0 + dx, x1: x1 + dx, y0: y0 + dy, y1: y1 + dy }
  }
  return { ...playback, anchors } as Playback
}
