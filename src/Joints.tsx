// The skeleton found on the portrait, to put right (docs/edit-record.md §4.7): its joints drawn over
// the figure, dragged where they belong. The joints decide where arms bend and the body turns;
// a joint the import put wrong (an elbow on the sleeve's edge) makes them move wrongly.

import type { Point } from './skeleton'
import { useRef, useState } from 'react'
import { Button, Field, Link } from './controls'
import { copy } from './copy'
import { Icon } from './Icon'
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
export function JointsOverlay({ size, at, moved, marked, onMark, onMove }: {
  /** The package canvas's size. */
  size: { width: number, height: number }
  /** Every joint shown, where it is now. */
  at: Record<string, Point>
  /** The joints put elsewhere in the draft. */
  moved: ReadonlySet<string>
  /** The one pointed at, here or in the list beside. */
  marked: string | null
  onMark: (name: string | null) => void
  onMove: (name: string, point: Point) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const held = useRef<{ name: string, client: { x: number, y: number }, moving: boolean, point: Point | null } | null>(null)
  /** Where the joint being dragged is, until it is let go: only then is the draft changed. */
  const [dragging, setDragging] = useState<{ name: string, point: Point } | null>(null)
  const radius = Math.max(size.width, size.height) / 128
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
      {['bone-edge', 'bone'].map(line => BONES.filter(([a, b]) => shown[a] && shown[b]).map(([a, b]) => (
        <line key={`${line} ${a}-${b}`} x1={shown[a][0]} y1={shown[a][1]} x2={shown[b][0]} y2={shown[b][1]} className={line} strokeWidth={radius * (line === 'bone' ? 0.36 : 0.8)} />
      )))}
      {marked && shown[marked] && <circle cx={shown[marked][0]} cy={shown[marked][1]} r={radius * 2.4} className="halo" />}
      {Object.entries(shown).map(([name, [x, y]]) => (
        <circle
          key={name}
          cx={x}
          cy={y}
          r={name === marked ? radius * 1.35 : radius}
          className={moved.has(name) || dragging?.name === name ? 'joint moved' : 'joint'}
          strokeWidth={radius * 0.36}
          onPointerEnter={() => { if (!held.current) onMark(name) }}
          onPointerLeave={() => { if (!held.current) onMark(null) }}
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

/** Every joint, beside the figure: which were moved, and those not found. */
export function JointsPanel({ found, moved, marked, onMark, onPlace, onRestore, onDone }: {
  /** The joints the package's skeleton has. */
  found: Record<string, Point>
  moved: Record<string, Point>
  marked: string | null
  onMark: (name: string | null) => void
  onPlace: (name: string) => void
  onRestore: (name: string) => void
  onDone: () => void
}) {
  // Those moved first: they are what one comes back to.
  const there = JOINTS.filter(name => found[name] || moved[name]).sort((a, b) => Number(b in moved) - Number(a in moved))
  const missing = JOINTS.filter(name => !found[name] && !moved[name])
  return (
    <>
      <header><div><h2>{copy.joint}</h2></div><p className="hint">{copy.jointHow}</p></header>
      <div className="panel-body">
        {there.length > 0 && (
          <ul className="joint-list">
            {there.map(name => (
              <li key={name} className={name === marked ? 'row chosen joint-row' : 'row joint-row'} onPointerEnter={() => onMark(name)} onPointerLeave={() => onMark(null)}>
                <span className="name">{copy.jointName(name)}</span>
                {moved[name]
                  ? <Link onClick={() => onRestore(name)}>{found[name] ? copy.jointRestore : copy.jointDrop}</Link>
                  : <span className="hint">{copy.jointFound}</span>}
              </li>
            ))}
          </ul>
        )}
        {missing.length > 0 && (
          <Field name={copy.jointMissing} aside={copy.jointMissingHow}>
            <div className="strips">
              {missing.map(name => (
                <button key={name} type="button" className="row" onClick={() => onPlace(name)}>
                  <span className="name">{copy.jointName(name)}</span>
                  <span className="add" aria-hidden><Icon name="add" /></span>
                </button>
              ))}
            </div>
          </Field>
        )}
      </div>
      <footer><Button main wide enter onClick={onDone}>{copy.done}</Button></footer>
    </>
  )
}
