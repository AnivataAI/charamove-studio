// The curve a move comes by, seen and drawn: its two points are dragged, or moved with the arrow keys.

import type { PointerEvent as Press } from 'react'
import type { Curve } from './document'
import { useRef } from 'react'
import { words } from './copy'

/** How far down the plot `y` is: it goes from 1.5 to −0.5. */
const down = (y: number) => (1.5 - y) * 50
const bounded = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value))
const STEP = 0.05

/** `onEnd`: a point is let go of; the next change is another. */
export function EaseCurve({ curve, onChange, onEnd }: { curve: Curve, onChange: (curve: Curve) => void, onEnd: () => void }) {
  const [x1, y1, x2, y2] = curve
  const plot = useRef<HTMLDivElement>(null)
  /** Where in the point it is held. */
  const held = useRef({ x: 0, y: 0 })
  const put = (second: boolean, x: number, y: number) => {
    const at = [bounded(x, 0, 1), bounded(y, -0.5, 1.5)].map(value => Math.round(value * 1000) / 1000)
    onChange((second ? [x1, y1, ...at] : [...at, x2, y2]) as unknown as Curve)
  }
  const placeOf = (event: Press) => {
    const { left, top, width, height } = plot.current!.getBoundingClientRect()
    return { x: (event.clientX - left) / width, y: 1.5 - (event.clientY - top) / height * 2 }
  }
  const point = (second: boolean) => {
    const [x, y] = second ? [x2, y2] : [x1, y1]
    return (
      <i
        role="slider"
        tabIndex={0}
        aria-label={words.curvePoint(second ? 2 : 1)}
        aria-valuemin={-50}
        aria-valuemax={150}
        aria-valuenow={Math.round(y * 100)}
        aria-valuetext={`${words.course} ${Math.round(x * 100)}%, ${words.amount} ${Math.round(y * 100)}%`}
        style={{ left: `${x * 100}%`, top: `${down(y)}%` }}
        onPointerDown={event => {
          if (event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
          const at = placeOf(event)
          held.current = { x: at.x - x, y: at.y - y }
        }}
        onPointerMove={event => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
          const at = placeOf(event)
          put(second, at.x - held.current.x, at.y - held.current.y)
        }}
        onLostPointerCapture={onEnd}
        onKeyDown={event => {
          const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[event.key]
          if (!by || event.metaKey || event.ctrlKey || event.altKey) return
          event.preventDefault()
          // Not the timeline's.
          event.stopPropagation()
          put(second, x + by[0] * STEP, y + by[1] * STEP)
        }}
      />
    )
  }
  return (
    <div className="ease-curve" role="group" aria-label={words.curve}>
      <span>{words.amount}</span>
      <span>{words.course}</span>
      <div ref={plot}>
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none">
          <path className="ends" d={`M0 ${down(0)}H100M0 ${down(1)}H100`} />
          <path className="arms" d={`M0 ${down(0)}L${x1 * 100} ${down(y1)}M100 ${down(1)}L${x2 * 100} ${down(y2)}`} />
          <path d={`M0 ${down(0)}C${x1 * 100} ${down(y1)} ${x2 * 100} ${down(y2)} 100 ${down(1)}`} />
        </svg>
        {point(false)}
        {point(true)}
      </div>
    </div>
  )
}
