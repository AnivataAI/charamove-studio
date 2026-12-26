// The skeleton found on the portrait (docs/edit-record.md §4.7): what the package has, and where a
// joint it lacks is put first.

import type { Playback } from './edits.ts'
import { JOINTS } from './edits.ts'

export type Point = [number, number]

/**
 * A joint missing from the skeleton is put first by the one it hangs from: this far off, in shares
 * of `Body.unit`, outward (away from the middle of the picture) and down. As imports find them on
 * figures that stand facing with their arms down.
 */
const NEXT: Record<string, [string, number, number]> = {
  eye: ['nose', 0.04, -0.035], ear: ['eye', 0.055, 0.015], shoulder: ['ear', 0.04, 0.195], elbow: ['shoulder', 0.08, 0.24],
  wrist: ['elbow', 0.07, 0.225], hip: ['shoulder', -0.035, 0.5], knee: ['hip', -0.03, 0.33], ankle: ['knee', 0, 0.33],
  heel: ['ankle', -0.015, 0.045], bigToe: ['ankle', -0.03, 0.17], smallToe: ['bigToe', 0.062, -0.02],
}
/** An elbow on a figure not seen down to her feet: her arms hang closer. */
const HALF_ELBOW: [string, number, number] = ['shoulder', 0.05, 0.215]

/** The joints the package's skeleton has, where they are. */
export function skeletonOf(playback: Playback): Record<string, Point> {
  const joints = (playback as { anchors?: { skeleton?: { joints?: Record<string, { x?: unknown, y?: unknown }> } } }).anchors?.skeleton?.joints ?? {}
  const found: Record<string, Point> = {}
  for (const [name, joint] of Object.entries(joints)) {
    if (JOINTS.includes(name) && typeof joint?.x === 'number' && typeof joint.y === 'number') found[name] = [joint.x, joint.y]
  }
  return found
}

/** The joints of `side`'s arm from the shoulder down, as far as they are known without a gap. */
export function hangingBones(joints: Readonly<Record<string, Point>>, side: 'L' | 'R'): Point[] {
  const arm = ['shoulder', 'elbow', 'wrist'].map(name => joints[`${name}${side}`])
  const gap = arm.findIndex(joint => joint === undefined)
  return gap < 0 ? arm : arm.slice(0, gap)
}

/** Whether `joint` steps can be applied: the package has an `anchors` record (§4.7). */
export function hasAnchors(playback: Playback): boolean {
  const anchors = (playback as { anchors?: unknown }).anchors
  const skeleton = (anchors as { skeleton?: { joints?: unknown } } | undefined)?.skeleton
  return typeof anchors === 'object' && anchors !== null &&
    (skeleton === undefined || (typeof skeleton === 'object' && skeleton !== null && (skeleton.joints === undefined || typeof skeleton.joints === 'object')))
}

/** What the package says of where the body is besides the skeleton, for a joint first put. */
export interface Body {
  /** What `NEXT` is in shares of. */
  unit: number
  size: { width: number, height: number }
  /** Joints the face tells: the nose and the eyes. */
  face: Record<string, Point>
  /** Where the feet stand, on a full-body figure. */
  groundY?: number
}

/** How much wider `Body.unit` is than her eyes are apart, and than the face: a package's face may take in some of the hair, its eyes are where they are. */
const UNIT_PER_EYES = 10
const UNIT_PER_FACE = 4.7

/** How far off the picture, in shares of `Body.unit`, a joint may come and still be put, at its edge: the elbows of a half figure are close to it. */
const NEAR = 0.1

/**
 * The body as `playback`'s anchors (docs/format.md) tell it. A package may have no skeleton at all;
 * its eyes, mouth and face still say where the figure is and how large, which its canvas does not.
 */
export function bodyOf(playback: Playback, size: { width: number, height: number }): Body {
  const anchors = ((playback as { anchors?: unknown }).anchors ?? {}) as Record<string, Partial<Record<string, unknown>> | number | undefined>
  const number = (of: string, field: string) => {
    const value = (anchors[of] as Record<string, unknown> | undefined)?.[field]
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined
  }
  const point = (of: string, x: string, y: string): Point | undefined => {
    const [px, py] = [number(of, x), number(of, y)]
    return px === undefined || py === undefined ? undefined : [Math.round(px), Math.round(py)]
  }
  const [eyeL, eyeR, mouth] = [point('eyeL', 'icx', 'icy'), point('eyeR', 'icx', 'icy'), point('mouth', 'cx', 'cy')]
  const face: Record<string, Point> = {}
  if (eyeL) face.eyeL = eyeL
  if (eyeR) face.eyeR = eyeR
  if (eyeL && eyeR && mouth) {
    const [x, y] = [(eyeL[0] + eyeR[0]) / 2, (eyeL[1] + eyeR[1]) / 2]
    face.nose = [Math.round((x + mouth[0]) / 2), Math.round(y + (mouth[1] - y) * 0.6)]
  }
  const width = (number('face', 'x1') ?? 0) - (number('face', 'x0') ?? 0)
  const groundY = anchors.groundY
  const eyes = eyeL && eyeR ? Math.hypot(eyeR[0] - eyeL[0], eyeR[1] - eyeL[1]) : 0
  return { unit: eyes > 0 ? eyes * UNIT_PER_EYES : width > 0 ? width * UNIT_PER_FACE : size.width, size, face, ...(typeof groundY === 'number' ? { groundY } : {}) }
}

/** Where a missing joint is first put, on the picture. */
export function placeMissing(name: string, at: Record<string, Point>, body: Body): Point {
  return onPicture(guess(name, at, body), body.size)
}

function onPicture([x, y]: Point, { width, height }: Body['size']): Point {
  return [Math.min(width, Math.max(0, x)), Math.min(height, Math.max(0, y))]
}

/** What a figure that does not stand on her feet is seen of: the joints an import finds on one, too. */
const HALF = /^(nose|eye|ear|shoulder|elbow)[LR]?$/

/** The joints that `at` lacks, all put at once, to be dragged right: those a figure like her shows, and none off the picture. */
export function restOfSkeleton(at: Record<string, Point>, body: Body): Record<string, Point> {
  const { size, unit, groundY, face } = body
  // Nothing to put them by.
  if (!at.nose && !face.nose) return {}
  const all = { ...at }
  const put: Record<string, Point> = {}
  for (const name of JOINTS) {
    if (at[name] || (groundY === undefined && !HALF.test(name))) continue
    const [x, y] = guess(name, all, body)
    const seen = onPicture([x, y], size)
    if (Math.hypot(seen[0] - x, seen[1] - y) > NEAR * unit) continue
    all[name] = put[name] = seen
  }
  return put
}

/** Where a joint should be by those it hangs from, be it off the picture. */
function guess(name: string, at: Record<string, Point>, body: Body): Point {
  if (body.face[name]) return body.face[name]
  const { size, unit, groundY } = body
  const side = name.slice(-1)
  const joint = name.slice(0, -1)
  const [from, dx, dy] = (joint === 'elbow' && groundY === undefined ? HALF_ELBOW : NEXT[joint]) ?? ['', 0, 0]
  // The nose has no side; a joint whose own is missing too is put by the one that one hangs from.
  const parent = from === 'nose' ? 'nose' : `${from}${side}`
  const by = from ? at[parent] ?? (from !== 'nose' || body.face.nose ? guess(parent, at, body) : null) : null
  if (!by) return [Math.round(size.width / 2), Math.round(size.height / 2)]
  const out = side === 'L' ? -1 : 1
  // Legs differ most from figure to figure: a knee and an ankle go by what is left to the ground.
  const left = groundY !== undefined && groundY > by[1] ? groundY - by[1] : undefined
  const down = left !== undefined && joint === 'knee' ? left * 0.35 : left !== undefined && joint === 'ankle' ? left * 0.65 : dy * unit
  return [Math.round(by[0] + dx * unit * out), Math.round(by[1] + down)]
}

/**
 * How far a piece taken out of figure `from` moves to sit on `to` as it did there, in canvas pixels:
 * by the face for one worn on the head, by the neck for one on the body. Moved only: an `add` step
 * draws a picture at its own size, so one from a figure drawn larger stays larger. No move when either
 * does not say where they are.
 */
export function shiftBetween(from: Playback, to: Playback, onHead: boolean): Point {
  const at = (playback: Playback): Point | null => {
    const anchors = (playback as { anchors?: { face?: { cx?: unknown, cy?: unknown }, neckPivot?: { x?: unknown, y?: unknown } } }).anchors
    const [x, y] = onHead ? [anchors?.face?.cx, anchors?.face?.cy] : [anchors?.neckPivot?.x, anchors?.neckPivot?.y]
    return typeof x === 'number' && typeof y === 'number' ? [x, y] : null
  }
  const [a, b] = [at(from), at(to)]
  return a && b ? [Math.round(b[0] - a[0]), Math.round(b[1] - a[1])] : [0, 0]
}

/** Bones drawn between the body's joints and down its middle, so the skeleton reads as one. */
export const BONES: [string, string][] = [
  ['eyeL', 'eyeR'], ['eyeL', 'nose'], ['eyeR', 'nose'], ['earL', 'eyeL'], ['earR', 'eyeR'],
  ['shoulderL', 'shoulderR'], ['shoulderL', 'elbowL'], ['elbowL', 'wristL'], ['shoulderR', 'elbowR'], ['elbowR', 'wristR'],
  ['shoulderL', 'hipL'], ['shoulderR', 'hipR'], ['hipL', 'hipR'], ['hipL', 'kneeL'], ['kneeL', 'ankleL'], ['hipR', 'kneeR'], ['kneeR', 'ankleR'],
  ['bodyPivot', 'neckBottom'], ['neckBottom', 'neckPivot'],
  ['ankleL', 'heelL'], ['ankleL', 'bigToeL'], ['bigToeL', 'smallToeL'], ['ankleR', 'heelR'], ['ankleR', 'bigToeR'], ['bigToeR', 'smallToeR'],
]
