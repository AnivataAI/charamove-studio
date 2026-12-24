// A part of her head as it is drawn at a full turn, over the figure held so: its box is dragged to move it, a corner
// to stretch it about its middle. Pressed without a drag, what is drawn there is chosen.

import type { PointerEvent } from 'react'
import type { Turned } from './turnBind'
import { useContext, useRef, useState } from 'react'
import { Zoom } from './zoom'
import { copy } from './copy'

const DRAG_START = 3
interface Box { x: number, y: number, w: number, h: number }

export function TurnOverlay({ size, box, name, by, onPick, onChange }: {
  /** The package canvas's size. */
  size: { width: number, height: number }
  /** Where the part is with `by`; null while there is none. */
  box: Box | null
  name: string
  by: Turned
  onPick: (clientX: number, clientY: number) => void
  onChange: (by: Partial<Turned>) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ corner: boolean, client: [number, number], from: [number, number], box: Box | null, to: Box | null } | null>(null)
  const [shown, setShown] = useState<Box | null>(null)
  const radius = Math.max(size.width, size.height) / 128 / useContext(Zoom)
  const at = shown ?? box

  const pointAt = (event: PointerEvent): [number, number] => {
    const rect = svg.current!.getBoundingClientRect()
    return [(event.clientX - rect.left) * size.width / rect.width, (event.clientY - rect.top) * size.height / rect.height]
  }
  const press = (corner: boolean) => (event: PointerEvent) => {
    if (event.button !== 0) return
    event.stopPropagation()
    svg.current!.setPointerCapture(event.pointerId)
    drag.current = { corner, client: [event.clientX, event.clientY], from: pointAt(event), box: null, to: null }
    if (event.target instanceof Element && event.target !== svg.current) drag.current.box = box
  }
  const move = (event: PointerEvent) => {
    const now = drag.current
    if (!now?.box || (!now.to && Math.hypot(event.clientX - now.client[0], event.clientY - now.client[1]) < DRAG_START)) return
    const [x, y] = pointAt(event)
    const { box } = now
    if (now.corner) {
      const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2]
      // Half to one and a half times as it was fitted, as the sliders have it.
      const times = (to: number, from: number, was: number) => Math.min(1.5 / was, Math.max(0.5 / was, Math.abs(to / (from || 1))))
      const [w, h] = [box.w * times(x - cx, now.from[0] - cx, by.wide), box.h * times(y - cy, now.from[1] - cy, by.high)]
      now.to = { x: cx - w / 2, y: cy - h / 2, w, h }
    } else {
      now.to = { ...box, x: box.x + x - now.from[0], y: box.y + y - now.from[1] }
    }
    setShown(now.to)
  }
  return (
    <svg
      ref={svg}
      className="joints turn-box"
      viewBox={`0 0 ${size.width} ${size.height}`}
      preserveAspectRatio="none"
      onPointerDown={press(false)}
      onPointerMove={move}
      onPointerUp={event => {
        // While she is made ready a quick drag may come with its end alone.
        move(event)
        const now = drag.current
        drag.current = null
        setShown(null)
        if (!now) return
        if (!now.box || !now.to) return onPick(event.clientX, event.clientY)
        const { box, to } = now
        onChange(now.corner
          ? { wide: Math.round(by.wide * to.w / box.w * 100) / 100, high: Math.round(by.high * to.h / box.h * 100) / 100 }
          : { x: Math.round(by.x + to.x - box.x), y: Math.round(by.y + to.y - box.y) })
      }}
      onPointerCancel={() => {
        drag.current = null
        setShown(null)
      }}
    >
      {at && (
        <>
          <rect x={at.x} y={at.y} width={at.w} height={at.h} className="part-edge" strokeWidth={radius * 0.8} />
          <rect x={at.x} y={at.y} width={at.w} height={at.h} className="part" strokeWidth={radius * 0.36} onPointerDown={press(false)}><title>{copy.turnMove(name)}</title></rect>
          {[[at.x, at.y], [at.x + at.w, at.y], [at.x, at.y + at.h], [at.x + at.w, at.y + at.h]].map(([x, y], index) => (
            <circle key={index} cx={x} cy={y} r={radius} className="joint" strokeWidth={radius * 0.36} onPointerDown={press(true)}><title>{copy.turnStretch}</title></circle>
          ))}
        </>
      )}
    </svg>
  )
}
