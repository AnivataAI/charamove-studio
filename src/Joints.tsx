// The skeleton found on the portrait, to put right (docs/edit-record.md §4.7): its joints drawn over
// the figure, dragged where they belong. The joints decide where arms bend and the body turns;
// a joint the import put wrong (an elbow on the sleeve's edge) makes them move wrongly.

import { useRef, useState } from 'react'
import { copy } from './copy'
import type { Point } from './skeleton'
import { JOINTS } from './edits'

/** Bones drawn between joints, so the skeleton reads as one. */
const BONES: [string, string][] = [
  ['eyeL', 'eyeR'], ['eyeL', 'nose'], ['eyeR', 'nose'], ['earL', 'eyeL'], ['earR', 'eyeR'],
  ['shoulderL', 'shoulderR'], ['shoulderL', 'elbowL'], ['elbowL', 'wristL'], ['shoulderR', 'elbowR'], ['elbowR', 'wristR'],
  ['shoulderL', 'hipL'], ['shoulderR', 'hipR'], ['hipL', 'hipR'], ['hipL', 'kneeL'], ['kneeL', 'ankleL'], ['hipR', 'kneeR'], ['kneeR', 'ankleR'],
  ['ankleL', 'heelL'], ['ankleL', 'bigToeL'], ['bigToeL', 'smallToeL'], ['ankleR', 'heelR'], ['ankleR', 'bigToeR'], ['bigToeR', 'smallToeR'],
]

/** How far (CSS pixels) a joint must be dragged before it moves. */
const DRAG_START = 3

/** The joints over the figure; a dragged one is put where it is let go. */
export function JointsOverlay({ size, at, moved, onMove }: {
  /** The package canvas's size. */
  size: { width: number, height: number }
  /** Every joint shown, where it is now. */
  at: Record<string, Point>
  /** The joints put elsewhere in the draft. */
  moved: ReadonlySet<string>
  onMove: (name: string, point: Point) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const held = useRef<{ name: string, client: { x: number, y: number }, moving: boolean, point: Point | null } | null>(null)
  /** Where the joint being dragged is, until it is let go: only then is the draft changed. */
  const [dragging, setDragging] = useState<{ name: string, point: Point } | null>(null)
  const radius = size.width / 120
  const shown = dragging ? { ...at, [dragging.name]: dragging.point } : at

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
        const hold = held.current
        if (!hold) return
        if (!hold.moving && Math.hypot(event.clientX - hold.client.x, event.clientY - hold.client.y) < DRAG_START) return
        hold.moving = true
        const point = pointAt(event.clientX, event.clientY)
        if (!point) return
        hold.point = point
        setDragging({ name: hold.name, point })
      }}
      onPointerUp={() => {
        const hold = held.current
        held.current = null
        // From the ref: the last move may not be drawn yet when the pointer is let go.
        if (hold?.moving && hold.point) onMove(hold.name, hold.point)
        setDragging(null)
      }}
      onPointerCancel={() => {
        held.current = null
        setDragging(null)
      }}
    >
      {BONES.filter(([a, b]) => shown[a] && shown[b]).map(([a, b]) => (
        <line key={`${a}-${b}`} x1={shown[a][0]} y1={shown[a][1]} x2={shown[b][0]} y2={shown[b][1]} className="bone" strokeWidth={radius / 3} />
      ))}
      {Object.entries(shown).map(([name, [x, y]]) => (
        <circle
          key={name}
          cx={x}
          cy={y}
          r={radius}
          className={moved.has(name) || dragging?.name === name ? 'joint moved' : 'joint'}
          strokeWidth={radius / 3}
          onPointerDown={event => {
            if (event.button !== 0) return
            event.stopPropagation()
            svg.current?.setPointerCapture(event.pointerId)
            held.current = { name, client: { x: event.clientX, y: event.clientY }, moving: false, point: null }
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
