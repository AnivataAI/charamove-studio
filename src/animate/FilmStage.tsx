// The film as it is at the time looked at, drawn as the export draws it, at the size there is.

import type { PointerEvent as Press } from 'react'
import type { Bench, BenchState } from './bench'
import type { Pinch } from '../useView'
import type { Box } from './camera'
import type { Film, Segment } from './document'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { captionAt, laidOn, movedTo } from './captions'
import { seenAt } from './adding'
import { aimedBy, aimOf, highAt, nearestFor, placeOf, pullOf, shotAt, viewAt, zoomedOn } from './camera'
import { compose } from './compose'
import { words } from './copy'
import { letteringFor } from './lettering'
import { loops } from './loop'
import { ofFilm } from '../remarks'
import { RemarksOverlay } from '../RemarkStage'

/** How long (ms) of a frame may go into moving her, and after how long she is said to be worked out. */
const BUDGET = 11
const STILL_BUDGET = 22
const SAY_AFTER = 350
/** Times are kept to a millisecond: so near (frames) the next frame it is that one. */
const FRAME_NEAR = 0.07

/** A shot is so much nearer for each pixel scrolled, and for each pinched; a scroll is over after so long (ms). */
const SCROLLED = 0.003
const PINCHED = 0.01
const SCROLL_OVER = 400

/** How far (s) from the moment a place was marked at it is still seen. */
const MARK_SEEN = 0.2

export function FilmStage({ bench, state, film, shown, taking, chosen, onChoose, onError, marking, marked, onMarked }: { bench: Bench, state: BenchState, film: Film, shown: boolean, taking: boolean, chosen: Segment | null, onChoose: (id: string) => void, /** Places are marked, and the one chosen. */ marking: boolean, marked: number | null, onMarked: (id: number | null) => void, onError: (error: unknown) => void }) {
  const area = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [late, setLate] = useState(false)
  const { width, height } = film.frame
  useLayoutEffect(() => {
    const fit = () => {
      const { clientWidth, clientHeight } = area.current!
      const scale = Math.min(clientWidth / width, clientHeight / height)
      setSize({ width: Math.floor(width * scale), height: Math.floor(height * scale) })
    }
    const observer = new ResizeObserver(fit)
    observer.observe(area.current!)
    return () => observer.disconnect()
  }, [width, height])

  const latest = useRef({ film, state, chosen, onChoose, onError })
  latest.current = { film, state, chosen, onChoose, onError }
  /** Something other than the time is new, and is to be drawn. */
  const stale = useRef(true)
  stale.current = true
  useEffect(() => {
    const element = canvas.current!
    if (!shown || size.width === 0) return
    const ratio = Math.min(window.devicePixelRatio, film.frame.width / size.width)
    // What it showed stays, at the new size, until she is there again.
    const before = element.width > 1 ? new OffscreenCanvas(element.width, element.height) : null
    before?.getContext('2d')!.drawImage(element, 0, 0)
    element.width = Math.round(size.width * ratio)
    element.height = Math.round(size.height * ratio)
    const context = element.getContext('2d', { alpha: film.action !== undefined })!
    if (before && Math.abs(before.width / before.height - element.width / element.height) < 0.01) context.drawImage(before, 0, 0, element.width, element.height)
    else compose(context, latest.current.film, bench.time, null, bench.backdrops)
    const run = state.her?.run ?? null
    stale.current = true
    let [frame, drawnAt, since, nearAt] = [0, -1, 0, -1]
    const go = (now: number) => {
      frame = requestAnimationFrame(go)
      const { film, state } = latest.current
      const at = bench.tick()
      // An action is seen by its own frames a second, as a game shows it.
      const time = film.action ? Math.floor(at * film.frame.fps + FRAME_NEAR) / film.frame.fps : at
      if (time === drawnAt && !stale.current) return
      const behind = bench.backdrops.ask(film, time)
      let there = true
      if (run) {
        run.setFilm(film)
        run.fit(highAt(film, time, run, element.height))
        try {
          // While it plays she is only ever a little behind; stood still, what was drawn before is shown at once.
          // Gone round once, a loop is there whole.
          const kept = (state.playing && !loops(film)) || nearAt === time ? null : run.show(time)
          if (kept === 'near' && !state.playing) {
            // As good as there: the last of it is worked out while it is looked at.
            nearAt = time
            compose(context, film, time, run, bench.backdrops)
            setLate(false)
            return
          }
          there = kept === 'there' || run.go(time, state.playing ? BUDGET : STILL_BUDGET)
        } catch (error) {
          onError(error)
        }
      }
      // On the way she is anywhere: what stood there stays until she arrives, but while it plays she goes on.
      // What is behind her may come later: she is drawn meanwhile before what was there.
      if ((there && bench.backdrops.any(film, time)) || state.playing) compose(context, film, time, run, bench.backdrops)
      there &&= behind
      if (there || state.playing) {
        since = 0
        setLate(false)
      } else {
        since ||= now
        if (nearAt !== time && now - since > SAY_AFTER) setLate(true)
      }
      if (there) {
        drawnAt = time
        nearAt = -1
        stale.current = false
      }
    }
    frame = requestAnimationFrame(go)
    return () => cancelAnimationFrame(frame)
  }, [bench, shown, size, state.her, film.frame, onError])
  useEffect(() => { letteringFor(film).then(() => { stale.current = true }, onError) }, [film.lettering !== undefined, onError])
  // A light that falls on her may come later.
  useEffect(() => { state.her?.run.shade(film).then(() => { stale.current = true }, () => {}) }, [state.her, film.segments])

  /**
   * She is put elsewhere by dragging her, and so are the captions; a click on one chooses it. In a shot of less than the
   * whole it is the shot that is aimed: it goes with her, and she would seem to stand still. A chosen shot is gone to first.
   */
  const hold = (event: Press<HTMLCanvasElement>) => {
    const { film, state, chosen } = latest.current
    if (event.button !== 0) return
    const element = event.currentTarget
    const rect = element.getBoundingClientRect()
    const at = { x: (event.clientX - rect.left) / rect.width * film.frame.width, y: (event.clientY - rect.top) / rect.height * film.frame.height }
    const caption = film.lettering ? null : captionAt(film, bench.time)
    const laid = caption && laidOn(element.getContext('2d')!, film, caption)
    const read = laid && at.x > laid.x - 8 && at.x < laid.x + laid.width + 8 && at.y > laid.y && at.y < laid.y + laid.height
    const run = state.her?.run
    const view = viewAt(film, bench.time, run ?? null)
    const shot = run && !read ? shotAt(film, bench.time) : null
    if (run && !read && chosen?.row === 'camera' && chosen.id !== shot?.id) return bench.seek(seenAt(chosen))
    const base = shot && aimOf(film, run!, shot)
    const aimed = base && base.width < film.frame.width * 0.98 ? { shot, run: run!, less: pullOf(film, run!, shot, view) } : null
    /** How much of the frame is seen: she is as much slower under the pointer. */
    const less = view.width / film.frame.width
    if (read) {
      onChoose(caption.id)
    } else if (aimed) {
      onChoose(aimed.shot.id)
    } else {
      if (!run) return
      const place = placeOf(film, run.size)
      const on = { x: view.x + at.x * less, y: view.y + at.y * less }
      if (on.x < place.x || on.x > place.x + place.width || on.y < place.y) return
    }
    const from = { x: event.clientX, y: event.clientY, stand: film.stand }
    const key = `stand ${performance.now()}`
    element.setPointerCapture(event.pointerId)
    const round = (value: number) => Math.round(value * 1000) / 1000
    const move = (event: PointerEvent) => {
      const by = { x: (event.clientX - from.x) / rect.width, y: (event.clientY - from.y) / rect.height }
      if (Math.hypot(event.clientX - from.x, event.clientY - from.y) < 3) return
      try {
        if (read) bench.perform([{ do: 'film', set: { captions: movedTo(film, film.captions!, laid, { x: by.x * film.frame.width, y: by.y * film.frame.height }) } }], 'caption', { key })
        else if (aimed) bench.perform([{ do: 'change', id: aimed.shot.id, set: aimedBy(film, aimed.run, aimed.shot, { x: -by.x * aimed.less.x, y: -by.y * aimed.less.y }) }], 'shot', { key })
        else bench.perform([{ do: 'film', set: { stand: { ...from.stand, x: round(Math.max(-0.5, Math.min(1.5, from.stand.x + by.x * less))), y: round(Math.max(0.2, Math.min(2.5, from.stand.y + by.y * less))) } } }], 'film', { key })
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

  /** Scrolled or pinched on the picture, the shot there is nearer or farther about the pointer; a chosen one is gone to first. */
  useEffect(() => {
    const element = canvas.current!
    /** What this scroll began from, and how near it is by now: all of it is one step, and scrolled back it is as it was. */
    let going: { key: string, shot: Segment, view: Box, on: { x: number, y: number }, client: { x: number, y: number }, zoom: number, nearest: number, rev: number } | null = null
    let over = 0
    /** It was undone, or changed by another, while it still rolls on: the rest of it is for nothing. */
    let undone = false
    const end = () => {
      clearTimeout(over)
      going = null
      undone = false
    }
    const nearer = ({ clientX, clientY }: { clientX: number, clientY: number }, times: number) => {
      const { chosen, onChoose, onError } = latest.current
      const { film, state } = bench
      const run = state.her?.run
      if (!film || !run || state.playing) return end()
      const shot = shotAt(film, bench.time)
      if (chosen?.row === 'camera' && chosen.id !== shot?.id) return bench.seek(seenAt(chosen))
      if (!shot) return end()
      if (going && going.rev !== state.store!.rev) undone = true
      if (undone) {
        going = null
        clearTimeout(over)
        over = window.setTimeout(end, SCROLL_OVER)
        return
      }
      if (going && going.shot.id !== shot.id) end()
      if (!going || Math.hypot(clientX - going.client.x, clientY - going.client.y) > 3) {
        const rect = element.getBoundingClientRect()
        const on = { x: (clientX - rect.left) / rect.width, y: (clientY - rect.top) / rect.height }
        if (!going) onChoose(shot.id)
        going = { key: going?.key ?? `scroll ${performance.now()}`, shot, view: viewAt(film, bench.time, run), on, client: { x: clientX, y: clientY }, zoom: film.frame.width / aimOf(film, run, shot).width, nearest: nearestFor(film, run, shot), rev: state.store!.rev }
      }
      clearTimeout(over)
      over = window.setTimeout(end, SCROLL_OVER)
      const zoom = Math.max(1, Math.min(going.nearest, going.zoom * times))
      if (zoom === going.zoom) return
      going.zoom = zoom
      try {
        bench.perform([{ do: 'change', id: shot.id, set: zoomedOn(film, run, going.shot, zoom, going.on, going.view) }], 'shot', { key: going.key })
        going.rev = state.store!.rev
      } catch (error) {
        onError(error)
      }
    }
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      // Not while it is dragged.
      if (event.buttons !== 0) return
      const by = event.deltaY * (event.deltaMode === 1 ? 16 : 1)
      if (by !== 0) nearer(event, Math.exp(-Math.max(-60, Math.min(60, by)) * (event.ctrlKey || event.metaKey ? PINCHED : SCROLLED)))
    }
    let last = 1
    const pinch = (event: Event) => {
      event.preventDefault()
      const { type, scale } = event as Pinch
      if (type === 'gesturechange') nearer(event as Pinch, scale / last)
      last = type === 'gesturechange' ? scale : 1
    }
    const pinches = ['gesturestart', 'gesturechange', 'gestureend']
    element.addEventListener('wheel', wheel, { passive: false })
    for (const type of pinches) element.addEventListener(type, pinch, { passive: false })
    return () => {
      element.removeEventListener('wheel', wheel)
      for (const type of pinches) element.removeEventListener(type, pinch)
      end()
    }
  }, [bench])

  return (
    <div className="film-area" ref={area}>
      <canvas ref={canvas} className={`film-canvas${state.her || film.captions ? ' hers' : ''}${film.action ? ' clear' : ''}`} width={1} height={1} style={size} onPointerDown={hold} />
      {marking && <div className="stage-overlay" style={size}><Marked bench={bench} film={film} playing={state.playing} chosen={marked} onChoose={onMarked} /></div>}
      {(state.loading || taking || late || state.readying || state.hearing) && <div className="float preparing" role="status"><span className="spin" />{state.loading || taking ? words.getting : state.hearing ? words.fitting : words.computing}</div>}
    </div>
  )
}

/** The places marked in the film at the moment looked at. */
function Marked({ bench, film, playing, chosen, onChoose }: { bench: Bench, film: Film, playing: boolean, chosen: number | null, onChoose: (id: number | null) => void }) {
  const { fps } = film.frame
  const [at, setAt] = useState(bench.time)
  useEffect(() => {
    let frame = 0
    const go = () => {
      frame = requestAnimationFrame(go)
      setAt(bench.time)
    }
    go()
    return () => cancelAnimationFrame(frame)
  }, [bench])
  return (
    <RemarksOverlay
      about={ofFilm(film.id)}
      // The film may have been made shorter since.
      seen={remark => !playing && Math.abs(Math.min(film.seconds, remark.at ?? 0) - at) < MARK_SEEN}
      chosen={chosen}
      onChoose={onChoose}
      onBegin={() => bench.pause()}
      // The frame that is shown: an action's is held until its next.
      onBox={() => ({ at: (film.action ? Math.floor(bench.time * fps + FRAME_NEAR) : Math.round(bench.time * fps)) / fps })}
    />
  )
}
