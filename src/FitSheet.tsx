// A picture of another size put in a layer's place: dragged and scaled under the layer's own box, with the picture it
// has now seen through it.

import type { Part, Placed, Size } from './fitting'
import { useEffect, useRef, useState } from 'react'
import { Button, Track } from './controls'
import { copy } from './copy'
import { containing, covering, cutOf, drawFitted, movedBy, scaledTo, scalesOf } from './fitting'
import { Sheet } from './Sheet'

/** How far (CSS pixels) the box stays from the edge of where the picture is moved about. */
const AROUND = 28

export function FitSheet({ name, picture, part, size, needs, now, onPut, onClose }: {
  /** What the layer is called. */
  name: string
  /** Where the picture's drawn part is to be had. */
  picture: string
  /** Where in the picture that is. */
  part: Part
  size: Size
  /** How large the layer's picture is. */
  needs: Size
  /** Where the one it has now is to be had. */
  now: string
  onPut: (drawn: HTMLCanvasElement) => Promise<void>
  onClose: () => void
}) {
  const [placed, setPlaced] = useState(() => covering(size, needs))
  /** How large the layer's pixels are shown, and where its box is. */
  const [shown, setShown] = useState({ scale: 0, left: 0, top: 0 })
  const [ready, setReady] = useState(false)
  const [working, setWorking] = useState(false)
  const area = useRef<HTMLDivElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const held = useRef<{ x: number, y: number } | null>(null)
  const latest = useRef(shown)
  latest.current = shown

  useEffect(() => {
    const element = area.current!
    const resized = new ResizeObserver(() => {
      const { clientWidth: wide, clientHeight: high } = element
      const scale = Math.max(0, Math.min((wide - 2 * AROUND) / needs.width, (high - 2 * AROUND) / needs.height))
      setShown({ scale, left: (wide - needs.width * scale) / 2, top: (high - needs.height * scale) / 2 })
    })
    resized.observe(element)
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const { scale, left, top } = latest.current
      if (scale === 0) return
      const box = element.getBoundingClientRect()
      const at = { x: (event.clientX - box.left - left) / scale, y: (event.clientY - box.top - top) / scale }
      const by = Math.max(-60, Math.min(60, event.deltaY * (event.deltaMode === 1 ? 16 : 1)))
      // A pinch comes in smaller steps than a wheel's.
      setPlaced(placed => scaledTo(placed, placed.scale * Math.exp(-by * (event.ctrlKey ? 0.01 : 0.004)), at, size, needs))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => {
      resized.disconnect()
      element.removeEventListener('wheel', wheel)
    }
  }, [size, needs])

  const move = (dx: number, dy: number) => setPlaced(placed => movedBy(placed, dx, dy, size, needs))
  const usable = ready && !working && cutOf(placed, part, needs) !== null
  const put = async () => {
    if (!usable) return
    setWorking(true)
    try {
      await onPut(drawFitted(image.current!, part, placed, needs))
    } finally {
      setWorking(false)
    }
  }
  const [least, most] = scalesOf(size, needs)
  const { scale, left, top } = shown
  return (
    <Sheet title={copy.fitTitle(name)} held={working} onClose={onClose} onEnter={() => void put()}>
      <div
        ref={area}
        data-first
        className="fit"
        role="group"
        tabIndex={0}
        aria-label={copy.fitHow}
        onPointerDown={event => {
          if (event.button !== 0 || working) return
          event.currentTarget.setPointerCapture(event.pointerId)
          held.current = { x: event.clientX, y: event.clientY }
        }}
        onPointerMove={event => {
          const from = held.current
          if (!from || scale === 0) return
          held.current = { x: event.clientX, y: event.clientY }
          move((event.clientX - from.x) / scale, (event.clientY - from.y) / scale)
        }}
        onPointerUp={() => { held.current = null }}
        onPointerCancel={() => { held.current = null }}
        onKeyDown={event => {
          const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[event.key]
          if (!by || working || event.metaKey || event.ctrlKey || event.altKey) return
          event.preventDefault()
          const far = event.shiftKey ? 10 : 1
          move(by[0] * far, by[1] * far)
        }}
      >
        <img
          ref={image}
          src={picture}
          alt=""
          draggable={false}
          style={{ left: left + (placed.x + part.left * placed.scale) * scale, top: top + (placed.y + part.top * placed.scale) * scale, width: part.width * placed.scale * scale, height: part.height * placed.scale * scale }}
          onLoad={() => setReady(true)}
        />
        <div style={{ left, top, width: needs.width * scale, height: needs.height * scale }}>{now && <img src={now} alt="" draggable={false} />}</div>
      </div>
      <div className="slider ends fit-scale">
        <span>{copy.fitScale}</span>
        <Track name={copy.fitScale} min={Math.log2(least)} max={Math.log2(most)} step={0.01} value={Math.log2(placed.scale)} disabled={working} onChange={value => setPlaced(placed => scaledTo(placed, 2 ** value, { x: needs.width / 2, y: needs.height / 2 }, size, needs))} />
        <span>{Math.round(placed.scale * 100)}%</span>
      </div>
      <div className="actions">
        <p className="hint">{copy.fitHow}<br />{copy.fitSizes(size.width, size.height, needs.width, needs.height)}</p>
        <Button disabled={working} onClick={() => setPlaced(covering(size, needs))}>{copy.fitFill}</Button>
        <Button disabled={working} onClick={() => setPlaced(containing(size, needs))}>{copy.fitWhole}</Button>
        <Button main busy={working} disabled={!usable} onClick={() => void put()}>{copy.fitPut}</Button>
      </div>
    </Sheet>
  )
}
