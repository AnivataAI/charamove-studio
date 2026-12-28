// The picture, or the video, chosen that lies somewhere, on the picture: dragged there, made larger by its corners and
// turned by the handle over it. What stands behind everyone is seen by the shot, and is dragged as that shows it.

import type { PointerEvent as Press } from 'react'
import type { Bench } from './bench'
import type { Changing, Placed } from './changing'
import type { Film, Segment } from './document'
import type { View } from './lens'
import { useEffect, useState } from 'react'
import { copy } from '../copy'
import { viewAt } from './camera'
import { fillsAt, isOver, largeAs, opacityAt, placeAt, setTo, within } from './changing'
import { shareOf } from './compose'
import { words } from './copy'
import { endOf } from './document'
import { nearIn } from './Keyed'
import { onPicture, onScreen } from './lens'
import { behindAt, frontAt } from './sides'

type Point = { x: number, y: number }
type Size = { width: number, height: number }

/** So near (CSS pixels) the middle, and (degrees) straight, it is caught there. */
const [CATCH, STRAIGHT] = [6, 3]
/** Dragged less than this (CSS pixels) it stays. */
const LEAST = 3
/** Less of one than this is nothing to click on. */
const SEEN = 0.05
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const

/** What of the frame is seen of what lies on `segment`'s row at `time`. */
function seenBy(bench: Bench, film: Film, { row }: Segment, time: number): View {
  const { width, height } = film.frame
  if (row === 'front') return { x: 0, y: 0, width, height }
  const { behind, ...view } = viewAt(film, time, bench.state.her?.run ?? null)
  return behind ? { ...behind, roll: view.roll } : view
}

const isThere = (segment: Segment, time: number) => time >= segment.start && time < endOf(segment)
/** The film's end shows what is there last. */
const nowIn = (film: Film, time: number) => Math.min(time, film.seconds - 0.001)

/** The topmost of those on `row` that lie somewhere at `at`, in shares of what is seen. */
export function pictureUnder(bench: Bench, film: Film, row: 'front' | 'backdrop', at: Point): Segment | undefined {
  const time = nowIn(film, bench.time)
  return (row === 'front' ? frontAt : behindAt)(film, time).findLast(segment => {
    const place = placeAt(segment, time)
    const { width, height } = film.media[segment.media!] ?? {}
    // One that fills it all is no thing in it: it is chosen on the timeline, and moved once it is.
    return place && width && height && shareOf(segment, time) * opacityAt(segment, time) > SEEN && !fillsAt(film, segment, time) && isOver(place, { width, height }, film.frame, onPicture(seenBy(bench, film, segment, time), at))
  })
}
/** Whether `segment`, chosen, is at `at`. */
export function isUnder(bench: Bench, film: Film, segment: Segment, at: Point): boolean {
  const time = nowIn(film, bench.time)
  const place = isThere(segment, time) ? placeAt(segment, time) : null
  const { width, height } = film.media[segment.media!] ?? {}
  return Boolean(place && width && height && isOver(place, { width, height }, film.frame, onPicture(seenBy(bench, film, segment, time), at)))
}

/** Follows the pointer from `event` on: `to` says what it comes to, by where in the frame it began and is; `on`: what the film is seen on. */
export function follow(event: Press<Element>, { bench, segment, on, onError }: { bench: Bench, segment: Segment, on: DOMRect, onError: (error: unknown) => void }, to: (from: Point, at: Point, was: Placed, each: number, free: boolean) => Partial<Record<Changing, number>>): void {
  if (event.button !== 0) return
  event.preventDefault()
  event.stopPropagation()
  if (bench.state.playing) bench.pause()
  const film = bench.film!
  const time = nowIn(film, bench.time)
  const view = seenBy(bench, film, segment, time)
  const place = placeAt(segment, time)
  if (!place) return
  const element = event.currentTarget as HTMLElement
  const pointOf = ({ clientX, clientY }: { clientX: number, clientY: number }) => onPicture(view, { x: (clientX - on.left) / on.width, y: (clientY - on.top) / on.height })
  const [from, client, key] = [pointOf(event), { x: event.clientX, y: event.clientY }, `place ${performance.now()}`]
  let far = false
  element.setPointerCapture(event.pointerId)
  const move = (event: PointerEvent) => {
    far ||= Math.hypot(event.clientX - client.x, event.clientY - client.y) >= LEAST
    const now = bench.film?.segments.find(({ id }) => id === segment.id)
    if (!far || !now?.place) return
    try {
      bench.perform([{ do: 'change', id: now.id, set: setTo(now, to(from, pointOf(event), place, view.width / on.width, event.shiftKey), time, nearIn(film)) }], 'change', { key })
    } catch (error) {
      onError(error)
    }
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

/** Dragged as it lies; caught by the frame's middle, but with Shift. */
export const moving = (frame: Size) => (from: Point, at: Point, was: Placed, each: number, free: boolean) => {
  const caught = (value: number, long: number) => (!free && Math.abs(value - 0.5) * long < CATCH * each ? 0.5 : value)
  return { x: caught(was.x + (at.x - from.x) / frame.width, frame.width), y: caught(was.y + (at.y - from.y) / frame.height, frame.height) }
}

export function PicturePlace({ bench, film, segment, size, onError }: { bench: Bench, film: Film, segment: Segment, size: Size, onError: (error: unknown) => void }) {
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
  const place = isThere(segment, time) ? placeAt(segment, time) : null
  const { width, height } = film.media[segment.media!] ?? {}
  if (!place || !width || !height || size.width === 0) return null
  const { frame } = film
  const large = largeAs(place, { width, height }, frame)
  const view = seenBy(bench, film, segment, time)
  const box = onScreen(view, { x: place.x * frame.width - large.width / 2, y: place.y * frame.height - large.height / 2, ...large }, size)
  const middle = { x: place.x * frame.width, y: place.y * frame.height }
  const on = (event: Press<Element>) => ({ bench, segment, on: event.currentTarget.closest('.stage-overlay')!.getBoundingClientRect(), onError })
  const larger = (event: Press<Element>) => follow(event, on(event), (from, at, was) => ({ size: was.size * Math.hypot(at.x - middle.x, at.y - middle.y) / Math.max(1, Math.hypot(from.x - middle.x, from.y - middle.y)) }))
  const turn = (event: Press<Element>) => follow(event, on(event), (_, at, was, __, free) => {
    const by = within({ ...was, angle: 0 }, frame, at)
    // Over its middle it is straight; on from how it lies, the short way round.
    const asked = Math.atan2(by.x, -by.y) * 180 / Math.PI
    const angle = (was.angle ?? 0) + ((asked - (was.angle ?? 0)) % 360 + 540) % 360 - 180
    const straight = Math.round(angle / 45) * 45
    return { angle: !free && Math.abs(angle - straight) < STRAIGHT ? straight : angle }
  })
  return (
    <div className="stage-overlay picture-place" style={size}>
      <div className="lies" style={{ left: box.x, top: box.y, width: box.width, height: box.height, rotate: `${(place.angle ?? 0) + (view.roll ?? 0)}deg` }}>
        {CORNERS.map(([x, y]) => <i key={`${x}${y}`} className="corner" title={words.large} style={{ left: `${50 + 50 * x}%`, top: `${50 + 50 * y}%` }} onPointerDown={larger} />)}
        <i className="turn" title={copy.setTo(words.placing, words.angle)} onPointerDown={turn} />
      </div>
    </div>
  )
}
