// A point on the figure to drag where it should be: where a moving piece hangs from (docs/edit-record.md
// §4.4, `anchor`).
// Only the point takes the pointer: a press anywhere else still picks a piece on the figure.

import type { RefObject } from 'react'
import type { Seeing } from './follow'
import type { Point } from './skeleton'
import { useContext, useRef, useState } from 'react'
import { pointNow } from './follow'
import { useFollowed } from './Marker'
import { Zoom } from './zoom'
import { copy } from './copy'

/** How far (CSS pixels) the point must be dragged before it moves. */
const DRAG_START = 3

export function AnchorMark({ size, stage, layers, at, onMove }: {
  /** The package canvas's size. */
  size: { width: number, height: number }
  stage: RefObject<Seeing | null>
  /** The layers of the piece that hangs from it. */
  layers: readonly string[]
  /** Where the point is as she rests, canvas pixels. */
  at: Point
  onMove: (point: Point) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const mark = useRef<SVGGElement>(null)
  const held = useRef<{ client: { x: number, y: number }, moving: boolean, point: Point | null } | null>(null)
  /** Where it is being dragged, until it is let go: only then is the draft changed. */
  const [dragging, setDragging] = useState<Point | null>(null)
  /** How far from there it is drawn now: she sways. While it is dragged it is kept under the pointer. */
  const off = useRef<Point>([0, 0])
  useFollowed(stage, layers, drawn => {
    if (held.current) return
    const now = pointNow(drawn, at)
    off.current = [now[0] - at[0], now[1] - at[1]]
    mark.current?.setAttribute('transform', `translate(${off.current.join(' ')})`)
  })
  const radius = Math.max(size.width, size.height) / 110 / useContext(Zoom)
  const [x, y] = dragging ?? at

  const pointAt = (clientX: number, clientY: number): Point | null => {
    const rect = svg.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return null
    const px = (clientX - rect.left) * size.width / rect.width - off.current[0]
    const py = (clientY - rect.top) * size.height / rect.height - off.current[1]
    return [Math.round(Math.min(size.width, Math.max(0, px))), Math.round(Math.min(size.height, Math.max(0, py)))]
  }

  return (
    <svg ref={svg} className="anchor" viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none">
      <g ref={mark}>
        <line x1={x - radius * 2} y1={y} x2={x + radius * 2} y2={y} className="anchor-cross" strokeWidth={radius * 0.3} />
        <line x1={x} y1={y - radius * 2} x2={x} y2={y + radius * 2} className="anchor-cross" strokeWidth={radius * 0.3} />
        <g
          className={dragging ? 'anchor-point held' : 'anchor-point'}
          strokeWidth={radius * 0.36}
          onPointerDown={event => {
            if (event.button !== 0) return
            event.stopPropagation()
            event.currentTarget.setPointerCapture(event.pointerId)
            held.current = { client: { x: event.clientX, y: event.clientY }, moving: false, point: null }
          }}
          onPointerMove={event => {
            const hold = held.current
            if (!hold) return
            if (!hold.moving && Math.hypot(event.clientX - hold.client.x, event.clientY - hold.client.y) < DRAG_START) return
            hold.moving = true
            const point = pointAt(event.clientX, event.clientY)
            if (!point) return
            hold.point = point
            setDragging(point)
          }}
          onPointerUp={() => {
            const hold = held.current
            held.current = null
            // From the ref: the last move may not be drawn yet when the pointer is let go.
            if (hold?.moving && hold.point) onMove(hold.point)
            setDragging(null)
          }}
          onPointerCancel={() => {
            held.current = null
            setDragging(null)
          }}
        >
          <title>{copy.anchorTip}</title>
          {/* Wider than it is drawn, to be easy to take hold of. */}
          <circle cx={x} cy={y} r={radius * 2.4} className="anchor-reach" />
          <circle cx={x} cy={y} r={radius} />
        </g>
      </g>
    </svg>
  )
}
