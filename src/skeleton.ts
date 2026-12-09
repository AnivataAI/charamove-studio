// The skeleton found on the portrait (docs/edit-record.md §4.7): what the package has, and where a
// joint it lacks is put first.

import type { Playback } from './edits.ts'
import { JOINTS } from './edits.ts'

export type Point = [number, number]

/**
 * A joint missing from the skeleton is put first by the one it hangs from: this far off, in shares
 * of the canvas's width, outward (away from the middle of the picture) and down.
 */
const NEXT: Record<string, [string, number, number]> = {
  eye: ['nose', 0.04, -0.03], ear: ['eye', 0.07, 0.01], shoulder: ['ear', 0.08, 0.17], elbow: ['shoulder', 0.03, 0.2],
  wrist: ['elbow', 0, 0.14], hip: ['shoulder', -0.05, 0.37], knee: ['hip', 0, 0.33], ankle: ['knee', 0, 0.33],
  heel: ['ankle', 0, 0.035], bigToe: ['ankle', 0.02, 0.05], smallToe: ['bigToe', 0.02, 0],
}

/** The joints the package's skeleton has, where they are. */
export function skeletonOf(playback: Playback): Record<string, Point> {
  const joints = (playback as { anchors?: { skeleton?: { joints?: Record<string, { x?: unknown, y?: unknown }> } } }).anchors?.skeleton?.joints ?? {}
  const found: Record<string, Point> = {}
  for (const [name, joint] of Object.entries(joints)) {
    if (JOINTS.includes(name) && typeof joint?.x === 'number' && typeof joint.y === 'number') found[name] = [joint.x, joint.y]
  }
  return found
}

/** Whether `joint` steps can be applied: the package has an `anchors` record (§4.7). */
export function hasAnchors(playback: Playback): boolean {
  const anchors = (playback as { anchors?: unknown }).anchors
  const skeleton = (anchors as { skeleton?: { joints?: unknown } } | undefined)?.skeleton
  return typeof anchors === 'object' && anchors !== null &&
    (skeleton === undefined || (typeof skeleton === 'object' && skeleton !== null && (skeleton.joints === undefined || typeof skeleton.joints === 'object')))
}

/** Where a missing joint is first put. */
export function placeMissing(name: string, at: Record<string, Point>, size: { width: number, height: number }): Point {
  const side = name.slice(-1)
  const [from, dx, dy] = NEXT[name.slice(0, -1)] ?? ['', 0, 0]
  // The nose has no side; a joint whose own is missing too is put by the one that one hangs from.
  const by = (from === 'nose' ? at.nose : at[`${from}${side}`]) ?? (from && from !== 'nose' ? placeMissing(`${from}${side}`, at, size) : null)
  if (!by) return [Math.round(size.width / 2), Math.round(size.height / 2)]
  const out = side === 'L' ? -1 : 1
  return [
    Math.round(Math.min(size.width, Math.max(0, by[0] + dx * size.width * out))),
    Math.round(Math.min(size.height, Math.max(0, by[1] + dy * size.width))),
  ]
}
