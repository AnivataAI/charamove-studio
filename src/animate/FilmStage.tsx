// The film as it is at the time looked at, drawn as the export draws it, at the size there is.

import type { PointerEvent as Press } from 'react'
import type { Bench, BenchState } from './bench'
import type { Pinch } from '../useView'
import type { Run } from './figureRun'
import type { Box } from './camera'
import type { Film, Segment } from './document'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { captionsAt, draggedTo, laidBelow, laidOn, liesAt, lookOf, movedTo } from './captions'
import { carried } from './entrances'
import { seenAt } from './adding'
import { aimSet, isMoved, setTo, shotThen } from './changing'
import { nearIn } from './Keyed'
import { turnedBack } from './turned'
import { aimedAt, aimedBy, aimOf, highAt, nearestFor, placeOf, pullOf, shotAt, shotViewAt, viewAt, zoomedOn } from './camera'
import { around, onPicture, turned } from './lens'
import { filmOf, plainOf, visitBy } from './cast'
import { onceAt } from './atOnce'
import { endOf, isArranged } from './document'
import { castFor, compose, onStage } from './compose'
import { words } from './copy'
import { letteringFor, spansAt } from './lettering'
import { wantsTones } from './tones'
import { loops } from './loop'
import { ofFilm } from '../remarks'
import { follow, isUnder, moving, PicturePlace, pictureUnder } from './PicturePlace'
import { CoverOutlines } from './CoverOutlines'
import { ScenePlaces } from './ScenePlaces'
import { RemarksOverlay } from '../RemarkStage'
import { Passing } from '../motion'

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

/** Whether there is anything of them at `on` of the frame. */
function touches({ canvas }: Run, place: Box, on: { x: number, y: number }): boolean {
  const [x, y] = [(on.x - place.x) / place.width * canvas.width, (on.y - place.y) / place.height * canvas.height]
  const dot = new OffscreenCanvas(1, 1).getContext('2d')!
  dot.drawImage(canvas, x - 2, y - 2, 4, 4, 0, 0, 1, 1)
  return dot.getImageData(0, 0, 1, 1).data[3] > 20
}

export function FilmStage({ bench, state, film, shown, taking, chosen, onChoose, onError, marking, marked, onMarked, locked }: { /** It is only looked at. */ locked: boolean, bench: Bench, state: BenchState, film: Film, shown: boolean, taking: boolean, chosen: Segment | null, onChoose: (id: string) => void, /** Places are marked, and the one chosen. */ marking: boolean, marked: number | null, onMarked: (id: number | null) => void, onError: (error: unknown) => void }) {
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

  const latest = useRef({ film, state, chosen, onChoose, onError, locked })
  latest.current = { film, state, chosen, onChoose, onError, locked }
  /** Something other than the time is new, and is to be drawn. */
  const stale = useRef(true)
  /** Another each time that is so, but for what is only said about it beside. */
  const look = useRef(0)
  const renew = () => { stale.current = true; look.current += 1 }
  const seen = useRef<{ film: Film, state: BenchState } | null>(null)
  if (seen.current?.film !== film || seen.current.state !== state) renew()
  stale.current = true
  seen.current = { film, state }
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
    else compose(context, latest.current.film, onceAt(latest.current.film, bench.time), null, bench.backdrops)
    const run = state.her?.run ?? null
    renew()
    let [frame, drawnAt, since] = [0, -1, 0]
    /** When each was shown last as they nearly were. */
    const nearAt = new Map<Run, number>()
    const go = (now: number) => {
      frame = requestAnimationFrame(go)
      const { film, state } = latest.current
      const at = bench.tick()
      // An action is seen by its own frames a second, as a game shows it.
      const time = film.action ? Math.floor(at * film.frame.fps + FRAME_NEAR) / film.frame.fps : onceAt(film, at)
      if (time === drawnAt && !stale.current) return
      const behind = bench.backdrops.ask(film, time, { run, high: element.height, playing: state.playing })
      let [there, near] = [true, false]
      // One alone goes step by step, and is there at once when it stops; several may be too much for that.
      const live = state.playing && film.others !== undefined
      const cast = run ? castFor(film, run, time, element.height, state.playing) : []
      for (const { run: one, film: own, share, high } of cast) {
        one.setFilm(own)
        // Several larger than they are cost more than is seen of it while it plays.
        one.fit(Math.min(high, live && cast.length > 1 ? one.size.height : Infinity))
        const budget = (state.playing ? BUDGET : STILL_BUDGET) / cast.length
        try {
          // Not seen yet, and soon to be: brought on the way meanwhile.
          if (share === 0) {
            one.go(time, budget, live)
            continue
          }
          // While it plays she is only ever a little behind; stood still, what was drawn before is shown at once.
          // Gone round once, a loop is there whole.
          const kept = (state.playing && !loops(film)) || nearAt.get(one) === time ? null : one.show(time)
          if (kept === 'near' && !state.playing) {
            // As good as there: the last of it is worked out while it is looked at.
            nearAt.set(one, time)
            near = true
          } else if (kept !== 'there' && !one.go(time, budget, live)) {
            there = false
          }
        } catch (error) {
          // Its graphics were taken for others: it is made anew, and drawn once it is there. The film goes on with the rest.
          if (one.gone) {
            bench.revive()
            there = false
          } else onError(error)
        }
      }
      // What works on the whole picture comes last: all of it is there then, or while it plays what there is of it.
      const worked = state.playing || (there && behind) ? bench.backdrops.work(film, time, { run, high: element.height, playing: state.playing, look: `${look.current}${near ? ' near' : ''}` }) : false
      if (there && near) {
        if (!worked && !bench.backdrops.any(film, time)) return
        compose(context, film, time, run, bench.backdrops)
        drawnAt = -1
        setLate(false)
        return
      }
      // On the way she is anywhere: what stood there stays until she arrives, but while it plays she goes on.
      // What is behind her may come later: she is drawn meanwhile before what was there.
      if ((there && bench.backdrops.any(film, time)) || state.playing) {
        compose(context, film, time, run, bench.backdrops)
        // Gone back from here, what was there before is drawn again.
        drawnAt = -1
      }
      there &&= behind && worked
      if (there || state.playing) {
        since = 0
        setLate(false)
      } else {
        since ||= now
        if (now - since > SAY_AFTER && !cast.some(({ run }) => nearAt.get(run) === time)) setLate(true)
      }
      if (there) {
        drawnAt = time
        nearAt.clear()
        stale.current = false
      }
    }
    frame = requestAnimationFrame(go)
    return () => cancelAnimationFrame(frame)
  }, [bench, shown, size, state.her, state.others, film.frame, onError])
  useEffect(() => { letteringFor(film).then(() => { renew() }, onError) }, [film.lettering !== undefined, onError])
  // Its colours go by what is behind it. Not looked at while that is dragged.
  useEffect(() => {
    if (!wantsTones(film)) return
    const over = new AbortController()
    // What is seen now first.
    const toned = (spans?: ReturnType<typeof spansAt>) => bench.toned(film, { signal: over.signal, spans, onLearnt: renew })
    const later = setTimeout(() => { toned(spansAt(film, [bench.time])).then(() => toned()).catch(onError) }, 250)
    return () => { clearTimeout(later); over.abort() }
  }, [bench, film.lettering, film.segments, film.scenes, film.media, film.frame, film.seconds, film.seed, onError])
  // A light that falls on her may come later.
  useEffect(() => {
    const all = [[undefined, state.her] as const, ...state.others]
    for (const [who, her] of all) her?.run.shade(filmOf(film, who)).then(() => { renew() }, () => {})
  }, [state.her, state.others, film.segments, film.scenes])

  /**
   * She is put elsewhere by dragging her, and so are the captions; a click on one chooses it. In a shot of less than the
   * whole it is the shot that is aimed: it goes with her, and she would seem to stand still. A chosen shot is gone to first.
   */
  const hold = (event: Press<HTMLCanvasElement>) => {
    const { film, state, chosen } = latest.current
    if (event.button !== 0 || locked) return
    const element = event.currentTarget
    const rect = element.getBoundingClientRect()
    const at = { x: (event.clientX - rect.left) / rect.width * film.frame.width, y: (event.clientY - rect.top) / rect.height * film.frame.height }
    const pen = element.getContext('2d')!
    /** What is seen now is of this time. */
    const time = onceAt(film, bench.time)
    const said = film.lettering ? [] : captionsAt(film, time).reverse().flatMap((caption) => { const laid = laidOn(pen, film, caption); return laid && liesAt(laid, at, isArranged(film, caption)) ? [{ caption, laid, look: lookOf(film, caption) }] : [] })
    const meant = film.lettering ? null : laidBelow(pen, film, time)
    const run = state.her?.run
    const view = viewAt(film, time, run ?? null)
    const share = { x: at.x / film.frame.width, y: at.y / film.frame.height }
    /** At the film's end, what is there last is seen. */
    const now = Math.min(time, film.seconds - 0.001)
    // The one before the others who is there; of whom nothing is there, only their picture's room, the one worked on.
    const on = onPicture(view, share)
    const those = run ? onStage(film, run, now).reverse().map(each => {
      const stands = placeOf(each.film, each.run.size)
      const place = carried(each.film, each.run, stands, now, around(view))(stands)
      // Where that is on them, standing straight.
      return { ...each, place, on: turnedBack(each.film, on, { x: place.x + place.width / 2, y: place.y + place.height / 2 }) }
    }).filter(({ place, on }) => on.x >= place.x && on.x <= place.x + place.width && on.y >= place.y) : []
    const touched = those.find(({ run, place, on }) => touches(run, place, on))
    // What it means in its own place, one before whoever is there, or one behind where nobody is.
    const below = meant && liesAt(meant.laid, at, false) ? meant : null
    const read = below ? undefined : said.find(({ look }) => !look.behind) ?? (touched ? undefined : said[0])
    const words = below ?? read
    // A picture that lies there: before them, or behind where none of them is; the one chosen before the others.
    const own = chosen?.place && isUnder(bench, film, chosen, share) && (chosen.row === 'front' || !touched) ? chosen : undefined
    const picture = words ? undefined : own ?? pictureUnder(bench, film, 'front', share) ?? (touched ? undefined : pictureUnder(bench, film, 'backdrop', share))
    if (picture) {
      onChoose(picture.id)
      return follow(event, { bench, segment: picture, on: rect, onError }, moving(film.frame))
    }
    const shot = run && !words ? shotAt(film, time) : null
    if (run && !words && chosen?.row === 'camera' && chosen.id !== shot?.id) return bench.seek(seenAt(chosen))
    const [stage, whom] = shot ? aimedAt(film, run!, shot, time) : [film, run!]
    // As it is aimed at this moment.
    const then = shot && shotThen(shot, time)
    const base = then && aimOf(stage, whom, then)
    /** What is seen as the shot has it, and how much of that where a scene takes the camera nearer. */
    const plain = shotViewAt(film, time, run ?? null)
    const pull = base && pullOf(stage, whom, then, plain)
    const aimed = pull && base.width < film.frame.width * 0.98 ? { shot, then, stage, run: whom, less: { x: pull.x * view.width / plain.width, y: pull.y * view.height / plain.height } } : null
    /** How much of the frame is seen: she is as much slower under the pointer. */
    const less = view.width / film.frame.width
    /** Whom it is that is dragged. */
    let held: ReturnType<typeof onStage<Run>>[number] | null = null
    if (words) {
      onChoose(below ? below.segment.id : read!.caption.id)
    } else if (aimed) {
      onChoose(aimed.shot.id)
    } else {
      if (!run) return
      const hit = touched ?? those.find(({ who }) => who === bench.who)
      // A time they are seen that is chosen is gone to first, as a shot is: it is then that they are put elsewhere.
      if (chosen?.row === 'show' && (!hit || hit.who === chosen.who) && (now < chosen.start || now >= endOf(chosen))) return bench.seek(seenAt(chosen))
      if (!hit) return
      bench.workOn(hit.who)
      held = hit
    }
    const from = { x: event.clientX, y: event.clientY, stand: held?.film.stand ?? film.stand }
    /** Put elsewhere for this time alone: when it is the one chosen, or has a place of its own already. */
    const by = held && visitBy(film, held.who, now)
    const visit = by && (by.stand || isMoved(by) || by.id === chosen?.id) ? { ...by, stand: by.stand ?? plainOf(held!.film).stand } : null
    const key = `stand ${performance.now()}`
    element.setPointerCapture(event.pointerId)
    const round = (value: number) => Math.round(value * 1000) / 1000
    const move = (event: PointerEvent) => {
      // Across the picture as it leans; words do not lean.
      const gone = turned({ x: event.clientX - from.x, y: event.clientY - from.y }, words ? 0 : -(view.roll ?? 0))
      const by = { x: gone.x / rect.width, y: gone.y / rect.height }
      if (Math.hypot(event.clientX - from.x, event.clientY - from.y) < 3) return
      try {
        if (below) {
          const { x, y } = movedTo(film, below.look, below.laid, { x: by.x * film.frame.width, y: by.y * film.frame.height })
          bench.perform([{ do: 'film', set: { captions: { below: { ...film.captions!.below!, x, y } } } }], 'caption', { key })
        } else if (read) {
          const { caption } = read
          const to = draggedTo(pen, film, caption, read.laid, { x: by.x * film.frame.width, y: by.y * film.frame.height })
          // One that looks otherwise than the others goes there alone.
          const { look } = caption
          bench.perform([look ? { do: 'change', id: caption.id, set: { look: { ...look, x: to.x, y: to.y, ...(look.aside ? { aside: false } : {}) } } } : { do: 'film', set: { captions: to } }], 'caption', { key })
        }
        else if (aimed) bench.perform([{ do: 'change', id: aimed.shot.id, set: aimSet(aimed.shot, aimedBy(aimed.stage, aimed.run, aimed.then, { x: -by.x * aimed.less.x, y: -by.y * aimed.less.y }), now, nearIn(film)) }], 'shot', { key })
        else {
          const to = { x: round(Math.max(-1, Math.min(2, from.stand.x + by.x * less))), y: round(Math.max(0, Math.min(3, from.stand.y + by.y * less))) }
          bench.perform([visit ? { do: 'change', id: visit.id, set: setTo(visit, to, now, nearIn(film)) } : { do: 'film', set: { stand: { ...from.stand, ...to } } }], 'film', { key })
        }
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
    let going: { key: string, shot: Segment, then: Segment, view: Box, on: { x: number, y: number }, client: { x: number, y: number }, zoom: number, nearest: number, rev: number } | null = null
    let over = 0
    /** It was undone, or changed by another, while it still rolls on: the rest of it is for nothing. */
    let undone = false
    const end = () => {
      clearTimeout(over)
      going = null
      undone = false
    }
    const nearer = ({ clientX, clientY }: { clientX: number, clientY: number }, times: number) => {
      const { chosen, onChoose, onError, locked } = latest.current
      if (locked) return
      const { film, state } = bench
      const run = state.her?.run
      if (!film || !run || state.playing) return end()
      const time = onceAt(film, bench.time)
      const shot = shotAt(film, time)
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
        // Where that is in what the shot shows by itself: a scene may take the camera from there.
        const [seen, view] = [viewAt(film, time, run), shotViewAt(film, time, run)]
        const there = onPicture(seen, { x: (clientX - rect.left) / rect.width, y: (clientY - rect.top) / rect.height })
        const on = { x: (there.x - view.x) / view.width, y: (there.y - view.y) / view.height }
        if (!going) onChoose(shot.id)
        const [stage, whom] = aimedAt(film, run, shot, time)
        const then = shotThen(shot, time)
        going = { key: going?.key ?? `scroll ${performance.now()}`, shot, then, view, on, client: { x: clientX, y: clientY }, zoom: film.frame.width / aimOf(stage, whom, then).width, nearest: nearestFor(stage, whom, then), rev: state.store!.rev }
      }
      clearTimeout(over)
      over = window.setTimeout(end, SCROLL_OVER)
      const zoom = Math.max(1, Math.min(going.nearest, going.zoom * times))
      if (zoom === going.zoom) return
      going.zoom = zoom
      try {
        bench.perform([{ do: 'change', id: shot.id, set: aimSet(going.shot, zoomedOn(...aimedAt(film, run, going.shot, time), going.then, zoom, going.on, going.view), time, nearIn(film)) }], 'shot', { key: going.key })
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
      <canvas ref={canvas} className={`film-canvas${state.her || film.captions ? ' hers' : ''}${film.action ? ' clear' : ''}${locked ? ' locked' : ''}`} width={1} height={1} style={size} onPointerDown={hold} />
      {chosen?.kind === 'code' && !marking && !locked && <ScenePlaces key={chosen.id} bench={bench} film={film} segment={chosen} size={size} playing={state.playing} onError={onError} />}
      {chosen?.place && !marking && !locked && <PicturePlace key={chosen.id} bench={bench} film={film} segment={chosen} size={size} onError={onError} />}
      {chosen?.row === 'backdrop' && chosen.kind !== 'text' && !film.action && !marking && !locked && <CoverOutlines key={chosen.id} bench={bench} film={film} segment={chosen} size={size} onError={onError} />}
      {marking && <div className="stage-overlay" style={size}><Marked bench={bench} film={film} playing={state.playing} chosen={marked} onChoose={onMarked} /></div>}
      {(state.loading || taking || late || state.readying || state.hearing) && <Passing className="float preparing" role="status"><span className="spin" />{state.loading || taking ? words.getting : state.hearing ? words.fitting : words.computing}</Passing>}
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
