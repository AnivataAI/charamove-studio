// What of the backdrop chosen stands before the figures (covers.ts), on the picture: its outlines, their points dragged where
// they lie, and a new one drawn, point by point or along the thing.

import type { PointerEvent as Press } from 'react'
import type { Bench } from './bench'
import type { Outline } from './covers'
import type { Film, Segment } from './document'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { placeAt } from './changing'
import { LEAST_POINTS, pointAt, shareAt, simpler } from './covers'
import { words } from './copy'
import { onPicture, turned } from './lens'
import { onPlacing, place, placing } from './placing'
import { isThere, nowIn, seenBy } from './PicturePlace'
import { naturalOf } from './texts'

type Point = { x: number, y: number }
type Share = readonly [number, number]
type Size = { width: number, height: number }

/** What it is called where something is being placed on the picture (placing.ts). */
export const OUTLINING = 'covers'
/** So near (CSS pixels) the first point it is closed, and so near an edge it is on that. */
const [CLOSE, EDGE] = [10, 9]
/** How dark their shadow is on what is drawn first. */
const FIRST_CONTACT = 0.5
/** What was traced is this far (CSS pixels, as it is seen) from the line kept of it at most. */
const TRACED = 1.2
/** One of more points than this was traced: it is drawn anew, not dragged point by point. */
const HANDLES = 40

/** The outlines of `segment`. */
export const outlinesOf = ({ covers }: Pick<Segment, 'covers'>): readonly Outline[] => (typeof covers === 'object' ? covers : [])

/** Whether what is typed goes into `target`: a list that was picked from, or a slider, keeps the focus and types nothing. */
const isTypedIn = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || target.matches('textarea, input:not([type=range], [type=checkbox], [type=color])'))

export function CoverOutlines({ bench, film, segment, size, onError }: { bench: Bench, film: Film, segment: Segment, size: Size, onError: (error: unknown) => void }) {
  const picked = useSyncExternalStore(onPlacing, placing)
  const drawing = picked?.segment === segment.id && picked.key === OUTLINING
  const over = useRef<HTMLDivElement>(null)
  /** What is drawn so far, and where the pointer is. */
  const [points, setPoints] = useState<readonly Share[]>([])
  const [at, setAt] = useState<Share | null>(null)
  const [now, setNow] = useState(bench.time)
  useEffect(() => {
    let frame = 0
    const go = () => {
      frame = requestAnimationFrame(go)
      setNow(bench.time)
    }
    go()
    return () => cancelAnimationFrame(frame)
  }, [bench])
  const time = nowIn(film, now)
  const outlines = outlinesOf(segment)
  const natural = naturalOf(film, segment) ?? film.frame
  const view = seenBy(bench, film, segment, time)
  const lies = placeAt(segment, time)
  const by = size.width / view.width
  /** Where a share of the backdrop is seen, in CSS pixels. */
  const seen = (share: Share): Point => {
    const { x, y } = pointAt(natural, lies, film.frame, share)
    const to = turned({ x: (x - view.x - view.width / 2) * by, y: (y - view.y - view.height / 2) * by }, view.roll ?? 0)
    return { x: size.width / 2 + to.x, y: size.height / 2 + to.y }
  }
  const shareOn = ({ clientX, clientY }: { clientX: number, clientY: number }): Share => {
    const { left, top, width, height } = over.current!.getBoundingClientRect()
    const caught = (value: number, long: number) => (value < EDGE ? 0 : value > long - EDGE ? long : value)
    const on = { x: caught(clientX - left, width) / width, y: caught(clientY - top, height) / height }
    const [x, y] = shareAt(natural, lies, film.frame, onPicture(view, on))
    return [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))]
  }
  const far = (one: Point, other: Point) => Math.hypot(one.x - other.x, one.y - other.y)
  const put = (next: readonly Outline[], key: string, more: Partial<Segment> = {}) => {
    try {
      bench.perform([{ do: 'change', id: segment.id, set: { covers: next, ...more } }], 'change', { key })
    } catch (error) {
      onError(error)
    }
  }
  const finish = (all: readonly Share[]) => {
    setPoints([])
    setAt(null)
    if (all.length < LEAST_POINTS) return
    // Without their shadow on it they look pasted there.
    put([...outlines, all], `covers ${performance.now()}`, segment.covers === undefined ? { contact: FIRST_CONTACT } : {})
    bench.state.store?.settle()
    place(null)
  }
  /** Lets go of what is being traced, as if it had not been. */
  const drop = useRef<(() => void) | null>(null)
  const latest = useRef({ points, finish })
  latest.current = { points, finish }
  useEffect(() => {
    if (!drawing) {
      drop.current?.()
      setPoints([])
      setAt(null)
      return
    }
    const press = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229 || isTypedIn(event.target)) return
      const { points, finish } = latest.current
      if (event.key === 'Escape') place(null)
      // While something is traced these wait; with nothing left to do they are not the timeline's, which would remove it all.
      else if (event.key === 'Enter' || event.key === 'Backspace' || event.key === 'Delete') {
        if (!drop.current && event.key === 'Enter' && points.length >= LEAST_POINTS) finish(points)
        else if (!drop.current && event.key !== 'Enter') setPoints(points.slice(0, -1))
      } else return
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener('keydown', press, true)
    return () => window.removeEventListener('keydown', press, true)
  }, [drawing])
  if (size.width === 0 || !isThere(segment, time)) return null

  /** What is kept of what was traced: as near to it as can be seen. */
  const kept = (way: readonly Share[]): Share[] => {
    const on = way.map(share => { const { x, y } = seen(share); return [x, y] as const })
    const left = new Set<readonly [number, number]>(simpler(on, TRACED))
    return way.filter((_, index) => left.has(on[index]))
  }
  /** A press is a point; dragged on, all of its way is. */
  const draw = (event: Press<HTMLDivElement>) => {
    if (!drawing || event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    if (bench.state.playing) bench.pause()
    const element = event.currentTarget
    const from = shareOn(event)
    if (points.length >= LEAST_POINTS && far(seen(points[0]), seen(from)) < CLOSE) return finish(points)
    const way: Share[] = [from]
    const all = () => [...points, ...kept(way)]
    element.setPointerCapture(event.pointerId)
    const move = (event: PointerEvent) => {
      const to = shareOn(event)
      if (far(seen(way.at(-1)!), seen(to)) < 2) return
      way.push(to)
      setPoints(all())
    }
    const leave = () => {
      drop.current = null
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerup', end)
      element.removeEventListener('pointercancel', end)
    }
    const end = (event: PointerEvent) => {
      leave()
      const made = all()
      // Traced round to where it began, it is closed.
      if (event.type === 'pointerup' && way.length > 8 && far(seen(made[0]), seen(way.at(-1)!)) < CLOSE) finish(made)
      else setPoints(made)
    }
    drop.current = leave
    setPoints(all())
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerup', end)
    element.addEventListener('pointercancel', end)
  }
  const drag = (event: Press<HTMLElement>, which: number, index: number) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    if (bench.state.playing) bench.pause()
    const element = event.currentTarget
    const key = `covers ${performance.now()}`
    element.setPointerCapture(event.pointerId)
    const move = (event: PointerEvent) => {
      const to = shareOn(event)
      put(outlines.map((outline, each) => (each === which ? outline.map((point, at) => (at === index ? to : point)) : outline)), key)
    }
    const end = () => {
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerup', end)
      element.removeEventListener('pointercancel', end)
      bench.state.store?.settle()
    }
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerup', end)
    element.addEventListener('pointercancel', end)
  }
  const path = (all: readonly Share[]) => all.map(share => { const { x, y } = seen(share); return `${x},${y}` }).join(' ')
  return (
    <div ref={over} className={drawing ? 'stage-overlay outlines drawing' : 'stage-overlay outlines'} style={size} title={drawing ? words.coversHow : undefined} onPointerDown={draw} onPointerMove={event => { if (drawing && points.length > 0) setAt(shareOn(event)) }}>
      <svg width={size.width} height={size.height} aria-hidden>
        {outlines.map((outline, index) => <polygon key={index} points={path(outline)} />)}
        {points.length > 0 && <polyline points={path(at ? [...points, at] : points)} />}
      </svg>
      {!drawing && outlines.flatMap((outline, which) => (outline.length > HANDLES ? [] : outline.map((point, index) => {
        const { x, y } = seen(point)
        return <i key={`${which} ${index}`} className="corner" style={{ left: x, top: y }} onPointerDown={event => drag(event, which, index)} />
      })))}
      {drawing && points.length > 0 && <i className="corner first" style={{ left: seen(points[0]).x, top: seen(points[0]).y }} />}
    </div>
  )
}
