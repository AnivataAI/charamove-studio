// The skeleton found on the portrait, to put right (docs/edit-record.md §4.7): its joints drawn over
// the figure, dragged where they belong. The joints decide where arms bend and the body turns;
// a joint the import put wrong (an elbow on the sleeve's edge) makes them move wrongly.

import type { Playback } from './edits'
import { useRef } from 'react'
import { copy } from './copy'
import { JOINTS } from './edits'

type Point = [number, number]

/** Bones drawn between joints, so the skeleton reads as one. */
const BONES: [string, string][] = [
  ['eyeL', 'eyeR'], ['eyeL', 'nose'], ['eyeR', 'nose'], ['earL', 'eyeL'], ['earR', 'eyeR'],
  ['shoulderL', 'shoulderR'], ['shoulderL', 'elbowL'], ['elbowL', 'wristL'], ['shoulderR', 'elbowR'], ['elbowR', 'wristR'],
  ['shoulderL', 'hipL'], ['shoulderR', 'hipR'], ['hipL', 'hipR'], ['hipL', 'kneeL'], ['kneeL', 'ankleL'], ['hipR', 'kneeR'], ['kneeR', 'ankleR'],
  ['ankleL', 'heelL'], ['ankleL', 'bigToeL'], ['bigToeL', 'smallToeL'], ['ankleR', 'heelR'], ['ankleR', 'bigToeR'], ['bigToeR', 'smallToeR'],
]

/** A joint missing from the skeleton is put first by the one it hangs from, this far off (canvas pixels). */
const NEXT: Record<string, [string, number, number]> = {
  wrist: ['elbow', 0, 160], hip: ['shoulder', 0, 420], knee: ['hip', 0, 380], ankle: ['knee', 0, 380],
  heel: ['ankle', 0, 40], bigToe: ['ankle', 0, 60], smallToe: ['bigToe', 0, 20], elbow: ['shoulder', 0, 240],
  shoulder: ['ear', 0, 200], ear: ['eye', 0, 0], eye: ['nose', 0, -40],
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
  const by = at[`${from}${side}`] ?? at.nose
  if (!by) return [size.width / 2, size.height / 2]
  const out = side === 'L' ? -1 : 1
  return [Math.round(Math.min(size.width, Math.max(0, by[0] + dx * out))), Math.round(Math.min(size.height, Math.max(0, by[1] + dy)))]
}

/** The joints over the figure; a dragged one is put where it is let go. */
export function JointsOverlay({ size, at, moved, onMove }: {
  size: { width: number, height: number }
  /** Every joint shown, where it is now. */
  at: Record<string, Point>
  /** The joints put elsewhere in the draft. */
  moved: ReadonlySet<string>
  onMove: (name: string, point: Point) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const held = useRef<string | null>(null)
  const radius = size.width / 120

  const pointAt = (clientX: number, clientY: number): Point | null => {
    const rect = svg.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return null
    const x = (clientX - rect.left) * size.width / rect.width
    const y = (clientY - rect.top) * size.height / rect.height
    return [Math.round(Math.min(size.width, Math.max(0, x)) * 2) / 2, Math.round(Math.min(size.height, Math.max(0, y)) * 2) / 2]
  }

  return (
    <svg
      ref={svg}
      className="joints"
      viewBox={`0 0 ${size.width} ${size.height}`}
      preserveAspectRatio="none"
      onPointerMove={event => {
        if (!held.current) return
        const point = pointAt(event.clientX, event.clientY)
        if (point) onMove(held.current, point)
      }}
      onPointerUp={() => { held.current = null }}
      onPointerCancel={() => { held.current = null }}
    >
      {BONES.filter(([a, b]) => at[a] && at[b]).map(([a, b]) => (
        <line key={`${a}-${b}`} x1={at[a][0]} y1={at[a][1]} x2={at[b][0]} y2={at[b][1]} className="bone" strokeWidth={radius / 3} />
      ))}
      {Object.entries(at).map(([name, [x, y]]) => (
        <circle
          key={name}
          cx={x}
          cy={y}
          r={radius}
          className={moved.has(name) ? 'joint moved' : 'joint'}
          strokeWidth={radius / 3}
          onPointerDown={event => {
            if (event.button !== 0) return
            event.stopPropagation()
            svg.current?.setPointerCapture(event.pointerId)
            held.current = name
          }}
        >
          <title>{copy.jointName(name)}</title>
        </circle>
      ))}
    </svg>
  )
}

/** The joints moved and missing, beside the figure. */
export function JointsPanel({ found, moved, onPlace, onRestore, onClose }: {
  /** The joints the package's skeleton has. */
  found: Record<string, Point>
  moved: Record<string, Point>
  onPlace: (name: string) => void
  onRestore: (name: string) => void
  onClose: () => void
}) {
  const missing = JOINTS.filter(name => !found[name] && !moved[name])
  return (
    <section className="brush-panel">
      <h3>{copy.joints}</h3>
      <p className="hint">{copy.jointsHow}</p>
      {Object.keys(moved).length > 0 && (
        <ul className="assigned">
          {Object.keys(moved).map(name => (
            <li key={name} className="row">
              <span>{copy.jointName(name)}</span>
              <button type="button" className="link" onClick={() => onRestore(name)}>{found[name] ? copy.jointRestore : copy.dropAdded}</button>
            </li>
          ))}
        </ul>
      )}
      {missing.length > 0 && (
        <label>
          {copy.jointMissing}
          <select value="" onChange={event => { if (event.target.value) onPlace(event.target.value) }}>
            <option value="">{copy.jointPick}</option>
            {missing.map(name => <option key={name} value={name}>{copy.jointName(name)}</option>)}
          </select>
        </label>
      )}
      <div className="row">
        <button type="button" onClick={onClose}>{copy.jointsDone}</button>
      </div>
    </section>
  )
}
