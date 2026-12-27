// The places that are set of the scene chosen, on the picture: dragged where they lie, or shown there when it is asked for.

import type { PointerEvent as Press } from 'react'
import type { Bench } from './bench'
import type { Film, Segment } from './document'
import type { Place, PlaceOn } from '../scenes/places'
import type { PlaceParam } from '../scenes/placed'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { copy, language } from '../copy'
import { keysOf, ownAt, setAt, withKey } from '../scenes/keyed'
import { paramName } from '../scenes/params'
import { groundAt, placeFor, placeNow } from '../scenes/placed'
import { knownParams } from '../scenes/scenes'
import { isOn } from './sceneSteps'
import { onPlacing, place, placing } from './placing'

/** Dragged less than this (CSS pixels) it is a click. */
const LEAST = 6
/** By an arrow key it goes so far, in shares of the frame's width; with Shift so many times as far. */
const [NUDGE, FURTHER] = [0.002, 10]
const CORNERS = [[0, 0], [1, 0], [0, 1], [1, 1]] as const

interface Spot { param: PlaceParam, value: Place, on: PlaceOn | null }
type On = Omit<PlaceOn, 'scale'>

export function ScenePlaces({ bench, film, segment, size, playing, onError }: { bench: Bench, film: Film, segment: Segment, size: { width: number, height: number }, playing: boolean, onError: (error: unknown) => void }) {
  const picked = useSyncExternalStore(onPlacing, placing)
  const aimed = picked?.segment === segment.id ? picked.key : null
  const over = useRef<HTMLDivElement>(null)
  const [spots, setSpots] = useState<readonly Spot[]>([])
  const said = useRef('')
  const read = (): readonly Spot[] => {
    const scene = film.scenes?.[segment.scene!]
    // At its very end what it shows last is seen.
    if (!scene || !(isOn(segment, bench.time) || bench.time === setAt(segment, bench.time, 1 / film.frame.fps))) return []
    const params = (knownParams(scene) ?? []).filter((param): param is PlaceParam => param.kind === 'point' || param.kind === 'area')
    if (params.length === 0) return []
    const ground = groundAt(film, segment, bench.time, bench.state.her?.run ?? null)
    return params.map(param => ({ param, ...placeNow(param, segment.values?.[param.key], ownAt(segment, bench.time), ground) }))
  }
  // Who stands there gets there after the time does.
  useEffect(() => {
    let frame = 0
    const go = () => {
      frame = requestAnimationFrame(go)
      if (bench.state.playing) return
      const now = read()
      const is = JSON.stringify(now)
      if (is === said.current) return
      said.current = is
      setSpots(now)
    }
    go()
    return () => cancelAnimationFrame(frame)
  }, [bench, film, segment])
  useEffect(() => {
    if (!aimed) return
    const leave = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      place(null)
    }
    window.addEventListener('keydown', leave, true)
    return () => window.removeEventListener('keydown', leave, true)
  }, [aimed])

  const frameAt = ({ clientX, clientY }: { clientX: number, clientY: number }) => {
    const { left, top, width, height } = over.current!.getBoundingClientRect()
    return { x: (clientX - left) / width * film.frame.width, y: (clientY - top) / height * film.frame.height }
  }
  /** Sets it where it is seen at `on`. `run`: all of what goes on so is one step. */
  const put = ({ param, value }: Spot, on: On, run: string) => {
    try {
      const { film, time } = bench
      const now = film?.segments.find(({ id }) => id === segment.id)
      if (!now) return
      const ground = groundAt(film!, now, time, bench.state.her?.run ?? null)
      // Where whom it went with is not there, it is of the picture from now on.
      const next = placeFor(on, ground, value.with) ?? placeFor(on, ground)
      if (!next) return
      const keys = keysOf(param, now.values?.[param.key] ?? null)
      bench.perform([{ do: 'change', id: now.id, set: { values: { [param.key]: keys ? withKey(keys, ownAt(now, time), next, 0.5 / film!.frame.fps) : next } } }], 'change', { key: run })
    } catch (error) {
      onError(error)
    }
  }
  /** Follows the pointer from `event` on: `to` says where it is by then. */
  const follow = (event: Press<HTMLElement>, spot: Spot, to: (gone: { x: number, y: number }, far: boolean) => On, onEnd?: () => void) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    const element = event.currentTarget
    const [from, client] = [frameAt(event), { x: event.clientX, y: event.clientY }]
    const run = `place ${performance.now()}`
    let far = false
    element.setPointerCapture(event.pointerId)
    const move = (event: PointerEvent) => {
      far ||= Math.hypot(event.clientX - client.x, event.clientY - client.y) >= LEAST
      if (!far) return
      const at = frameAt(event)
      put(spot, to({ x: at.x - from.x, y: at.y - from.y }, true), run)
    }
    const end = (event: PointerEvent) => {
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerup', end)
      element.removeEventListener('pointercancel', end)
      if (!far && onEnd && event.type === 'pointerup') put(spot, to({ x: 0, y: 0 }, false), run)
      bench.state.store?.settle()
      // The arrow keys go on with it, and leave the segment where it is.
      over.current?.querySelector<HTMLElement>(`[data-place="${spot.param.key}"]`)?.focus({ preventScroll: true })
      onEnd?.()
    }
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerup', end)
    element.addEventListener('pointercancel', end)
  }
  const moved = ({ x, y, width, height }: On, by: { x: number, y: number }): On => ({ x: x + by.x, y: y + by.y, ...(width === undefined ? {} : { width, height }) })
  const boxOf = (one: { x: number, y: number }, other: { x: number, y: number }): On => ({ x: Math.min(one.x, other.x), y: Math.min(one.y, other.y), width: Math.max(1, Math.abs(one.x - other.x)), height: Math.max(1, Math.abs(one.y - other.y)) })
  const percent = (x: number, y: number) => ({ left: `${100 * x / film.frame.width}%`, top: `${100 * y / film.frame.height}%` })

  if (playing) return null
  const one = spots.find(({ param }) => param.key === aimed)
  return (
    <div ref={over} className={one ? 'stage-overlay places aiming' : 'stage-overlay places'} style={size} onPointerDown={event => {
      if (!one) return
      const from = frameAt(event)
      const { width = 0, height = 0 } = one.on ?? {}
      follow(event, one, (gone, far) => (one.param.kind === 'point' ? { x: from.x + gone.x, y: from.y + gone.y }
        : far ? boxOf(from, { x: from.x + gone.x, y: from.y + gone.y }) : { x: from.x - width / 2, y: from.y - height / 2, width: width || film.frame.width * 0.2, height: height || film.frame.height * 0.2 }), () => place(null))
    }}>
      {spots.map(spot => {
        const { param, on } = spot
        if (!on) return null
        const { x, y, width, height } = on
        const isArea = width !== undefined && height !== undefined
        const middle = isArea ? { x: x + width / 2, y: y + height / 2 } : { x, y }
        const name = paramName(param, language)
        return (
          <div key={param.key} className={param.key === aimed ? 'place aimed' : 'place'}>
            {isArea && <i className="area" style={{ ...percent(x, y), width: `${100 * width / film.frame.width}%`, height: `${100 * height / film.frame.height}%` }} />}
            {isArea && CORNERS.map(([right, low]) => (
              <i key={`${right}${low}`} className="corner" style={{ ...percent(x + width * right, y + height * low), cursor: right === low ? 'nwse-resize' : 'nesw-resize' }} onPointerDown={event => {
                const still = { x: x + width * (1 - right), y: y + height * (1 - low) }
                follow(event, spot, gone => boxOf(still, { x: x + width * right + gone.x, y: y + height * low + gone.y }))
              }} />
            ))}
            <button
              type="button"
              className="spot"
              data-place={spot.param.key}
              aria-label={name}
              title={name}
              style={percent(middle.x, middle.y)}
              onPointerDown={event => follow(event, spot, gone => moved(on, gone))}
              onKeyDown={event => {
                const [across, down] = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[event.key] ?? [0, 0]
                if (across === 0 && down === 0) return
                event.preventDefault()
                event.stopPropagation()
                const by = film.frame.width * NUDGE * (event.shiftKey ? FURTHER : 1)
                put(spot, moved(on, { x: across * by, y: down * by }), `nudge ${segment.id} ${param.key}`)
              }}
            />
          </div>
        )
      })}
    </div>
  )
}
